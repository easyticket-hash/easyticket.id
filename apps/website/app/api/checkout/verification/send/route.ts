import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "../../../../../db";
import { bookingVerifications } from "../../../../../db/schema";
import { vpsOtp } from "../../../../../lib/vps-otp";
export async function POST(request: Request) {
 if (request.headers.get("origin") !== new URL(request.url).origin) return Response.json({error:"Permintaan tidak valid."},{status:403});
 try {
  const body = await request.json() as {email?: unknown};
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (email.length > 180 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return Response.json({error:"Email tidak valid."},{status:400});
  const otpStarted = performance.now();
  await vpsOtp("request",email,"checkout");
  const otpDuration = Math.round(performance.now() - otpStarted);
  const db=getDb(), createdAt=new Date().toISOString(), challengeId=crypto.randomUUID().replace(/-/g,"");
  await db.update(bookingVerifications).set({consumedAt:createdAt}).where(and(eq(bookingVerifications.email,email),isNull(bookingVerifications.consumedAt)));
  await db.insert(bookingVerifications).values({challengeId,email,codeHash:"vps",createdAt,expiresAt:new Date(Date.now()+300000).toISOString()});
  return Response.json({ok:true,challengeId,message:"Kode dikirim. Periksa Inbox atau Spam."},{headers:{"Cache-Control":"no-store","Server-Timing":`otp_upstream;dur=${otpDuration}`}});
 } catch { return Response.json({error:"Kode belum dapat dikirim. Tunggu 60 detik dan coba lagi."},{status:502}); }
}
