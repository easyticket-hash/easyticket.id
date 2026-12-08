import { Miniflare } from 'miniflare';
import { readFile, readdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const root = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const paths = (await readdir(root + '/dist/server', { recursive: true })).filter(p => p.endsWith('.js'));
paths.sort((a, b) => a === 'index.js' ? -1 : b === 'index.js' ? 1 : a.localeCompare(b));
const otpService = async (request) => {
  const { code } = await request.json();
  if (new URL(request.url).pathname.endsWith('/request')) return Response.json({ok:true});
  return code === '123456'
    ? Response.json({ok:true,verificationToken:'a'.repeat(64)})
    : Response.json({ok:false},{status:400});
};
const mf = new Miniflare({ modules: paths.map(p => ({ type: 'ESModule', path: root + '/dist/server/' + p })), modulesRoot: root + '/dist/server', compatibilityDate: '2026-05-15', compatibilityFlags: ['nodejs_compat'], d1Databases: ['DB'], r2Buckets: ['BUCKET'], outboundService: otpService });
const origin = 'https://merchant.test';
try {
  const db = await mf.getD1Database('DB');
  for (const name of (await readdir(root + '/drizzle')).filter(n => n.endsWith('.sql')).sort()) {
    for (const statement of (await readFile(root + '/drizzle/' + name, 'utf8')).split('--> statement-breakpoint').map(s => s.trim()).filter(Boolean)) await db.prepare(statement).run();
  }
  async function json(body) {
    const response = await mf.dispatchFetch(origin + '/api/merchants/email', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  }
  assert.equal((await json({ action: 'send', email: 'bad-email' })).status, 400);
  const sentOtp = await json({ action: 'send', email: 'qa@example.invalid' });
  assert.equal(sentOtp.status, 200);
  const { challengeId } = sentOtp.body;
  assert.equal((await json({ action: 'confirm', email: 'different@example.invalid', challengeId, code: '123456' })).status, 400);
  assert.equal((await json({ action: 'confirm', email: 'qa@example.invalid', challengeId, code: '000000' })).status, 400);
  const verified = await json({ action: 'confirm', email: 'qa@example.invalid', challengeId, code: '123456' });
  assert.equal(verified.body.verified, true);
  assert.equal((await json({ action: 'confirm', email: 'qa@example.invalid', challengeId, code: '123456' })).status, 400);
  const key = crypto.randomUUID(), token = crypto.randomUUID() + crypto.randomUUID();
  function form(opts = {}) {
    const fd = new FormData();
    for (const [k, v] of Object.entries({ businessName: 'QA Merchant', contactName: 'QA PIC', email: 'qa@example.invalid', whatsapp: '+628123456789', businessType: 'Destinasi wisata', province: 'Bali', city: 'Kabupaten Badung', consent: 'true', submissionKey: key, accessToken: token, referral: 'TEST-REF', marketingBd: 'QA BD', emailChallengeId: challengeId, emailVerificationToken: verified.body.verificationToken, ...opts })) fd.set(k, v);
    return fd;
  }
  async function post(fd) {
    const request = new Request(origin + '/api/merchants', { method: 'POST', headers: { origin }, body: fd });
    const r = await mf.dispatchFetch(request.url, { method: 'POST', headers: request.headers, body: await request.arrayBuffer() });
    return { status: r.status, body: await r.json() };
  }
  assert.equal((await post(form({ city: 'Kota Makassar' }))).status, 400);
  assert.equal((await post(form({ emailVerificationToken: '' }))).status, 400);
  assert.equal((await post(form({ email: 'changed@example.invalid' }))).status, 400);
  const badFile = form(); badFile.append('documents', new File(['fake-pdf'], 'fake.pdf', { type: 'application/pdf' }));
  assert.equal((await post(badFile)).status, 400);
  const valid = form(); valid.append('documents', new File(['%PDF-1.4\nQA test document'], 'verification.pdf', { type: 'application/pdf' }));
  valid.append('documents', new File(['%PDF-1.4\nSecond test document'], 'second.pdf', { type: 'application/pdf' }));
  const sent = await post(valid); assert.equal(sent.status, 201); assert.equal(sent.body.emailVerified, true);
  assert.equal((await post(valid)).body.id, sent.body.id);
  assert.equal((await post(form({ submissionKey: crypto.randomUUID() }))).status, 400);
  const row = await db.prepare('select * from merchant_registration_details where application_id=?').bind(sent.body.id).first();
  assert.equal(row.province, 'Bali'); assert.equal(row.referral, 'TEST-REF'); assert.equal(row.marketing_bd, ''); assert.ok(row.email_verified_at);
  const docs = JSON.parse(row.documents); assert.equal(docs.length, 2);
  const bucket = await mf.getR2Bucket('BUCKET');
  for (const doc of docs) assert.ok(await bucket.get(doc.key));
  assert.equal((await db.prepare('select count(*) as n from merchant_applications').first()).n, 1);
  assert.equal((await db.prepare('select status from merchant_applications where id=?').bind(sent.body.id).first()).status, 'Menunggu review Admin');
  assert.ok((await db.prepare('select consumed_at from merchant_email_verifications where challenge_id=?').bind(challengeId).first()).consumed_at);
  console.log('PASS: mock VPS email service, wrong/mismatched OTP, verified email before registration, changed email rejection, invalid file/region, private upload, metadata, idempotent retry, single-use token, review status.');
} finally { await mf.dispose(); }
