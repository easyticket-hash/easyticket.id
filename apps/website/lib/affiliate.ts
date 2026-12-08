import { env } from 'cloudflare:workers';
import { digest } from './merchant-auth';
export const database=()=>{if(!env.DB)throw Error("Database tidak tersedia");return env.DB;};
export const now=()=>new Date().toISOString();
export const cookie=(r:Request,k:string)=>r.headers.get('cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith(k+'='))?.slice(k.length+1)||'';
export const setCookie=(k:string,v:string,age:number)=>`${k}=${v}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
export const sameOrigin=(r:Request)=>r.headers.get('origin')===new URL(r.url).origin;
export async function affiliateUser(r:Request){const token=cookie(r,'et_affiliate');if(!token||token.length>100)return null;return database().prepare('SELECT a.id,a.name,a.email,a.code,a.commission_type,a.commission_value,a.agreement FROM affiliates a JOIN affiliate_sessions s ON s.affiliate_id=a.id WHERE s.token_hash=? AND s.expires_at>? AND a.active=1').bind(await digest(token),now()).first<any>();}
export async function audit(actor:string,action:string,entity:string,note:string){await database().prepare('INSERT INTO affiliate_audit VALUES (?,?,?,?,?,?)').bind(crypto.randomUUID(),actor,action,entity,note,now()).run();}
export async function attribution(r:Request){const t=cookie(r,'et_aff_touch');if(!t||t.length>100)return null;return database().prepare('SELECT a.* FROM affiliate_touches t JOIN affiliates a ON a.id=t.affiliate_id WHERE t.token_hash=? AND t.expires_at>? AND a.active=1').bind(await digest(t),now()).first<any>();}
// Idempotent reconciliation: checkout simulation can never create a payable commission.
// Existing payment module remains authoritative; no affiliate endpoint marks a booking paid.
export async function reconcile(){const db=database();await db.prepare(`INSERT OR IGNORE INTO affiliate_commissions(booking_id,affiliate_id,amount,paid_amount,status,refunded,updated_at)
 SELECT o.booking_id,o.affiliate_id,CASE WHEN o.commission_type='percent' THEN CAST(b.subtotal*o.commission_value/10000 AS INTEGER) ELSE o.commission_value END,0,'pending',0,?
 FROM affiliate_orders o JOIN bookings b ON b.id=o.booking_id WHERE b.status IN ('paid','confirmed') AND b.paid_at<>'' AND lower(b.payment_method) NOT LIKE '%simula%' AND lower(b.payment_method) NOT LIKE '%testing%' AND o.commission_type IS NOT NULL AND o.commission_value IS NOT NULL`).bind(now()).run();
 await db.prepare(`UPDATE affiliate_commissions SET amount=0,status='cancelled',updated_at=? WHERE booking_id IN (SELECT id FROM bookings WHERE status IN ('cancelled','refunded','canceled')) AND status<>'cancelled'`).bind(now()).run();}
export async function data(id?:string){await reconcile();const db=database();const where=id?' WHERE a.id=?':'';const q=(sql:string)=>id?db.prepare(sql).bind(id):db.prepare(sql);const orders=await q(`SELECT b.id,b.order_code,b.visit_date,b.status,b.subtotal,b.payment_method,b.created_at,d.name AS destination,d.id AS destination_id,a.id AS affiliate_id,a.name AS affiliate_name,o.code,o.commission_type,o.commission_value,c.amount,c.paid_amount,c.status AS commission_status,c.refunded,
 CASE WHEN o.commission_value IS NOT NULL
   AND b.status IN ('pending_simulation','awaiting_payment_verification','simulation_completed','paid','confirmed')
   AND (b.status IN ('pending_simulation','simulation_completed') OR lower(b.payment_method) LIKE '%simula%' OR lower(b.payment_method) LIKE '%testing%')
 THEN CASE o.commission_type
   WHEN 'percent' THEN CAST(b.subtotal*o.commission_value/10000 AS INTEGER)
   WHEN 'fixed' THEN o.commission_value
 END END AS simulation_commission
 FROM affiliate_orders o JOIN affiliates a ON a.id=o.affiliate_id JOIN bookings b ON b.id=o.booking_id JOIN destinations d ON d.id=b.destination_id LEFT JOIN affiliate_commissions c ON c.booking_id=b.id${where} ORDER BY b.id DESC LIMIT 2000`).all();const payouts=await q(`SELECT p.* FROM affiliate_payouts p JOIN affiliates a ON a.id=p.affiliate_id${where} ORDER BY p.created_at DESC LIMIT 500`).all();return {orders:orders.results,payouts:payouts.results,simulationNotice:'Estimasi komisi simulasi muncul saat pesanan referral dibuat. Komisi yang bisa diajukan untuk pencairan mengikuti pembayaran nyata dan persetujuan Admin.'};}
