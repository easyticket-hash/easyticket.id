import { env } from 'cloudflare:workers';
import { application, reviewDb, REVISION, PENDING, APPROVED } from '../../../../lib/merchant-review';
import { digest, hashPassword } from '../../../../lib/merchant-auth';
import { sameOrigin } from '../../../../lib/merchant-registration';
import regions from '../../../../public/merchant-regions.json';
const fail=(error:string,status=400)=>Response.json({error},{status});
export async function POST(request:Request){
 if(!sameOrigin(request))return fail('Permintaan tidak valid.',403);
 try{
 const b=await request.json() as Record<string,any>,db=await reviewDb();
 if(b.action==='recover'){
  const now=new Date().toISOString();
  const challenge=await db.prepare(`SELECT * FROM merchant_email_verifications WHERE challenge_id=? AND token_hash=? AND verified_at IS NOT NULL AND consumed_at IS NULL AND token_expires_at>?`).bind(String(b.challengeId),await digest(String(b.verificationToken)),now).first<any>();
  if(!challenge)return fail('Verifikasi email bisnis terlebih dahulu.',403);
  const row=await db.prepare(`SELECT a.id FROM merchant_applications a JOIN merchant_registration_details d ON d.application_id=a.id WHERE a.email=? ORDER BY a.id DESC LIMIT 1`).bind(challenge.email).first<any>();
  if(!row)return fail('Pendaftaran tidak ditemukan.',404);
  const token=crypto.randomUUID()+crypto.randomUUID();
  const result=await db.batch([db.prepare('UPDATE merchant_email_verifications SET consumed_at=? WHERE challenge_id=? AND consumed_at IS NULL').bind(now,challenge.challenge_id),db.prepare('UPDATE merchant_registration_details SET access_hash=? WHERE application_id=? AND changes()=1').bind(await digest(token),row.id)]);
  if(result[1].meta.changes!==1)return fail('Verifikasi telah dipakai. Ulangi verifikasi email.',409);
  return Response.json({ok:true,id:row.id,accessToken:token},{headers:{'Cache-Control':'no-store'}});
 }
 const row=await application(Number(b.id));
 if(!row||typeof b.accessToken!=='string'||b.accessToken.length>200||await digest(b.accessToken)!==row.access_hash)return fail('Akses pendaftaran tidak valid. Verifikasi email untuk masuk kembali.',403);
 if(b.action==='password'){
  if(row.status!==APPROVED)return fail('Merchant belum disetujui.',403);
  if(typeof b.password!=='string'||b.password.length<8||b.password.length>200)return fail('Kata sandi minimal 8 karakter.');
  // Possession of the recovered, verified-email application token authorizes account setup/reset.
  const passwordHash = await hashPassword(b.password);
  const updatedAt = new Date().toISOString();
  const [result] = await db.batch([
   db.prepare(`UPDATE merchants SET password_hash=?,updated_at=? WHERE email=? AND status='active' AND EXISTS(SELECT 1 FROM merchant_registration_details WHERE application_id=? AND access_hash=?)`).bind(passwordHash,updatedAt,row.email,row.id,row.access_hash),
   db.prepare(`DELETE FROM merchant_sessions WHERE staff_id IS NULL AND merchant_id IN (SELECT id FROM merchants WHERE email=? AND password_hash=?)`).bind(row.email,passwordHash),
  ]);
  if(result.meta.changes!==1)return fail('Akun merchant aktif tidak ditemukan atau akses pendaftaran berubah. Buka kembali status pendaftaran.',409);
  return Response.json({ok:true});
 }
 const {access_hash,documents,history,...safe}=row;void access_hash;
 return Response.json({application:{...safe,documents:documents.map((d:any)=>({name:d.name,size:d.size})),history:history.map((h:any)=>({action:h.action,note:h.note,created_at:h.created_at}))}},{headers:{'Cache-Control':'no-store'}});
 }catch{return fail('Status belum dapat dimuat.',503)}
}
export async function PUT(request:Request){
 if(!sameOrigin(request))return fail('Permintaan tidak valid.',403);
 if(Number(request.headers.get('content-length'))>16*1024*1024)return fail('Dokumen terlalu besar.',413);
 const uploaded:string[]=[];let committed=false;
 try{
 const f=await request.formData(),id=Number(f.get('id')),row=await application(id),db=await reviewDb();
 if(!row||await digest(String(f.get('accessToken')))!==row.access_hash)return fail('Akses ditolak.',403);
 if(row.status!==REVISION)return fail('Pendaftaran tidak sedang dalam perbaikan.',409);
 const clean=(k:string,max:number)=>String(f.get(k)||'').trim().slice(0,max);
 const businessName=clean('businessName',120),contactName=clean('contactName',100),whatsapp=clean('whatsapp',32),province=clean('province',100),city=clean('city',100),businessType=clean('businessType',100),description=clean('description',1200),referral=clean('referral',120);
 if(!businessName||!contactName||!businessType||!/^[+\d\s().-]{8,32}$/.test(whatsapp)||!regions.some(r=>r.name===province&&r.cities.includes(city)))return fail('Lengkapi data bisnis, PIC, WhatsApp, provinsi dan kota yang sesuai.');
 const files=f.getAll('documents').filter((x):x is File=>x instanceof File&&!!x.name),replace=f.get('replaceDocuments')==='true';
 const documents=replace?[]:[...row.documents];
 if(documents.length+files.length>3)return fail('Maksimal 3 dokumen. Pilih ganti dokumen untuk mengganti seluruh dokumen lama.');
 const validated=[];
 for(const file of files){
  if(!file.size||file.size>5*1024*1024)return fail('Maksimal 5 MB per dokumen.');
  const bytes=await file.arrayBuffer(),h=new Uint8Array(bytes),ext=file.type==='application/pdf'&&new TextDecoder().decode(h.slice(0,5))==='%PDF-'?'pdf':file.type==='image/jpeg'&&h[0]===255&&h[1]===216&&h[2]===255?'jpg':file.type==='image/png'&&[137,80,78,71,13,10,26,10].every((v,i)=>h[i]===v)?'png':'';
  if(!ext)return fail('Gunakan PDF, JPG atau PNG yang valid.');validated.push({file,bytes,ext});
 }
 for(const {file,bytes,ext} of validated){const key=`merchant-verification/${crypto.randomUUID()}.${ext}`;await env.BUCKET!.put(key,bytes,{httpMetadata:{contentType:file.type,cacheControl:'private, no-store'}});uploaded.push(key);documents.push({key,name:file.name.slice(0,180),size:file.size,type:file.type});}
 const uuid=crypto.randomUUID(),now=new Date().toISOString();
 const result=await db.batch([
 db.prepare('UPDATE merchant_applications SET business_name=?,contact_name=?,whatsapp=?,city=?,business_type=?,description=?,status=? WHERE id=? AND status=? AND EXISTS(SELECT 1 FROM merchant_registration_details WHERE application_id=? AND access_hash=?)').bind(businessName,contactName,whatsapp,city,businessType,description,PENDING,id,REVISION,id,row.access_hash),
 db.prepare(`INSERT INTO merchant_application_reviews(id,application_id,action,note,actor,created_at,notification) SELECT ?,?,'Dikirim ulang','Data dan dokumen diperbarui',?,?,'Tidak diperlukan' WHERE changes()=1`).bind(uuid,id,`Merchant: ${row.email}`,now),
 db.prepare('UPDATE merchant_registration_details SET province=?,referral=?,documents=? WHERE application_id=? AND EXISTS(SELECT 1 FROM merchant_application_reviews WHERE id=?)').bind(province,referral,JSON.stringify(documents),id,uuid)
 ]);
 committed=result[2].meta.changes===1;
 if(!committed){await Promise.all(uploaded.map(k=>env.BUCKET!.delete(k)));return fail('Status atau akses berubah. Muat ulang.',409)}
 return Response.json({ok:true});
 }catch{if(!committed&&env.BUCKET)await Promise.allSettled(uploaded.map(k=>env.BUCKET!.delete(k)));return fail('Perbaikan belum tersimpan. Coba kembali.',503)}
}
