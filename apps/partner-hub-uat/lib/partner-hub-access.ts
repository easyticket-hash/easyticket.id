import {env} from 'cloudflare:workers';
// Read-only compatibility bridge: legacy BD users are unchanged until enrolled.
export async function hubMembership(userId:number){
 if(!env.DB)return null;
 const exists=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='partner_hub_team'").first();
 if(!exists)return null;
 return env.DB.prepare('SELECT role,active FROM partner_hub_team WHERE sales_user_id=?').bind(userId).first<{role:string;active:number}>();
}
export async function hubLegacyScope(userId:number){
 const member=await hubMembership(userId);if(!member)return null;const db=env.DB;if(!db)return null;
 const exists=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='partner_hub_entries'").first();if(!exists)return new Map<number,number|null>();
 const rows=(await db.prepare('SELECT destination_id,owner_id FROM partner_hub_entries WHERE destination_id IS NOT NULL').all<{destination_id:number;owner_id:number|null}>()).results;
 return new Map(rows.map(r=>[r.destination_id,r.owner_id]));
}
