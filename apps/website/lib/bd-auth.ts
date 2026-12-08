import { hubMembership } from './partner-hub-access';
import { eq } from "drizzle-orm";
import { getDb } from "../db";
import { salesSessions, salesUsers } from "../db/schema";
import { digest } from "./merchant-auth";

const COOKIE = "et_bd_session";
function tokenFrom(request: Request) { return request.headers.get("cookie")?.split(";").map(c=>c.trim()).find(c=>c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length+1) ?? ""; }
export function bdSessionCookie(token: string) { return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=604800`; }
export function clearBdCookie() { return `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`; }
export async function getBdUser(request: Request) {
  const token=tokenFrom(request); if(!token || token.length>200) return null;
  const [row]=await getDb().select({session:salesSessions,user:salesUsers}).from(salesSessions).innerJoin(salesUsers,eq(salesSessions.salesUserId,salesUsers.id)).where(eq(salesSessions.tokenHash,await digest(token))).limit(1);
  if(!row || row.session.expiresAt<=new Date().toISOString() || row.user.status!=="active") return null;
  const membership=await hubMembership(row.user.id);if(membership&&membership.active!==1)return null;
  return row.user;
}
