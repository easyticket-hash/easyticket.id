import { and, eq, gt, isNull } from "drizzle-orm";
import { getDb } from "../../../../db";
import { bookings, bookingVerifications } from "../../../../db/schema";
import { digest } from "../../../../lib/merchant-auth";

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return Response.json({ error: "Permintaan tidak valid." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const email = String(body.email ?? "").trim().toLowerCase();
    const orderCode = String(body.orderCode ?? "").trim().toUpperCase();
    const token = String(body.verificationToken ?? "");
    if (!/^ET[A-Z0-9]{6,38}$/.test(orderCode) || !/^[a-f0-9]{64}$/.test(token) || email.length > 180) {
      return Response.json({ error: "Periksa kode pesanan dan verifikasi email." }, { status: 400 });
    }

    const db = getDb();
    const now = new Date().toISOString();
    const [verification] = await db.update(bookingVerifications).set({ consumedAt: now }).where(and(
      eq(bookingVerifications.email, email),
      eq(bookingVerifications.verificationTokenHash, await digest(token)),
      isNull(bookingVerifications.consumedAt),
      gt(bookingVerifications.expiresAt, now),
    )).returning({ id: bookingVerifications.id });
    if (!verification) return Response.json({ error: "Minta kode OTP baru." }, { status: 403 });

    const [order] = await db.select({ code: bookings.orderCode }).from(bookings)
      .where(and(eq(bookings.orderCode, orderCode), eq(bookings.buyerEmail, email))).limit(1);
    if (!order) return Response.json({ error: "Pesanan tidak ditemukan untuk email ini." }, { status: 404 });

    return Response.json({ url: `/checkout/${encodeURIComponent(order.code)}/` }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return Response.json({ error: "Pesanan belum dapat dibuka. Coba lagi." }, { status: 503 });
  }
}
