import oldSiteListings from "../public/old-site-listings.json";

type OldSiteListing = { slug: string; sourceImage?: string };

const originalCovers = new Map(
  (oldSiteListings as OldSiteListing[])
    .filter((listing) => listing.sourceImage)
    .map((listing) => {
      const extension = new URL(listing.sourceImage!).pathname.split(".").pop()?.toLowerCase();
      if (!extension || !["jpg", "jpeg", "png", "webp"].includes(extension)) return [listing.slug, ""] as const;
      return [listing.slug, `/media/destination-originals/${listing.slug}.${extension}`] as const;
    }),
);

originalCovers.set("gajah-putih-bali-restaurant", "/media/destination-originals/gajah-putih-bali-restaurant-official.webp");

export const originalDestinationCover = (slug: string) => originalCovers.get(slug) || "";
