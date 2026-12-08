import { desc, eq } from "drizzle-orm";
import { ensureArticlesTable } from "../../../db/ensure-articles";
import { getDb } from "../../../db";
import { articles } from "../../../db/schema";

export async function GET() {
  try {
    await ensureArticlesTable();
    const rows = await getDb().select({ slug: articles.slug, title: articles.title, excerpt: articles.excerpt, category: articles.category, coverImage: articles.coverImage, publishedAt: articles.publishedAt, updatedAt: articles.updatedAt })
      .from(articles).where(eq(articles.published, 1)).orderBy(desc(articles.publishedAt), desc(articles.id));
    return Response.json({ articles: rows }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=300" } });
  } catch { return Response.json({ articles: [] }, { status: 503 }); }
}
