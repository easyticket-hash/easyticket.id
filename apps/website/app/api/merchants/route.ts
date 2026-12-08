import { sendPartnerApplicationEmail } from "../../../lib/partner-application-email";
import { env } from "cloudflare:workers";
import { and, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "../../../db";
import { merchantApplications, merchantRegistrationDetails as details, merchantEmailVerifications as challenges } from "../../../db/schema";
import { digest } from "../../../lib/merchant-auth";
import { sameOrigin } from "../../../lib/merchant-registration";
import regions from "../../../public/merchant-regions.json";
const clean=(value:unknown,max:number)=>typeof value==="string"?value.trim().slice(0,max):"";
const failure=(error:string,status=400)=>Response.json({error},{status});
export async function POST(request:Request){
 if(!sameOrigin(request))return failure("Permintaan tidak valid.",403);
 if(Number(request.headers.get("content-length"))>16*1024*1024)return failure("Total dokumen terlalu besar.",413);
 const keys:string[]=[];let saved=false;
 try{
  const form=await request.formData();
  if(clean(form.get("website"),120))return failure("Pendaftaran tidak valid.");
  const businessName=clean(form.get("businessName"),120),contactName=clean(form.get("contactName"),100),email=clean(form.get("email"),180).toLowerCase(),whatsapp=clean(form.get("whatsapp"),32),province=clean(form.get("province"),100),city=clean(form.get("city"),100),businessType=clean(form.get("businessType"),100),description=clean(form.get("description"),1200),referral=clean(form.get("referral"),120),marketingBd="",submissionKey=clean(form.get("submissionKey"),80),accessToken=clean(form.get("accessToken"),200);
  if(!businessName||!contactName||!email||!whatsapp||!businessType||form.get("consent")!=="true")return failure("Lengkapi kolom wajib dan persetujuan kontak.");
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return failure("Format email belum sesuai.");
  if(!/^[+\d\s().-]{8,32}$/.test(whatsapp))return failure("Masukkan nomor WhatsApp PIC yang valid.");
  if(!regions.some(r=>r.name===province&&r.cities.includes(city)))return failure("Pilih provinsi dan kota/kabupaten yang sesuai.");
  if(!/^[a-f\d-]{36}$/.test(submissionKey)||accessToken.length<32)return failure("Muat ulang formulir sebelum mengirim pendaftaran.");
  const db=getDb(),accessHash=await digest(accessToken);
  const existing=await db.select().from(details).where(eq(details.submissionKey,submissionKey)).limit(1);
  if(existing[0]){
   if(existing[0].accessHash!==accessHash)return failure("Pendaftaran tidak valid.",403);
   return Response.json({ok:true,id:existing[0].applicationId,emailVerified:!!existing[0].emailVerifiedAt});
  }
  const challengeId=clean(form.get("emailChallengeId"),80),verificationToken=clean(form.get("emailVerificationToken"),200),now=new Date().toISOString();
  const tokenHash=await digest(verificationToken);
  const [verification]=await db.select().from(challenges).where(and(eq(challenges.challengeId,challengeId),eq(challenges.email,email),eq(challenges.tokenHash,tokenHash),isNull(challenges.consumedAt))).limit(1);
  if(!verification?.verifiedAt||!verification.tokenExpiresAt||verification.tokenExpiresAt<=now)return failure("Verifikasi email bisnis terlebih dahulu. Jika email diubah, lakukan verifikasi ulang.");
  const recent=await db.select({count:sql<number>`count(*)`}).from(merchantApplications).where(and(eq(merchantApplications.email,email),sql`datetime(${merchantApplications.createdAt}) > datetime('now','-1 day')`));
  if(Number(recent[0]?.count)>=3)return failure("Batas pendaftaran untuk email ini tercapai. Hubungi tim EasyTicket.",429);
  const uploads=form.getAll("documents").filter((value):value is File=>value instanceof File&&!!value.name);
  if(uploads.length>3)return failure("Maksimal 3 dokumen.");
  if(uploads.length&&!env.BUCKET)return failure("Penyimpanan dokumen belum tersedia. Coba lagi nanti.",503);
  const validated: {file:File;bytes:ArrayBuffer;extension:string}[]=[];
  for(const file of uploads){
   if(file.size===0||file.size>5*1024*1024)return failure("Maksimal 5 MB per dokumen dan file tidak boleh kosong.");
   const bytes=await file.arrayBuffer(),head=new Uint8Array(bytes);
   const extension=file.type==="application/pdf"&&new TextDecoder().decode(head.slice(0,5))==="%PDF-"?"pdf":file.type==="image/jpeg"&&head[0]===255&&head[1]===216&&head[2]===255?"jpg":file.type==="image/png"&&[137,80,78,71,13,10,26,10].every((b,i)=>head[i]===b)?"png":"";
   if(!extension)return failure("Dokumen harus berupa file PDF, JPG, atau PNG yang valid.");
   validated.push({file,bytes,extension});
  }
  const documents=validated.map(({file,extension})=>({key:`merchant-verification/${crypto.randomUUID()}.${extension}`,name:file.name.slice(0,180),size:file.size,type:file.type}));
  keys.push(...documents.map(document=>document.key));
  const stored=await Promise.allSettled(validated.map(({file,bytes},i)=>
   env.BUCKET!.put(documents[i].key,bytes,{httpMetadata:{contentType:file.type,cacheControl:"private, no-store"}})));
  if(stored.some(result=>result.status==="rejected"))throw Error("Upload dokumen belum selesai.");
  let id:number;
  try{
   const results=await db.batch([
    db.insert(merchantApplications).values({businessName,contactName,email,whatsapp,city,businessType,description,status:"Menunggu review Admin"}).returning({id:merchantApplications.id}),
    db.insert(details).values({applicationId:sql`last_insert_rowid()`,submissionKey,accessHash,province,referral,marketingBd,documents:JSON.stringify(documents),emailVerifiedAt:verification.verifiedAt,verifiedChallengeId:challengeId}),
    db.update(challenges).set({consumedAt:now}).where(and(eq(challenges.challengeId,challengeId),isNull(challenges.consumedAt)))
   ]);
   id=results[0][0].id;saved=true;
  }catch(error){
   const [duplicate]=await db.select().from(details).where(and(eq(details.submissionKey,submissionKey),eq(details.accessHash,accessHash))).limit(1);
   if(!duplicate)throw error;
   await Promise.all(keys.map(key=>env.BUCKET!.delete(key)));keys.length=0;
   return Response.json({ok:true,id:duplicate.applicationId,emailVerified:true});
  }
  await sendPartnerApplicationEmail({id:String(id),kind:"merchant",email,state:"submitted",origin:new URL(request.url).origin});
  return Response.json({ok:true,id,emailVerified:true},{status:201,headers:{"Cache-Control":"no-store"}});
 }catch{
  if(!saved&&env.BUCKET)await Promise.allSettled(keys.map(key=>env.BUCKET!.delete(key)));
  return failure("Pendaftaran belum berhasil. Data form tetap tersedia; coba lagi nanti.",503);
 }
}
