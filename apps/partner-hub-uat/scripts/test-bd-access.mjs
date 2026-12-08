import { Miniflare } from 'miniflare';
import { readFile, readdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const root = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const paths = (await readdir(root + '/dist/server', { recursive: true })).filter(p => p.endsWith('.js')).sort((a, b) => a === 'index.js' ? -1 : b === 'index.js' ? 1 : a.localeCompare(b));
const mf = new Miniflare({ modules: paths.map(p => ({ type: 'ESModule', path: root + '/dist/server/' + p })), modulesRoot: root + '/dist/server', compatibilityDate: '2026-05-15', compatibilityFlags: ['nodejs_compat'], d1Databases: ['DB'], r2Buckets: ['BUCKET'], bindings: {ADMIN_EMAIL:'admin@example.invalid'} });
const origin = 'https://merchant.test';
async function passwordHash(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, key, 256);
  return `pbkdf2$100000$${Buffer.from(salt).toString('hex')}$${Buffer.from(bits).toString('hex')}`;
}
async function api(path, method = 'GET', body, cookie = '') {
  const response = await mf.dispatchFetch(origin + path, { method, headers: { origin, 'Content-Type': 'application/json', cookie }, body: body ? JSON.stringify(body) : undefined });
  return { status: response.status, data: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] };
}
const signIn = (email, password, role = 'admin') => api('/api/merchant/auth', 'POST', { email, password, role });
try {
  const db = await mf.getD1Database('DB');
  for (const name of (await readdir(root + '/drizzle')).filter(n => n.endsWith('.sql')).sort()) for (const statement of (await readFile(root + '/drizzle/' + name, 'utf8')).split('--> statement-breakpoint').map(s => s.trim()).filter(Boolean)) await db.prepare(statement).run();
  for (const id of [1,2]) {
    await db.prepare("INSERT INTO sales_users(id,full_name,email,password_hash) VALUES(?,?,?,'unused')").bind(id,'BD '+id,'bd'+id+'@example.invalid').run();
    const token='qa-bd-'+id;
    const digest=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))).toString('hex');
    await db.prepare('INSERT INTO bd_sessions(sales_user_id,token_hash,expires_at) VALUES(?,?,?)').bind(id,digest,'2099-01-01T00:00:00Z').run();
    await db.prepare('INSERT INTO merchant_leads(sales_user_id,business_name) VALUES(?,?)').bind(id,'Private lead '+id).run();
    await db.prepare("INSERT INTO sales_commissions(sales_user_id,merchant_id,event_key,type,amount) VALUES(?,1,?,'merchant',?)").bind(id,'qa-'+id,id*100000).run();
  }
  assert.equal((await api('/api/bd/portal')).status,401);
  for(const id of [1,2]) {
    const cookie='et_bd_session=qa-bd-'+id;
    const r=await api('/api/bd/portal','GET',null,cookie);
    assert.equal(r.status,200);assert.equal(r.data.leads.length,1);assert.equal(r.data.leads[0].salesUserId,id);
    assert.equal(r.data.commissions.length,1);assert.equal(r.data.commissions[0].salesUserId,id);
    assert.deepEqual(r.data.leaderboard.map(x=>x.id),[id]);
    assert.equal((await api('/api/admin/platform','GET',null,cookie)).status,401);
    assert.equal((await api('/api/merchant/portal','GET',null,cookie)).status,401);
  }
  const ownCookie='et_bd_session=qa-bd-1';
  const ownLead=await db.prepare('SELECT id FROM merchant_leads WHERE sales_user_id=1').first();
  const otherLead=await db.prepare('SELECT id FROM merchant_leads WHERE sales_user_id=2').first();
  assert.equal((await api('/api/bd/leads','PUT',{id:ownLead.id,status:'meeting',notes:'Follow up meeting'},ownCookie)).status,200);
  const after=(await api('/api/bd/portal','GET',null,ownCookie)).data.leads[0];assert.equal(after.status,'meeting');assert.equal(after.notes,'Follow up meeting');
  assert.equal((await api('/api/bd/leads','PUT',{id:ownLead.id,status:'proposal'},ownCookie)).status,200);
  assert.equal((await api('/api/bd/portal','GET',null,ownCookie)).data.leads[0].notes,'Follow up meeting');
  assert.equal((await api('/api/bd/leads','PUT',{id:otherLead.id,status:'meeting'},ownCookie)).status,404);
  assert.equal((await api('/api/bd/leads','PUT',{id:ownLead.id,status:'won'},ownCookie)).status,400);
  const admin=await mf.dispatchFetch(origin+'/api/admin/platform',{headers:{origin,'oai-authenticated-user-email':'admin@example.invalid'}});assert.equal(admin.status,200);
  const all=await admin.json();assert.equal(all.merchantLeads.length,2);assert.equal(all.merchantLeads.find(l=>l.id===ownLead.id).status,'proposal');assert.equal(all.merchantLeads.find(l=>l.id===ownLead.id).notes,'Follow up meeting');
  await db.prepare("UPDATE merchant_leads SET status='won' WHERE id=?").bind(ownLead.id).run();
  assert.equal((await api('/api/bd/leads','PUT',{id:ownLead.id,status:'new'},ownCookie)).status,404);
  const noOrigin=await mf.dispatchFetch(origin+'/api/bd/leads',{method:'PUT',headers:{cookie:ownCookie,'Content-Type':'application/json'},body:JSON.stringify({id:ownLead.id,status:'new'})});assert.equal(noOrigin.status,403);
  console.log('PASS: Kanban stage/notes persistence, admin sees both BD pipelines and latest updates, foreign lead denied, won stage admin-only and immutable for BD, origin validation.');
  console.log('PASS: BD session isolation for leads, commissions and summary; BD denied admin and merchant APIs; anonymous denied.');
} finally { await mf.dispose(); }
