// Server-only bridge. No Resend credentials belong in browser code.
export type OtpPurpose = "checkout" | "merchant_registration" | "affiliate_registration";
export class OtpRejectedError extends Error {
  constructor(readonly status: number) {
    super(status === 429 ? "Terlalu banyak percobaan. Tunggu sebelum mencoba lagi." : "Kode OTP salah atau kedaluwarsa. Periksa kode atau minta kode baru.");
  }
}

export async function vpsOtp(action: "request" | "verify", email: string, purpose: OtpPurpose, code?: string) {
  const response = await fetch(`https://api.easyticket.id/api/otp/${action}`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, purpose, ...(code === undefined ? {} : { code }) }),
    signal: AbortSignal.timeout(20000), cache: "no-store"
  });
  if (response.status === 429) throw new OtpRejectedError(429);
  if (action === "verify" && [400, 401, 403, 410, 422].includes(response.status)) throw new OtpRejectedError(400);
  const data = await response.json() as { ok?: boolean; message?: string; verificationToken?: string };
  if (!response.ok || data.ok !== true) throw new Error(data.message || "Layanan OTP belum tersedia.");
  if (action === "verify" && !/^[a-f0-9]{64}$/.test(data.verificationToken || "")) throw new Error("Bukti verifikasi tidak valid.");
  return data;
}
