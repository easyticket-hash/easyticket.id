import { and, desc, gte } from "drizzle-orm";
import { getDb } from "../../../../db";
import { analyticsEvents } from "../../../../db/schema";
import { isAdminRequest } from "../../../../lib/admin-auth";

export async function GET(request: Request) {
  if (!isAdminRequest(request)) return Response.json({ error: "Akses Super Admin diperlukan." }, { status: 401 });
  const days = Math.max(1, Math.min(90, Number(new URL(request.url).searchParams.get("days")) || 30));
  const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 19).replace("T", " ");
  const events = await getDb().select({ sessionId: analyticsEvents.sessionId, eventName: analyticsEvents.eventName, destinationSlug: analyticsEvents.destinationSlug, createdAt: analyticsEvents.createdAt })
    .from(analyticsEvents).where(and(gte(analyticsEvents.createdAt, since))).orderBy(desc(analyticsEvents.createdAt)).limit(50000);
  const sessionSets: Record<string, Set<string>> = {};
  for (const name of ["page_view", "search_submitted", "destination_click", "destination_view", "checkout_started", "booking_simulated_success"]) sessionSets[name] = new Set();
  const topMap = new Map<string, Set<string>>();
  const dailyMap = new Map<string, Set<string>>();
  for (const event of events) {
    sessionSets[event.eventName]?.add(event.sessionId);
    if ((event.eventName === "destination_view" || event.eventName === "destination_click") && event.destinationSlug) {
      const sessions = topMap.get(event.destinationSlug) || new Set<string>();
      sessions.add(event.sessionId);
      topMap.set(event.destinationSlug, sessions);
    }
    if (event.eventName === "page_view") {
      const date = event.createdAt.slice(0, 10);
      const sessions = dailyMap.get(date) || new Set<string>();
      sessions.add(event.sessionId);
      dailyMap.set(date, sessions);
    }
  }
  const stages = [
    { key: "page_view", label: "Kunjungan", sessions: sessionSets.page_view.size },
    { key: "search_submitted", label: "Pencarian", sessions: sessionSets.search_submitted.size },
    { key: "destination_view", label: "Halaman destinasi dibuka", sessions: sessionSets.destination_view.size },
    { key: "checkout_started", label: "Checkout dimulai", sessions: sessionSets.checkout_started.size },
    { key: "booking_simulated_success", label: "Booking simulasi berhasil", sessions: sessionSets.booking_simulated_success.size },
  ];
  return Response.json({
    days,
    since,
    totalEvents: events.length,
    truncated: events.length === 50000,
    stages: stages.map((stage, index) => ({ ...stage, conversionFromPrevious: index ? (stages[index - 1].sessions ? Math.round(stage.sessions / stages[index - 1].sessions * 1000) / 10 : 0) : null })),
    topDestinations: [...topMap.entries()].map(([slug, sessions]) => ({ slug, sessions: sessions.size })).sort((a, b) => b.sessions - a.sessions).slice(0, 8),
    daily: [...dailyMap.entries()].map(([date, sessions]) => ({ date, sessions: sessions.size })).sort((a, b) => a.date.localeCompare(b.date)),
  }, { headers: { "Cache-Control": "no-store" } });
}
