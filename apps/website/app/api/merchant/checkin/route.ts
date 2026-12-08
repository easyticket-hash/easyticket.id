import { and, eq, desc, inArray } from "drizzle-orm";
import { getDb } from "../../../../db";
import { bookings, destinations, eTickets } from "../../../../db/schema";
import { getMerchantActor } from "../../../../lib/merchant-auth";
import { destinationTimeZone, localDateInZone } from "../../../../lib/indonesia-date";

export async function POST(request: Request) {
  const merchant = await getMerchantActor(request);
  if (!merchant) return Response.json({ error: "Silakan masuk ke portal merchant." }, { status: 401 });
  if (merchant.mustChangePassword) return Response.json({ error: "Ganti kata sandi awal sebelum mulai check-in." }, { status: 403 });
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).origin !== new URL(request.url).origin) return Response.json({ error: "Permintaan check-in tidak valid." }, { status: 403 });

  const body = await request.json().catch(() => ({})) as Record<string, unknown>;
  const raw = typeof body.code === "string" ? body.code.trim() : "";
  const fromUrl = raw.match(/\/e-ticket\/([A-Z0-9-]{8,40})/i)?.[1];
  const code = (fromUrl || raw).toUpperCase().slice(0, 40);
  if (!/^[A-Z0-9-]{8,40}$/.test(code)) return Response.json({ error: "Masukkan kode e-ticket yang valid." }, { status: 400 });

  const db = getDb();
  const [row] = await db.select({ ticket: eTickets, booking: bookings, destination: destinations })
    .from(eTickets).innerJoin(bookings, eq(eTickets.bookingId, bookings.id))
    .innerJoin(destinations, eq(bookings.destinationId, destinations.id))
    .where(and(eq(eTickets.code, code), eq(bookings.merchantId, merchant.id))).limit(1);
  if (!row || (merchant.role === "checkin" && !merchant.allowedDestinationIds.includes(row.destination.id))) return Response.json({ error: "Kode tiket tidak ditemukan pada destinasi akun Anda." }, { status: 404 });
  if (!["paid", "simulation_completed"].includes(row.booking.status)) return Response.json({ error: "Tiket belum dibayar atau belum diterbitkan." }, { status: 409 });
  if (row.ticket.status === "checked_in") return Response.json({ error: "Tiket ini sudah pernah check-in." }, { status: 409 });
  if (row.ticket.status !== "valid") return Response.json({ error: "Tiket sudah hangus atau tidak dapat digunakan." }, { status: 410 });

  const today = localDateInZone(destinationTimeZone(row.destination.city));
  if (row.booking.visitDate < today) {
    await db.update(eTickets).set({ status: "expired" }).where(and(eq(eTickets.id, row.ticket.id), eq(eTickets.status, "valid")));
    return Response.json({ error: "Tanggal kunjungan sudah lewat. Tiket berstatus hangus dan tidak masuk pendapatan merchant." }, { status: 410 });
  }
  if (row.booking.visitDate > today) return Response.json({ error: "Tiket belum berlaku. Check-in hanya dapat dilakukan pada tanggal kunjungan." }, { status: 409 });

  const checkedInAt = new Date().toISOString();
  const [updated] = await db.update(eTickets).set({ status: "checked_in", checkedInAt, checkedInBy: merchant.actorName, checkedInStaffId: merchant.staffId })
    .where(and(eq(eTickets.id, row.ticket.id), eq(eTickets.status, "valid"))).returning({ id: eTickets.id });
  if (!updated) return Response.json({ error: "Tiket baru saja diproses petugas lain. Muat ulang daftar check-in." }, { status: 409 });

  return Response.json({
    ok: true,
    status: "checked_in",
    orderCode: row.booking.orderCode,
    buyerName: row.booking.buyerName,
    destinationName: row.destination.name,
    checkedInAt,
    simulated: row.booking.status !== "paid",
    message: row.booking.status === "paid"
      ? "Check-in valid. Tiket masuk rekap pendapatan merchant."
      : "Check-in demo tercatat. Tidak masuk saldo atau pencairan karena pembayaran masih simulasi.",
  });
}

export async function GET(request: Request) {
  const actor = await getMerchantActor(request);
  if (!actor) return Response.json({error:"Silakan masuk sebagai petugas."},{status:401});
  const identity={merchantName:actor.businessName,actorName:actor.actorName,role:actor.role,mustChangePassword:actor.mustChangePassword};
  if(actor.mustChangePassword)return Response.json({...identity,destinations:[],history:[],checkedInToday:0},{headers:{"Cache-Control":"no-store"}});
  const db=getDb();
  const places=await db.select({id:destinations.id,name:destinations.name,city:destinations.city}).from(destinations).where(actor.role==="checkin"?and(eq(destinations.merchantId,actor.id),inArray(destinations.id,actor.allowedDestinationIds.length?actor.allowedDestinationIds:[-1])):eq(destinations.merchantId,actor.id));
  const ids=places.map(p=>p.id);
  const rows=ids.length?await db.select({code:eTickets.code,buyerName:bookings.buyerName,orderCode:bookings.orderCode,ticketId:eTickets.ticketId,destinationId:destinations.id,destinationName:destinations.name,visitDate:bookings.visitDate,checkedInAt:eTickets.checkedInAt,checkedInBy:eTickets.checkedInBy,paymentStatus:bookings.status}).from(eTickets).innerJoin(bookings,eq(eTickets.bookingId,bookings.id)).innerJoin(destinations,eq(bookings.destinationId,destinations.id)).where(and(eq(bookings.merchantId,actor.id),inArray(destinations.id,ids),eq(eTickets.status,"checked_in"))).orderBy(desc(eTickets.checkedInAt)).limit(200):[];
  const history=rows.filter(r=>{const place=places.find(p=>p.id===r.destinationId);return place&&r.visitDate===localDateInZone(destinationTimeZone(place.city));}).map(({paymentStatus,ticketId,...r})=>({...r,simulated:paymentStatus!=="paid"}));
  return Response.json({...identity,destinations:places,history,checkedInToday:history.length},{headers:{"Cache-Control":"no-store"}});
}
