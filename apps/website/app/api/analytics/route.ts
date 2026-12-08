import { getDb } from "../../../db";
import { analyticsEvents } from "../../../db/schema";

const allowedEvents = new Set([
  "page_view",
  "search_submitted",
  "destination_click",
  "destination_view",
  "checkout_started",
  "booking_simulated_success",
]);

export async function POST(request: Request) {
  try {
    const origin = request.headers.get("origin");
    if (!origin || new URL(origin).origin !== new URL(request.url).origin) {
      return Response.json({ ok: false }, { status: 403 });
    }
    const contentLength = Number(request.headers.get("content-length") || 0);
    if (contentLength > 2048) return Response.json({ ok: false }, { status: 413 });
    const body = await request.json() as Record<string, unknown>;
    const sessionId = typeof body.sessionId === "string" ? body.sessionId : "";
    const eventName = typeof body.eventName === "string" ? body.eventName : "";
    if (!/^[0-9a-f-]{36}$/i.test(sessionId) || !allowedEvents.has(eventName)) {
      return Response.json({ ok: false }, { status: 400 });
    }
    const rawPath = typeof body.pagePath === "string" ? body.pagePath.slice(0, 240) : "/";
    const pagePath = rawPath.startsWith("/") && !rawPath.startsWith("//")
      ? rawPath.split(/[?#]/, 1)[0].replace(/[^\w\-./~%]/g, "").slice(0, 180) || "/"
      : "/";
    const rawSlug = typeof body.destinationSlug === "string" ? body.destinationSlug.slice(0, 100).toLowerCase() : "";
    const destinationSlug = /^[a-z0-9-]+$/.test(rawSlug) ? rawSlug : null;
    const queryLength = eventName === "search_submitted" && Number.isFinite(Number(body.queryLength))
      ? Math.max(0, Math.min(200, Math.floor(Number(body.queryLength))))
      : null;

    await getDb().insert(analyticsEvents).values({ sessionId, eventName, pagePath, destinationSlug, queryLength });
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
