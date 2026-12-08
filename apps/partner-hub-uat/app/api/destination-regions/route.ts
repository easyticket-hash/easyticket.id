import { eq } from "drizzle-orm";
import { getDb } from "../../../db";
import { siteContent } from "../../../db/schema";

type Region = { id: string; name: string; cities: string[] };
function normalize(value: unknown): Region[] {
  if (!Array.isArray(value)) return [];
  return (value as unknown[]).slice(0, 30).flatMap((raw, index) => {
    if (!raw || typeof raw !== "object") return [];
    const item = raw as Record<string, unknown>;
    const name = typeof item?.name === "string" ? item.name.trim().slice(0, 70) : "";
    const id = typeof item?.id === "string" ? item.id.trim().slice(0, 80) : `region-${index + 1}`;
    if (!name) return [];
    const cities = Array.isArray(item?.cities) ? item.cities.filter((city): city is string => typeof city === "string").map((city) => city.trim().slice(0, 120)).filter(Boolean).slice(0, 100) : [];
    return [{ id, name, cities }];
  });
}

export async function GET() {
  try {
    const [row] = await getDb().select({ body: siteContent.body }).from(siteContent).where(eq(siteContent.key, "home.destination_regions")).limit(1);
    if (!row?.body) return Response.json({ regions: null }, { headers: { "Cache-Control": "no-store" } });
    const parsed = JSON.parse(row.body);
    return Response.json({ regions: normalize(parsed?.regions) }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ regions: null }, { headers: { "Cache-Control": "no-store" } });
  }
}
