const SITE_ORIGIN = "https://easyticket-explore-book.khairani0894.chatgpt.site";
const BRAND_MARK = `${SITE_ORIGIN}/brand/easyticket-mark.png`;

export function emailEscape(value: unknown) {
  return String(value ?? "").replace(/[&<>\"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[char]!));
}

export function easyTicketEmail({ title, preheader, content, footer = "Email otomatis dari EasyTicket. Jika Anda tidak melakukan permintaan ini, abaikan email ini. Jangan bagikan kode atau tautan pribadi kepada siapa pun." }: { title: string; preheader: string; content: string; footer?: string }) {
  const safeTitle = emailEscape(title);
  const safePreheader = emailEscape(preheader);
  const safeFooter = emailEscape(footer);
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeTitle}</title></head><body style="margin:0;padding:0;background:#f6f3fb;color:#302744;font-family:Arial,Helvetica,sans-serif"><div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${safePreheader}</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f6f3fb;padding:28px 12px"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fff;border:1px solid #ece6f5;border-radius:18px;overflow:hidden"><tr><td style="padding:23px 28px;background:#fff;border-bottom:1px solid #f0ebf6"><table role="presentation" cellspacing="0" cellpadding="0"><tr><td style="vertical-align:middle"><img src="${BRAND_MARK}" width="42" height="42" alt="EasyTicket" style="display:block;width:42px;height:42px;object-fit:contain"></td><td style="padding-left:11px;vertical-align:middle"><strong style="display:block;color:#7040d1;font-size:19px;line-height:1.2">EasyTicket</strong><span style="display:block;color:#8a8297;font-size:11px;margin-top:3px">Make It Fun, Make It Easy</span></td></tr></table></td></tr><tr><td style="padding:28px">${content}</td></tr><tr><td style="padding:18px 28px;background:#faf8fd;border-top:1px solid #f0ebf6;color:#82798e;font-size:11px;line-height:1.7">${safeFooter}<br><strong style="color:#625771">EasyTicket</strong> · Make It Fun, Make It Easy</td></tr></table><p style="margin:14px 0 0;color:#a39bab;font-size:10px">© ${new Date().getFullYear()} EasyTicket</p></td></tr></table></body></html>`;
}

export function merchantOtpEmail(code: string, applicationId: number) {
  const safeCode = emailEscape(code);
  const context = `pendaftaran merchant #${applicationId}`;
  const html = easyTicketEmail({
    title: "Verifikasi email bisnis",
    preheader: `Kode OTP EasyTicket untuk ${context}. Berlaku 10 menit.`,
    content: `<p style="margin:0 0 8px;color:#8c52ff;font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase">Verifikasi email</p><h1 style="margin:0 0 12px;color:#302744;font-size:23px;line-height:1.3">Verifikasi email bisnis Anda</h1><p style="margin:0 0 20px;color:#665f70;font-size:14px;line-height:1.7">Gunakan kode berikut untuk melanjutkan ${emailEscape(context)} Anda.</p><div style="padding:18px;background:#f6f1ff;border:1px solid #e9defb;border-radius:13px;text-align:center"><span style="display:block;color:#7b7288;font-size:10px;letter-spacing:1px;text-transform:uppercase">Kode OTP Anda</span><strong style="display:block;margin-top:8px;color:#6033c6;font-family:Arial,Helvetica,sans-serif;font-size:32px;letter-spacing:7px">${safeCode}</strong></div><p style="margin:18px 0 0;color:#665f70;font-size:13px;line-height:1.7">Kode berlaku <strong>10 menit</strong>. Jangan bagikan kode ini kepada siapa pun. Setelah verifikasi, pendaftaran Anda akan menunggu peninjauan tim EasyTicket.</p>`,
    footer: "Email ini dikirim karena ada permintaan verifikasi email untuk pendaftaran merchant. Jika bukan Anda, abaikan email ini. Jangan bagikan OTP kepada siapa pun.",
  });
  const text = `Verifikasi email bisnis EasyTicket\n\nKode OTP Anda: ${code}\nBerlaku 10 menit. Jangan bagikan kode ini kepada siapa pun.\nSetelah verifikasi, pendaftaran merchant #${applicationId} menunggu peninjauan tim EasyTicket.\n\nJika bukan Anda yang meminta kode ini, abaikan email ini.\nEasyTicket · Make It Fun, Make It Easy.`;
  return { subject: "Kode OTP pendaftaran merchant EasyTicket", html, text };
}

export function merchantReviewEmail(status: string, note: string, applicationUrl: string) {
  const safeStatus = emailEscape(status);
  const details = [status.startsWith("Disetujui") ? "Selamat, pendaftaran merchant Anda sudah disetujui. Buka halaman status untuk melanjutkan pengaturan akun." : "", note].filter(Boolean).join("\n") || "Tidak ada catatan tambahan.";
  const safeNote = emailEscape(details).replace(/\n/g, "<br>");
  const html = easyTicketEmail({
    title: `Status pendaftaran merchant: ${status}`,
    preheader: `Pembaruan status pendaftaran EasyTicket: ${status}.`,
    content: `<p style="margin:0 0 8px;color:#8c52ff;font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase">Pembaruan pendaftaran</p><h1 style="margin:0 0 12px;color:#302744;font-size:23px;line-height:1.3">Status pendaftaran merchant</h1><p style="margin:0 0 16px;color:#665f70;font-size:14px;line-height:1.7">Status terbaru: <strong>${safeStatus}</strong></p><div style="padding:15px;background:#f8f6fb;border-radius:12px;color:#665f70;font-size:13px;line-height:1.7">${safeNote}</div><p style="margin:20px 0 0"><a href="${emailEscape(applicationUrl)}" style="display:inline-block;background:#8c52ff;border-radius:10px;padding:12px 17px;color:#fff;text-decoration:none;font-size:13px;font-weight:700">Lihat status pendaftaran →</a></p><p style="margin:18px 0 0;color:#82798e;font-size:12px;line-height:1.6">Email yang terverifikasi belum berarti merchant otomatis aktif. Ikuti instruksi pada halaman status untuk langkah berikutnya.</p>`,
    footer: "Email ini dikirim terkait pendaftaran merchant EasyTicket. Jika Anda merasa menerima email ini karena kesalahan, abaikan atau hubungi tim EasyTicket melalui website.",
  });
  const text = `Status pendaftaran merchant EasyTicket: ${status}\n\n${details}\n\nLihat status dan tindak lanjut: ${applicationUrl}\n\nEmail terverifikasi tidak otomatis mengaktifkan merchant.\nEasyTicket · Make It Fun, Make It Easy.`;
  return { subject: `Pembaruan pendaftaran merchant EasyTicket: ${status}`, html, text };
}
