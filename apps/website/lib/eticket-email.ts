import { env } from "cloudflare:workers";
import QRCode from "qrcode";

const API_URL = "https://api.easyticket.id/api/eticket/send";

type TicketEmail = {
  orderCode: string;
  buyerName: string;
  buyerEmail: string;
  destinationName: string;
  visitDate: string;
  total: number;
  tickets: Array<{ code: string; name: string }>;
  siteOrigin: string;
  attemptKey: string;
};

export type EticketEmailResult =
  | { status: "accepted"; messageId: string }
  | { status: "not_configured" }
  | { status: "failed" };

function settings() {
  return env as unknown as Record<string, string | undefined>;
}

export function isEticketEmailConfigured() {
  return Boolean(settings().ETICKET_VPS_SHARED_SECRET?.trim());
}

function toHex(bytes: ArrayBuffer) {
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function sendEticketEmail(input: TicketEmail): Promise<EticketEmailResult> {
  const secret = settings().ETICKET_VPS_SHARED_SECRET?.trim();
  if (!secret) return { status: "not_configured" };

  try {
    const tickets = await Promise.all(input.tickets.map(async (ticket, index) => {
      const url = `${input.siteOrigin}/e-ticket/${encodeURIComponent(ticket.code)}/`;
      const dataUrl = await QRCode.toDataURL(url, {
        errorCorrectionLevel: "M", margin: 2, width: 360,
        color: { dark: "#302744", light: "#ffffff" },
      });
      return {
        code: ticket.code,
        name: `Tiket ${index + 1} dari ${input.tickets.length} · ${ticket.name}`.slice(0, 120),
        url,
        qrPngBase64: dataUrl.split(",", 2)[1] || "",
      };
    }));
    const payload = {
      orderCode: input.orderCode,
      buyerName: input.buyerName,
      buyerEmail: input.buyerEmail,
      destinationName: input.destinationName,
      visitDate: input.visitDate,
      total: input.total,
      simulated: true,
      paymentStatus: "simulation_completed",
      siteOrigin: input.siteOrigin,
      attemptKey: input.attemptKey,
      tickets,
    };
    const body = JSON.stringify(payload);
    const timestamp = String(Date.now());
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const signature = toHex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${body}`)));
    const response = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-EasyTicket-Timestamp": timestamp,
        "X-EasyTicket-Signature": signature,
      },
      body,
      signal: AbortSignal.timeout(20000),
      cache: "no-store",
    });
    const data = await response.json().catch(() => ({})) as { ok?: boolean; status?: string; messageId?: string };
    if (!response.ok || data.ok !== true || data.status !== "accepted") {
      if (data.status === "not_configured") return { status: "not_configured" };
      return { status: "failed" };
    }
    return { status: "accepted", messageId: data.messageId || "" };
  } catch {
    return { status: "failed" };
  }
}
