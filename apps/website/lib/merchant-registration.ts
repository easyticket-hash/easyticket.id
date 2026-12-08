import { env } from "cloudflare:workers";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "../db";
import { merchantApplications, merchantRegistrationDetails as details } from "../db/schema";
import { digest } from "./merchant-auth";
import { merchantOtpEmail } from "./brand-email";

export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  return !!origin && origin === new URL(request.url).origin;
}
export async function sendMerchantCode(applicationId: number) {
  const settings = env as unknown as Record<string,string|undefined>;
  const key = settings.RESEND_API_KEY?.trim(), from = settings.MERCHANT_FROM_EMAIL?.trim() || settings.ETICKET_FROM_EMAIL?.trim();
  if (!key || !from) return { sent:false, message:"Pendaftaran tersimpan, tetapi layanan email verifikasi belum aktif. Hubungi tim EasyTicket; pendaftaran tetap menunggu verifikasi email." };
  const db=getDb();
  const [row]=await db.select({email:merchantApplications.email,verified:details.emailVerifiedAt}).from(details).innerJoin(merchantApplications,eq(details.applicationId,merchantApplications.id)).where(eq(details.applicationId,applicationId)).limit(1);
  if (!row || row.verified) return {sent:false,message:"Pendaftaran sudah terverifikasi atau tidak ditemukan."};
  const now=new Date(), code=String(crypto.getRandomValues(new Uint32Array(1))[0]%1_000_000).padStart(6,"0"), nonce=crypto.randomUUID();
  const hash=nonce+":"+await digest(nonce+":"+code);
  const claimed=await db.update(details).set({sentAt:now.toISOString(),sendCount:sql`${details.sendCount}+1`,codeHash:hash,codeExpiresAt:new Date(now.getTime()+10*60_000).toISOString(),attempts:0}).where(and(eq(details.applicationId,applicationId),sql`(${details.sentAt} IS NULL OR ${details.sentAt} < ${new Date(now.getTime()-60_000).toISOString()})`,sql`${details.sendCount}<5`)).returning({id:details.applicationId});
  if (!claimed.length)return {sent:false,message:"Tunggu 1 menit sebelum mengirim ulang. Maksimal 5 pengiriman per pendaftaran."};
  try {
    const email=merchantOtpEmail(code,applicationId);
    const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:`Bearer ${key}`,"Content-Type":"application/json","Idempotency-Key":`merchant-${applicationId}-${nonce}`},body:JSON.stringify({from,to:[row.email],...email})});
    if(!response.ok)throw Error();
    return {sent:true,message:"Kode dikirim ke email bisnis. Periksa Inbox atau Spam. Kode berlaku 10 menit."};
  }catch{
    await db.update(details).set({codeHash:null,codeExpiresAt:null}).where(and(eq(details.applicationId,applicationId),eq(details.codeHash,hash)));
    return {sent:false,message:"Pendaftaran tersimpan, tetapi kode belum berhasil dikirim. Coba kirim ulang setelah 1 menit atau hubungi tim EasyTicket."};
  }
}
