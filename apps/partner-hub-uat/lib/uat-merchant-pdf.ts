import {env} from 'cloudflare:workers';
import rows from './partner-hub-pdf-source.json';
import {hubStorage,hubBackup,norm} from './partner-hub';
const sourceHash='185201000abb4ffa9ee1d21a987bc32282f56a967c9ff8e1c4a63cb87650f129';
export async function importUatMerchantPdf(){
 if(env.UAT_MODE!=='true')throw Error('PDF import is UAT-only');
 const db=await hubStorage(),key='uat.pdf.import.'+sourceHash;
 if(await db.prepare('SELECT key FROM site_content WHERE key=?').bind(key).first())return;
 if(rows.length!==111||new Set(rows.map(r=>norm(r.name))).size!==111)throw Error('PDF row validation failed');
 const backup=await hubBackup({id:0,name:'UAT PDF Import',role:'Super Admin',manage:true,admin:true});
 const existing=(await db.prepare('SELECT id,normalized_name,body FROM partner_hub_entries').all<{id:string;normalized_name:string;body:string}>()).results;
 const time=new Date().toISOString(),statements=[];
 for(const r of rows){
  const match=existing.find(e=>e.normalized_name===norm(r.name));
  const id=match?.id||'pdf-2025-'+String(r.id).padStart(3,'0');
  const source={type:'merchant_pdf',file:'REKAP EASYTICKET.ID - ALL MERCHANT(4).pdf',sha256:sourceHash,row:r.id,period:'2025'};
  const history={status2025:r.old,dealDate:r.deal,promo:r.promo,marketing:{group:r.group,content:r.content,banner:r.banner,acquisition:r.acquisition,share:r.share,shareMerchant:r.shareMerchant},remarks:r.remarks};
  if(match){statements.push(db.prepare("UPDATE partner_hub_entries SET body=json_set(body,'$.history',json(?),'$.source',json(?)),version=version+1,updated_at=? WHERE id=?").bind(JSON.stringify(history),JSON.stringify(source),time,id));}
  else statements.push(db.prepare("INSERT INTO partner_hub_entries(id,normalized_name,legacy_id,owner_id,stage,kind,body,updated_at) VALUES(?,?,?,NULL,'Unassigned','reactivation',?,?)").bind(id,norm(r.name),r.id,JSON.stringify({name:r.name,area:r.area,category:r.category,history,source,contactName:'',contactPhone:'',parentPartner:'',note:'',nextFollowup:'',marketing:{}}),time));
  statements.push(db.prepare('INSERT INTO partner_hub_audit(id,entry_id,actor,action,note,created_at) VALUES(?,?,?,?,?,?)').bind(crypto.randomUUID(),id,'UAT PDF Import','import_pdf',JSON.stringify({note:'Data arsip 2025 dari PDF. Belum merupakan verifikasi reaktivasi terbaru.',row:r.id,sourceHash}),time));
 }
 statements.push(db.prepare("INSERT INTO site_content(key,title,body,updated_at) VALUES(?,'111 merchant PDF · UAT',?,?)").bind(key,JSON.stringify({count:111,sourceHash,backup,importedAt:time}),time));
 await db.batch(statements);
}
