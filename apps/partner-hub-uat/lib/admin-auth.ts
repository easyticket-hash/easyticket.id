import {isUatAdmin} from './uat-auth';
import { env } from "cloudflare:workers";

export function isAdminIdentity(userId: string | null, email: string | null) {
  const idMatches = Boolean(userId && env.ADMIN_USER_ID && userId === env.ADMIN_USER_ID);
  const emailMatches = Boolean(email && env.ADMIN_EMAIL && email.trim().toLowerCase() === env.ADMIN_EMAIL.trim().toLowerCase());
  const additionalEmailMatches = Boolean(
    userId && email && env.ADDITIONAL_ADMIN_EMAIL &&
    email.trim().toLowerCase() === env.ADDITIONAL_ADMIN_EMAIL.trim().toLowerCase()
  );
  return idMatches || emailMatches || additionalEmailMatches;
}

export function isAdminRequest(request: Request) {
  if(env.UAT_MODE==='true')return isUatAdmin(request);
  const userId = request.headers.get("oai-authenticated-user-id");
  const email = request.headers.get("oai-authenticated-user-email");
  return isAdminIdentity(userId, email);
}
