import { env } from 'cloudflare:workers';
import { createHmac, timingSafeEqual } from 'node:crypto';
export const uatCookieName='et_uat_admin';
export function uatAdminToken(){if(!env.UAT_SESSION_KEY)throw Error('UAT session key missing');const value=Buffer.from(JSON.stringify({role:'Super Admin',expires:Date.now()+8*3600000})).toString('base64url');return value+'.'+createHmac('sha256',env.UAT_SESSION_KEY).update(value).digest('hex');}
export function isUatAdmin(request:Request){if(env.UAT_MODE!=='true'||!env.UAT_SESSION_KEY)return false;const token=request.headers.get('cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith(uatCookieName+'='))?.slice(uatCookieName.length+1)||'';if(token.length>500)return false;const [payload,mac]=token.split('.');if(!payload||!/^[a-f0-9]{64}$/.test(mac||''))return false;const actual=createHmac('sha256',env.UAT_SESSION_KEY).update(payload).digest();if(!timingSafeEqual(actual,Buffer.from(mac,'hex')))return false;try{const value=JSON.parse(Buffer.from(payload,'base64url').toString());return value.role==='Super Admin'&&value.expires>Date.now();}catch{return false;}}
export const adminUatCookie=(value:string)=>`${uatCookieName}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=28800`;
export const clearUatAdminCookie=()=>`${uatCookieName}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
