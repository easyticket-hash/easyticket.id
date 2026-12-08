import { desc, eq } from "drizzle-orm";
import { getDb } from "../../../db";
import { destinations, promos, tickets } from "../../../db/schema";
import { featuredPromotions } from "../../../lib/featured-promotions";

export async function GET() {
  try {
    const db = getDb();
    const [rows, ticketRows, destinationRows] = await Promise.all([db
      .select()
      .from(promos)
      .where(eq(promos.active, 1))
      .orderBy(desc(promos.createdAt), desc(promos.id)), db.select().from(tickets).where(eq(tickets.active, 1)), db.select().from(destinations).where(eq(destinations.status, "published"))]);
    const destinationById = new Map(destinationRows.map((destination) => [destination.id, destination]));
    const featured = featuredPromotions.map((promo) => {
      const destination = promo.destinationSlug ? destinationRows.find((row) => row.slug === promo.destinationSlug) : undefined;
      const lowestTicket = destination ? ticketRows.filter((ticket) => ticket.destinationId === destination.id).sort((a, b) => a.price - b.price)[0] : undefined;
      const price = lowestTicket && promo.discountPercent ? Math.round(lowestTicket.price * (100 - promo.discountPercent) / 100) : undefined;
      return { id: `featured-${promo.code}`, title: promo.title, location: destination?.name || promo.title, city: destination?.city || promo.city || "Indonesia", category: destination?.category || "Promo merchant", description: promo.description, imageUrl: promo.imageUrl, oldPrice: lowestTicket?.price, price, discountLabel: promo.offer, active: 1, destinationSlug: promo.destinationSlug || "", href: promo.href, promotionCode: promo.code, type: promo.type, offerLabel: promo.offerLabel };
    });
    const manuallyManaged = rows.map((promo) => {
      const match = destinationRows.find((destination) => destination.name.toLowerCase() === promo.location.toLowerCase() || destination.city.toLowerCase() === promo.city.toLowerCase());
      return { ...promo, destinationSlug: match?.slug || "" };
    });
    const ticketPromos = ticketRows.filter((ticket) => ticket.promoPrice !== null && ticket.promoPrice > 0 && ticket.promoPrice < ticket.price).flatMap((ticket) => {
      const destination = destinationById.get(ticket.destinationId);
      if (!destination) return [];
      return [{ id: `ticket-${ticket.id}`, title: `${destination.name} · ${ticket.name}`, location: destination.name, city: destination.city, category: destination.category, description: ticket.description || ticket.promoLabel || "Harga promo tiket wisata", imageUrl: destination.coverImage, oldPrice: ticket.price, price: ticket.promoPrice!, discountLabel: ticket.promoLabel || "Promo tiket", active: 1, destinationSlug: destination.slug }];
    });
    const promosByKey = new Map<string, (typeof manuallyManaged)[number] | (typeof ticketPromos)[number]>();
    for (const promo of [...manuallyManaged, ...ticketPromos]) {
      const key = `${promo.location.toLowerCase()}|${promo.title.toLowerCase()}`;
      if (!promosByKey.has(key)) promosByKey.set(key, promo);
    }
    return Response.json({ promos: [...featured, ...promosByKey.values()] }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ promos: [], error: "Promo belum dapat dimuat." }, { status: 503 });
  }
}
