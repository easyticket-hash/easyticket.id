(() => {
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const safeImage = (value) => {
    if (typeof value !== "string" || !value.trim()) return "";
    try { const url = new URL(value, location.origin); return url.protocol === "https:" || url.origin === location.origin ? url.href : ""; }
    catch { return ""; }
  };
  const money = (value) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(value) || 0);
  let english = false;
  try { english = localStorage.getItem('easyticket-language') === 'en'; } catch {}
  const copy = (id, en) => english ? en : id;
  const catalog = document.getElementById("promoCatalog");
  if (!catalog) return;
  const card = (promo) => {
    const image = safeImage(promo.imageUrl);
    const link = typeof promo.href === "string" && promo.href.startsWith("/") ? promo.href : (promo.destinationSlug ? `/destination/${encodeURIComponent(promo.destinationSlug)}/` : "/explore/");
    const isSignup = promo.type === "merchant-registration";
    const priceRow = isSignup
      ? `<div class="promo-price-row"><div class="promo-price">${copy("GRATIS", "FREE")}</div><span class="promo-discount">${escapeHtml(promo.offerLabel || copy("Biaya daftar", "Registration fee"))}</span></div>`
      : `<div class="promo-price-row"><div>${Number.isFinite(Number(promo.oldPrice)) && Number.isFinite(Number(promo.price)) ? `<div class="promo-old">${copy("Mulai", "From")} ${money(promo.oldPrice)}</div><div class="promo-price">${copy("Mulai", "From")} ${money(promo.price)}</div>` : `<div class="promo-price">${escapeHtml(promo.discountLabel || "Promo aktif")}</div>`}</div><span class="promo-discount">${escapeHtml(promo.discountLabel || copy("Lihat promo", "View offer"))}</span></div>`;
    return `<article class="promo-tile"><a class="promo-tile-link" href="${escapeHtml(link)}"><div class="promo-tile-image"${image ? ` style="background-image:url('${escapeHtml(image)}')"` : ""}><span class="promo-tile-badge">${escapeHtml(promo.discountLabel || promo.offer || "Promo")}</span></div><div class="promo-tile-body"><div class="promo-location">⌖ ${escapeHtml(promo.city || "Indonesia")} · ${escapeHtml(promo.location || "Destinasi wisata")}</div><h3>${escapeHtml(promo.title)}</h3><p class="promo-description">${escapeHtml(promo.description || promo.category || "Penawaran tiket wisata")}</p>${priceRow}</div></a></article>`;
  };
  async function loadPromos() {
    try {
      const response = await fetch("/api/promos", { cache: "no-store" });
      if (!response.ok) throw new Error("Promo tidak dapat dimuat.");
      const data = await response.json();
      const promos = Array.isArray(data.promos) ? data.promos : [];
      if (!catalog) return;
      const additional = promos.filter(promo => !String(promo.id).startsWith("featured-"));
      catalog.innerHTML = additional.map(card).join("");
      const section = document.getElementById("promo-extra");
      if (section) section.hidden = !additional.length;
      for (const price of document.querySelectorAll("[data-promo-price]")) {
        const promo = promos.find(item => item.promotionCode === price.dataset.promoPrice);
        if (Number(promo?.price) > 0) {
          price.textContent = `${copy("Mulai", "From")} ${money(promo.price)}`;
          price.hidden = false;
        }
      }
    } catch { /* Featured cards remain available if the catalog is unavailable. */ }
  }
  void loadPromos();
})();
