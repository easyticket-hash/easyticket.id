import { OtpRejectedError, vpsOtp } from "../../../../lib/vps-otp";
import { and, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "../../../../db";
import { merchantEmailVerifications as challenges } from "../../../../db/schema";
import { digest } from "../../../../lib/merchant-auth";
import { sameOrigin } from "../../../../lib/merchant-registration";

const fail=(error:string,status=400)=>Response.json({error},{status,headers:{"Cache-Control":"no-store"}});
export async function POST(request:Request){
 if(!sameOrigin(request))return fail("Permintaan tidak valid.",403);
 try{
  const body=await request.json() as Record<string,unknown>;
  const email=typeof body.email==="string"?body.email.trim().toLowerCase():"";
  if(email.length>180||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return fail("Masukkan email bisnis yang valid.");
  const db=getDb(),now=new Date(),stamp=now.toISOString();
  if(body.action==="confirm"){
   const challengeId=typeof body.challengeId==="string"?body.challengeId:"",code=typeof body.code==="string"?body.code:"";
   if(!/^[a-f\d-]{36}$/.test(challengeId)||!/^\d{6}$/.test(code))return fail("Masukkan kode verifikasi 6 digit.");
   const [row]=await db.select().from(challenges).where(and(eq(challenges.challengeId,challengeId),eq(challenges.email,email))).limit(1);
   if(!row||row.verifiedAt||row.codeExpiresAt<=stamp||row.attempts>=5||!row.codeHash)return fail("Kode kedaluwarsa atau tidak berlaku. Minta kode baru.");
   const claimed=await db.update(challenges).set({attempts:sql`${challenges.attempts}+1`}).where(and(eq(challenges.challengeId,challengeId),isNull(challenges.verifiedAt),sql`${challenges.attempts}<5`,eq(challenges.codeHash,row.codeHash))).returning({id:challenges.challengeId});
   if(!claimed.length)return fail("Batas percobaan tercapai. Minta kode baru.");
   await vpsOtp("verify",email,"merchant_registration",code);
   const verificationToken=crypto.randomUUID()+crypto.randomUUID();
   const updated=await db.update(challenges).set({verifiedAt:stamp,tokenHash:await digest(verificationToken),tokenExpiresAt:new Date(now.getTime()+86400000).toISOString(),codeHash:""}).where(and(eq(challenges.challengeId,challengeId),isNull(challenges.verifiedAt),eq(challenges.codeHash,row.codeHash))).returning({id:challenges.challengeId});
   if(!updated.length)return fail("Kode sudah digunakan. Minta kode baru untuk melanjutkan.");
   return Response.json({ok:true,verified:true,challengeId,verificationToken,email},{headers:{"Cache-Control":"no-store"}});
  }
  if(body.action!=="send")return fail("Permintaan tidak valid.");
  await vpsOtp("request",email,"merchant_registration");
  const challengeId=crypto.randomUUID();
  await db.insert(challenges).values({challengeId,email,codeHash:"vps",codeExpiresAt:new Date(now.getTime()+300000).toISOString(),createdAt:stamp});
  return Response.json({ok:true,challengeId,message:"Kode dikirim. Periksa Inbox atau Spam."},{headers:{"Cache-Control":"no-store"}});
 }catch(error){if(error instanceof OtpRejectedError)return fail(error.message,error.status);return fail("Layanan verifikasi sedang tidak tersedia. Coba lagi nanti.",503);}
}
