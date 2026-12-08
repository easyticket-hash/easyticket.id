import { createHmac, timingSafeEqual } from "node:crypto";

const SIMULATION_LABEL = "TIKET SIMULASI — BUKAN BUKTI PEMBAYARAN";
const MAX_BODY_BYTES = 1024 * 1024;
const MAX_TICKETS = 20;
const escapeHtml = (value) => String(value).replace(/[&<>\"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[char]));

function json(status, body) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function validPayload(body, siteOrigin) {
  if (!body || body.simulated !== true || body.paymentStatus !== "simulation_completed") return false;
  if (typeof body.orderCode !== "string" || !/^[A-Z0-9-]{5,40}$/.test(body.orderCode)) return false;
  if (typeof body.buyerName !== "string" || !body.buyerName.trim() || body.buyerName.length > 120) return false;
  if (typeof body.buyerEmail !== "string" || body.buyerEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.buyerEmail)) return false;
  if (typeof body.destinationName !== "string" || !body.destinationName.trim() || body.destinationName.length > 160) return false;
  if (!validDate(body.visitDate)) return false;
  if (!Number.isSafeInteger(body.total) || body.total < 0 || body.total > 100_000_000_000) return false;
  if (typeof body.siteOrigin !== "string" || body.siteOrigin !== siteOrigin) return false;
  if (typeof body.attemptKey !== "string" || !/^attempt-[1-5]$/.test(body.attemptKey)) return false;
  if (!Array.isArray(body.tickets) || body.tickets.length < 1 || body.tickets.length > MAX_TICKETS) return false;
  const seen = new Set();
  for (const ticket of body.tickets) {
    if (!ticket || typeof ticket.code !== "string" || !/^ET-[A-Z0-9]{16}$/.test(ticket.code)) return false;
    if (seen.has(ticket.code)) return false;
    seen.add(ticket.code);
    if (typeof ticket.name !== "string" || !ticket.name.trim() || ticket.name.length > 120) return false;
    const expectedUrl = `${siteOrigin}/e-ticket/${encodeURIComponent(ticket.code)}/`;
    if (ticket.url !== expectedUrl) return false;
    if (typeof ticket.qrPngBase64 !== "string" || ticket.qrPngBase64.length > 350_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(ticket.qrPngBase64)) return false;
    const png = Buffer.from(ticket.qrPngBase64, "base64");
    if (png.length < 32 || png.length > 256_000 || !png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return false;
  }
  return true;
}

function verifySignature(rawBody, request, secret) {
  const timestamp = request.headers.get("x-easyticket-timestamp") || "";
  const signatureHex = request.headers.get("x-easyticket-signature") || "";
  if (!/^\d{13}$/.test(timestamp) || !/^[a-f0-9]{64}$/.test(signatureHex)) return false;
  if (Math.abs(Date.now() - Number(timestamp)) > 5 * 60 * 1000) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.`).update(rawBody).digest();
  const supplied = Buffer.from(signatureHex, "hex");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

function makeEmail(body) {
  const total = `Rp ${new Intl.NumberFormat("id-ID").format(body.total)}`;
  const attachments = [];
  const ticketRows = body.tickets.map((ticket, index) => {
    const contentId = `easyticket-qr-${index + 1}`;
    attachments.push({
      filename: `easyticket-qr-${index + 1}.png`,
      content: ticket.qrPngBase64,
      content_type: "image/png",
      content_id: contentId,
    });
    return `<tr><td style="padding:16px 0;border-bottom:1px solid #eee9f5"><strong>${escapeHtml(ticket.name)}</strong><br><span style="color:#786f85;font-size:13px">Kode: ${escapeHtml(ticket.code)}</span><div style="margin:12px 0"><img src="cid:${contentId}" width="180" height="180" alt="QR e-ticket ${index + 1}" style="display:block;width:180px;height:180px;border:1px solid #eee9f5;border-radius:8px"></div><a href="${escapeHtml(ticket.url)}" style="color:#7040d1;font-weight:700">Buka e-ticket ${index + 1} →</a></td></tr>`;
  }).join("");
  const detailList = body.tickets.map((ticket) => `<li>${escapeHtml(ticket.name)} · ${escapeHtml(ticket.code)}</li>`).join("");
  const html = `<!doctype html><html lang="id"><body style="margin:0;background:#f8f6fc;color:#302744;font-family:Arial,sans-serif"><div style="max-width:600px;margin:24px auto;background:#fff;border:1px solid #eee9f5;border-radius:18px;overflow:hidden"><div style="background:#8c52ff;color:#fff;padding:24px 28px"><div style="font-size:22px;font-weight:800">EasyTicket</div><div style="font-size:13px;margin-top:8px;opacity:.9">E-ticket simulasi</div></div><div style="padding:26px 28px"><div style="display:inline-block;background:#fff0d6;color:#754500;border-radius:6px;padding:8px 10px;font-size:12px;font-weight:800">${SIMULATION_LABEL}</div><h1 style="font-size:22px;margin:18px 0 12px">E-ticket ${escapeHtml(body.destinationName)}</h1><p style="line-height:1.65;color:#665f70">Halo ${escapeHtml(body.buyerName)}, berikut tiket simulasi untuk <b>${escapeHtml(body.destinationName)}</b> pada <b>${escapeHtml(body.visitDate)}</b>.</p><p style="font-size:13px;line-height:1.7;color:#665f70">Kode pesanan: <b>${escapeHtml(body.orderCode)}</b><br>Total simulasi: <b>${escapeHtml(total)}</b></p><b style="font-size:14px">Rincian tiket</b><ul style="font-size:13px;color:#665f70;padding-left:20px">${detailList}</ul><div style="background:#fff8dc;border:1px solid #f4e8b3;border-radius:10px;padding:12px;color:#705d20;font-size:13px;line-height:1.6"><b>Ini hanya simulasi.</b> Tidak ada pembayaran nyata. QR ini tidak mengesahkan pembayaran dan tidak berlaku untuk masuk ke destinasi.</div><table role="presentation" style="width:100%;border-collapse:collapse;margin:18px 0">${ticketRows}</table><p style="font-size:12px;color:#817a8c">Jika Anda tidak merasa melakukan simulasi ini, abaikan email ini.</p></div></div></body></html>`;
  const text = [
    SIMULATION_LABEL,
    `Destinasi: ${body.destinationName}`,
    `Tanggal kunjungan: ${body.visitDate}`,
    `Kode pesanan: ${body.orderCode}`,
    `Total simulasi: ${total}`,
    "Rincian tiket:",
    ...body.tickets.map((ticket) => `- ${ticket.name} · ${ticket.code}\n  QR: ${ticket.url}`),
    "",
    "Tidak ada pembayaran nyata. QR ini tidak berlaku untuk masuk ke destinasi.",
  ].join("\n");
  return { html, text, attachments };
}

/** Framework-neutral handler; mount only on POST /api/eticket/send over HTTPS. */
export async function handleEticketRequest(request, env = process.env, fetchImpl = fetch) {
  if (request.method !== "POST") return json(405, { ok: false, status: "method_not_allowed" });
  const secret = env.ETICKET_VPS_SHARED_SECRET;
  const resendKey = env.RESEND_API_KEY;
  const from = env.ETICKET_FROM_EMAIL;
  const siteOrigin = env.ETICKET_SITE_ORIGIN;
  if (!secret || !resendKey || !from || !siteOrigin) return json(503, { ok: false, status: "not_configured" });

  const rawBody = Buffer.from(await request.arrayBuffer());
  if (rawBody.length > MAX_BODY_BYTES) return json(413, { ok: false, status: "payload_too_large" });
  if (!verifySignature(rawBody, request, secret)) return json(401, { ok: false, status: "unauthorized" });

  let body;
  try { body = JSON.parse(rawBody.toString("utf8")); } catch { return json(400, { ok: false, status: "invalid_json" }); }
  if (!validPayload(body, siteOrigin.replace(/\/$/, ""))) return json(400, { ok: false, status: "invalid_order_payload" });

  const idempotencyKey = `easyticket-eticket-${body.orderCode}-${body.attemptKey}`;
  const { html, text, attachments } = makeEmail(body);
  try {
    const response = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
      body: JSON.stringify({
        from,
        to: [body.buyerEmail],
        subject: `E-ticket simulasi ${body.destinationName} — ${body.orderCode}`,
        text,
        html,
        attachments,
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) return json(502, { ok: false, status: "failed", message: "Penyedia email menolak pengiriman e-ticket." });
    const result = await response.json().catch(() => ({}));
    return json(200, { ok: true, status: "accepted", messageId: typeof result.id === "string" ? result.id : "" });
  } catch {
    return json(502, { ok: false, status: "failed", message: "Layanan email tidak dapat dihubungi." });
  }
}
