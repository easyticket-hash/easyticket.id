import { desc, eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import { promos } from "../../../../db/schema";
import { isAdminRequest } from "../../../../lib/admin-auth";

const text = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

function normalize(body: Record<string, unknown>) {
  const imageUrl = text(body.imageUrl, 600);
  let safeImageUrl = "";
  if (imageUrl) {
    if (/^\/media\/[a-f0-9-]+\.(?:jpe?g|png|webp|avif)$/i.test(imageUrl)) safeImageUrl = imageUrl;
    else try {
      const parsed = new URL(imageUrl);
      if (parsed.protocol === "https:") safeImageUrl = parsed.toString();
    } catch { safeImageUrl = ""; }
  }

  return {
    title: text(body.title, 120),
    location: text(body.location, 120),
    city: text(body.city, 100),
    category: text(body.category, 80) || "Wisata",
    description: text(body.description, 400),
    imageUrl: safeImageUrl,
    oldPrice: Math.max(0, Math.floor(Number(body.oldPrice) || 0)),
    price: Math.max(0, Math.floor(Number(body.price) || 0)),
    discountLabel: text(body.discountLabel, 40) || "Promo",
    active: body.active === false ? 0 : 1,
  };
}

function valid(p: ReturnType<typeof normalize>) {
  return Boolean(p.title && p.location && p.city && p.price > 0 && p.oldPrice >= p.price);
}

export async function GET(request: Request) {
  if (!isAdminRequest(request)) return Response.json({ error: "Akses admin diperlukan." }, { status: 401 });
  try {
    const rows = await getDb().select().from(promos).orderBy(desc(promos.createdAt), desc(promos.id));
    return Response.json({ promos: rows });
  } catch {
    return Response.json({ error: "Data promo belum tersedia." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  if (!isAdminRequest(request)) return Response.json({ error: "Akses admin diperlukan." }, { status: 401 });
  try {
    const payload = normalize((await request.json()) as Record<string, unknown>);
    if (!valid(payload)) return Response.json({ error: "Lengkapi judul, lokasi, kota, dan harga promo." }, { status: 400 });
    const [promo] = await getDb().insert(promos).values(payload).returning();
    return Response.json({ promo }, { status: 201 });
  } catch {
    return Response.json({ error: "Promo belum berhasil disimpan." }, { status: 503 });
  }
}

export async function PUT(request: Request) {
  if (!isAdminRequest(request)) return Response.json({ error: "Akses admin diperlukan." }, { status: 401 });
  try {
    const id = Number(new URL(request.url).searchParams.get("id"));
    const payload = normalize((await request.json()) as Record<string, unknown>);
    if (!Number.isInteger(id) || id < 1 || !valid(payload)) return Response.json({ error: "Periksa data promo." }, { status: 400 });
    const [promo] = await getDb().update(promos).set({ ...payload, updatedAt: new Date().toISOString() }).where(eq(promos.id, id)).returning();
    if (!promo) return Response.json({ error: "Promo tidak ditemukan." }, { status: 404 });
    return Response.json({ promo });
  } catch {
    return Response.json({ error: "Perubahan promo belum berhasil disimpan." }, { status: 503 });
  }
}

export async function DELETE(request: Request) {
  if (!isAdminRequest(request)) return Response.json({ error: "Akses admin diperlukan." }, { status: 401 });
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id < 1) return Response.json({ error: "ID promo tidak valid." }, { status: 400 });
  try {
    await getDb().delete(promos).where(eq(promos.id, id));
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "Promo belum berhasil dihapus." }, { status: 503 });
  }
}
