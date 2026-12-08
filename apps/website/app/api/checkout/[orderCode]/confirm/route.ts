import { and, eq } from "drizzle-orm";
import { getDb } from "../../../../../db";
import { bookings } from "../../../../../db/schema";

// Customer acknowledgement is deliberately isolated from payment approval,
// ticket issuance and email delivery. Never accept a requested status from a client.
export async function POST(request: Request, context: { params: Promise<{ orderCode: string }> }) {
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).origin !== new URL(request.url).origin) return Response.json({ error: "Permintaan checkout tidak valid." }, { status: 403 });
  try {
    const body = await request.json() as Record<string, unknown>;
    if (body.acknowledged !== true) return Response.json({ error: "Konfirmasi pernyataan simulasi terlebih dahulu." }, { status: 400 });
    const { orderCode } = await context.params;
    const db = getDb();
    const [booking] = await db.select().from(bookings).where(eq(bookings.orderCode, orderCode.slice(0, 40))).limit(1);
    if (!booking) return Response.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
    if (booking.status === "awaiting_payment_verification") return Response.json({ ok: true, status: booking.status, simulated: true });
    if (booking.status !== "pending_simulation") return Response.json({ error: "Pesanan tidak dapat dikonfirmasi ulang. Perbarui status pesanan." }, { status: 409 });
    const [updated] = await db.update(bookings).set({ status: "awaiting_payment_verification", paymentMethod: "Simulasi QRIS", paidAt: "" }).where(and(eq(bookings.id, booking.id), eq(bookings.status, "pending_simulation"))).returning({ id: bookings.id });
    if (!updated) return Response.json({ error: "Status berubah. Muat ulang halaman." }, { status: 409 });
    return Response.json({ ok: true, status: "awaiting_payment_verification", simulated: true });
  } catch { return Response.json({ error: "Konfirmasi belum tersimpan. Coba lagi." }, { status: 503 }); }
}
