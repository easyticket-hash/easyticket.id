export type FeaturedPromotion = {
  code: string;
  type: "destination" | "merchant-registration";
  title: string;
  eyebrow: string;
  description: string;
  offerLabel: string;
  offer: string;
  imageUrl: string;
  href: string;
  destinationSlug?: string;
  discountPercent?: number;
  city?: string;
};

export const featuredPromotions: FeaturedPromotion[] = [
  {
    code: "asia-heritage-50",
    type: "destination",
    title: "Asia Heritage",
    eyebrow: "PROMO TIKET WISATA",
    description: "Jelajahi pengalaman budaya bersama keluarga.",
    offerLabel: "DISKON HINGGA",
    offer: "50%",
    imageUrl: "/media/promo-asia-heritage-banner.webp",
    href: "/destination/asia-heritage/?promo=asia-heritage-50",
    destinationSlug: "asia-heritage",
    discountPercent: 50,
    city: "Pekanbaru",
  },
  {
    code: "museum-pasifika-20",
    type: "destination",
    title: "Museum Pasifika",
    eyebrow: "PROMO BALI",
    description: "Rencanakan kunjunganmu ke museum seni di Nusa Dua.",
    offerLabel: "DISKON",
    offer: "20%",
    imageUrl: "/media/promo-bali-banner.webp",
    href: "/destination/museum-pasifika/?promo=museum-pasifika-20",
    destinationSlug: "museum-pasifika",
    discountPercent: 20,
    city: "Nusa Dua, Bali",
  },
  {
    code: "merchant-registration-2026",
    type: "merchant-registration",
    title: "Daftar sebagai merchant",
    eyebrow: "KHUSUS MERCHANT",
    description: "Periode 1 Okt–31 Des 2026.",
    offerLabel: "BIAYA DAFTAR",
    offer: "GRATIS",
    imageUrl: "/media/promo-merchant-signup-banner.webp",
    href: "/merchant/register/",
  },
];

export function featuredPromotionByCode(code: string) {
  return featuredPromotions.find((promotion) => promotion.code === code && promotion.type === "destination");
}

