import { and, desc, eq } from "drizzle-orm";
import { getDb } from "../../../db";
import { bookings, destinations, eTickets, merchants, tickets } from "../../../db/schema";
import { isAdminRequest } from "../../../lib/admin-auth";
import { getMerchantSession } from "../../../lib/merchant-auth";
import { destinationTimeZone, localDateInZone } from "../../../lib/indonesia-date";

function statusFor(ticketStatus: string, visitDate: string, city: string) {
  const today = localDateInZone(destinationTimeZone(city));
  return ticketStatus === "checked_in" ? "checked_in" : ticketStatus === "expired" || visitDate < today ? "expired" : "valid";
}

export async function GET(request: Request) {
  const merchantUser = await getMerchantSession(request);
  const admin = !merchantUser && isAdminRequest(request);
  if (!merchantUser && !admin) return Response.json({ error: "Masuk sebagai Merchant atau Super Admin untuk membuka validasi tiket." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const db = getDb();
  const rows = await db.select({ ticket: eTickets, booking: bookings, destination: destinations, merchant: merchants, ticketType: tickets })
    .from(eTickets).innerJoin(bookings, eq(eTickets.bookingId, bookings.id)).innerJoin(destinations, eq(bookings.destinationId, destinations.id))
    .innerJoin(merchants, eq(bookings.merchantId, merchants.id)).leftJoin(tickets, eq(eTickets.ticketId, tickets.id))
    .where(merchantUser ? eq(bookings.merchantId, merchantUser.id) : undefined)
    .orderBy(desc(bookings.visitDate), desc(bookings.createdAt)).limit(admin ? 3000 : 1000);
  const pastValid = rows.filter(({ ticket, booking, destination }) => ticket.status === "valid" && booking.visitDate < localDateInZone(destinationTimeZone(destination.city)));
  await Promise.all(pastValid.map(({ ticket }) => db.update(eTickets).set({ status: "expired" }).where(and(eq(eTickets.id, ticket.id), eq(eTickets.status, "valid")))));
  const ticketList = rows.map(({ ticket, booking, destination, merchant, ticketType }) => ({
    id: ticket.id, code: ticket.code, status: statusFor(ticket.status, booking.visitDate, destination.city), paymentStatus: booking.status,
    orderCode: booking.orderCode, buyerName: booking.buyerName, visitDate: booking.visitDate, ticketName: ticketType?.name || "Tiket wisata",
    destinationId: destination.id, destinationName: destination.name, merchantId: merchant.id, merchantName: merchant.businessName,
    checkedInAt: ticket.checkedInAt, checkedInBy: ticket.checkedInBy, isToday: booking.visitDate === localDateInZone(destinationTimeZone(destination.city)),
  }));
  const todaysTickets = ticketList.filter((ticket) => ticket.isToday);
  return Response.json({ role: admin ? "admin" : "merchant", merchant: merchantUser ? { id: merchantUser.id, businessName: merchantUser.businessName } : null,
    merchants: admin ? [...new Map(ticketList.map((ticket) => [ticket.merchantId, { id: ticket.merchantId, businessName: ticket.merchantName }])).values()] : [],
    tickets: ticketList, summary: { total: ticketList.length, today: todaysTickets.length, valid: todaysTickets.filter((ticket) => ticket.status === "valid").length, checkedIn: todaysTickets.filter((ticket) => ticket.status === "checked_in").length, expired: todaysTickets.filter((ticket) => ticket.status === "expired").length },
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const merchantUser = await getMerchantSession(request);
  const admin = !merchantUser && isAdminRequest(request);
  if (!merchantUser && !admin) return Response.json({ error: "Masuk sebagai Merchant atau Super Admin untuk memvalidasi tiket." }, { status: 401 });
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).origin !== new URL(request.url).origin) return Response.json({ error: "Permintaan check-in tidak valid." }, { status: 403 });
  const body = await request.json().catch(() => ({})) as Record<string, unknown>;
  const raw = typeof body.code === "string" ? body.code.trim() : "";
  const fromUrl = raw.match(/\/e-ticket\/([A-Z0-9-]{8,40})/i)?.[1];
  const code = (fromUrl || raw).toUpperCase().slice(0, 40);
  if (!/^[A-Z0-9-]{8,40}$/.test(code)) return Response.json({ error: "QR tidak terbaca. Coba scan ulang atau masukkan kode tiket." }, { status: 400 });
  const db = getDb();
  const [row] = await db.select({ ticket: eTickets, booking: bookings, destination: destinations, merchant: merchants, ticketType: tickets })
    .from(eTickets).innerJoin(bookings, eq(eTickets.bookingId, bookings.id)).innerJoin(destinations, eq(bookings.destinationId, destinations.id))
    .innerJoin(merchants, eq(bookings.merchantId, merchants.id)).leftJoin(tickets, eq(eTickets.ticketId, tickets.id))
    .where(and(eq(eTickets.code, code), merchantUser ? eq(bookings.merchantId, merchantUser.id) : undefined)).limit(1);
  if (!row) return Response.json({ error: "Tiket tidak ditemukan pada destinasi akun Anda." }, { status: 404 });
  if (!["paid", "simulation_completed"].includes(row.booking.status)) return Response.json({ error: "Pesanan belum dibayar atau tiket belum diterbitkan." }, { status: 409 });
  if (row.ticket.status === "checked_in") return Response.json({ error: "Tiket ini sudah pernah check-in." }, { status: 409 });
  if (row.ticket.status !== "valid") return Response.json({ error: "Tiket berstatus hangus dan tidak dapat digunakan." }, { status: 410 });
  const today = localDateInZone(destinationTimeZone(row.destination.city));
  if (row.booking.visitDate < today) {
    await db.update(eTickets).set({ status: "expired" }).where(and(eq(eTickets.id, row.ticket.id), eq(eTickets.status, "valid")));
    return Response.json({ error: "Tanggal kunjungan sudah lewat. Tiket hangus dan masuk rekap BSS." }, { status: 410 });
  }
  if (row.booking.visitDate > today) return Response.json({ error: "Tiket belum berlaku. Check-in hanya pada tanggal kunjungan." }, { status: 409 });
  const checkedInAt = new Date().toISOString();
  const [updated] = await db.update(eTickets).set({ status: "checked_in", checkedInAt, checkedInBy: admin ? "Super Admin" : merchantUser.contactName || merchantUser.businessName })
    .where(and(eq(eTickets.id, row.ticket.id), eq(eTickets.status, "valid"))).returning({ id: eTickets.id });
  if (!updated) return Response.json({ error: "Tiket baru saja divalidasi petugas lain. Muat ulang daftar." }, { status: 409 });
  return Response.json({ ok: true, status: "checked_in", orderCode: row.booking.orderCode, buyerName: row.booking.buyerName, visitDate: row.booking.visitDate,
    merchantName: row.merchant.businessName, destinationName: row.destination.name, ticketName: row.ticketType?.name || "Tiket wisata", checkedInAt,
    simulated: row.booking.status !== "paid", message: row.booking.status === "paid" ? "Check-in valid dan tercatat pada dashboard merchant." : "Check-in demo tercatat. Transaksi simulasi tidak menambah saldo merchant." });
}
