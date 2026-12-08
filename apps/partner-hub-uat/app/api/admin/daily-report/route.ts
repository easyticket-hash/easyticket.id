import { database } from "../../../../lib/affiliate";
import { isAdminRequest } from "../../../../lib/admin-auth";

const dayLabel = new Intl.DateTimeFormat("id-ID", { dateStyle: "full", timeZone: "Asia/Makassar" });
const rupiah = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });

export async function GET(request: Request) {
  if (!isAdminRequest(request))
    return Response.json({ error: "Akses Super Admin diperlukan." }, { status: 401 });

  const date = new Date();
  const today = new Date(date.getTime() + 8 * 3600000).toISOString().slice(0, 10);
  const end = Date.parse(today + "T00:00:00+08:00");
  const start = end - 86400000;
  const from = new Date(start).toISOString();
  const to = new Date(end).toISOString();
  const db = database();
  const paid = "bookings.status = 'paid' AND lower(coalesce(payment_method,'')) NOT LIKE '%simula%' AND lower(coalesce(payment_method,'')) NOT LIKE '%testing%'";
  const during = (column: string) => `julianday(${column}) >= julianday(?1) AND julianday(${column}) < julianday(?2)`;
  const m = await db.prepare(`
    SELECT
      (SELECT count(*) FROM bookings WHERE ${paid} AND ${during("paid_at")}) AS paidOrders,
      (SELECT coalesce(sum(subtotal),0) FROM bookings WHERE ${paid} AND ${during("paid_at")}) AS sales,
      (SELECT count(*) FROM (SELECT lower(trim(buyer_email)) AS email, min(julianday(paid_at)) AS first_paid
        FROM bookings WHERE ${paid} AND trim(buyer_email) <> '' GROUP BY lower(trim(buyer_email)))
        WHERE first_paid >= julianday(?1) AND first_paid < julianday(?2)) AS newBuyers,
      (SELECT count(*) FROM merchant_applications WHERE ${during("created_at")}) AS newMerchantApplications,
      (SELECT count(*) FROM affiliate_applications WHERE ${during("created_at")}) AS newAffiliateApplications,
      (SELECT count(*) FROM bookings WHERE status='awaiting_payment_verification' AND ${during("created_at")}) AS awaitingPayment,
      (SELECT count(*) FROM e_tickets JOIN bookings ON bookings.id=e_tickets.booking_id
        WHERE ${paid} AND e_tickets.status='checked_in' AND ${during("checked_in_at")}) AS checkins
  `).bind(from,to).first<{
    paidOrders: number; sales: number; newBuyers: number; newMerchantApplications: number;
    newAffiliateApplications: number; awaitingPayment: number; checkins: number;
  }>();
  if (!m) return Response.json({ error: "Laporan belum tersedia." }, { status: 503 });
  const message = [
    "Laporan Harian EasyTicket", dayLabel.format(start), "",
    `Penjualan lunas: ${m.paidOrders} pesanan · ${rupiah.format(m.sales)}`,
    `Pembeli baru: ${m.newBuyers}`, `Pendaftaran merchant: ${m.newMerchantApplications}`,
    `Pendaftaran affiliate: ${m.newAffiliateApplications}`, `Check-in: ${m.checkins}`,
    `Pesanan menunggu verifikasi: ${m.awaitingPayment}`,
  ].join("\n");
  return Response.json({ from, to, ...m, message }, { headers: { "Cache-Control": "no-store" } });
}
