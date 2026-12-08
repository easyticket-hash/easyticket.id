import { and, eq, isNull } from "drizzle-orm";
import { env } from "cloudflare:workers";
import { getDb } from "../../../../db";
import { merchants, merchantSessions, merchantStaff } from "../../../../db/schema";
import { clearSessionCookie, digest, getMerchantActor, hashPassword, merchantOrigin, sessionCookie, verifyPassword } from "../../../../lib/merchant-auth";
const fail=(error:string,status=400)=>Response.json({error},{status,headers:{"Cache-Control":"no-store"}});
export async function GET(request:Request){
 const actor=await getMerchantActor(request);
 if(!actor)return fail("Silakan masuk ke portal merchant.",401);
 return Response.json({role:actor.role,merchant:{id:actor.id,businessName:actor.businessName},actorName:actor.actorName,mustChangePassword:actor.mustChangePassword},{headers:{"Cache-Control":"no-store"}});
}
export async function POST(request:Request){
 if(!merchantOrigin(request))return fail("Permintaan tidak valid.",403);
 try{
  const body=await request.json() as Record<string,unknown>;
  const email=typeof body.email==="string"?body.email.trim().toLowerCase():"",password=typeof body.password==="string"?body.password:"",role=body.role==="checkin"?"checkin":"admin";
  if(!email||email.length>180||!password||password.length>200)return fail("Masukkan email dan kata sandi.");
  const now=new Date(),keyHash=await digest(`${role}:${email}:${request.headers.get("cf-connecting-ip")||"unknown"}`);
  const claim=await env.DB!.prepare("INSERT INTO merchant_login_attempts (key_hash,created_at) SELECT ?,? WHERE (SELECT count(*) FROM merchant_login_attempts WHERE key_hash=? AND created_at>?)<10").bind(keyHash,now.toISOString(),keyHash,new Date(now.getTime()-15*60000).toISOString()).run();
  if(!claim.meta.changes)return fail("Terlalu banyak percobaan masuk. Coba kembali dalam 15 menit.",429);
  const db=getDb();
  let merchantId:number,staffId:number|null=null;
  if(role==="checkin"){
   const [row]=await db.select({staff:merchantStaff,merchant:merchants}).from(merchantStaff).innerJoin(merchants,eq(merchantStaff.merchantId,merchants.id)).where(eq(merchantStaff.email,email)).limit(1);
   if(!row||row.staff.status!=="active"||row.merchant.status!=="active"||!await verifyPassword(password,row.staff.passwordHash))return fail("Email atau kata sandi tidak cocok, atau akun tidak aktif.",401);
   merchantId=row.merchant.id;staffId=row.staff.id;
  }else{
   const [merchant]=await db.select().from(merchants).where(eq(merchants.email,email)).limit(1);
   if(!merchant||merchant.status!=="active"||!await verifyPassword(password,merchant.passwordHash))return fail("Email atau kata sandi tidak cocok, atau akun tidak aktif.",401);
   merchantId=merchant.id;
  }
  const token=crypto.randomUUID()+crypto.randomUUID();
  await db.insert(merchantSessions).values({merchantId,staffId,tokenHash:await digest(token),expiresAt:new Date(now.getTime()+7*86400000).toISOString()});
  return Response.json({ok:true,role,redirect:role==="checkin"?"/merchant/checkin/":"/merchant/dashboard/"},{headers:{"Set-Cookie":sessionCookie(token),"Cache-Control":"no-store"}});
 }catch{return fail("Layanan login belum tersedia.",503);}
}
export async function DELETE(request:Request){
 if(!merchantOrigin(request))return fail("Permintaan tidak valid.",403);
 const token=request.headers.get("cookie")?.split(";").map(c=>c.trim()).find(c=>c.startsWith("et_merchant_session="))?.slice("et_merchant_session=".length);
 if(token)await getDb().delete(merchantSessions).where(eq(merchantSessions.tokenHash,await digest(token)));
 return Response.json({ok:true},{headers:{"Set-Cookie":clearSessionCookie(),"Cache-Control":"no-store"}});
}
export async function PUT(request:Request){
 if(!merchantOrigin(request))return fail("Permintaan tidak valid.",403);
 const actor=await getMerchantActor(request);if(!actor)return fail("Silakan masuk kembali.",401);
 const body=await request.json() as Record<string,unknown>;
 const current=typeof body.currentPassword==="string"?body.currentPassword:"",next=typeof body.newPassword==="string"?body.newPassword:"";
 if(!current||next.length<8||next.length>200||current===next)return fail("Gunakan kata sandi baru yang berbeda, minimal 8 karakter.");
 const db=getDb();
 const [staff]=actor.staffId?await db.select().from(merchantStaff).where(and(eq(merchantStaff.id,actor.staffId),eq(merchantStaff.merchantId,actor.id))).limit(1):[];
 if(!await verifyPassword(current,staff?.passwordHash||actor.passwordHash))return fail("Kata sandi saat ini salah.");
 const passwordHash=await hashPassword(next),now=new Date().toISOString();
 const token=crypto.randomUUID()+crypto.randomUUID();
 await db.batch([
  actor.staffId?db.update(merchantStaff).set({passwordHash,mustChangePassword:0,updatedAt:now}).where(and(eq(merchantStaff.id,actor.staffId),eq(merchantStaff.merchantId,actor.id))):db.update(merchants).set({passwordHash,updatedAt:now}).where(eq(merchants.id,actor.id)),
  db.delete(merchantSessions).where(actor.staffId?eq(merchantSessions.staffId,actor.staffId):and(eq(merchantSessions.merchantId,actor.id),isNull(merchantSessions.staffId))),
  db.insert(merchantSessions).values({merchantId:actor.id,staffId:actor.staffId,tokenHash:await digest(token),expiresAt:new Date(Date.now()+7*86400000).toISOString()})
 ]);
 return Response.json({ok:true,message:"Kata sandi diperbarui. Sesi lama sudah diakhiri."},{headers:{"Set-Cookie":sessionCookie(token),"Cache-Control":"no-store"}});
}
