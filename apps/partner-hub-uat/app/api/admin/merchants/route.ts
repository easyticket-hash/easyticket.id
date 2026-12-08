import { isAdminRequest } from '../../../../lib/admin-auth';
import { sameOrigin } from '../../../../lib/merchant-registration';
import { hashPassword } from '../../../../lib/merchant-auth';
import { application, reviewDb, notifyReview, PENDING, REVISION, APPROVED, REJECTED } from '../../../../lib/merchant-review';
export const dynamic = "force-dynamic";
export async function GET(request:Request){
 const url=new URL(request.url);
 if(!isAdminRequest(request))return Response.json({error:'Akses admin diperlukan.'},{status:401});
 try{
  const db=await reviewDb(),id=Number(url.searchParams.get('id'));
  if(id){const row=await application(id);if(!row)return Response.json({error:'Pendaftaran tidak ditemukan.'},{status:404});const {access_hash,...safe}=row;void access_hash;return Response.json({application:safe},{headers:{'Cache-Control':'no-store'}})}
  const applications=(await db.prepare(`SELECT a.id,CASE WHEN archive.body LIKE '%"archived":true%' THEN 1 ELSE 0 END AS archived,a.business_name AS businessName,a.contact_name AS contactName,a.email,a.whatsapp,a.city,a.business_type AS businessType,a.status,a.created_at AS createdAt,d.email_verified_at AS emailVerifiedAt,d.province FROM merchant_applications a LEFT JOIN merchant_registration_details d ON d.application_id=a.id LEFT JOIN site_content archive ON archive.key='admin.archive.merchant_application.'||a.id ORDER BY a.created_at DESC,a.id DESC`).all()).results;
  return Response.json({applications},{headers:{'Cache-Control':'no-store'}});
 }catch{return Response.json({error:'Pendaftaran belum dapat dimuat.'},{status:503})}
}
export async function POST(request:Request){
 if(!isAdminRequest(request)||!sameOrigin(request))return Response.json({error:'Akses admin diperlukan.'},{status:403});
 try{
  const b=await request.json() as Record<string,any>,id=Number(b.id),row=await application(id),db=await reviewDb();
  if(!row)return Response.json({error:'Pendaftaran tidak ditemukan.'},{status:404});
  if(['archive','restore'].includes(b.action)){
   if(b.action==='archive'&&row.status!==REJECTED)return Response.json({error:'Hanya pendaftaran yang ditolak dapat diarsipkan.'},{status:409});
   const stamp=new Date().toISOString(),actor=request.headers.get('oai-authenticated-user-email')||'Admin';
   await db.prepare('INSERT INTO site_content(key,title,body,updated_at) VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET body=excluded.body,updated_at=excluded.updated_at').bind('admin.archive.merchant_application.'+id,'Arsip pendaftaran merchant',JSON.stringify({archived:b.action==='archive',actor,at:stamp}),stamp).run();
   return Response.json({ok:true,notification:b.action==='archive'?'Pendaftaran diarsipkan dari daftar aktif.':'Pendaftaran dipulihkan.'});
  }
  if(b.action==='retryEmail'){
   const review=await db.prepare('SELECT * FROM merchant_application_reviews WHERE id=? AND application_id=?').bind(String(b.reviewId),id).first<any>();
   if(!review||review.action==='Dikirim ulang')return Response.json({error:'Notifikasi tidak ditemukan.'},{status:400});
   return Response.json({ok:true,notification:await notifyReview(review.id,row.email,review.action,review.note,new URL(request.url).origin)});
  }
  const status=b.action==='approve'?APPROVED:b.action==='revise'?REVISION:b.action==='reject'?REJECTED:'';
  const note=typeof b.note==='string'?b.note.trim().slice(0,2000):'';
  if(!status||(!note&&status!==APPROVED))return Response.json({error:'Isi catatan perbaikan atau alasan penolakan.'},{status:400});
  if(![PENDING,'Baru','Menunggu verifikasi email'].includes(row.status))return Response.json({error:'Status telah berubah. Muat ulang pendaftaran.'},{status:409});
  if(status===APPROVED&&!row.email_verified_at)return Response.json({error:'Email bisnis belum terverifikasi.'},{status:400});
  if(status===APPROVED&&await db.prepare('SELECT id FROM merchants WHERE email=?').bind(row.email).first())return Response.json({error:'Email sudah memiliki akun merchant. Tinjau akun yang ada terlebih dahulu.'},{status:409});
  const reviewId=crypto.randomUUID(),now=new Date().toISOString(),actor=request.headers.get('oai-authenticated-user-email')||request.headers.get('oai-authenticated-user-id')!;
  const queries=[db.prepare('UPDATE merchant_applications SET status=? WHERE id=? AND status=?').bind(status,id,row.status),db.prepare(`INSERT INTO merchant_application_reviews(id,application_id,action,note,actor,created_at) SELECT ?,?,?,?,?,? WHERE changes()=1`).bind(reviewId,id,status,note,actor,now)];
  if(status===APPROVED)queries.push(db.prepare(`INSERT INTO merchants(business_name,contact_name,email,whatsapp,password_hash,status) SELECT ?,?,?,?,?,'active' WHERE EXISTS(SELECT 1 FROM merchant_application_reviews WHERE id=?)`).bind(row.business_name,row.contact_name,row.email,row.whatsapp,await hashPassword(crypto.randomUUID()+crypto.randomUUID()),reviewId));
  await db.batch(queries);
  if(!await db.prepare('SELECT id FROM merchant_application_reviews WHERE id=?').bind(reviewId).first())return Response.json({error:'Status berubah saat diproses. Muat ulang.'},{status:409});
  const notification=await notifyReview(reviewId,row.email,status,note,new URL(request.url).origin);
  return Response.json({ok:true,notification});
 }catch{return Response.json({error:'Review belum tersimpan. Muat ulang status sebelum mencoba kembali.'},{status:503})}
}
