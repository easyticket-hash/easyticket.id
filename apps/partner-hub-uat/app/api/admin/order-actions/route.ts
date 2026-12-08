import {eq,and} from 'drizzle-orm';
import {getDb} from '../../../../db';
import {bookings,siteContent} from '../../../../db/schema';
import {isAdminRequest} from '../../../../lib/admin-auth';
import {POST as issueDemo} from '../../checkout/[orderCode]/issue-demo/route';
export async function POST(request:Request){
 if(!isAdminRequest(request)||request.headers.get('origin')!==new URL(request.url).origin)return Response.json({error:'Akses Admin dan origin yang valid diperlukan.'},{status:403});
 const b=await request.json().catch(()=>({})) as any;const db=getDb();const [booking]=await db.select().from(bookings).where(eq(bookings.id,Number(b.id))).limit(1);
 if(!booking)return Response.json({error:'Pesanan tidak ditemukan.'},{status:404});
 const real=booking.status==='paid'&&!/simula|testing/i.test(booking.paymentMethod||'');
 if(b.action==='approveSimulation'){
 if(real||booking.status!=='awaiting_payment_verification'||!/simula|testing/i.test(booking.paymentMethod||''))return Response.json({error:'Tindakan ini khusus pesanan simulasi yang menunggu verifikasi. Pembayaran nyata harus diverifikasi melalui integrasi pembayaran.'},{status:409});
 const inner=new Request(request.url,{method:'POST',headers:{origin:new URL(request.url).origin,'Content-Type':'application/json'},body:JSON.stringify({acknowledged:true})});
 return issueDemo(inner,{params:Promise.resolve({orderCode:booking.orderCode})});
 }
 if(b.action==='reject'){
 if(!String(b.note||'').trim())return Response.json({error:'Isi alasan penolakan.'},{status:400});
 if(!['pending_simulation','awaiting_payment_verification'].includes(booking.status)||!/simula|testing/i.test(booking.paymentMethod||''))return Response.json({error:'Hanya pesanan pengujian yang belum selesai dapat ditolak.'},{status:409});
 await db.update(bookings).set({status:'rejected'}).where(and(eq(bookings.id,booking.id),eq(bookings.status,booking.status)));
 }else if(!['archive','trash','restore'].includes(b.action))return Response.json({error:'Tindakan tidak tersedia.'},{status:400});
 if(['archive','trash'].includes(b.action)&&real)return Response.json({error:'Pesanan lunas nyata tetap disimpan dalam laporan dan tidak dapat diarsipkan di sini.'},{status:409});
 const key=b.action==='reject'?`admin.order_review.${booking.id}`:`admin.archive.order.${booking.id}`;
 const value=JSON.stringify({archived:b.action==='archive',deleted:b.action==='trash',action:b.action,note:String(b.note||'').slice(0,1000),actor:request.headers.get('oai-authenticated-user-email')||'Admin',at:new Date().toISOString()});
 await db.insert(siteContent).values({key,title:'Audit tindakan pesanan',body:value}).onConflictDoUpdate({target:siteContent.key,set:{body:value,updatedAt:new Date().toISOString()}});
 return Response.json({ok:true});
}
