import { and, eq, isNotNull } from "drizzle-orm";
import { getDb } from "../../../../../db";
import { bookingItems, bookingVerifications, bookings, destinations, eTickets } from "../../../../../db/schema";
import { isEticketEmailConfigured, sendEticketEmail } from "../../../../../lib/eticket-email";
import { ensureEticketEmailDeliveries, reserveEticketEmailAttempt, storeEticketEmailNotConfigured, storeEticketEmailResult } from "../../../../../lib/eticket-email-delivery";

function emailTicketName(value: string) {
  const adult = /\b(dewasa|adults?)\b/i.test(value);
  const child = /\b(anak|child|children|kids?)\b/i.test(value);
  const label = adult && !child ? 'Dewasa' : child && !adult ? 'Anak' : '';
  return (label ? label + ' · ' + value : value).slice(0, 120);
}

export async function POST(request: Request, context: { params: Promise<{ orderCode: string }> }) {
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).origin !== new URL(request.url).origin) return Response.json({ error: "Permintaan checkout tidak valid." }, { status: 403 });
  const body = await request.json().catch(() => ({})) as Record<string, unknown>;
  if (body.acknowledged !== true) return Response.json({ error: "Konfirmasi penerbitan e-ticket demo diperlukan." }, { status: 400 });

  try {
    const { orderCode } = await context.params;
    const db = getDb();
    const [booking] = await db.select().from(bookings).where(eq(bookings.orderCode, orderCode.slice(0, 40))).limit(1);
    if (!booking) return Response.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
    if (!["awaiting_payment_verification", "simulation_completed"].includes(booking.status)) return Response.json({ error: "Konfirmasi simulasi terlebih dahulu sebelum menerbitkan e-ticket demo." }, { status: 409 });
    const [verifiedEmail] = await db.select({ id: bookingVerifications.id }).from(bookingVerifications).where(and(eq(bookingVerifications.email, booking.buyerEmail), isNotNull(bookingVerifications.verifiedAt), isNotNull(bookingVerifications.consumedAt))).limit(1);
    if (!verifiedEmail) return Response.json({ error: "Pesanan tidak memiliki bukti verifikasi email OTP." }, { status: 403 });

    const [[destination], items, existing] = await Promise.all([
      db.select().from(destinations).where(eq(destinations.id, booking.destinationId)).limit(1),
      db.select().from(bookingItems).where(eq(bookingItems.bookingId, booking.id)),
      db.select().from(eTickets).where(eq(eTickets.bookingId, booking.id)),
    ]);
    if (!destination || !items.length) return Response.json({ error: "Detail pesanan tidak lengkap." }, { status: 409 });

    const currentCounts = new Map<number, number>();
    for (const ticket of existing) currentCounts.set(ticket.ticketId, (currentCounts.get(ticket.ticketId) || 0) + 1);
    for (const item of items) {
      const existingCount = Math.min(item.quantity, currentCounts.get(item.ticketId) || 0);
      currentCounts.set(item.ticketId, (currentCounts.get(item.ticketId) || 0) - existingCount);
      const perTicket = Math.floor(item.lineTotal / item.quantity);
      const remainder = item.lineTotal % item.quantity;
      for (let index = existingCount; index < item.quantity; index++) {
        const code = `ET-${crypto.randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase()}`;
        await db.insert(eTickets).values({ bookingId: booking.id, ticketId: item.ticketId, code, status: "valid", grossAmount: perTicket + Number(index < remainder), merchantNetAmount: 0 });
      }
    }
    const ticketRows = await db.select().from(eTickets).where(eq(eTickets.bookingId, booking.id));
    if (!ticketRows.length) return Response.json({ error: "E-ticket belum berhasil dibuat." }, { status: 503 });

    if (booking.status === "awaiting_payment_verification") {
      await db.update(bookings).set({ status: "simulation_completed", paymentMethod: booking.paymentMethod || "Simulasi QRIS", paidAt: "" })
        .where(and(eq(bookings.id, booking.id), eq(bookings.status, "awaiting_payment_verification")));
    }

    await ensureEticketEmailDeliveries();
    if (!isEticketEmailConfigured()) {
      await storeEticketEmailNotConfigured(booking.orderCode);
      return Response.json({ ok: true, simulated: true, status: "simulation_completed", ticketCount: ticketRows.length, emailStatus: "not_configured" }, { headers: { "Cache-Control": "no-store" } });
    }

    const reservation = await reserveEticketEmailAttempt(booking.orderCode);
    if (!reservation.ok) return Response.json({ ok: true, simulated: true, status: "simulation_completed", ticketCount: ticketRows.length, emailStatus: reservation.status, retryAfterSeconds: reservation.retryAfterSeconds }, { headers: { "Cache-Control": "no-store" } });

    const delivery = await sendEticketEmail({
      orderCode: booking.orderCode,
      buyerName: booking.buyerName,
      buyerEmail: booking.buyerEmail,
      destinationName: destination.name,
      visitDate: booking.visitDate,
      total: booking.subtotal,
      tickets: ticketRows.map((ticket) => ({ code: ticket.code, name: emailTicketName(items.find((item) => item.ticketId === ticket.ticketId)?.ticketName || "Tiket wisata") })),
      siteOrigin: new URL(request.url).origin,
      attemptKey: `attempt-${reservation.attempt}`,
    });
    if (delivery.status === "accepted") await storeEticketEmailResult(booking.orderCode, reservation.attempt, "accepted", delivery.messageId);
    else await storeEticketEmailResult(booking.orderCode, reservation.attempt, "failed", undefined, delivery.status);
    return Response.json({ ok: true, simulated: true, status: "simulation_completed", ticketCount: ticketRows.length, emailStatus: delivery.status }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "E-ticket demo belum berhasil dibuat. Coba lagi." }, { status: 503 });
  }
}
