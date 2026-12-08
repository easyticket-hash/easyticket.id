import { env } from "cloudflare:workers";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "../../../../db";
import { bookings, destinations, eTickets, merchants, payoutRequests, priceChangeRequests, promoChangeRequests, tickets, siteContent } from "../../../../db/schema";
import { merchantOrigin, getMerchantSession } from "../../../../lib/merchant-auth";
import { mediaKey, parseDestinationMedia, readDestinationMedia, saveDestinationMedia } from "../../../../lib/destination-media";
import { destinationTimeZone, localDateInZone } from "../../../../lib/indonesia-date";
import { isSimulatedTicket, simulationRevenueByTicket } from "../../../../lib/simulation-ticket-revenue";

export async function GET(request: Request) {
  const merchant = await getMerchantSession(request);
  if (!merchant) return Response.json({ error: "Silakan masuk ke portal merchant." }, { status: 401 });
  const db = getDb();
  const places = await db.select().from(destinations).where(eq(destinations.merchantId, merchant.id)).orderBy(desc(destinations.updatedAt));
  const ids = places.map((p) => p.id);
  const [ticketRows, sales, payouts, priceRequests, promoRequests, ticketRowsWithBookings] = await Promise.all([
    ids.length ? db.select().from(tickets).where(inArray(tickets.destinationId, ids)) : Promise.resolve([]),
    db.select().from(bookings).where(eq(bookings.merchantId, merchant.id)).orderBy(desc(bookings.createdAt)),
    db.select().from(payoutRequests).where(eq(payoutRequests.merchantId, merchant.id)).orderBy(desc(payoutRequests.createdAt)),
    db.select().from(priceChangeRequests).where(eq(priceChangeRequests.merchantId, merchant.id)).orderBy(desc(priceChangeRequests.createdAt)),
    db.select().from(promoChangeRequests).where(eq(promoChangeRequests.merchantId, merchant.id)).orderBy(desc(promoChangeRequests.createdAt)),
    db.select({ ticket: eTickets, booking: bookings, destination: destinations, ticketType: tickets }).from(eTickets)
      .innerJoin(bookings, eq(eTickets.bookingId, bookings.id)).innerJoin(destinations, eq(bookings.destinationId, destinations.id))
      .leftJoin(tickets, eq(eTickets.ticketId, tickets.id)).where(eq(bookings.merchantId, merchant.id)).orderBy(desc(bookings.createdAt)),
  ]);
  await Promise.all(ticketRowsWithBookings.filter(({ ticket, booking, destination }) => ticket.status === "valid" && booking.visitDate < localDateInZone(destinationTimeZone(destination.city))).map(({ ticket }) =>
    db.update(eTickets).set({ status: "expired" }).where(and(eq(eTickets.id, ticket.id), eq(eTickets.status, "valid")))));
  const simulationAmounts = simulationRevenueByTicket(ticketRowsWithBookings);
  const ticketSales = ticketRowsWithBookings.map(({ ticket, booking, destination, ticketType }) => {
    const today = localDateInZone(destinationTimeZone(destination.city));
    const status = ticket.status === "checked_in" ? "checked_in" : ticket.status === "expired" || booking.visitDate < today ? "expired" : "valid";
    const simulated = isSimulatedTicket(booking);
    return {
      id: ticket.id, bookingId: booking.id, orderCode: booking.orderCode, buyerName: booking.buyerName, buyerEmail: booking.buyerEmail,
      visitDate: booking.visitDate, destinationName: destination.name, ticketName: ticketType?.name || "Tiket wisata", code: ticket.code,
      status, paymentStatus: booking.status, simulated, checkedInAt: ticket.checkedInAt, checkedInBy: ticket.checkedInBy,
      grossAmount: ticket.grossAmount, merchantNetAmount: ticket.merchantNetAmount,
      simulationRevenue: status === "checked_in" ? simulationAmounts.get(ticket.id) ?? 0 : 0,
      payableAmount: !simulated && status === "checked_in" ? ticket.merchantNetAmount : 0,
    };
  });
  const earned = ticketSales.filter((ticket) => !ticket.simulated && ticket.paymentStatus === "paid" && ticket.status === "checked_in").reduce((sum, ticket) => sum + ticket.merchantNetAmount, 0);
  const bssNoShow = ticketSales.filter((ticket) => !ticket.simulated && ticket.paymentStatus === "paid" && ticket.status === "expired").reduce((sum, ticket) => sum + ticket.grossAmount, 0);
  const simulationRevenue = ticketSales.reduce((sum, ticket) => sum + ticket.simulationRevenue, 0);
  const simulationCheckIns = ticketSales.filter((ticket) => ticket.simulated && ticket.status === "checked_in").length;
  const visitMap = new Map<string, { visitDate: string; destinationName: string; totalTickets: number; checkedIn: number; noShow: number; awaitingVisit: number; merchantRevenue: number; simulationCheckIns: number; simulationRevenue: number; bssNoShowRevenue: number }>();
  for (const ticket of ticketSales) {
    const key = `${ticket.visitDate}|${ticket.destinationName}`;
    const row = visitMap.get(key) || { visitDate: ticket.visitDate, destinationName: ticket.destinationName, totalTickets: 0, checkedIn: 0, noShow: 0, awaitingVisit: 0, merchantRevenue: 0, simulationCheckIns: 0, simulationRevenue: 0, bssNoShowRevenue: 0 };
    row.totalTickets += 1;
    if (ticket.status === "checked_in") {
      row.checkedIn += 1;
      if (ticket.simulated) {
        row.simulationCheckIns += 1;
        row.simulationRevenue += ticket.simulationRevenue;
      } else {
        row.merchantRevenue += ticket.merchantNetAmount;
      }
    } else if (ticket.status === "expired") {
      row.noShow += 1;
      if (!ticket.simulated) row.bssNoShowRevenue += ticket.grossAmount;
    }
    else row.awaitingVisit += 1;
    visitMap.set(key, row);
  }
  const dailyVisitSummary = [...visitMap.values()].sort((a, b) => b.visitDate.localeCompare(a.visitDate));
  const mediaRows=ids.length?await db.select().from(siteContent).where(inArray(siteContent.key,ids.map(mediaKey))):[];
  const destinationMedia=Object.fromEntries(places.map(p=>[p.id,parseDestinationMedia(p,mediaRows.find(row=>row.key===mediaKey(p.id))?.body)]));
  const reserved = payouts.filter((p) => p.status === "pending" || p.status === "approved" || p.status === "paid").reduce((sum, p) => sum + p.amount, 0);
  return Response.json({ merchant: { businessName: merchant.businessName, contactName: merchant.contactName, email: merchant.email, whatsapp: merchant.whatsapp, commissionRate: merchant.commissionRate }, destinations: places, destinationMedia, tickets: ticketRows, bookings: sales, ticketSales, dailyVisitSummary, payouts, priceRequests, promoRequests, revenue: { merchantEarned: earned, bssNoShow, simulationCheckIns, simulationRevenue }, balance: Math.max(0, earned - reserved) }, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: Request) {
  if (!merchantOrigin(request)) return Response.json({error:"Permintaan tidak valid."},{status:403});
  const merchant = await getMerchantSession(request);
  if (!merchant) return Response.json({ error: "Silakan masuk kembali." }, { status: 401 });
  const body = await request.json() as Record<string, unknown>;
  if(body.action==="profile") {
    const contactName=typeof body.contactName==="string"?body.contactName.trim().slice(0,120):"";
    const whatsapp=typeof body.whatsapp==="string"?body.whatsapp.trim().slice(0,40):"";
    if(!contactName || !/^[+()0-9 .-]{6,40}$/.test(whatsapp))return Response.json({error:"Lengkapi nama kontak dan nomor telepon."},{status:400});
    await getDb().update(merchants).set({contactName,whatsapp,updatedAt:new Date().toISOString()}).where(eq(merchants.id,merchant.id));
    return Response.json({ok:true,message:"Profil kontak diperbarui."});
  }
  const id = Number(body.id);
  const clean = (value: unknown, max = 3000) => typeof value === "string" ? value.trim().slice(0, max) : "";
  const coverImage = clean(body.coverImage, 800);
  if (coverImage && ((!coverImage.startsWith("https://") && !/^\/media\/[a-f0-9-]+\.(?:jpe?g|png|webp|avif)$/i.test(coverImage)) || coverImage.length > 800)) return Response.json({ error: "Gunakan URL gambar HTTPS." }, { status: 400 });
  const [row] = await getDb().select().from(destinations).where(and(eq(destinations.id, id), eq(destinations.merchantId, merchant.id))).limit(1);
  if (!row) return Response.json({ error: "Destinasi tidak ditemukan di akun Anda." }, { status: 404 });
  if(body.action==="schedule") {
    const openingInfo=clean(body.openingInfo,300);
    if(!openingInfo)return Response.json({error:"Isi jadwal operasional."},{status:400});
    await getDb().update(destinations).set({openingInfo,updatedAt:new Date().toISOString()}).where(and(eq(destinations.id,id),eq(destinations.merchantId,merchant.id)));
    return Response.json({ok:true,message:"Jadwal operasional diperbarui."});
  }
  if(!clean(body.name,120)||!clean(body.city,100))return Response.json({error:"Lengkapi nama wisata dan kota."},{status:400});
  if(body.acronym!==undefined){
    const {media,raw}=await readDestinationMedia(row);
    if(String(body.mediaRevision||'')!==media.revision)return Response.json({error:"Data wisata baru saja berubah. Muat ulang dan coba lagi."},{status:409});
    media.acronym=clean(body.acronym,30);
    try{await saveDestinationMedia(row,media,raw)}catch{return Response.json({error:"Data wisata berubah. Muat ulang dan coba lagi."},{status:409})}
  }
  await getDb().update(destinations).set({ name: clean(body.name, 120), city: clean(body.city, 100), address: clean(body.address, 240), category: clean(body.category, 80) || "Wisata", coverImage, description: clean(body.description, 700), aboutExperience: clean(body.aboutExperience, 5000), openingInfo: clean(body.openingInfo, 300), updatedAt: new Date().toISOString() }).where(and(eq(destinations.id, id), eq(destinations.merchantId, merchant.id)));
  return Response.json({ ok: true });
}

// Catalog edits are scoped by the merchant session, never a client-supplied merchant ID.
export async function POST(request: Request) {
  if(!merchantOrigin(request))return Response.json({error:"Permintaan tidak valid."},{status:403});
  const merchant=await getMerchantSession(request);
  if(!merchant)return Response.json({error:"Akses Admin Merchant diperlukan."},{status:401});
  const body=await request.json() as Record<string,unknown>,db=getDb();
  const id=Number(body.id),action=body.action;
  const clean=(v:unknown,max:number)=>typeof v==="string"?v.trim().slice(0,max):"";
  if(action==="createTicket") {
    const destinationId=Number(body.destinationId),name=clean(body.name,120),price=Number(body.price);
    const [place]=await db.select({id:destinations.id}).from(destinations).where(and(eq(destinations.id,destinationId),eq(destinations.merchantId,merchant.id))).limit(1);
    if(!place)return Response.json({error:"Destinasi tidak ditemukan di akun Anda."},{status:404});
    if(!name||!Number.isSafeInteger(price)||price<1||price>100000000)return Response.json({error:"Nama dan harga tiket tidak valid."},{status:400});
    await db.insert(tickets).values({destinationId,name,description:clean(body.description,1000),price,active:1});
    return Response.json({ok:true,message:"Tiket baru berhasil disimpan dan diaktifkan."},{status:201});
  }
  if(action==="editTicket"||action==="archiveTicket") {
    const [row]=await db.select({ticket:tickets}).from(tickets).innerJoin(destinations,eq(tickets.destinationId,destinations.id)).where(and(eq(tickets.id,id),eq(destinations.merchantId,merchant.id))).limit(1);
    if(!row)return Response.json({error:"Tiket tidak ditemukan di akun Anda."},{status:404});
    if(action==="archiveTicket") {
      await db.update(tickets).set({active:0,updatedAt:new Date().toISOString()}).where(eq(tickets.id,row.ticket.id));
      return Response.json({ok:true,message:"Tiket dinonaktifkan. Riwayat transaksi tetap tersimpan."});
    }
    const name=clean(body.name,120);
    const percentage=Number(body.priceIncreasePercent??0);
    const basisPoints=Math.round(percentage*100);
    if(!name||!Number.isFinite(percentage)||percentage<0||percentage>99.99||
       Math.abs(percentage*100-basisPoints)>1e-8||typeof body.price!=="undefined")
      return Response.json({error:"Isi nama tiket dan kenaikan antara 0% hingga 99,99%."},{status:400});

    const price=Math.floor((row.ticket.price*(10000+basisPoints)+5000)/10000);
    if(price>100000000)return Response.json({error:"Harga baru melebihi batas Rp100.000.000."},{status:400});
    const content={name,description:clean(body.description,1000),updatedAt:new Date().toISOString()};
    if(price===row.ticket.price) {
      await db.update(tickets).set(content).where(eq(tickets.id,row.ticket.id));
      return Response.json({ok:true,message:"Konten tiket diperbarui."});
    }
    const binding=env.DB!;
    const [updated]=await binding.batch([
      binding.prepare("UPDATE ticket_types SET name=?,description=?,price=?,updated_at=? WHERE id=? AND price=?")
        .bind(name,content.description,price,content.updatedAt,row.ticket.id,row.ticket.price),
      binding.prepare(`INSERT INTO price_change_requests
        (merchant_id,destination_id,ticket_id,current_price,requested_price,status,note,created_at,reviewed_at)
        SELECT ?,?,?,?,?,'approved','Harga diperbarui langsung oleh merchant',?,?
        WHERE changes() = 1`)
        .bind(merchant.id,row.ticket.destinationId,row.ticket.id,row.ticket.price,price,content.updatedAt,content.updatedAt),
    ]);
    if(!updated.meta.changes)return Response.json({error:"Harga tiket baru saja berubah. Muat ulang dan coba lagi."},{status:409});
    return Response.json({ok:true,message:"Harga dan konten tiket diperbarui."});
  }
  return Response.json({error:"Tindakan tidak tersedia."},{status:400});
}
