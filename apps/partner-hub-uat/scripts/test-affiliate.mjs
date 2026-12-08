import { Miniflare } from 'miniflare';
import {readFile,readdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const root=new URL('..',import.meta.url).pathname.replace(/\/$/,'');
const paths=(await readdir(root+'/dist/server',{recursive:true})).filter(p=>p.endsWith('.js'));
paths.sort((a,b)=>a==='index.js'?-1:b==='index.js'?1:a.localeCompare(b));
const mf=new Miniflare({modules:paths.map(p=>({type:'ESModule',path:root+'/dist/server/'+p})),modulesRoot:root+'/dist/server',compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],d1Databases:['DB'],r2Buckets:['BUCKET'],bindings:{ADMIN_EMAIL:'admin@example.invalid'}});
const origin='https://affiliate.test',hash=async v=>Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v))).toString('hex');
let count=0;function check(v,e){assert.deepEqual(v,e);count++;}
async function req(path,body,{admin=false,cookie='',method=body?'POST':'GET'}={}){const h={origin,...(admin?{'oai-authenticated-user-email':'admin@example.invalid'}:{}),...(cookie?{cookie}:{}),...(body&&!(body instanceof FormData)?{'Content-Type':'application/json'}:{})};const r=new Request(origin+path,{method,headers:h,...(body?{body:body instanceof FormData?body:JSON.stringify(body)}:{})});let res=await mf.dispatchFetch(r.url,{method,headers:r.headers,redirect:'manual',...(body?{body:await r.arrayBuffer()}:{})});if(res.status===308)res=await mf.dispatchFetch(new URL(res.headers.get('location'),r.url).href,{method,headers:r.headers,redirect:'manual',...(body?{body:body instanceof FormData?body:JSON.stringify(body)}:{})});const text=await res.text();return {status:res.status,body:JSON.parse(text.startsWith('{')?text:'null'),text,cookie:res.headers.get('set-cookie')?.split(';')[0],location:res.headers.get('location')};}
try{const db=await mf.getD1Database('DB');for(const n of(await readdir(root+'/drizzle')).filter(n=>n.endsWith('.sql')).sort())for(const s of(await readFile(root+'/drizzle/'+n,'utf8')).split('--> statement-breakpoint').map(s=>s.trim()).filter(Boolean))await db.prepare(s).run();
check((await req('/api/affiliate')).status,401);check((await req('/api/admin/affiliates')).status,401);
const password='Isolated-Test-12345';for(const n of ['A','B'])check((await req('/api/admin/affiliates',{action:'create',name:'Test '+n,email:n+'@example.invalid',password},{admin:true})).status,200);
let admin=(await req('/api/admin/affiliates',null,{admin:true})).body;const a=admin.affiliates.find(x=>x.name==='Test A'),b=admin.affiliates.find(x=>x.name==='Test B');check(a.commission_type,null);check(a.code===b.code,false);
const agreementDraft={affiliateId:a.id,date:'2026-11-19',company:'QA EasyTicket',companyAddress:'QA Address',companyRepresentative:'QA Manager',companyPosition:'Manager',type:'percent',value:500,payoutTerms:'Pencairan mengikuti kesepakatan QA.',duration:'Berlaku satu tahun.',notes:'<script>unsafe</script>'};
check((await req('/api/admin/affiliate-agreement',agreementDraft)).status,401);
check((await req('/api/admin/affiliate-agreement',{...agreementDraft,value:10001},{admin:true})).status,400);
check((await req('/api/admin/affiliate-agreement',{...agreementDraft,date:'2026-02-30'},{admin:true})).status,400);
const generated=await req('/api/admin/affiliate-agreement',agreementDraft,{admin:true});
check(generated.status,200);
check(/^AF-ET-2026-\d{4,}$/.test(generated.body.number),true);
const repeated=await req('/api/admin/affiliate-agreement',agreementDraft,{admin:true});
check(repeated.body.number,generated.body.number);
const updated=(await req('/api/admin/affiliates',null,{admin:true})).body.affiliates.find(x=>x.id===a.id);
check(updated.agreement,generated.body.number);check(updated.commission_value,500);check(updated.code,a.code);
const agreementPrint=await req('/api/admin/affiliate-agreement?id='+a.id+'&format=print',null,{admin:true});
check(agreementPrint.status,200);check(agreementPrint.text.includes('data:image/png;base64,'),true);check(agreementPrint.text.includes('&lt;script&gt;unsafe&lt;/script&gt;'),true);
check((agreementPrint.text.match(/<section class="page">/g)||[]).length,2);
console.log('PASS: affiliate agreement authorization, validation, stable number, account linkage, escaped content and QR.');
for(const u of[a,b])check((await req('/api/admin/affiliates',{action:'account',id:u.id,type:'percent',value:500,agreement:'SIMULATED TEST AGREEMENT ONLY',active:true,note:'Isolated test'},{admin:true})).status,200);
const authA=await req('/api/affiliate',{action:'login',email:a.email,password}),authB=await req('/api/affiliate',{action:'login',email:b.email,password});check(authA.status,200);check(authB.status,200);
await db.prepare("INSERT INTO merchants(id,business_name,email,password_hash) VALUES (1,'Test Merchant','m@example.invalid','x')").run();await db.prepare("INSERT INTO destinations(id,merchant_id,slug,name,city,status) VALUES(1,1,'test-place','Test Place','Bali','published')").run();await db.prepare("INSERT INTO ticket_types(id,destination_id,name,price,active) VALUES(1,1,'Adult',100000,1)").run();
const touchA=await req('/r/'+a.code+'/?destination=test-place'),touchB=await req('/r/'+b.code+'/?destination=test-place');check(touchA.location,'/destination/test-place/');check(touchB.status,302);check((await req('/r/INVALID/')).status,404);check((await req('/destination/test-place/')).status,200);
async function book(touch){const token=(crypto.randomUUID()+crypto.randomUUID()).replaceAll('-',''),id=crypto.randomUUID();await db.prepare('INSERT INTO booking_verifications(challenge_id,email,code_hash,expires_at,verified_at,verification_token_hash) VALUES(?,?,?,?,?,?)').bind(id,'buyer@example.invalid','x',new Date(Date.now()+600000).toISOString(),new Date().toISOString(),await hash(token)).run();const r=await req('/api/checkout',{destinationId:1,visitDate:'2026-12-01',buyerName:'Private Buyer',buyerEmail:'buyer@example.invalid',buyerPhone:'081234567890',verificationToken:token,items:[{ticketId:1,quantity:1}]},{cookie:touch.cookie});if(r.status!==201)console.log(r);check(r.status,201);return db.prepare('SELECT * FROM bookings WHERE order_code=?').bind(r.body.orderCode).first();}
const order=await book(touchB),unpaid=await book(touchA);check((await db.prepare('SELECT affiliate_id FROM affiliate_orders WHERE booking_id=?').bind(order.id).first()).affiliate_id,b.id);
// Future clicks cannot overwrite the locked booking.
await req('/r/'+a.code+'/');check((await db.prepare('SELECT affiliate_id FROM affiliate_orders WHERE booking_id=?').bind(order.id).first()).affiliate_id,b.id);
let d=(await req('/api/affiliate',null,{cookie:authB.cookie})).body;check(d.orders.length,1);check(d.orders[0].amount,null);
check(d.orders[0].simulation_commission,5000);
const adminOrders=(await req('/api/admin/affiliates',null,{admin:true})).body.orders;
check(adminOrders.find(o=>o.id===order.id).simulation_commission,5000);
check((await req('/api/affiliate',{action:'payout',bank:'Test Bank',account:'123456789',holder:'Test B'},{cookie:authB.cookie})).status,400);check(JSON.stringify(d).includes('buyer@example.invalid'),false);check(JSON.stringify(d).includes('Private Buyer'),false);
// Customer confirmation cannot create commission.
check((await req('/api/checkout/'+order.order_code+'/confirm',{acknowledged:true})).status,200);d=(await req('/api/affiliate',null,{cookie:authB.cookie})).body;check(d.orders[0].amount,null);
// Isolated authoritative payment fixture: no production data/payment affected.
await db.prepare("UPDATE bookings SET status='paid',paid_at=?,payment_method='QRIS Manual Verified' WHERE id=?").bind(new Date().toISOString(),order.id).run();d=(await req('/api/affiliate',null,{cookie:authB.cookie})).body;check(d.orders[0].amount,5000);check(d.orders[0].simulation_commission,null);check(d.orders[0].commission_status,'pending');check((await req('/api/affiliate',{action:'payout',bank:'Test Bank',account:'123456789',holder:'Test B'},{cookie:authB.cookie})).status,400);
check((await req('/api/admin/affiliates',{action:'approveCommission',id:order.id},{admin:true})).status,200);
const payouts=await Promise.all([1,2].map(()=>req('/api/affiliate',{action:'payout',bank:'Test Bank',account:'123456789',holder:'Test B'},{cookie:authB.cookie})));check(payouts.map(p=>p.status).sort(),[200,400]);d=(await req('/api/affiliate',null,{cookie:authB.cookie})).body;check(d.payouts.length,1);const payout=d.payouts[0];
check((await req('/api/affiliate',null,{cookie:authA.cookie})).body.payouts.length,0);check((await req('/api/affiliate?affiliateId='+b.id,null,{cookie:authA.cookie})).body.orders[0].id,unpaid.id);
check((await req('/api/admin/affiliates',{action:'approvePayout',id:payout.id,note:'Bank checked'},{admin:true})).status,200);const proof=new FormData();proof.set('id',payout.id);proof.set('proof',new File(['%PDF-1.4 Isolated test proof'],'proof.pdf',{type:'application/pdf'}));check((await req('/api/admin/affiliates',proof,{admin:true})).status,200);check((await req('/api/admin/affiliates',proof,{admin:true})).status,400);d=(await req('/api/affiliate',null,{cookie:authB.cookie})).body;check(d.orders[0].paid_amount,5000);
check((await req('/api/admin/affiliates',{action:'refund',id:order.id,amount:50000,note:'Partial refund verified'},{admin:true})).status,200);d=(await req('/api/affiliate',null,{cookie:authB.cookie})).body;check(d.orders[0].amount,2500);check(d.orders[0].paid_amount,5000);check((await req('/api/affiliate',{action:'payout',bank:'Test Bank',account:'123456789',holder:'Test B'},{cookie:authB.cookie})).status,400);
await db.prepare("UPDATE bookings SET status='refunded' WHERE id=?").bind(order.id).run();d=(await req('/api/affiliate',null,{cookie:authB.cookie})).body;check(d.orders[0].amount,0);check(d.orders[0].commission_status,'cancelled');
await db.prepare("UPDATE bookings SET status='cancelled' WHERE id=?").bind(unpaid.id).run();check((await req('/api/affiliate',null,{cookie:authA.cookie})).body.orders[0].amount,null);
const proofKey=(await req('/api/admin/affiliates',null,{admin:true})).body.payouts[0].proof_key;check((await req('/api/admin/affiliates?proof='+encodeURIComponent(proofKey),null,{cookie:authB.cookie})).status,401);
const expired=await req('/r/'+b.code+'/');await db.prepare('UPDATE affiliate_touches SET expires_at=? WHERE token_hash=?').bind('2020-01-01',await hash(expired.cookie.split('=')[1])).run();const noAttribution=await book(expired);check(await db.prepare('SELECT booking_id FROM affiliate_orders WHERE booking_id=?').bind(noAttribution.id).first(),null);
check((await req('/api/admin/affiliates',{action:'account',id:a.id,type:'unset',active:false,note:'Disable test account'},{admin:true})).status,200);check((await req('/api/affiliate',null,{cookie:authA.cookie})).status,401);check((await req('/r/'+a.code+'/')).status,404);
console.log('PASS '+count+' assertions: accounts, isolated access, referral redirects, checkout snapshot, simulation exclusion, real-payment fixture, commission approval, concurrent payout claims, manual proof, duplicate prevention, partial/full refund, disabled access.');
}finally{await mf.dispose();}
