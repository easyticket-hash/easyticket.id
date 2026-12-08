import {Miniflare} from 'miniflare';import {readFile,readdir} from 'node:fs/promises';import assert from 'node:assert/strict';
const otpService = async (request) => {
  const { code } = await request.json();
  if (new URL(request.url).pathname.endsWith('/request')) return Response.json({ok:true});
  return code === '123456'
    ? Response.json({ok:true,verificationToken:'a'.repeat(64)})
    : Response.json({ok:false},{status:400});
};
const root=new URL('..',import.meta.url).pathname.replace(/\/$/,'');const paths=(await readdir(root+'/dist/server',{recursive:true})).filter(p=>p.endsWith('.js')).sort((a,b)=>a==='index.js'?-1:b==='index.js'?1:a.localeCompare(b));const mf=new Miniflare({modules:paths.map(p=>({type:'ESModule',path:root+'/dist/server/'+p})),modulesRoot:root+'/dist/server',compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],d1Databases:['DB'],r2Buckets:['BUCKET'],outboundService:otpService,bindings:{ADMIN_EMAIL:'admin@example.invalid'}});const origin='https://test.invalid';
async function req(path,body,admin=false){const method=body?'POST':'GET',headers={origin,...(admin?{'oai-authenticated-user-email':'admin@example.invalid'}:{}),...(body?{'content-type':'application/json'}:{})};const r=await mf.dispatchFetch(origin+path,{method,headers,...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,body:await r.json()}}
try{const db=await mf.getD1Database('DB');for(const n of(await readdir(root+'/drizzle')).filter(x=>x.endsWith('.sql')).sort())for(const s of(await readFile(root+'/drizzle/'+n,'utf8')).split('--> statement-breakpoint').map(x=>x.trim()).filter(Boolean))await db.prepare(s).run();
assert.equal((await req('/api/affiliate/apply')).body.emailAvailable,true);assert.equal((await req('/api/admin/affiliate-applications')).status,401);
const base={action:'apply',name:'QA Partner',email:'qa@example.invalid',phone:'081234567890',city:'Denpasar',partnerType:'Creator / Blogger',organization:'@qa',socialUrl:'https://instagram.com/qa',promotion:'Berbagi destinasi melalui konten perjalanan.',consent:true};assert.equal((await req('/api/affiliate/apply',{...base,consent:false})).status,400);const a=await req('/api/affiliate/apply',base);assert.equal(a.status,200);assert.equal(a.body.status,'awaiting_email');assert.equal((await req('/api/affiliate/apply',base)).status,409);assert.equal((await req('/api/affiliate/apply',{action:'send',id:a.body.id,accessToken:a.body.accessToken})).status,200);
assert.equal((await req('/api/affiliate/apply',{action:'verify',id:a.body.id,accessToken:a.body.accessToken,code:'000000'})).status,400);assert.equal((await req('/api/affiliate/apply',{action:'verify',id:a.body.id,accessToken:a.body.accessToken,code:'123456'})).body.verified,true);assert.equal((await req('/api/admin/affiliate-applications',null,true)).body.applications[0].status,'pending');assert.equal((await req('/api/admin/affiliate-applications',{action:'approve',id:a.body.id,password:'test-password-1234'},true)).status,200);const af=await db.prepare('SELECT * FROM affiliates WHERE email=?').bind(base.email).first();assert.equal(af.commission_type,null);assert.equal(af.active,1);assert.equal((await req('/api/affiliate',{action:'login',email:base.email,password:'test-password-1234'})).status,200);
const b=await req('/api/affiliate/apply',{...base,email:'reject@example.invalid'});assert.equal((await req('/api/admin/affiliate-applications',{action:'reject',id:b.body.id},true)).status,400);assert.equal((await req('/api/admin/affiliate-applications',{action:'reject',id:b.body.id,note:'Pengajuan tidak sesuai'},true)).status,200);assert.equal((await req('/api/affiliate/apply',{action:'send',id:b.body.id,accessToken:b.body.accessToken})).status,409);
const old=await req('/api/affiliate/apply',{...base,email:'legacy@example.invalid'});
assert.equal((await req('/api/admin/affiliate-applications',{action:'approve',id:old.body.id,password:'12345678'})).status,401);
assert.equal((await req('/api/admin/affiliate-applications',{action:'approve',id:old.body.id,password:'12345678'},true)).status,200);
assert.equal((await req('/api/admin/affiliate-applications',{action:'approve',id:old.body.id,password:'12345678'},true)).status,400);
const accepted=await db.prepare('SELECT status,email_verified_at FROM affiliate_applications WHERE id=?').bind(old.body.id).first();
assert.equal(accepted.status,'approved');
assert.equal(accepted.email_verified_at,null);
assert.equal((await req('/api/affiliate/apply',{action:'verify_inline',email:'inline@example.invalid',code:'000000'})).status,400);
const proof=await req('/api/affiliate/apply',{action:'verify_inline',email:'inline@example.invalid',code:'123456'});
assert.equal(proof.body.verified,true);
assert.equal((await req('/api/affiliate/apply',{...base,action:'apply_inline',email:'other@example.invalid',verificationToken:proof.body.verificationToken})).status,403);
const registered=await req('/api/affiliate/apply',{...base,action:'apply_inline',email:'inline@example.invalid',verificationToken:proof.body.verificationToken});
assert.equal(registered.status,200);assert.equal(registered.body.status,'pending');
assert.equal((await req('/api/affiliate/apply',{...base,action:'apply_inline',email:'inline@example.invalid',verificationToken:proof.body.verificationToken})).status,409);
console.log('PASS: separate inline OTP verification, email-bound proof, direct admin acceptance without repeat OTP.');
console.log('PASS: application, mock VPS email service, verification guard, wrong/correct code, duplicate, admin-only review, approval + login, unset commission, rejection.');}finally{await mf.dispose();}
