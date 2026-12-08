import { Miniflare } from 'miniflare';
import { readFile, readdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const root = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const paths = (await readdir(root + '/dist/server', { recursive: true })).filter(p => p.endsWith('.js'));
paths.sort((a, b) => a === 'index.js' ? -1 : b === 'index.js' ? 1 : a.localeCompare(b));
const mf = new Miniflare({ modules: paths.map(p => ({ type: 'ESModule', path: root + '/dist/server/' + p })), modulesRoot: root + '/dist/server', compatibilityDate: '2026-05-15', compatibilityFlags: ['nodejs_compat'], d1Databases: ['DB'], r2Buckets: ['BUCKET'], bindings: { ADMIN_EMAIL: 'admin@example.invalid' } });
const origin = 'https://merchant.test';
const hash = async value => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))).toString('hex');
try {
 const db=await mf.getD1Database('DB');
 for(const name of (await readdir(root+'/drizzle')).filter(n=>n.endsWith('.sql')).sort())for(const statement of (await readFile(root+'/drizzle/'+name,'utf8')).split('--> statement-breakpoint').map(s=>s.trim()).filter(Boolean))await db.prepare(statement).run();
 const token=crypto.randomUUID()+crypto.randomUUID();
 async function seed(email,verified=true){const r=await db.prepare("INSERT INTO merchant_applications(business_name,contact_name,email,whatsapp,city,business_type,status) VALUES ('QA Waterpark','QA PIC',?,'08123456789','Kabupaten Badung','Wisata','Menunggu review Admin')").bind(email).run();const id=r.meta.last_row_id;await db.prepare('INSERT INTO merchant_registration_details(application_id,submission_key,access_hash,province,email_verified_at,documents,referral) VALUES (?,?,?,?,?,?,?)').bind(id,crypto.randomUUID(),await hash(token),'Bali',verified?new Date().toISOString():null,JSON.stringify([{key:'merchant-verification/12345678-abcd.pdf',name:'QA.pdf',size:15,type:'application/pdf'}]),'QA-REF').run();return id}
 const id=await seed('qa@example.invalid');await(await mf.getR2Bucket('BUCKET')).put('merchant-verification/12345678-abcd.pdf','%PDF-1.4 QA');
 async function req(path,body,admin=false,method=body?'POST':'GET'){const options={method,headers:{origin,...(admin?{'oai-authenticated-user-email':'admin@example.invalid'}:{}),...(body&&!(body instanceof FormData)?{'content-type':'application/json'}:{})},...(body?{body:body instanceof FormData?body:JSON.stringify(body)}:{})};const request=new Request(origin+path,options);const r=await mf.dispatchFetch(request.url,{method,headers:request.headers,...(body?{body:await request.arrayBuffer()}:{})});return {status:r.status,body:await r.json().catch(()=>null)}}
 assert.equal((await req('/api/admin/merchants')).status,401);
 assert.equal((await req('/api/admin/merchants',null,true)).body.applications.length,1);
 let detail=(await req('/api/admin/merchants?id='+id,null,true)).body.application;assert.equal(detail.referral,'QA-REF');assert.ok(!('access_hash'in detail));assert.equal(detail.documents.length,1);
 assert.equal((await mf.dispatchFetch(origin+'/api/admin/merchants/document?id='+id+'&index=0')).status,403);
 assert.equal((await mf.dispatchFetch(origin+'/api/admin/merchants/document?id='+id+'&index=0',{headers:{'oai-authenticated-user-email':'admin@example.invalid'}})).status,200);
 assert.equal((await req('/api/admin/merchants',{id,action:'revise'},true)).status,400);
 assert.equal((await req('/api/admin/merchants',{id,action:'revise',note:'Lengkapi NIB'},true)).status,200);
 assert.equal((await db.prepare('SELECT COUNT(*) n FROM merchants').first()).n,0);
 assert.equal((await req('/api/merchants/application',{id,accessToken:'wrong'})).status,403);
 assert.equal((await req('/api/merchants/application',{id,accessToken:token})).body.application.history[0].note,'Lengkapi NIB');
 assert.equal((await req('/api/merchants/application',{id,accessToken:token,action:'password',password:'test-password-123'})).status,403);
 const fd=new FormData();for(const[k,v]of Object.entries({id,accessToken:token,businessName:'QA Revised',contactName:'PIC Revised',whatsapp:'08123456789',businessType:'Wisata',province:'Bali',city:'Kabupaten Badung',referral:'QA-REF'}))fd.set(k,String(v));
 const invalid=new FormData();for(const[k,v]of fd.entries())invalid.set(k,v);invalid.append('documents',new File(['fake'],'fake.pdf',{type:'application/pdf'}));assert.equal((await req('/api/merchants/application',invalid,false,'PUT')).status,400);
 fd.append('documents',new File(['%PDF-1.4 QA Updated'],'updated.pdf',{type:'application/pdf'}));
 assert.equal((await req('/api/merchants/application',fd,false,'PUT')).status,200);
 assert.equal((await req('/api/merchants/application',fd,false,'PUT')).status,409);
 assert.equal((await req('/api/admin/merchants',{id,action:'approve'},true)).status,200);
 assert.equal((await req('/api/admin/merchants',{id,action:'approve'},true)).status,409);
 assert.equal((await db.prepare("SELECT COUNT(*) n FROM merchants WHERE status='active'").first()).n,1);
 assert.equal((await req('/api/merchants/application',{id,accessToken:token,action:'password',password:'test-password-123'})).status,200);
 assert.equal((await req('/api/merchant/auth',{email:'qa@example.invalid',password:'test-password-123'})).status,200);
 await db.prepare("UPDATE merchants SET status='pending' WHERE email='qa@example.invalid'").run();
 assert.equal((await req('/api/merchants/application',{id,accessToken:token,action:'password',password:'test-password-456'})).status,409);
 await db.prepare("UPDATE merchants SET status='active' WHERE email='qa@example.invalid'").run();

 detail=(await req('/api/admin/merchants?id='+id,null,true)).body.application;assert.equal(detail.history.length,3);assert.ok(detail.history.find(h=>h.actor==='admin@example.invalid'));assert.ok(detail.history.find(h=>h.notification==='Integrasi email diperlukan'));
 const other=await seed('unverified@example.invalid',false);assert.equal((await req('/api/admin/merchants',{id:other,action:'approve'},true)).status,400);assert.equal((await req('/api/admin/merchants',{id:other,action:'reject',note:'Data tidak valid'},true)).status,200);
 assert.equal((await req('/api/admin/merchants',{id:other,action:'approve'},true)).status,409);
 // Email-verified recovery rotates access and consumes its single-use verification.
 const challengeId=crypto.randomUUID(),vt=crypto.randomUUID()+crypto.randomUUID(),stamp=new Date().toISOString();
 await db.prepare('INSERT INTO merchant_email_verifications(challenge_id,email,code_hash,code_expires_at,created_at,verified_at,token_hash,token_expires_at) VALUES (?,?,?,?,?,?,?,?)').bind(challengeId,'qa@example.invalid','',stamp,stamp,stamp,await hash(vt),new Date(Date.now()+60000).toISOString()).run();
 const recovered=await req('/api/merchants/application',{action:'recover',challengeId,verificationToken:vt});assert.equal(recovered.status,200);
 assert.equal((await req('/api/merchants/application',{action:'recover',challengeId,verificationToken:vt})).status,403);
 assert.equal((await req('/api/merchants/application',{id,accessToken:token})).status,403);
 assert.equal((await req('/api/merchants/application',{id,accessToken:recovered.body.accessToken})).status,200);
 console.log('PASS: admin authorization, private document download, registration details, required review notes, revision/resubmission, rejected and unverified activation blocked, atomic single activation, audit identity/time, honest email status, merchant password setup/login.');
} finally {await mf.dispose()}
