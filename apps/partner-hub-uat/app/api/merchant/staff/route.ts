import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "../../../../db";
import { destinations, merchantSessions, merchantStaff as staff, merchantStaffAudit as audit } from "../../../../db/schema";
import { MERCHANT_DESTINATION_SCOPE, getMerchantSession, hashPassword, merchantOrigin, parseDestinationIds } from "../../../../lib/merchant-auth";
const fail=(error:string,status=400)=>Response.json({error},{status});
const clean=(v:unknown,max:number)=>typeof v==="string"?v.trim().slice(0,max):"";
export async function GET(request:Request){
 const actor=await getMerchantSession(request);if(!actor)return fail("Akses Admin Merchant diperlukan.",403);
 const db=getDb();
 const [rows,places,history]=await Promise.all([
  db.select({id:staff.id,fullName:staff.fullName,email:staff.email,status:staff.status,destinationIds:staff.destinationIds,mustChangePassword:staff.mustChangePassword,createdAt:staff.createdAt}).from(staff).where(eq(staff.merchantId,actor.id)).orderBy(desc(staff.id)),
  db.select({id:destinations.id,name:destinations.name}).from(destinations).where(eq(destinations.merchantId,actor.id)),
  db.select({id:audit.id,staffId:audit.staffId,action:audit.action,createdAt:audit.createdAt}).from(audit).where(eq(audit.merchantId,actor.id)).orderBy(desc(audit.id)).limit(50),
 ]);
 return Response.json({staff:rows.map(r=>({...r,destinationScope:r.destinationIds===MERCHANT_DESTINATION_SCOPE?"merchant":"selected",destinationIds:r.destinationIds===MERCHANT_DESTINATION_SCOPE?places.map(p=>p.id):parseDestinationIds(r.destinationIds)})),destinations:places,history},{headers:{"Cache-Control":"no-store"}});
}
async function ownedDestinations(merchantId:number,raw:unknown){
 if(!Array.isArray(raw)||raw.length<1||raw.length>100)return null;
 const ids=[...new Set(raw.map(Number))];
 if(ids.some(n=>!Number.isSafeInteger(n)||n<1))return null;
 const rows=await getDb().select({id:destinations.id}).from(destinations).where(and(eq(destinations.merchantId,merchantId),inArray(destinations.id,ids)));
 return rows.length===ids.length?ids:null;
}
export async function POST(request:Request){
 if(!merchantOrigin(request))return fail("Permintaan tidak valid.",403);
 const actor=await getMerchantSession(request);if(!actor)return fail("Akses Admin Merchant diperlukan.",403);
 try{
  const body=await request.json() as Record<string,unknown>;
  const fullName=clean(body.fullName,100),email=clean(body.email,180).toLowerCase(),password=typeof body.password==="string"?body.password:"";
  const automatic=body.destinationIds===undefined;
  const ids=automatic?[]:await ownedDestinations(actor.id,body.destinationIds);
  if(!fullName||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||password.length<8||password.length>200||!ids)return fail("Lengkapi nama, email, dan kata sandi minimal 8 karakter. Jika mengirim pilihan destinasi, gunakan destinasi milik merchant Anda.");
  const db=getDb(),now=new Date().toISOString();
  const existing=await db.select({id:staff.id}).from(staff).where(eq(staff.email,email)).limit(1);
  if(existing.length)return fail("Email petugas sudah digunakan. Gunakan email petugas yang berbeda.",409);
  const count=await db.select({n:sql<number>`count(*)`}).from(staff).where(eq(staff.merchantId,actor.id));
  if(Number(count[0].n)>=100)return fail("Batas 100 akun petugas per merchant tercapai.");
  await db.batch([
   db.insert(staff).values({merchantId:actor.id,fullName,email,passwordHash:await hashPassword(password),destinationIds:automatic?MERCHANT_DESTINATION_SCOPE:JSON.stringify(ids),createdAt:now,updatedAt:now}),
   db.insert(audit).values({merchantId:actor.id,staffId:sql`last_insert_rowid()`,action:"Akun petugas dibuat oleh Admin Merchant",createdAt:now}),
  ]);
  return Response.json({ok:true,message:"Akun petugas dibuat. Bagikan email dan kata sandi awal secara pribadi; petugas wajib menggantinya saat masuk pertama."},{status:201});
 }catch{return fail("Akun belum dapat dibuat. Periksa apakah email petugas sudah digunakan.",409);}
}
export async function PATCH(request:Request){
 if(!merchantOrigin(request))return fail("Permintaan tidak valid.",403);
 const actor=await getMerchantSession(request);if(!actor)return fail("Akses Admin Merchant diperlukan.",403);
 try{
  const body=await request.json() as Record<string,unknown>,id=Number(body.id),db=getDb();
  const [row]=await db.select().from(staff).where(and(eq(staff.id,id),eq(staff.merchantId,actor.id))).limit(1);
  if(!row)return fail("Petugas tidak ditemukan.",404);
  const now=new Date().toISOString();
  let values:Partial<typeof staff.$inferInsert>={updatedAt:now},action="";
  if(body.action==="status"){
   if(body.status!=="active"&&body.status!=="inactive")return fail("Status tidak valid.");
   values={...values,status:body.status};action=body.status==="active"?"Petugas diaktifkan":"Petugas dinonaktifkan";
  }else if(body.action==="resetPassword"){
   const password=typeof body.password==="string"?body.password:"";
   if(password.length<8||password.length>200)return fail("Kata sandi awal minimal 8 karakter.");
   values={...values,passwordHash:await hashPassword(password),mustChangePassword:1};action="Kata sandi petugas direset";
  }else if(body.action==="destinations"){
   const ids=await ownedDestinations(actor.id,body.destinationIds);if(!ids)return fail("Pilih destinasi milik merchant Anda.");
   values={...values,destinationIds:JSON.stringify(ids)};action="Penugasan destinasi petugas diperbarui";
  }else return fail("Tindakan tidak valid.");
  await db.batch([
   db.update(staff).set(values).where(and(eq(staff.id,id),eq(staff.merchantId,actor.id))),
   db.delete(merchantSessions).where(and(eq(merchantSessions.staffId,id),eq(merchantSessions.merchantId,actor.id))),
   db.insert(audit).values({merchantId:actor.id,staffId:id,action,createdAt:now}),
  ]);
  return Response.json({ok:true,message:action+". Sesi lama petugas sudah diakhiri."});
 }catch{return fail("Perubahan petugas belum dapat disimpan.",503);}
}
