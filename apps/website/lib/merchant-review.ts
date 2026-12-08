import { env } from 'cloudflare:workers';
import { merchantReviewEmail } from './brand-email';
export const PENDING='Menunggu review Admin', REVISION='Perlu perbaikan', APPROVED='Disetujui · Aktif', REJECTED='Ditolak';
export async function reviewDb(){
 const db=env.DB!;
 await db.prepare(`CREATE TABLE IF NOT EXISTS merchant_application_reviews (id TEXT PRIMARY KEY, application_id INTEGER NOT NULL, action TEXT NOT NULL, note TEXT NOT NULL, actor TEXT NOT NULL, created_at TEXT NOT NULL, notification TEXT NOT NULL DEFAULT 'Belum dikirim')`).run();
 return db;
}
export async function application(id:number):Promise<any>{
 const db=await reviewDb();
 const row=await db.prepare(`SELECT a.*, d.province, d.referral, d.documents, d.email_verified_at, d.access_hash FROM merchant_applications a LEFT JOIN merchant_registration_details d ON d.application_id=a.id WHERE a.id=?`).bind(id).first<Record<string,any>>();
 if(!row)return null;
 const history=(await db.prepare('SELECT id,action,note,actor,created_at,notification FROM merchant_application_reviews WHERE application_id=? ORDER BY created_at DESC,id DESC').bind(id).all()).results;
 let documents=[];try{documents=JSON.parse(row.documents||'[]')}catch{}
 return {...row,documents,history};
}
export async function notifyReview(reviewId:string, email:string, status:string, note:string, origin:string){
 const settings=env as unknown as Record<string,string|undefined>;
 let state='Integrasi email diperlukan';
 if(settings.RESEND_API_KEY && (settings.MERCHANT_FROM_EMAIL||settings.ETICKET_FROM_EMAIL)){
  try{
   const message=merchantReviewEmail(status,note,`${origin}/merchant/application/`);
   const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${settings.RESEND_API_KEY}`,'Content-Type':'application/json','Idempotency-Key':`merchant-review-${reviewId}`},body:JSON.stringify({from:settings.MERCHANT_FROM_EMAIL||settings.ETICKET_FROM_EMAIL,to:[email],...message})});
   state=r.ok?'Diterima Resend · pengantaran belum dikonfirmasi':'Gagal dikirim · coba ulang';
  }catch{state='Gagal dikirim · coba ulang'}
 }
 await (await reviewDb()).prepare('UPDATE merchant_application_reviews SET notification=? WHERE id=?').bind(state,reviewId).run();
 return state;
}
