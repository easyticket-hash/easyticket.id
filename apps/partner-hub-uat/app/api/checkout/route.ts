import { reserveHubCapacity, attachHubCapacity } from '../../../lib/partner-hub-capacity';
import { attribution, database as affiliateDatabase, now as affiliateNow } from '../../../lib/affiliate';
import { and, eq, inArray, isNull } from "drizzle-orm";
import { getDb } from "../../../db";
import { bookingItems, bookingVerifications, bookings, destinations, merchants, siteContent, tickets } from "../../../db/schema";
import { digest } from "../../../lib/merchant-auth";
import { destinationTimeZone, localDateInZone } from "../../../lib/indonesia-date";
import { featuredPromotionByCode } from "../../../lib/featured-promotions";

export async function POST(request: Request) {
  try {
    const body = await request.json() as Record<string, unknown>;
    const destinationId = Number(body.destinationId);
    const visitDate = typeof body.visitDate === "string" ? body.visitDate : "";
    const buyerName = typeof body.buyerName === "string" ? body.buyerName.trim().slice(0, 120) : "";
    const buyerEmail = typeof body.buyerEmail === "string" ? body.buyerEmail.trim().slice(0, 180).toLowerCase() : "";
    const buyerPhone = typeof body.buyerPhone === "string" ? body.buyerPhone.trim().slice(0, 30) : "";
    const verificationToken = typeof body.verificationToken === "string" ? body.verificationToken.slice(0, 512) : "";
    const lines = Array.isArray(body.items) ? body.items as Array<{ ticketId: number; quantity: number }> : [];
    const latestDate = new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);
    if (!buyerName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail) || !/^\d{8,15}$/.test(buyerPhone.replace(/\D/g, "")) || !/^\d{4}-\d{2}-\d{2}$/.test(visitDate) || visitDate > latestDate || !lines.length || lines.length > 20) return Response.json({ error: "Lengkapi nama, email, nomor WhatsApp, tanggal kunjungan, dan pilihan tiket." }, { status: 400 });
    if (!/^[a-f0-9]{64}$/.test(verificationToken)) return Response.json({ error: "Verifikasi email terlebih dahulu sebelum melanjutkan." }, { status: 403 });
    const db = getDb();
    const [place] = await db.select().from(destinations).where(and(eq(destinations.id, destinationId), eq(destinations.status, "published"))).limit(1);
    if (!place) return Response.json({ error: "Destinasi tidak tersedia." }, { status: 404 });
    if (visitDate < localDateInZone(destinationTimeZone(place.city))) return Response.json({ error: "Tanggal kunjungan tidak boleh sebelum hari ini." }, { status: 400 });
    const ids = [...new Set(lines.map((line) => Number(line.ticketId)))];
    if (ids.some((id) => !Number.isInteger(id) || id < 1)) return Response.json({ error: "Pilihan tiket tidak valid." }, { status: 400 });
    const available = await db.select().from(tickets).where(and(inArray(tickets.id, ids), eq(tickets.destinationId, place.id), eq(tickets.active, 1)));
    if (available.length !== ids.length) return Response.json({ error: "Sebagian tiket sudah tidak tersedia." }, { status: 400 });
    const requestedPromotionCode = typeof body.promotionCode === "string" ? body.promotionCode.trim().slice(0, 64) : "";
    const campaign = featuredPromotionByCode(requestedPromotionCode);
    const activePromotion = campaign?.destinationSlug === place.slug ? campaign : undefined;
    const priced = lines.map((line) => {
      const ticket = available.find((row) => row.id === Number(line.ticketId))!;
      const quantity = Math.max(0, Math.min(10, Math.floor(Number(line.quantity))));
      const ticketPromoPrice = ticket.promoPrice && ticket.promoPrice < ticket.price ? ticket.promoPrice : ticket.price;
      const campaignPrice = activePromotion?.discountPercent ? Math.round(ticket.price * (100 - activePromotion.discountPercent) / 100) : ticket.price;
      return { ticket, quantity, price: Math.min(ticketPromoPrice, campaignPrice) };
    }).filter((line) => line.quantity > 0);
    if (!priced.length || priced.reduce((n, line) => n + line.quantity, 0) > 20) return Response.json({ error: "Jumlah tiket harus antara 1 dan 20." }, { status: 400 });
    const gross = priced.reduce((sum, line) => sum + line.price * line.quantity, 0);
    let discount = 0;
    if (requestedPromotionCode && !activePromotion) {
      const [promo] = await db.select({ amount: siteContent.body }).from(siteContent)
        .where(eq(siteContent.key, "checkout.promo." + requestedPromotionCode.toUpperCase())).limit(1);
      const amount = Number(promo?.amount);
      if (!Number.isSafeInteger(amount) || amount < 1)
        return Response.json({ error: "Kode promo tidak berlaku untuk pesanan ini." }, { status: 400 });
      if (amount >= gross)
        return Response.json({ error: "Total belanja harus lebih besar dari nilai potongan promo." }, { status: 400 });
      discount = amount;
    }
    const subtotal = gross - discount;
    const [merchant] = await db.select().from(merchants).where(eq(merchants.id, place.merchantId)).limit(1);
    if (!merchant || merchant.status !== "active") return Response.json({ error: "Pemesanan destinasi ini sedang ditutup." }, { status: 400 });
    const commissionAmount = Math.floor(subtotal * merchant.commissionRate / 100);
    const requestedReferral = typeof body.referralCode === "string" ? body.referralCode.trim().toUpperCase().slice(0, 24) : "";
    const validReferral = Boolean(requestedReferral && merchant.referralCode && requestedReferral === merchant.referralCode);
    const salesUserId = merchant.salesUserId || null;
    const salesCommissionAmount = 0; // Simulasi tidak menghasilkan komisi sebelum pembayaran nyata tersedia.
    const tokenHash = await digest(verificationToken);
    const [verification] = await db.select().from(bookingVerifications).where(and(eq(bookingVerifications.email, buyerEmail), eq(bookingVerifications.verificationTokenHash, tokenHash), isNull(bookingVerifications.consumedAt))).limit(1);
    if (!verification || !verification.verifiedAt || Date.parse(verification.expiresAt) <= Date.now()) return Response.json({ error: "Verifikasi email sudah kedaluwarsa. Verifikasi ulang untuk melanjutkan." }, { status: 403 });
    const [consumed] = await db.update(bookingVerifications).set({ consumedAt: new Date().toISOString() }).where(and(eq(bookingVerifications.id, verification.id), eq(bookingVerifications.verificationTokenHash, tokenHash), isNull(bookingVerifications.consumedAt))).returning({ id: bookingVerifications.id });
    if (!consumed) return Response.json({ error: "Verifikasi email sudah digunakan. Verifikasi ulang untuk pesanan ini." }, { status: 409 });
    let capacityReservation:string|null=null;
    try{capacityReservation=await reserveHubCapacity(place.id,visitDate,priced.map(l=>({ticketId:l.ticket.id,quantity:l.quantity})));}catch(e){return Response.json({error:e instanceof Error?e.message:"Kuota tidak tersedia."},{status:409});}
    const orderCode = `ET${Date.now().toString(36).toUpperCase()}${crypto.randomUUID().slice(0, 5).toUpperCase()}`;
    const [booking] = await db.insert(bookings).values({ orderCode, destinationId: place.id, merchantId: merchant.id, visitDate, buyerName, buyerEmail, buyerPhone, subtotal, commissionAmount, merchantNet: subtotal - commissionAmount, salesUserId, referralCode: validReferral ? requestedReferral : null, salesCommissionAmount, paymentMethod: "Simulation", status: "pending_simulation", paidAt: "" }).returning({ id: bookings.id });
    await attachHubCapacity(capacityReservation,booking.id);
    const affiliate = await attribution(request);
    if (affiliate) await affiliateDatabase().prepare('INSERT INTO affiliate_orders VALUES (?,?,?,?,?,?,?)').bind(booking.id,affiliate.id,affiliate.code,affiliate.commission_type,affiliate.commission_value,affiliate.agreement,affiliateNow()).run();
    let cumulativeGross = 0;
    let allocated = 0;
    for (const line of priced) {
      const lineGross = line.quantity * line.price;
      cumulativeGross += lineGross;
      const nextAllocated = Number(BigInt(discount) * BigInt(cumulativeGross) / BigInt(gross || 1));
      await db.insert(bookingItems).values({
        bookingId: booking.id, ticketId: line.ticket.id, ticketName: line.ticket.name,
        quantity: line.quantity, unitPrice: line.price, lineTotal: lineGross - (nextAllocated - allocated),
      });
      allocated = nextAllocated;
    }
    return Response.json({ ok: true, orderCode, total: subtotal, simulated: true, checkoutUrl: `/checkout/${encodeURIComponent(orderCode)}/` }, { status: 201 });
  } catch { return Response.json({ error: "Checkout belum berhasil disiapkan. Silakan coba lagi." }, { status: 503 }); }
}
