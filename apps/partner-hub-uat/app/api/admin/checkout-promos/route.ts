import { eq, like } from "drizzle-orm";
import { getDb } from "../../../../db";
import { siteContent } from "../../../../db/schema";
import { isAdminRequest } from "../../../../lib/admin-auth";

const prefix = "checkout.promo.";
const denied = () => Response.json({ error: "Akses Super Admin diperlukan." }, { status: 401 });

export async function GET(request: Request) {
  if (!isAdminRequest(request)) return denied();
  const rows = await getDb().select().from(siteContent).where(like(siteContent.key, prefix + "%"));
  return Response.json(rows.map(row => ({
    code: row.key.slice(prefix.length), amount: Number(row.body), updatedAt: row.updatedAt,
  })), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (!isAdminRequest(request)) return denied();
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return Response.json({ error: "Permintaan tidak valid." }, { status: 403 });
  const body = await request.json().catch(() => null);
  const code = typeof body?.code === "string" ? body.code.trim().toUpperCase() : "";
  if (!/^[A-Z0-9-]{3,30}$/.test(code))
    return Response.json({ error: "Gunakan 3–30 huruf, angka, atau tanda hubung." }, { status: 400 });

  const key = prefix + code;
  const db = getDb();
  if (body.remove === true) {
    await db.delete(siteContent).where(eq(siteContent.key, key));
  } else {
    const amount = Number(body.amount);
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > 100000000)
      return Response.json({ error: "Masukkan nominal diskon yang valid." }, { status: 400 });
    const values = { key, title: code, body: String(amount), updatedAt: new Date().toISOString() };
    await db.insert(siteContent).values(values).onConflictDoUpdate({ target: siteContent.key, set: values });
  }
  return Response.json({ ok: true });
}
