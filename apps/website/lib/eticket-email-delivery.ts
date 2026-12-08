import { env } from "cloudflare:workers";

export type EticketEmailStatus = "not_sent" | "sending" | "accepted" | "failed" | "not_configured";

export type EticketEmailDelivery = {
  order_code: string;
  status: EticketEmailStatus;
  attempt_count: number;
  last_attempt_at: string | null;
  message_id: string | null;
  last_error: string | null;
  updated_at: string;
};

export async function ensureEticketEmailDeliveries() {
  await env.DB!.prepare(`CREATE TABLE IF NOT EXISTS eticket_email_deliveries (
    order_code TEXT PRIMARY KEY NOT NULL,
    status TEXT NOT NULL DEFAULT 'not_sent',
    attempt_count INTEGER NOT NULL DEFAULT 0,
    last_attempt_at TEXT,
    message_id TEXT,
    last_error TEXT,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`).run();
}

export async function getEticketEmailDelivery(orderCode: string) {
  await ensureEticketEmailDeliveries();
  return env.DB!.prepare(`SELECT order_code, status, attempt_count, last_attempt_at, message_id, last_error, updated_at
    FROM eticket_email_deliveries WHERE order_code = ?`).bind(orderCode).first<EticketEmailDelivery>();
}

export async function reserveEticketEmailAttempt(orderCode: string) {
  await ensureEticketEmailDeliveries();
  const now = new Date();
  const nowIso = now.toISOString();
  const cooldownCutoff = new Date(now.getTime() - 60_000).toISOString();
  const dailyCutoff = new Date(now.getTime() - 24 * 60 * 60_000).toISOString();
  const existing = await getEticketEmailDelivery(orderCode);
  if (existing?.last_attempt_at && Date.parse(existing.last_attempt_at) > Date.parse(cooldownCutoff)) {
    return { ok: false as const, status: "rate_limited" as const, retryAfterSeconds: Math.max(1, Math.ceil((Date.parse(existing.last_attempt_at) + 60_000 - now.getTime()) / 1000)) };
  }
  if (existing?.last_attempt_at && Date.parse(existing.last_attempt_at) > Date.parse(dailyCutoff) && existing.attempt_count >= 5) {
    return { ok: false as const, status: "limit_reached" as const, retryAfterSeconds: Math.max(1, Math.ceil((Date.parse(existing.last_attempt_at) + 24 * 60 * 60_000 - now.getTime()) / 1000)) };
  }

  const claim = await env.DB!.prepare(`INSERT INTO eticket_email_deliveries
      (order_code, status, attempt_count, last_attempt_at, updated_at)
    VALUES (?, 'sending', 1, ?, ?)
    ON CONFLICT(order_code) DO UPDATE SET
      status = 'sending',
      attempt_count = CASE WHEN eticket_email_deliveries.last_attempt_at <= ? THEN 1 ELSE eticket_email_deliveries.attempt_count + 1 END,
      last_attempt_at = excluded.last_attempt_at,
      message_id = NULL,
      last_error = NULL,
      updated_at = excluded.updated_at
    WHERE eticket_email_deliveries.last_attempt_at IS NULL
      OR (eticket_email_deliveries.last_attempt_at <= ?
        AND (eticket_email_deliveries.last_attempt_at <= ? OR eticket_email_deliveries.attempt_count < 5))
    RETURNING attempt_count`).bind(orderCode, nowIso, nowIso, dailyCutoff, cooldownCutoff, dailyCutoff).first<{ attempt_count: number }>();

  if (!claim) return { ok: false as const, status: "rate_limited" as const, retryAfterSeconds: 60 };
  return { ok: true as const, attempt: claim.attempt_count };
}

export async function storeEticketEmailResult(orderCode: string, attempt: number, status: "accepted" | "failed", messageId?: string, error?: string) {
  const updatedAt = new Date().toISOString();
  await env.DB!.prepare(`UPDATE eticket_email_deliveries
    SET status = ?, message_id = ?, last_error = ?, updated_at = ?
    WHERE order_code = ? AND attempt_count = ?`).bind(status, messageId || null, error?.slice(0, 300) || null, updatedAt, orderCode, attempt).run();
}

export async function storeEticketEmailNotConfigured(orderCode: string) {
  const updatedAt = new Date().toISOString();
  await ensureEticketEmailDeliveries();
  await env.DB!.prepare(`INSERT INTO eticket_email_deliveries (order_code, status, attempt_count, updated_at)
    VALUES (?, 'not_configured', 0, ?)
    ON CONFLICT(order_code) DO NOTHING`).bind(orderCode, updatedAt).run();
}
