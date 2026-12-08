import { asc, eq, inArray, and, sql } from "drizzle-orm";
import { getDb } from "../../../db";
import { destinations, merchants, siteContent, tickets } from "../../../db/schema";
import { additionalPartnerDestinations } from "../../../lib/partner-catalog";
import legacyCatalog from "../../../public/legacy-destinations.json";
import oldSiteListings from "../../../public/old-site-listings.json";
import destinationEnrichment from "../../../public/destination-enrichment.json";
import { originalDestinationCover } from "../../../lib/destination-covers";

type LegacyDestination = {
  slug: string;
  matchSlug?: string;
  name: string;
  city?: string;
  category?: string;
  image?: string;
  description?: string;
  about?: string;
  startingPrice?: number;
};

type OldSiteListing = { slug: string; startingPrice: number; image: string };

const merchantPhotoOverrides: Record<string, string> = {
  "agrowisata-waterpark-palopo": "/media/destinations/agrowisata-waterpark-palopo.webp",
  "bali-taman-sari-water-sport": "/media/destinations/bali-taman-sari-water-sport.webp",
  "citraharmony-waterpark": "/media/destinations/citraharmony-waterpark.webp",
  "columbus-waterpark": "/media/destinations/columbus-waterpark.webp",
  "desa-coklat-bali": "/media/destinations/desa-coklat-bali.webp",
  "dieng-jeep-explorer": "/media/destinations/dieng-jeep-explorer.webp",
  "gswing-driving-range": "/media/destinations/gswing-driving-range.webp",
  "hamaka-bali-adventure": "/media/destinations/hamaka-bali-adventure.webp",
  "hasna-tirta-waterpark": "/media/destinations/hasna-tirta-waterpark.webp",
  "joglo-waterpark": "/media/destinations/joglo-waterpark.webp",
  "kampoeng-eropa": "/media/destinations/kampoeng-eropa.webp",
  "kampuang-sarosah": "/media/destinations/kampuang-sarosah.webp",
  "keramas-park": "/media/destinations/keramas-park.webp",
  "kiddoland-perintis": "/media/destinations/kiddoland-perintis.webp",
  "kiddoland-pallangga": "/media/destinations/kiddoland-pallangga.webp",
  "m7-tactical-pluit-village": "/media/destinations/m7-tactical-pluit-village.webp",
  "motion-studio-asia-pik": "/media/destinations/motion-studio-asia-pik.webp",
  "motion-studio-asia": "/media/destinations/motion-studio-asia.webp",
  "rafting-pangalengan-nohan-adventure": "/media/destinations/rafting-pangalengan-nohan-adventure.webp",
  "parimas-waterpark": "/media/destinations/parimas-waterpark.webp",
  "sejuta-wisata-pangalengan": "/media/destinations/sejuta-wisata-pangalengan.webp",
  "taman-rekreasi-selecta": "/media/destinations/taman-rekreasi-selecta.webp",
  "wild-experiences-bali": "/media/destinations/wild-experiences-bali.webp",
  "ebikes-bali": "/media/destinations/ebikes-bali.webp",
};

// Replace mismatched or logo-only legacy covers with destination-specific
// photos verified against each venue's public listing or venue page.
const verifiedCoverOverrides: Record<string, string> = {
  "bali-ice-skating-arena": "https://static.bali.live/uploads/58149/3178ff25-f2ae-4bad-9fa4-28057a1d5bc5.jpeg",
  "batam-ice-skating-arena": "https://assets.pikiran-rakyat.com/crop/0x0%3A0x0/750x500/photo/2022/05/05/1380121134.jpeg",
  "devdan-show": "https://s-light.tiket.photos/t/01E25EBZS3W0FY9GTG6C42E1SE/rsfit19201280gsm/events/2022/10/15/bfc3291b-42ad-4d5b-ab5b-beaf64c87b46-1665792873830-d0beba3c0e194aaead4bad87cd190614.jpg",
  "edupark-by-safari-lagoi-bintan": "https://apiv2.easyticket.id/storage/destination/eeb723e3-9a77-4958-ad8f-242d0f960099.jpg",
  "safari-lagoi-bintan": "https://amazingbintan.com/resources/uploads/2025/06/4fc2c09a428a1ff23df42a78d06b87f7.png",
  "gajah-putih-bali-restaurant": "https://static.tildacdn.com/tild3632-6663-4861-b963-653065666236/Screenshot_2025-08-0.png",
  "gardenice-rink-bandung": "https://apiv2.easyticket.id/storage/ticket_images/wyJj26qFkjkImqY9jFb7tcxR5LLEOWK39DQPd81p.jpeg",
  "jeep-wisata-merapi-adventure": "https://jeepwisatamerapi.com/images/paketwisata2/paket-fun-offroad-merapi-1-69.jpeg",
};

