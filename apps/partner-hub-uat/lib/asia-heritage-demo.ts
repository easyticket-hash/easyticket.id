import { eq } from "drizzle-orm";
import { getDb } from "../db";
import { destinations, merchants, tickets } from "../db/schema";

const DEMO_MERCHANT_EMAIL = "demo-asia-heritage@easyticket.id";
const DESTINATION_SLUG = "asia-heritage";
const COVER_IMAGE = "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1600&q=85";

export async function ensureAsiaHeritageDemo() {
  const db = getDb();

  let [merchant] = await db.select().from(merchants).where(eq(merchants.email, DEMO_MERCHANT_EMAIL)).limit(1);
  if (!merchant) {
    try {
      [merchant] = await db.insert(merchants).values({
        businessName: "Asia Heritage",
        contactName: "Asia Heritage",
        email: DEMO_MERCHANT_EMAIL,
        passwordHash: "demo-login-disabled",
        status: "active",
        commissionRate: 10,
      }).returning();
    } catch {
      [merchant] = await db.select().from(merchants).where(eq(merchants.email, DEMO_MERCHANT_EMAIL)).limit(1);
    }
  }
  if (!merchant) return null;

  let [place] = await db.select().from(destinations).where(eq(destinations.slug, DESTINATION_SLUG)).limit(1);
  if (!place) {
    try {
      [place] = await db.insert(destinations).values({
        merchantId: merchant.id,
        slug: DESTINATION_SLUG,
        name: "Asia Heritage",
        city: "Pekanbaru",
        address: "Jl. Yos Sudarso KM 12.5, Muara Fajar, Rumbai Barat, Pekanbaru, Riau",
        category: "Wisata budaya",
        coverImage: COVER_IMAGE,
        description: "Jelajahi suasana budaya Asia dalam satu perjalanan seru di Pekanbaru.",
        aboutExperience: "Nikmati pengalaman wisata tematik dengan suasana Indonesia, China, Korea, dan Jepang. Jelajahi area bernuansa Little Kyoto, Jeju Village, Chinatown, dan Floating Market, abadikan momen bersama keluarga, lalu pesan tiket kunjungan dengan mudah melalui EasyTicket.",
        openingInfo: "Contoh halaman merchant. Periksa informasi operasional terbaru dari merchant sebelum berkunjung.",
        status: "published",
      }).returning();
    } catch {
      [place] = await db.select().from(destinations).where(eq(destinations.slug, DESTINATION_SLUG)).limit(1);
    }
  }
  if (!place) return null;

  let ticketRows = await db.select().from(tickets).where(eq(tickets.destinationId, place.id));
  if (!ticketRows.length) {
    try {
      await db.insert(tickets).values([
        { destinationId: place.id, name: "Tiket Dewasa", description: "Tiket masuk dewasa · harga contoh", price: 50000, active: 1 },
        { destinationId: place.id, name: "Tiket Anak-anak", description: "Tiket masuk anak-anak · harga contoh", price: 25000, active: 1 },
      ]);
    } catch {
      // A concurrent first visit may have created the ticket rows already.
    }
    ticketRows = await db.select().from(tickets).where(eq(tickets.destinationId, place.id));
  }
  return { place, tickets: ticketRows.filter((ticket) => ticket.active === 1) };
}
