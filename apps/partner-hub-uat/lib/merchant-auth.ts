import { and, eq } from "drizzle-orm";
import { getDb } from "../db";
import { destinations, merchants, merchantSessions, merchantStaff } from "../db/schema";

const COOKIE = "et_merchant_session";
// Cloudflare Workers' Web Crypto PBKDF2 implementation rejects counts above 100,000.
// Keep the encoded count in the stored hash so verification remains self-describing.
const PASSWORD_HASH_ITERATIONS = 100000;
const encoder = new TextEncoder();
const toHex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
export async function digest(value: string) { return toHex(await crypto.subtle.digest("SHA-256", encoder.encode(value))); }
export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: PASSWORD_HASH_ITERATIONS, hash: "SHA-256" }, key, 256);
  return `pbkdf2$${PASSWORD_HASH_ITERATIONS}$${toHex(salt.buffer)}$${toHex(bits)}`;
}
export async function verifyPassword(password: string, stored: string) {
  const [algorithm, rounds, saltHex, expected] = stored.split("$");
  if (algorithm !== "pbkdf2" || !Number(rounds) || !saltHex || !expected) return false;
  const salt = new Uint8Array(saltHex.match(/.{2}/g)?.map((byte) => parseInt(byte, 16)) ?? []);
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: Number(rounds), hash: "SHA-256" }, key, 256);
  return toHex(bits) === expected;
}
function cookieValue(request: Request) {
  return request.headers.get("cookie")?.split(";").map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) ?? "";
}
export function sessionCookie(token: string) { return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=604800`; }
export function clearSessionCookie() { return `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`; }
export function merchantOrigin(request: Request) {
  return request.headers.get("origin") === new URL(request.url).origin;
}
export function parseDestinationIds(value: string): number[] {
  try { const ids=JSON.parse(value);return Array.isArray(ids)?[...new Set(ids.filter((id:unknown):id is number=>typeof id==="number"&&Number.isSafeInteger(id)&&id>0))]:[]; } catch { return []; }
}
// Automatic scope uses the existing field; legacy explicit assignments stay restricted.
export const MERCHANT_DESTINATION_SCOPE = '{"scope":"merchant"}';
export async function getMerchantActor(request: Request) {
  const token = cookieValue(request);
  if (!token || token.length > 200) return null;
  const tokenHash = await digest(token);
  const [row] = await getDb().select({ session: merchantSessions, merchant: merchants }).from(merchantSessions)
    .innerJoin(merchants, eq(merchantSessions.merchantId, merchants.id)).where(eq(merchantSessions.tokenHash, tokenHash)).limit(1);
  if (!row || row.session.expiresAt <= new Date().toISOString() || row.merchant.status !== "active") return null;
  if (row.session.staffId) {
    const [staff] = await getDb().select().from(merchantStaff).where(and(eq(merchantStaff.id, row.session.staffId), eq(merchantStaff.merchantId, row.merchant.id))).limit(1);
    if (!staff || staff.status !== "active") return null;
    const allowedDestinationIds = staff.destinationIds === MERCHANT_DESTINATION_SCOPE
      ? (await getDb().select({id:destinations.id}).from(destinations).where(eq(destinations.merchantId,row.merchant.id))).map(place=>place.id)
      : parseDestinationIds(staff.destinationIds);
    return { ...row.merchant, role: "checkin" as const, staffId: staff.id, actorName: staff.fullName, actorEmail: staff.email, allowedDestinationIds, mustChangePassword: !!staff.mustChangePassword };
  }
  return { ...row.merchant, role: "admin" as const, staffId: null, actorName: row.merchant.contactName || row.merchant.businessName, actorEmail: row.merchant.email, allowedDestinationIds: [] as number[], mustChangePassword: false };
}

// All existing business/financial APIs remain admin-only by default.
export async function getMerchantSession(request: Request) {
  const actor = await getMerchantActor(request);
  return actor?.role === "admin" ? actor : null;
}
