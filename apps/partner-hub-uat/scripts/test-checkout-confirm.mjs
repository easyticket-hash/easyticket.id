import ts from 'typescript';
import vm from 'node:vm';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const source=fs.readFileSync('app/api/checkout/[orderCode]/confirm/route.ts','utf8').replace(/^import .*;\n/gm,'');
const compiled=ts.transpile(source,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022});
let status, writes;
const db = {
 select() { return { from() { return { where() { return { limit: async () => status ? [{id:1,status,paidAt:''}] : [] }; } }; } }; },
 update() { return { set(v) { writes.push(v); return { where() { return { returning: async () => { status=v.status; return [{id:1}]; } }; } }; } }; }
};
const context={exports:{},Response,URL,getDb:()=>db,bookings:{},eq:()=>true,and:()=>true};
vm.runInNewContext(compiled,context);
async function call(body,origin='https://test.local'){return context.exports.POST(new Request('https://test.local/api/checkout/ETTEST123/confirm',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(body)}),{params:Promise.resolve({orderCode:'ETTEST123'})})}
status='pending_simulation';writes=[];
assert.equal((await call({acknowledged:true},'https://evil.local')).status,403);
assert.equal((await call({status:'paid'})).status,400);assert.equal(writes.length,0);
assert.equal((await call({acknowledged:true,status:'paid'})).status,200);
assert.equal(status,'awaiting_payment_verification');assert.equal(writes[0].paidAt,'');
assert.equal((await call({acknowledged:true})).status,200);assert.equal(writes.length,1);
for(const value of ['paid','simulation_completed','simulation_processing']){status=value;assert.equal((await call({acknowledged:true})).status,409)}
status=null;assert.equal((await call({acknowledged:true})).status,404);
assert.ok(!/sendEticketEmail|insert\(eTickets\)/.test(source));
console.log('PASS: origin, acknowledgement, status injection, waiting transition, duplicate, terminal states, missing order, no issuance/email');
const pageSource=fs.readFileSync('app/checkout/[orderCode]/route.ts','utf8').replace(/^import .*;\n/gm,'');
let orderStatus='pending_simulation';
const pageDb={select(){return {from(table){return {where(){return {limit:async()=>table==='bookings'?[{id:1,orderCode:'ETTEST123',status:orderStatus,subtotal:100000,visitDate:'2026-12-01',buyerName:'<script>bad</script>',buyerEmail:'test@example.invalid',buyerPhone:'0800000000'}]:[{name:'Test destination',slug:'test',city:'Bali'}],then(resolve){return Promise.resolve(table==='items'?[{ticketName:'Adult',quantity:2,unitPrice:50000,lineTotal:100000}]:table==='tickets'&&orderStatus==='simulation_completed'?[{code:'ET-TEST-QR-CODE',ticketId:1,status:'valid'}]:[]).then(resolve)}}}}}}}};
const pageContext={exports:{},Response,URL,Intl,getDb:()=>pageDb,eq:()=>true,bookings:'bookings',destinations:'places',bookingItems:'items',eTickets:'tickets',getEticketEmailDelivery:async()=>null};
vm.runInNewContext(ts.transpile(pageSource,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}),pageContext);
for(const state of ['pending_simulation','awaiting_payment_verification','paid','simulation_completed']){
 orderStatus=state;
 const html=await (await pageContext.exports.GET(new Request('https://test.local/checkout/ETTEST123/?email=sent'),{params:Promise.resolve({orderCode:'ETTEST123'})})).text();
 assert.ok(html.includes('test@example.invalid'));assert.ok(html.includes('&lt;script&gt;bad&lt;/script&gt;'));
 assert.ok(!html.includes('resendEmailButton'));assert.ok(!html.includes('sudah dikirim'));if(state==='simulation_completed'){assert.ok(html.includes('Kirim ulang QR e-ticket via email'));assert.ok(html.includes('ET-TEST-QR-CODE'));assert.ok(!html.includes('QR pembayaran'))}else assert.ok(!html.includes('Kirim ulang QR e-ticket via email'));
 assert.equal(html.includes('id="paymentForm"'),state==='pending_simulation');
 if(state==='awaiting_payment_verification')assert.ok(html.includes('Menunggu Verifikasi Pembayaran'));
 assert.ok(html.includes('@media(max-width:760px)'));assert.ok(html.includes('Kembali ke destinasi'));
}
console.log('PASS: customer pages in four states, escaped buyer data, simulation-only QR resend gate, accurate email status placeholder, responsive breakpoint and destination link');
