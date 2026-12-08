import { desc, eq, and, like, sql } from "drizzle-orm";
import { ensureArticlesTable } from "../../../../db/ensure-articles";
import { getDb } from "../../../../db";
import { articles, analyticsEvents } from "../../../../db/schema";
import { isAdminRequest } from "../../../../lib/admin-auth";
import { articleCover, articleKeywords, articlePlainText } from "../../../../lib/article-format";

const text = (value: unknown, max: number) => typeof value === "string" ? value.trim().slice(0, max) : "";
const slugify = (value: string) => value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 90);

function normalize(body: Record<string, unknown>) {
  const title = text(body.title, 140);
  const requestedSlug = slugify(text(body.slug, 100) || title);
  const ctaUrl = text(body.ctaUrl, 300);
  const safeCtaUrl = ctaUrl.startsWith("/") && !ctaUrl.startsWith("//") ? ctaUrl : "/explore/";
  return {
    slug: requestedSlug,
    title,
    excerpt: text(body.excerpt, 300),
    body: text(body.body, 180000),
    category: text(body.category, 70) || "Panduan Wisata",
    keywords: articleKeywords(title, text(body.body, 180000)),
    coverImage: articleCover(body.coverImage),
    metaDescription: text(body.metaDescription, 160) || text(body.excerpt, 160),
    ctaLabel: text(body.ctaLabel, 80) || "Jelajahi tiket di EasyTicket",
    ctaUrl: safeCtaUrl,
    published: body.published === true ? 1 : 0,
  };
}

function valid(p: ReturnType<typeof normalize>) { return Boolean(p.slug && p.title && p.excerpt && articlePlainText(p.body).trim()); }

export async function GET(request: Request) {
  if (!isAdminRequest(request)) return Response.json({ error: "Akses admin diperlukan." }, { status: 401 });
  try {
    await ensureArticlesTable();
    const rows = await getDb().select().from(articles).orderBy(desc(articles.updatedAt), desc(articles.id));
    let readership: {path:string;views:number;sessions:number}[] | null = null;
    try { readership = await getDb().select({path:analyticsEvents.pagePath,views:sql<number>`count(*)`,sessions:sql<number>`count(distinct ${analyticsEvents.sessionId})`}).from(analyticsEvents).where(and(eq(analyticsEvents.eventName,"page_view"),like(analyticsEvents.pagePath,"/blog/%"))).groupBy(analyticsEvents.pagePath); } catch { /* Analytics availability is independent of article editing. */ }
    return Response.json({ articles: rows, readership });
  } catch { return Response.json({ error: "Artikel belum dapat dimuat." }, { status: 503 }); }
}

export async function POST(request: Request) {
  if (!isAdminRequest(request)) return Response.json({ error: "Akses admin diperlukan." }, { status: 401 });
  try {
    await ensureArticlesTable();
    const input = await request.json() as Record<string, unknown>;
    if (typeof input.body === "string" && input.body.length > 180000) return Response.json({ error: "Isi artikel terlalu panjang. Batas penyimpanan 180.000 karakter termasuk format." }, { status: 400 });
    const payload = normalize(input);
    if (!valid(payload)) return Response.json({ error: "Lengkapi judul, ringkasan, dan isi artikel." }, { status: 400 });
    const now = new Date().toISOString();
    const [article] = await getDb().insert(articles).values({ ...payload, updatedAt: now, publishedAt: payload.published ? now : null }).returning();
    return Response.json({ article }, { status: 201 });
  } catch (error) {
    const message = String(error).includes("UNIQUE") ? "Slug artikel sudah digunakan. Ubah slug atau judul." : "Artikel belum berhasil disimpan.";
    return Response.json({ error: message }, { status: 503 });
  }
}

export async function PUT(request: Request) {
  if (!isAdminRequest(request)) return Response.json({ error: "Akses admin diperlukan." }, { status: 401 });
  try {
    await ensureArticlesTable();
    const id = Number(new URL(request.url).searchParams.get("id"));
    const input = await request.json() as Record<string, unknown>;
    if (typeof input.body === "string" && input.body.length > 180000) return Response.json({ error: "Isi artikel terlalu panjang. Batas penyimpanan 180.000 karakter termasuk format." }, { status: 400 });
    const payload = normalize(input);
    if (!Number.isInteger(id) || id < 1 || !valid(payload)) return Response.json({ error: "Periksa data artikel." }, { status: 400 });
    const db = getDb();
    const [existing] = await db.select({ publishedAt: articles.publishedAt }).from(articles).where(eq(articles.id, id)).limit(1);
    if (!existing) return Response.json({ error: "Artikel tidak ditemukan." }, { status: 404 });
    const now = new Date().toISOString();
    const [article] = await db.update(articles).set({ ...payload, updatedAt: now, publishedAt: payload.published ? (existing.publishedAt ?? now) : null }).where(eq(articles.id, id)).returning();
    return Response.json({ article });
  } catch (error) {
    const message = String(error).includes("UNIQUE") ? "Slug artikel sudah digunakan. Ubah slug atau judul." : "Perubahan artikel belum berhasil disimpan.";
    return Response.json({ error: message }, { status: 503 });
  }
}

export async function DELETE(request: Request) {
  if (!isAdminRequest(request)) return Response.json({ error: "Akses admin diperlukan." }, { status: 401 });
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id < 1) return Response.json({ error: "ID artikel tidak valid." }, { status: 400 });
  try {
    await ensureArticlesTable();
    await getDb().delete(articles).where(eq(articles.id, id));
    return Response.json({ ok: true });
  } catch { return Response.json({ error: "Artikel belum berhasil dihapus." }, { status: 503 }); }
}
