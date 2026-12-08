import html from "../../site-pages/promo.html?raw";
import { featuredPromotions } from "../../lib/featured-promotions";

const photoByCode: Record<string, string> = {
  "asia-heritage-50": "/media/destination-originals/asia-heritage.jpeg",
  "museum-pasifika-20": "/media/old-listings/museum-pasifika.webp",
  "merchant-registration-2026": "/media/easyticket-digital-ticket-scan.webp",
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, character => {
    const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
    return entities[character];
  });
}

const cards = [
  ...featuredPromotions.map(promo => ({
    code: promo.code,
    title: promo.type === "merchant-registration" ? "Daftar Merchant" : promo.title,
    label: promo.type === "merchant-registration" ? "Daftar" : promo.offerLabel,
    offer: promo.type === "merchant-registration" ? "Gratis" : promo.offer,
    description: promo.description,
    location: promo.city || "",
    photo: photoByCode[promo.code] || promo.imageUrl,
    href: promo.href,
    action: promo.type === "merchant-registration" ? "Daftar Merchant" : "Lihat promo",
  })),
  {
    code: "explore",
    title: "Jelajahi Destinasi",
    label: "",
    offer: "",
    description: "Temukan taman hiburan, wisata alam, dan aktivitas seru untuk liburanmu.",
    location: "",
    photo: "/media/destinations/citraharmony-waterpark.webp",
    href: "/explore/",
    action: "Lihat pilihan tiket",
  },
];

const cardMarkup = cards.map((card, index) => {
  const e = escapeHtml;
  const id = `promo-detail-${index + 1}`;
  return `<article class="promo-pass">
    <span class="promo-clip" aria-hidden="true"></span>
    <div class="promo-pass-turn">
      <div class="promo-pass-face promo-pass-front">
        <img src="${e(card.photo)}" alt="" loading="lazy">
        <div class="promo-pass-summary">
          <h3>${e(card.title)}</h3>
          ${card.offer ? `<span class="promo-pass-label">${e(card.label)}</span><strong class="promo-pass-offer">${e(card.offer)}</strong>` : '<span class="promo-pass-label">Cari ide liburanmu</span>'}
        </div>
      </div>
      <div class="promo-pass-face promo-pass-back" id="${id}">
        <h3>${e(card.title)}</h3>
        ${card.location ? `<p class="promo-pass-location">${e(card.location)}</p>` : ""}
        ${card.offer ? `<span class="promo-pass-label">${e(card.label)}</span><strong class="promo-pass-offer">${e(card.offer)}</strong>` : ""}
        <p>${e(card.description)}</p>
        <p data-promo-price="${e(card.code)}" hidden></p>
        <a class="promo-yellow" href="${e(card.href)}">${e(card.action)} →</a>
      </div>
    </div>
    <button class="promo-pass-toggle" type="button" aria-controls="${id}" aria-expanded="false" aria-label="Balik kartu ${e(card.title)}">↻</button>
  </article>`;
}).join("");

export function GET() {
  return new Response(html.replace("<!-- PROMO_CARDS -->", () => cardMarkup), {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
