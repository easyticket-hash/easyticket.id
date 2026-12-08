import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "../../../../../db";
import { bookingVerifications } from "../../../../../db/schema";
import { digest } from "../../../../../lib/merchant-auth";
import { OtpRejectedError, vpsOtp } from "../../../../../lib/vps-otp";
export async function POST(request: Request) {
 if(request.headers.get("origin")!==new URL(request.url).origin)return Response.json({error:"Permintaan tidak valid."},{status:403});
 try {
  const b=await request.json() as {email?:unknown;challengeId?:unknown;code?:unknown};
  const email=typeof b.email==="string"?b.email.trim().toLowerCase():"";
  if(typeof b.challengeId!=="string"||typeof b.code!=="string"||!/^\d{6}$/.test(b.code))return Response.json({error:"Masukkan kode 6 digit."},{status:400});
  const db=getDb();
  const [row]=await db.select().from(bookingVerifications).where(and(eq(bookingVerifications.challengeId,b.challengeId),eq(bookingVerifications.email,email))).limit(1);
  if(!row||row.verifiedAt||row.consumedAt||Date.parse(row.expiresAt)<=Date.now())return Response.json({error:"Minta kode baru."},{status:400});
  await vpsOtp("verify",email,"checkout",b.code);
  const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,"0")).join("");
  const updated=await db.update(bookingVerifications).set({verifiedAt:new Date().toISOString(),verificationTokenHash:await digest(token),expiresAt:new Date(Date.now()+900000).toISOString()}).where(and(eq(bookingVerifications.id,row.id),isNull(bookingVerifications.verifiedAt),isNull(bookingVerifications.consumedAt))).returning({id:bookingVerifications.id});
  if(!updated.length)return Response.json({error:"Kode sudah digunakan."},{status:409});
  return Response.json({ok:true,verificationToken:token,message:"Email terverifikasi."},{headers:{"Cache-Control":"no-store"}});
 }catch(error){if(error instanceof OtpRejectedError)return Response.json({error:error.message},{status:error.status});return Response.json({error:"Layanan verifikasi sedang tidak tersedia. Coba lagi nanti."},{status:503});}
}
