import { desc, eq } from "drizzle-orm";
import html from "../../site-pages/blog.html?raw";
import { ensureArticlesTable } from "../../db/ensure-articles";
import { getDb } from "../../db";
import { articles } from "../../db/schema";
import { escapeHtml, safeImageUrl } from "../../lib/html";

export async function GET() {
  let cards = `<div class="blog-empty"><h2>Artikel wisata segera hadir</h2><p>Tim EasyTicket sedang menyiapkan panduan destinasi dan tips perjalanan untuk Anda.</p><a class="blog-button" href="/explore/">Jelajahi tiket wisata</a></div>`;
  try {
    await ensureArticlesTable();
    const rows = await getDb().select({ slug: articles.slug, title: articles.title, excerpt: articles.excerpt, category: articles.category, coverImage: articles.coverImage, publishedAt: articles.publishedAt })
      .from(articles).where(eq(articles.published, 1)).orderBy(desc(articles.publishedAt), desc(articles.id));
    if (rows.length) cards = rows.map((article) => {
      const image = safeImageUrl(article.coverImage);
      const style = image ? ` style="background-image:url('${escapeHtml(image)}')"` : "";
      const date = article.publishedAt ? new Date(article.publishedAt).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }) : "Panduan EasyTicket";
      return `<article class="blog-card"><a href="/blog/${encodeURIComponent(article.slug)}/" aria-label="Baca ${escapeHtml(article.title)}"><div class="blog-card-image"${style}></div><div class="blog-card-copy"><div class="blog-meta"><span class="blog-category">${escapeHtml(article.category)}</span><time>${escapeHtml(date)}</time></div><h2>${escapeHtml(article.title)}</h2><p>${escapeHtml(article.excerpt)}</p><span class="blog-read">Baca panduan <span aria-hidden="true">→</span></span></div></a></article>`;
    }).join("");
  } catch { /* Keep the editorial placeholder visible while the database is unavailable. */ }
  return new Response(html.replace("__ARTICLE_CARDS__", cards), { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
