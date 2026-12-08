import { and, eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import { destinations, priceChangeRequests, promoChangeRequests, tickets } from "../../../../db/schema";
import { merchantOrigin, getMerchantSession } from "../../../../lib/merchant-auth";

export async function POST(request: Request) {
  if(!merchantOrigin(request))return Response.json({error:"Permintaan tidak valid."},{status:403});
  const merchant = await getMerchantSession(request);
  if (!merchant) return Response.json({ error: "Silakan masuk kembali." }, { status: 401 });
  const body = await request.json() as Record<string, unknown>;
  const ticketId = Number(body.ticketId);
  const [row] = await getDb().select({ ticket: tickets, destination: destinations }).from(tickets).innerJoin(destinations, eq(tickets.destinationId, destinations.id)).where(and(eq(tickets.id, ticketId), eq(destinations.merchantId, merchant.id))).limit(1);
  if (!row) return Response.json({ error: "Tiket tidak ditemukan di destinasi akun Anda." }, { status: 404 });
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : "";
  if (body.type === "price") {
    const price = Math.floor(Number(body.value));
    if (!Number.isFinite(price) || price < 1 || price > 100000000) return Response.json({ error: "Harga tidak valid." }, { status: 400 });
    if (price >= row.ticket.price * 2) return Response.json({ error: "Kenaikan harga 100% atau lebih tidak tersedia." }, { status: 400 });
    await getDb().insert(priceChangeRequests).values({ merchantId: merchant.id, destinationId: row.destination.id, ticketId, currentPrice: row.ticket.price, requestedPrice: price, note });
  } else if (body.type === "promo") {
    const promoPrice = Math.floor(Number(body.value));
    if (!Number.isFinite(promoPrice) || promoPrice < 1 || promoPrice >= row.ticket.price) return Response.json({ error: "Harga promo harus lebih rendah dari harga reguler saat ini." }, { status: 400 });
    await getDb().insert(promoChangeRequests).values({ merchantId: merchant.id, destinationId: row.destination.id, ticketId, requestedPromoPrice: promoPrice, promoLabel: typeof body.label === "string" ? body.label.trim().slice(0, 50) || "Promo" : "Promo", note });
  } else return Response.json({ error: "Jenis permintaan tidak dikenal." }, { status: 400 });
  return Response.json({ ok: true, message: "Permintaan dikirim untuk persetujuan Super Admin." }, { status: 201 });
}

export async function PATCH(request:Request) {
  if(!merchantOrigin(request))return Response.json({error:"Permintaan tidak valid."},{status:403});
  const merchant=await getMerchantSession(request);
  if(!merchant)return Response.json({error:"Akses Admin Merchant diperlukan."},{status:401});
  const body=await request.json() as Record<string,unknown>;
  const table=body.type==="promo"?promoChangeRequests:body.type==="price"?priceChangeRequests:null;
  if(!table)return Response.json({error:"Jenis pengajuan tidak valid."},{status:400});
  const condition=and(eq(table.id,Number(body.id)),eq(table.merchantId,merchant.id),eq(table.status,"pending"));
  if(body.action==="cancel") {
    const changed=await getDb().update(table).set({status:"cancelled"}).where(condition).returning({id:table.id});
    return changed.length?Response.json({ok:true,message:"Pengajuan dibatalkan. Riwayat tetap tersimpan."}):Response.json({error:"Pengajuan tidak ditemukan atau sudah ditinjau Admin."},{status:409});
  }
  if(body.action!=="edit"||body.type!=="promo")return Response.json({error:"Tindakan tidak tersedia."},{status:400});
  const [row]=await getDb().select().from(promoChangeRequests).where(and(eq(promoChangeRequests.id,Number(body.id)),eq(promoChangeRequests.merchantId,merchant.id),eq(promoChangeRequests.status,"pending"))).limit(1);
  if(!row)return Response.json({error:"Pengajuan tidak ditemukan atau sudah ditinjau Admin."},{status:409});
  const [ticket]=await getDb().select({price:tickets.price}).from(tickets).innerJoin(destinations,eq(tickets.destinationId,destinations.id)).where(and(eq(tickets.id,row.ticketId),eq(destinations.merchantId,merchant.id))).limit(1);
  const price=Number(body.value);
  if(!ticket||!Number.isSafeInteger(price)||price<1||price>=ticket.price)return Response.json({error:"Harga promo harus lebih rendah dari harga reguler."},{status:400});
  const updated=await getDb().update(promoChangeRequests).set({requestedPromoPrice:price,promoLabel:typeof body.label==="string"?body.label.trim().slice(0,50)||"Promo":"Promo",note:typeof body.note==="string"?body.note.trim().slice(0,500):""}).where(and(eq(promoChangeRequests.id,row.id),eq(promoChangeRequests.merchantId,merchant.id),eq(promoChangeRequests.status,"pending"))).returning({id:promoChangeRequests.id});
  return updated.length?Response.json({ok:true,message:"Pengajuan promo diperbarui; menunggu persetujuan Admin."}):Response.json({error:"Pengajuan baru saja ditinjau Admin. Muat ulang data."},{status:409});
}
