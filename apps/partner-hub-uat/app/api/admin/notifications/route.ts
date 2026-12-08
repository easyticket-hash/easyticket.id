import { hubStorage } from "../../../../lib/partner-hub";
import { database } from "../../../../lib/affiliate";
import { isAdminRequest } from "../../../../lib/admin-auth";

const sources = [`
 SELECT 'listingRequests:'||a.id AS id, 'listingRequests' AS section, 'Pengajuan listing destinasi' AS title, json_extract(e.body,'$.name') AS detail, a.created_at AS createdAt FROM partner_hub_audit a JOIN partner_hub_entries e ON e.id=a.entry_id JOIN partner_hub_listings l ON l.entry_id=e.id WHERE a.action='submit' AND l.state='Pending Review'
`, `
  SELECT 'applications:'||a.id AS id, 'applications' AS section,
    'Pendaftaran merchant' AS title, a.business_name AS detail, a.created_at AS createdAt
  FROM merchant_applications a
  WHERE a.status IN ('Baru','Menunggu review Admin','Menunggu verifikasi email')
    AND NOT EXISTS (SELECT 1 FROM site_content s WHERE s.key='admin.archive.merchant_application.'||a.id AND s.body LIKE '%"archived":true%')
`, `
  SELECT 'promoRequests:'||r.id AS id, 'promoRequests' AS section, 'Pengajuan promo' AS title, COALESCE(d.name,'Tiket wisata') AS detail, r.created_at AS createdAt
  FROM promo_change_requests r LEFT JOIN destinations d ON d.id=r.destination_id WHERE r.status='pending'
`, `
  SELECT 'approvals:'||r.id AS id, 'approvals' AS section, 'Pengajuan perubahan harga' AS title, COALESCE(d.name,'Tiket wisata') AS detail, r.created_at AS createdAt
  FROM price_change_requests r LEFT JOIN destinations d ON d.id=r.destination_id WHERE r.status='pending'
`, `
  SELECT 'tickets:'||r.id AS id, 'tickets' AS section, 'Merchant memperbarui harga tiket' AS title,
    COALESCE(m.business_name,'Merchant')||' · '||COALESCE(t.name,'Tiket')||' · Rp'||r.current_price||' → Rp'||r.requested_price AS detail,
    r.created_at AS createdAt
  FROM price_change_requests r LEFT JOIN merchants m ON m.id=r.merchant_id
    LEFT JOIN ticket_types t ON t.id=r.ticket_id
  WHERE r.status='approved' AND r.note='Harga diperbarui langsung oleh merchant'
`, `
  SELECT 'affiliate:'||id AS id, 'affiliate' AS section, 'Pendaftaran affiliate' AS title, name AS detail, created_at AS createdAt
  FROM affiliate_applications WHERE status IN ('pending','awaiting_email')
`, `
  SELECT 'payouts:'||r.id AS id, 'payouts' AS section, 'Pengajuan pencairan merchant' AS title, COALESCE(m.business_name,'Merchant EasyTicket') AS detail, r.created_at AS createdAt
  FROM payout_requests r LEFT JOIN merchants m ON m.id=r.merchant_id WHERE r.status='pending'
`, `
  SELECT 'transactions:'||id AS id, 'transactions' AS section, 'Verifikasi pembayaran' AS title, order_code AS detail, created_at AS createdAt
  FROM bookings WHERE status='awaiting_payment_verification'
`, `
  SELECT 'affiliatePayout:'||p.id AS id, 'affiliate' AS section, 'Pengajuan pencairan affiliate' AS title, COALESCE(a.name,'Affiliate EasyTicket') AS detail, p.created_at AS createdAt
  FROM affiliate_payouts p LEFT JOIN affiliates a ON a.id=p.affiliate_id WHERE p.status='requested'
`];

type EventRow = { id: string; section: string; title: string; detail: string; createdAt: string | null };

async function loadEvents(db: ReturnType<typeof database>) {
  const results = await Promise.allSettled(sources.map(query => db.prepare(query).all<EventRow>()));
  const events = results.flatMap((result, index) => {
    if (result.status === "fulfilled") return result.value.results;
    console.error("Sumber notifikasi gagal", index, result.reason instanceof Error ? result.reason.message : String(result.reason));
    return [];
  });
  return { events, unavailable: results.filter(result => result.status === "rejected").length };
}

async function storage() {
  const db = await hubStorage();
  await db.prepare(`CREATE TABLE IF NOT EXISTS admin_notification_reads (
    account TEXT NOT NULL, event_id TEXT NOT NULL, PRIMARY KEY (account, event_id)
  )`).run();
  return db;
}

function account(request: Request) {
  return request.headers.get("oai-authenticated-user-email")?.trim().toLowerCase()
    || request.headers.get("oai-authenticated-user-id") || "";
}

export async function GET(request: Request) {
  if (!isAdminRequest(request)) return Response.json({ error: "Akses Super Admin diperlukan." }, { status: 401 });
  const db = await storage();
  const [{ events, unavailable }, reads] = await Promise.all([
    loadEvents(db),
    db.prepare("SELECT event_id FROM admin_notification_reads WHERE account=?").bind(account(request)).all<{event_id: string}>(),
  ]);
  const readIds = new Set(reads.results.map(row => row.event_id));
  const notifications = events.map(event => ({ ...event, read: Number(readIds.has(event.id)) }))
    .sort((a, b) => a.read - b.read || (b.createdAt ?? "").replace(" ", "T").localeCompare((a.createdAt ?? "").replace(" ", "T")) || b.id.localeCompare(a.id));
  return Response.json({ notifications, unavailable }, {
    status: unavailable === sources.length ? 503 : 200,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  if (!isAdminRequest(request)) return Response.json({ error: "Akses Super Admin diperlukan." }, { status: 401 });
  if (request.headers.get("origin") !== new URL(request.url).origin) return Response.json({ error: "Permintaan tidak valid." }, { status: 403 });
  const body = await request.json().catch(() => null) as { id?: unknown; all?: unknown } | null;
  const id = typeof body?.id === "string" ? body.id : "";
  if (body?.all !== true && !/^(listingRequests|applications|promoRequests|approvals|tickets|affiliate|affiliatePayout|payouts|transactions):[a-f0-9-]{1,36}$/i.test(id)) {
    return Response.json({ error: "Notifikasi tidak valid." }, { status: 400 });
  }
  const db = await storage();
  const { events, unavailable } = await loadEvents(db);
  if (unavailable === sources.length) return Response.json({ error: "Notifikasi belum dapat dimuat." }, { status: 503 });
  const selected = body?.all === true ? events : events.filter(event => event.id === id);
  const owner = account(request);
  const insert = "INSERT OR IGNORE INTO admin_notification_reads(account,event_id) VALUES (?,?)";
  for (let start = 0; start < selected.length; start += 50) {
    await db.batch(selected.slice(start, start + 50).map(event => db.prepare(insert).bind(owner, event.id)));
  }
  return Response.json({ ok: true });
}
