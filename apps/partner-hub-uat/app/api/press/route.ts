import { desc, eq } from "drizzle-orm";
import { getDb } from "../../../db";
import { pressReleases } from "../../../db/schema";
export async function GET() { const items = await getDb().select({ slug: pressReleases.slug, title: pressReleases.title, summary: pressReleases.summary, publishedAt: pressReleases.publishedAt }).from(pressReleases).where(eq(pressReleases.published, 1)).orderBy(desc(pressReleases.publishedAt)); return Response.json({ pressReleases: items }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=300" } }); }
