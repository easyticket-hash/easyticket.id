import { and, eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import { bookings, destinations, eTickets } from "../../../../db/schema";
import { isAdminRequest } from "../../../../lib/admin-auth";
import { destinationTimeZone, localDateInZone } from "../../../../lib/indonesia-date";

export async function POST(request: Request) {
  if (!isAdminRequest(request)) return Response.json({ error: "Akses Super Admin diperlukan." }, { status: 401 });
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).origin !== new URL(request.url).origin) return Response.json({ error: "Permintaan check-in tidak valid." }, { status: 403 });
  const body = await request.json().catch(() => ({})) as Record<string, unknown>;
  const raw = typeof body.code === "string" ? body.code.trim() : "";
  const fromUrl = raw.match(/\/e-ticket\/([A-Z0-9-]{8,40})/i)?.[1];
  const code = (fromUrl || raw).toUpperCase().slice(0, 40);
  if (!/^[A-Z0-9-]{8,40}$/.test(code)) return Response.json({ error: "Masukkan kode QR tiket yang valid." }, { status: 400 });
  const db = getDb();
  const [row] = await db.select({ ticket: eTickets, booking: bookings, destination: destinations }).from(eTickets)
    .innerJoin(bookings, eq(eTickets.bookingId, bookings.id)).innerJoin(destinations, eq(bookings.destinationId, destinations.id))
    .where(eq(eTickets.code, code)).limit(1);
  if (!row) return Response.json({ error: "Tiket tidak ditemukan." }, { status: 404 });
  if (!["paid", "simulation_completed"].includes(row.booking.status)) return Response.json({ error: "Tiket belum dibayar atau diterbitkan." }, { status: 409 });
  if (row.ticket.status === "checked_in") return Response.json({ error: "Tiket ini sudah pernah check-in." }, { status: 409 });
  if (row.ticket.status !== "valid") return Response.json({ error: "Tiket sudah hangus atau tidak dapat digunakan." }, { status: 410 });
  const today = localDateInZone(destinationTimeZone(row.destination.city));
  if (row.booking.visitDate < today) {
    await db.update(eTickets).set({ status: "expired" }).where(and(eq(eTickets.id, row.ticket.id), eq(eTickets.status, "valid")));
    return Response.json({ error: "Tanggal kunjungan sudah lewat. Tiket hangus dan hasilnya masuk rekap BSS." }, { status: 410 });
  }
  if (row.booking.visitDate > today) return Response.json({ error: "Tiket belum berlaku. Check-in hanya pada tanggal kunjungan." }, { status: 409 });
  const checkedInAt = new Date().toISOString();
  const [updated] = await db.update(eTickets).set({ status: "checked_in", checkedInAt, checkedInBy: "Super Admin" })
    .where(and(eq(eTickets.id, row.ticket.id), eq(eTickets.status, "valid"))).returning({ id: eTickets.id });
  if (!updated) return Response.json({ error: "Tiket baru saja diproses. Muat ulang lalu coba lagi." }, { status: 409 });
  return Response.json({ ok: true, status: "checked_in", orderCode: row.booking.orderCode, buyerName: row.booking.buyerName, merchantName: row.destination.name, destinationName: row.destination.name, visitDate: row.booking.visitDate, checkedInAt, simulated: row.booking.status !== "paid", message: row.booking.status === "paid" ? "Check-in valid. Tiket masuk rekap pendapatan merchant." : "Check-in demo tercatat; transaksi simulasi tidak menambah saldo." });
}
