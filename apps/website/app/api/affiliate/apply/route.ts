import { sendPartnerApplicationEmail } from "../../../../lib/partner-application-email";
import { OtpRejectedError, vpsOtp } from "../../../../lib/vps-otp";
import { database,now,sameOrigin } from '../../../../lib/affiliate';
import { digest } from '../../../../lib/merchant-auth';
const fail=(message:string,status=400)=>Response.json({error:message},{status,headers:{'Cache-Control':'no-store'}});
const clean=(v:unknown,n:number)=>typeof v==='string'?v.trim().slice(0,n):'';
export async function GET(){return Response.json({emailAvailable:true},{headers:{'Cache-Control':'no-store'}});}
export async function POST(r:Request){if(!sameOrigin(r))return fail('Permintaan tidak valid.',403);try{const b=await r.json() as any,db=database(),stamp=now();
 await db.prepare("CREATE TABLE IF NOT EXISTS affiliate_email_proofs (token_hash TEXT PRIMARY KEY, email TEXT NOT NULL, expires_at TEXT NOT NULL, application_id TEXT)").run();
 if(b.action==='verify_inline'){
  const email=clean(b.email,180).toLowerCase(),code=clean(b.code,6);
  if(!/^\S+@\S+\.\S+$/.test(email)||!/^\d{6}$/.test(code))return fail("Masukkan email dan 6 digit kode OTP.");
  await vpsOtp("verify",email,"affiliate_registration",code);
  const proof=crypto.randomUUID()+crypto.randomUUID();
  await db.prepare("INSERT INTO affiliate_email_proofs(token_hash,email,expires_at) VALUES(?,?,?)")
   .bind(await digest(proof),email,new Date(Date.now()+30*60*1000).toISOString()).run();
  return Response.json({ok:true,verified:true,verificationToken:proof,message:"Email sudah terverifikasi."});
 }
 if(b.action==='request_inline'){
  const email=clean(b.email,180).toLowerCase();
  if(!/^\S+@\S+\.\S+$/.test(email))return fail('Masukkan email yang valid.');
  await vpsOtp("request",email,"affiliate_registration");
  return Response.json({ok:true,message:"Kode dikirim. Berlaku 5 menit."},{headers:{"Cache-Control":"no-store"}});
 }
 if(b.action==='apply'||b.action==='apply_inline'){
 const name=clean(b.name,120),email=clean(b.email,180).toLowerCase(),phone=clean(b.phone,30),city=clean(b.city,100),type=clean(b.partnerType,80),organization=clean(b.organization,200),promotion=clean(b.promotion,1200);
 if(!name||!/^\S+@\S+\.\S+$/.test(email)||!/^\+?[0-9\s-]{8,22}$/.test(phone)||!city||!['Creator / Blogger','Komunitas','Travel Agent','Driver / Guide','Hotel / Villa','Individu / Bisnis lainnya'].includes(type)||promotion.length<10||b.consent!==true)return fail('Lengkapi data dan persetujuan penggunaan data.');
 const inline=b.action==='apply_inline',code=clean(b.code,6),social=clean(b.socialUrl,501);
 if(!social)return fail('Link media sosial wajib diisi.');
 {
  let url:URL;
  try{url=new URL(social);}catch{return fail('Masukkan link media sosial yang valid.');}
  if(!['https:','http:'].includes(url.protocol)||url.username||url.password||social.length>500)return fail('Masukkan link media sosial yang valid.');
 }
 const proof=inline?clean(b.verificationToken,100):'';
 if(inline&&!proof&&!/^\d{6}$/.test(code))return fail('Masukkan 6 digit kode OTP.');
 const id=crypto.randomUUID(),token=crypto.randomUUID()+crypto.randomUUID();
 const exists=await db.prepare('SELECT id FROM affiliate_applications WHERE email=? UNION ALL SELECT id FROM affiliates WHERE email=?').bind(email,email).first();if(exists)return fail('Email ini sudah terdaftar. Hubungi tim EasyTicket untuk bantuan.',409);
 if(inline&&!proof)await vpsOtp("verify",email,"affiliate_registration",code);
 const details=social?promotion+'\n\nLink media sosial: '+social:promotion;
 const status=inline?'pending':'awaiting_email';
 try{
  const values=[id,name,email,phone,city,type,organization,details,stamp,await digest(token),status,stamp,inline?stamp:null];
  if(proof){
   const proofHash=await digest(proof);
   const result=await db.batch([
    db.prepare("INSERT INTO affiliate_applications(id,name,email,phone,city,partner_type,organization,promotion,consent_at,access_hash,status,created_at,email_verified_at) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM affiliate_email_proofs WHERE token_hash=? AND email=? AND expires_at>? AND application_id IS NULL)").bind(...values,proofHash,email,stamp),
    db.prepare("UPDATE affiliate_email_proofs SET application_id=? WHERE token_hash=? AND application_id IS NULL AND EXISTS(SELECT 1 FROM affiliate_applications WHERE id=?)").bind(id,proofHash,id)
   ]);
   if(!result[0].meta.changes)return fail("Verifikasi email sudah kedaluwarsa atau digunakan. Verifikasi ulang.",403);
  }else await db.prepare('INSERT INTO affiliate_applications(id,name,email,phone,city,partner_type,organization,promotion,consent_at,access_hash,status,created_at,email_verified_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(...values).run();
 }catch{return fail('Pendaftaran belum tersimpan atau email sudah terdaftar. Hubungi tim EasyTicket.',409);}
 if(inline)await sendPartnerApplicationEmail({id,kind:"affiliate",email,state:"submitted",origin:new URL(r.url).origin});
 return Response.json(inline?{ok:true,id,status}:{ok:true,id,accessToken:token,email,status},{headers:{'Cache-Control':'no-store'}});
 }
 const id=clean(b.id,36),token=clean(b.accessToken,100);if(!/^[a-f0-9-]{36}$/.test(id)||token.length<64)return fail('Sesi pendaftaran tidak valid.',403);
 const app=await db.prepare('SELECT * FROM affiliate_applications WHERE id=? AND access_hash=?').bind(id,await digest(token)).first<any>();if(!app)return fail('Sesi pendaftaran tidak valid.',403);if(app.email_verified_at)return Response.json({ok:true,verified:true});if(app.status!=='awaiting_email')return fail('Pendaftaran tidak dapat diverifikasi pada status ini.',409);
 if(b.action==='send'){
  await vpsOtp("request",app.email,"affiliate_registration");
  return Response.json({ok:true,message:"Kode dikirim. Berlaku 5 menit."},{headers:{"Cache-Control":"no-store"}});
 }
 if(b.action==='verify'){
  const code=clean(b.code,6);if(!/^\d{6}$/.test(code))return fail("Masukkan 6 digit kode.");
  await vpsOtp("verify",app.email,"affiliate_registration",code);
  const updated=await db.prepare("UPDATE affiliate_applications SET email_verified_at=?,status='pending' WHERE id=? AND access_hash=? AND email_verified_at IS NULL AND status='awaiting_email'").bind(stamp,id,await digest(token)).run();
  if(!updated.meta.changes)return fail("Pendaftaran sudah diproses.",409);
  await sendPartnerApplicationEmail({id,kind:"affiliate",email:app.email,state:"submitted",origin:new URL(r.url).origin});
  return Response.json({ok:true,verified:true,status:"pending"},{headers:{"Cache-Control":"no-store"}});
 }
 return fail('Permintaan tidak valid.');
 }catch(error){if(error instanceof OtpRejectedError)return fail(error.message,error.status);return fail('Permintaan belum berhasil. Coba lagi nanti.',503);}}
