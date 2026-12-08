import { asc } from "drizzle-orm";
import { getDb } from "../../../db";
import { siteContent } from "../../../db/schema";
export async function GET() { const content = await getDb().select().from(siteContent).orderBy(asc(siteContent.key)); return Response.json({ content: content.filter(row => !row.key.startsWith("admin.") && !row.key.startsWith("__")) }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=300" } }); }
