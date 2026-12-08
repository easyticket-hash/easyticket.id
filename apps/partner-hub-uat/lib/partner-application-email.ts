import { env } from "cloudflare:workers";
import { easyTicketEmail, emailEscape } from "./brand-email";

export async function sendPartnerApplicationEmail(input: {
  id: string;
  kind: "merchant" | "affiliate";
  email: string;
  state: "submitted" | "approved";
  origin: string;
}) {
  const settings = env as unknown as Record<string, string | undefined>;
  const apiKey = settings.RESEND_API_KEY?.trim();
  const from = settings.MERCHANT_FROM_EMAIL?.trim() || settings.ETICKET_FROM_EMAIL?.trim();
  if (!apiKey || !from) return "not_configured";

  const role = input.kind === "merchant" ? "Merchant" : "Affiliate";
  const approved = input.state === "approved";
  const subject = approved ? `Pendaftaran ${role} EasyTicket disetujui` : `Pendaftaran ${role} EasyTicket diterima`;
  const body = approved
    ? "Selamat, pendaftaran Anda telah disetujui. Hubungi tim EasyTicket jika Anda membutuhkan bantuan untuk masuk ke dashboard."
    : "Terima kasih sudah mendaftar. Pendaftaran Anda sedang ditinjau oleh tim EasyTicket. Proses ini biasanya memerlukan 3–4 hari kerja. Kami akan mengirim pembaruan melalui email.";
  const url = new URL(input.kind === "affiliate" ? "/affiliate/" : "/merchant/application/", input.origin).href;
  const html = easyTicketEmail({
    title: subject,
    preheader: body,
    content: `<h1>${emailEscape(subject)}</h1><p>${emailEscape(body)}</p><p><a href="${emailEscape(url)}">Buka EasyTicket</a></p>`,
    footer: "Email ini dikirim terkait pendaftaran kemitraan EasyTicket.",
  });
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `partner-${input.kind}-${input.state}-${input.id}`,
      },
      body: JSON.stringify({ from, to: [input.email], subject, html, text: `${subject}\n\n${body}\n\n${url}` }),
      signal: AbortSignal.timeout(5000),
    });
    return response.ok ? "accepted" : "failed";
  } catch {
    return "failed";
  }
}
