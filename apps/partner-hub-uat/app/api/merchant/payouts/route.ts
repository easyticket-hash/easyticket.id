import { env } from "cloudflare:workers";
import { getMerchantSession } from "../../../../lib/merchant-auth";

export async function POST(request: Request) {
  const merchant = await getMerchantSession(request);
  if (!merchant) return Response.json({ error: "Silakan masuk kembali." }, { status: 401 });
  const body = await request.json() as Record<string, unknown>;
  const amount = Math.floor(Number(body.amount));
  const bankName = typeof body.bankName === "string" ? body.bankName.trim().slice(0, 80) : "";
  const accountName = typeof body.accountName === "string" ? body.accountName.trim().slice(0, 120) : "";
  const accountNumber = typeof body.accountNumber === "string" ? body.accountNumber.replace(/\s/g, "").slice(0, 40) : "";
  if (amount < 10000 || !bankName || !accountName || !/^\d{6,30}$/.test(accountNumber)) return Response.json({ error: "Periksa nominal, bank, nama, dan nomor rekening." }, { status: 400 });
  if (!env.DB) return Response.json({ error: "Penyimpanan belum tersedia." }, { status: 503 });
  const result = await env.DB.prepare("INSERT INTO payout_requests (merchant_id, amount, bank_name, account_name, account_number) SELECT ?, ?, ?, ?, ? WHERE ? <= (SELECT COALESCE(SUM(et.merchant_net_amount), 0) FROM e_tickets et INNER JOIN bookings b ON b.id = et.booking_id WHERE b.merchant_id = ? AND b.status = 'paid' AND lower(COALESCE(b.payment_method, '')) NOT LIKE '%simula%' AND lower(COALESCE(b.payment_method, '')) NOT LIKE '%testing%' AND et.status = 'checked_in') - (SELECT COALESCE(SUM(amount), 0) FROM payout_requests WHERE merchant_id = ? AND status IN ('pending', 'approved', 'paid'))")
    .bind(merchant.id, amount, bankName, accountName, accountNumber, amount, merchant.id, merchant.id).run();
  if (!result.meta.changes) return Response.json({ error: "Nominal melebihi saldo tersedia." }, { status: 400 });
  return Response.json({ ok: true, message: "Permintaan pencairan dikirim untuk persetujuan Super Admin." }, { status: 201 });
}