export async function GET() {
  const db = getDb();
  // Seed this curated partner catalog once so the public Explore list and each
  // destination page are backed by the same persistent database records.
  const managedRows = await db.select({ key: siteContent.key }).from(siteContent).where(sql`key LIKE 'partner.hub.publication.%'`);
  const managedSlugs = new Set(managedRows.map(row => row.key.replace("partner.hub.publication.","")));
  const existing = await db.select({ slug: destinations.slug }).from(destinations);
  const existingSlugs = new Set(existing.map((row) => row.slug));
  for (const partner of additionalPartnerDestinations) {
    if (managedSlugs.has(partner.slug)) continue;
    if (existingSlugs.has(partner.slug) && partner.slug !== "kolam-renang-summarecon-test") continue;
    const email = `setup-${partner.slug}@merchant.easyticket.test`;
    let [merchantRow] = await db.select({ id: merchants.id }).from(merchants).where(eq(merchants.email, email)).limit(1);
    if (!merchantRow) {
      try {
        [merchantRow] = await db.insert(merchants).values({ businessName: partner.name, contactName: "Lengkapi data merchant", email, passwordHash: "partner-setup-pending", status: partner.slug === "kolam-renang-summarecon-test" ? "active" : "pending", commissionRate: 10 }).returning({ id: merchants.id });
      } catch {
        [merchantRow] = await db.select({ id: merchants.id }).from(merchants).where(eq(merchants.email, email)).limit(1);
      }
    }
    if (!merchantRow) continue;
    if (partner.slug === "kolam-renang-summarecon-test") {
      await db.update(merchants).set({ status: "active" }).where(eq(merchants.id, merchantRow.id));
    }
    if (!existingSlugs.has(partner.slug)) {
      await db.insert(destinations).values({ merchantId: merchantRow.id, slug: partner.slug, name: partner.name, city: partner.city, address: partner.address, category: partner.category, coverImage: partner.image, description: partner.description, aboutExperience: partner.about, openingInfo: partner.slug === "kolam-renang-summarecon-test" ? "Harga tiket: Dewasa Rp 20.000 · Anak-anak Rp 10.000. Listing DEMO untuk testing checkout." : "Harga tiket akan ditampilkan setelah diatur oleh tim EasyTicket.", status: "published" }).onConflictDoNothing();
    }
    if (partner.slug === "kolam-renang-summarecon-test") {
      await db.update(destinations).set({ name: partner.name, city: partner.city, address: partner.address, category: partner.category, coverImage: partner.image, description: partner.description, aboutExperience: partner.about, openingInfo: "Harga tiket: Dewasa Rp 20.000 · Anak-anak Rp 10.000. Listing DEMO untuk testing checkout.", status: "published" }).where(eq(destinations.slug, partner.slug));
      const [place] = await db.select({ id: destinations.id }).from(destinations).where(eq(destinations.slug, partner.slug)).limit(1);
      if (place) {
        const demoTickets = [
          { name: "Dewasa", description: "Tiket masuk kolam renang · listing demo", price: 20000 },
          { name: "Anak-anak", description: "Tiket masuk kolam renang · listing demo", price: 10000 },
        ];
        const existingTickets = await db.select({ id: tickets.id, name: tickets.name }).from(tickets).where(eq(tickets.destinationId, place.id));
        for (const ticket of demoTickets) {
          const found = existingTickets.find((row) => row.name === ticket.name);
          if (found) {
            await db.update(tickets).set({ description: ticket.description, price: ticket.price, active: 1 }).where(and(eq(tickets.id, found.id), eq(tickets.destinationId, place.id)));
          } else {
            await db.insert(tickets).values({ destinationId: place.id, ...ticket, active: 1 });
          }
        }
        const refreshedTickets = await db.select({ id: tickets.id, name: tickets.name }).from(tickets).where(eq(tickets.destinationId, place.id));
        for (const ticket of demoTickets) {
          const duplicates = refreshedTickets.filter((row) => row.name === ticket.name).slice(1);
          if (duplicates.length) await db.delete(tickets).where(inArray(tickets.id, duplicates.map((row) => row.id)));
        }
      }
    }
  }
  // Give legacy-only merchant cards an EasyTicket detail page too, instead of
  // sending visitors to the old merchant booking websites.
  const curatedSlugs = new Set(additionalPartnerDestinations.map((partner) => partner.slug));
  for (const legacy of legacyCatalog as LegacyDestination[]) {
    const slug = legacy.matchSlug || legacy.slug;
    if (!slug || slug === "asia-heritage" || curatedSlugs.has(slug) || existingSlugs.has(slug)) continue;
    const email = `setup-${slug}@merchant.easyticket.test`;
    let [merchantRow] = await db.select({ id: merchants.id }).from(merchants).where(eq(merchants.email, email)).limit(1);
    if (!merchantRow) {
      try {
        [merchantRow] = await db.insert(merchants).values({ businessName: legacy.name, contactName: "Lengkapi data merchant", email, passwordHash: "partner-setup-pending", status: "pending", commissionRate: 10 }).returning({ id: merchants.id });
      } catch {
        [merchantRow] = await db.select({ id: merchants.id }).from(merchants).where(eq(merchants.email, email)).limit(1);
      }
    }
    if (!merchantRow) continue;
    await db.insert(destinations).values({ merchantId: merchantRow.id, slug, name: legacy.name, city: legacy.city || "Lokasi menyusul", address: "Detail alamat merchant akan dilengkapi.", category: legacy.category || "Wisata & aktivitas", coverImage: legacy.image || "/media/easyticket-tour-activity.webp", description: legacy.description || `Jelajahi ${legacy.name} bersama EasyTicket. Detail pengalaman dan tiket akan segera dilengkapi.`, aboutExperience: legacy.about || legacy.description || `Informasi lengkap ${legacy.name} akan segera dilengkapi oleh merchant.`, openingInfo: "Pilihan tiket dan harga akan segera dilengkapi.", status: "published" }).onConflictDoNothing();
  }
  const importedSlugs = new Set([
    "bali-taman-sari-water-sport", "dieng-jeep-explorer", "gswing-driving-range", "kampuang-sarosah",
    "keramas-park", "motion-studio-asia-pik", "rafting-pangalengan-nohan-adventure", "parimas-waterpark",
    "sejuta-wisata-pangalengan", "wild-experiences-bali", "ebikes-bali",
  ]);
  const importedPrices: Record<string, string> = {
    "bali-taman-sari-water-sport": "Rp 55.000",
    "dieng-jeep-explorer": "Rp 650.000",
    "gswing-driving-range": "Rp 133.200",
    "kampuang-sarosah": "Rp 15.000",
    "keramas-park": "Rp 15.000",
    "motion-studio-asia-pik": "Rp 149.000",
    "rafting-pangalengan-nohan-adventure": "Rp 135.000",
    "parimas-waterpark": "Rp 25.000",
    "sejuta-wisata-pangalengan": "Rp 140.000",
    "wild-experiences-bali": "Rp 175.000",
    "ebikes-bali": "Rp 690.000",
  };
  for (const partner of additionalPartnerDestinations) {
    if (!importedSlugs.has(partner.slug) || managedSlugs.has(partner.slug)) continue;
    await db.update(destinations).set({
      name: partner.name,
      city: partner.city,
      address: partner.address,
      category: partner.category,
      description: partner.description,
      aboutExperience: partner.about,
      openingInfo: `Harga tiket mulai ${importedPrices[partner.slug]} per tiket (referensi katalog lama).`,
      status: "published",
    }).where(eq(destinations.slug, partner.slug));
  }
  // Replace generic legacy placeholders with concise, destination-specific
  // visitor information. Keep curated partner descriptions intact.
  const enrichmentMigrationKey = "__migration__destination_info_enrichment_20261023";
  const [enrichmentMigration] = await db.select({ key: siteContent.key }).from(siteContent).where(eq(siteContent.key, enrichmentMigrationKey)).limit(1);
  if (!enrichmentMigration) {
    const curatedSlugs = new Set(additionalPartnerDestinations.map((partner) => partner.slug));
    const now = new Date().toISOString();
    for (const [slug, details] of Object.entries(destinationEnrichment)) {
      if (curatedSlugs.has(slug)) continue;
      const [place] = await db.select({ id: destinations.id, description: destinations.description, aboutExperience: destinations.aboutExperience }).from(destinations).where(eq(destinations.slug, slug)).limit(1);
      if (!place) continue;
      const genericDescription = /detail pengalaman|akan segera dilengkapi|informasi lengkap .* dilengkapi/i.test(`${place.description} ${place.aboutExperience}`);
      if (!genericDescription) continue;
      await db.update(destinations).set({ description: details.description, aboutExperience: details.about, updatedAt: now }).where(eq(destinations.id, place.id));
    }
    await db.insert(siteContent).values({ key: enrichmentMigrationKey, title: "", body: "" }).onConflictDoNothing();
  }
  // Apply the merchant photos supplied for this launch once. Saving a marker
  // keeps later edits from the Superadmin dashboard intact.
  const photoMigrationKey = "__migration__destination_photos_20261021";
  const [photoMigration] = await db.select({ key: siteContent.key }).from(siteContent).where(eq(siteContent.key, photoMigrationKey)).limit(1);
  if (!photoMigration) {
    const now = new Date().toISOString();
    for (const [slug, coverImage] of Object.entries(merchantPhotoOverrides)) {
      await db.update(destinations).set({ coverImage, updatedAt: now }).where(eq(destinations.slug, slug));
    }
    await db.insert(siteContent).values({ key: photoMigrationKey, title: "", body: "" }).onConflictDoNothing();
  }
  // Restore the larger source photos already curated for partner destinations.
  // The old-site screen grabs are low-resolution thumbnails, so prefer catalog assets.
  const partnerPhotoMigrationKey = "__migration__restore_partner_catalog_covers_20261023";
  const [partnerPhotoMigration] = await db.select({ key: siteContent.key }).from(siteContent).where(eq(siteContent.key, partnerPhotoMigrationKey)).limit(1);
  if (!partnerPhotoMigration) {
    const now = new Date().toISOString();
    for (const partner of additionalPartnerDestinations) {
      await db.update(destinations).set({ coverImage: partner.image, description: partner.description, aboutExperience: partner.about, updatedAt: now }).where(eq(destinations.slug, partner.slug));
    }
    await db.insert(siteContent).values({ key: partnerPhotoMigrationKey, title: "", body: "" }).onConflictDoNothing();
  }
  // Match every merchant card to its old-site photo and starting price. This
  // one-time migration keeps each listing and its EasyTicket checkout aligned.
  // Replace screenshot thumbnails with the original full-resolution cover files from the old catalog.
  const originalPhotoMigrationKey = "__migration__old_site_full_resolution_photos_20261023";
  const [originalPhotoMigration] = await db.select({ key: siteContent.key }).from(siteContent).where(eq(siteContent.key, originalPhotoMigrationKey)).limit(1);
  if (!originalPhotoMigration) {
    const now = new Date().toISOString();
    for (const listing of oldSiteListings as (OldSiteListing & { sourceImage?: string })[]) {
      if (!listing.sourceImage) continue;
      await db.update(destinations).set({ coverImage: listing.sourceImage, updatedAt: now }).where(eq(destinations.slug, listing.slug));
    }
    await db.insert(siteContent).values({ key: originalPhotoMigrationKey, title: "", body: "" }).onConflictDoNothing();
  }
  const listingMigrationKey = "__migration__old_site_listing_photos_prices_20261023";
  const [listingMigration] = await db.select({ key: siteContent.key }).from(siteContent).where(eq(siteContent.key, listingMigrationKey)).limit(1);
  if (!listingMigration) {
    const now = new Date().toISOString();
    for (const listing of oldSiteListings as OldSiteListing[]) {
      const [place] = await db.select({ id: destinations.id }).from(destinations).where(eq(destinations.slug, listing.slug)).limit(1);
      if (!place) continue;
      const priceLabel = `Rp ${new Intl.NumberFormat("id-ID").format(listing.startingPrice)}`;
      await db.update(destinations).set({ coverImage: listing.image, openingInfo: `Harga tiket mulai ${priceLabel} per tiket (mengikuti listing EasyTicket lama).`, updatedAt: now }).where(eq(destinations.id, place.id));
      const existingTickets = await db.select({ id: tickets.id, price: tickets.price, active: tickets.active }).from(tickets).where(eq(tickets.destinationId, place.id));
      const activeTickets = existingTickets.filter((ticket) => ticket.active === 1).sort((a, b) => a.price - b.price || a.id - b.id);
      if (!activeTickets.length) {
        await db.insert(tickets).values({ destinationId: place.id, name: "Tiket Masuk", description: "Tiket masuk wisata.", price: listing.startingPrice, active: 1 });
      } else {
        const firstTicket = activeTickets[0];
        for (const ticket of activeTickets) {
          await db.update(tickets).set({
            ...(ticket.id === firstTicket.id || ticket.price < listing.startingPrice ? { price: listing.startingPrice } : {}),
            promoPrice: null,
            promoLabel: "",
            updatedAt: now,
          }).where(eq(tickets.id, ticket.id));
        }
      }
    }
    await db.insert(siteContent).values({ key: listingMigrationKey, title: "", body: "" }).onConflictDoNothing();
  }
  // One-time correction for covers that were previously mismatched, generic,
  // or represented only by a merchant logo.
  const verifiedCoverMigrationKey = "__migration__verified_destination_covers_20261023";
  const [verifiedCoverMigration] = await db.select({ key: siteContent.key }).from(siteContent).where(eq(siteContent.key, verifiedCoverMigrationKey)).limit(1);
  if (!verifiedCoverMigration) {
    const now = new Date().toISOString();
    for (const [slug, coverImage] of Object.entries(verifiedCoverOverrides)) {
      await db.update(destinations).set({ coverImage, updatedAt: now }).where(eq(destinations.slug, slug));
    }
    await db.insert(siteContent).values({ key: verifiedCoverMigrationKey, title: "", body: "" }).onConflictDoNothing();
  }
  const places = await db.select({ id: destinations.id, slug: destinations.slug, name: destinations.name, city: destinations.city, address: destinations.address, category: destinations.category, coverImage: destinations.coverImage, description: destinations.description, aboutExperience: destinations.aboutExperience, openingInfo: destinations.openingInfo }).from(destinations).where(eq(destinations.status, "published")).orderBy(asc(destinations.name));
  const ids = places.map((p) => p.id);
  const ticketRows = ids.length ? await db.select({ id: tickets.id, destinationId: tickets.destinationId, name: tickets.name, description: tickets.description, price: tickets.price, promoPrice: tickets.promoPrice, promoLabel: tickets.promoLabel, active: tickets.active }).from(tickets).where(inArray(tickets.destinationId, ids)) : [];
  return Response.json({ destinations: places.map((p) => ({ ...p, coverImage: p.coverImage || originalDestinationCover(p.slug), tickets: ticketRows.filter((t) => t.destinationId === p.id && t.active === 1).map(({ destinationId: _destinationId, active: _active, ...ticket }) => ticket) })) }, { headers: { "Cache-Control": "no-store" } });
}
