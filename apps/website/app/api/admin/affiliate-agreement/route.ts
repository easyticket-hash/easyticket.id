import QRCode from "qrcode";
import { database, sameOrigin } from "../../../../lib/affiliate";
import { isAdminRequest } from "../../../../lib/admin-auth";
import { renderAffiliateAgreement, type AffiliateAgreement } from "../../../../lib/affiliate-agreement";

async function storage() {
  const db = database();
  await db.prepare(`CREATE TABLE IF NOT EXISTS affiliate_agreements (
    id INTEGER PRIMARY KEY AUTOINCREMENT, affiliate_id TEXT NOT NULL UNIQUE,
    number TEXT UNIQUE, body TEXT NOT NULL, updated_at TEXT NOT NULL, updated_by TEXT NOT NULL
  )`).run();
  return db;
}

export async function GET(request: Request) {
  if (!isAdminRequest(request)) return Response.json({ error: "Akses Super Admin diperlukan." }, { status: 401 });
  const db = await storage();
  const url = new URL(request.url);
  const row = await db.prepare("SELECT body FROM affiliate_agreements WHERE affiliate_id=?").bind(url.searchParams.get("id") || "").first<{body:string}>();
  if (!row) return Response.json({ error: "Perjanjian belum dibuat." }, { status: 404 });
  const agreement = JSON.parse(row.body) as AffiliateAgreement;
  if (url.searchParams.get("format") !== "print") return Response.json(agreement, { headers: {"Cache-Control":"no-store"} });
  const qr = await QRCode.toDataURL(new URL("/r/" + encodeURIComponent(agreement.code) + "/", url.origin).href, { width: 320, margin: 2 });
  return new Response(renderAffiliateAgreement(agreement, url.origin, qr), {
    headers: {"Content-Type":"text/html; charset=utf-8","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"},
  });
}

export async function POST(request: Request) {
  if (!isAdminRequest(request)) return Response.json({ error: "Akses Super Admin diperlukan." }, { status: 401 });
  if (!sameOrigin(request)) return Response.json({ error: "Permintaan tidak valid." }, { status: 403 });
  const body = await request.json().catch(() => null);
  if (!body) return Response.json({ error: "Form tidak valid." }, { status: 400 });
  const clean = (key:string, max=200) => typeof body[key] === "string" ? body[key].trim().slice(0,max) : "";
  const id = clean("affiliateId",36), type = clean("type");
  const value = Number(body.value);
  const date = clean("date",10);
  const company = clean("company"), companyAddress = clean("companyAddress",400);
  const companyRepresentative = clean("companyRepresentative"), companyPosition = clean("companyPosition");
  const payoutTerms = clean("payoutTerms",700), duration = clean("duration",400);
  if (!id || !["percent","fixed"].includes(type) || !Number.isSafeInteger(value) || value < 1 ||
    value > (type === "percent" ? 10000 : 100000000) || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(Date.parse(date)) || (Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10) !== date) ||
    !company || !companyAddress || !companyRepresentative || !companyPosition || !payoutTerms || !duration)
    return Response.json({error:"Lengkapi data para pihak, tanggal, komisi, masa berlaku dan ketentuan pencairan."},{status:400});
  const db = await storage();
  const account = await db.prepare("SELECT id,name,email,code FROM affiliates WHERE id=?").bind(id).first<any>();
  if (!account) return Response.json({error:"Akun affiliate tidak ditemukan."},{status:404});
  const stamp = new Date().toISOString();
  const actor = request.headers.get("oai-authenticated-user-email") || "Super Admin";
  await db.prepare("INSERT OR IGNORE INTO affiliate_agreements(affiliate_id,body,updated_at,updated_by) VALUES(?,'{}',?,?)").bind(id,stamp,actor).run();
  await db.prepare("UPDATE affiliate_agreements SET number=coalesce(number,?) WHERE affiliate_id=?")
    .bind(`AF-ET-${date.slice(0,4)}-` + String((await db.prepare("SELECT id FROM affiliate_agreements WHERE affiliate_id=?").bind(id).first<{id:number}>())!.id).padStart(4,"0"),id).run();
  const row = await db.prepare("SELECT id,number FROM affiliate_agreements WHERE affiliate_id=?").bind(id).first<{id:number;number:string|null}>();
  const number = row!.number || `AF-ET-${date.slice(0,4)}-${String(row!.id).padStart(4,"0")}`;
  const agreement:AffiliateAgreement = {
    number,date,affiliateId:id,name:account.name,email:account.email,code:account.code,
    company,companyAddress,companyRepresentative,companyPosition,
    affiliateAddress:clean("affiliateAddress",400),affiliatePhone:clean("affiliatePhone",35),
    type:type as "percent"|"fixed",value,payoutTerms,duration,notes:clean("notes",700),
  };
  await db.batch([
    db.prepare("UPDATE affiliate_agreements SET number=?,body=?,updated_at=?,updated_by=? WHERE affiliate_id=?").bind(number,JSON.stringify(agreement),stamp,actor,id),
    db.prepare("UPDATE affiliates SET commission_type=?,commission_value=?,agreement=? WHERE id=?").bind(type,value,number,id),
    db.prepare("INSERT INTO affiliate_audit VALUES (?,?,?,?,?,?)").bind(crypto.randomUUID(),actor,"agreement_generated",id,JSON.stringify(agreement),stamp),
  ]);
  return Response.json({ok:true,number,url:`/api/admin/affiliate-agreement?id=${encodeURIComponent(id)}&format=print`});
}
