import { asc, eq } from "drizzle-orm";
import { ensureArticlesTable } from "../../db/ensure-articles";
import { getDb } from "../../db";
import { articles, destinations, pressReleases } from "../../db/schema";

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  const urls: Array<{ loc: string; lastmod?: string }> = [{ loc: `${origin}/` }, { loc: `${origin}/explore/` }, { loc: `${origin}/promo/` }, { loc: `${origin}/blog/` }];
  try {
    await ensureArticlesTable();
    const rows = await getDb().select({ slug: articles.slug, updatedAt: articles.updatedAt }).from(articles).where(eq(articles.published, 1)).orderBy(asc(articles.slug));
    for (const article of rows) urls.push({ loc: `${origin}/blog/${encodeURIComponent(article.slug)}/`, lastmod: article.updatedAt });
    const places = await getDb().select({ slug: destinations.slug, updatedAt: destinations.updatedAt }).from(destinations).where(eq(destinations.status, "published")).orderBy(asc(destinations.slug));
    for (const place of places) urls.push({ loc: `${origin}/destination/${encodeURIComponent(place.slug)}/`, lastmod: place.updatedAt });
    const releases = await getDb().select({ slug: pressReleases.slug, updatedAt: pressReleases.updatedAt }).from(pressReleases).where(eq(pressReleases.published, 1)).orderBy(asc(pressReleases.slug));
    if (releases.length) urls.push({ loc: `${origin}/press/` });
    for (const release of releases) urls.push({ loc: `${origin}/press/${encodeURIComponent(release.slug)}/`, lastmod: release.updatedAt });
  } catch { /* Core sitemap URLs remain available if D1 is temporarily unavailable. */ }
  const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((url) => `<url><loc>${url.loc}</loc>${url.lastmod ? `<lastmod>${url.lastmod}</lastmod>` : ""}</url>`).join("")}</urlset>`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=300" } });
}
