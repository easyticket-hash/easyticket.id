import snapshot from './production-catalog-snapshot.json';
import pdf from './partner-hub-pdf-source.json';
// Suggestions only: different names never silently establish a canonical ID.
const suggestions:Record<number,number>={1:2,8:9,21:22,24:1,26:26,34:34,71:62,99:86,100:84,101:82,102:80,103:78,104:76,105:74,106:72,107:70,108:68,109:66,111:64};
const normalize=(value:string)=>value.toLowerCase().replace(/[^a-z0-9]/g,'');
export function catalogReconciliation(){
 const rows=pdf.map(row=>{
  const direct=snapshot.destinations.filter(d=>normalize(d.name)===normalize(row.name));
  const merchant=snapshot.merchants.filter(m=>normalize(m.name)===normalize(row.name));
  const related=merchant.length===1?snapshot.destinations.filter(d=>d.merchant_id===merchant[0].id):[];
  const match=direct.length===1?direct[0]:related.length===1?related[0]:null;
  const candidate=snapshot.destinations.find(d=>d.id===suggestions[row.id]);
  const state=match?(match.status==='published'?'published':'draft'):candidate?'candidate':merchant.length===1?'account_only':'missing';
  return {pdfId:row.id,name:row.name,area:row.area,state,basis:direct.length===1?'Nama destinasi sama':match?'Nama akun merchant sama; destinasi terhubung melalui Merchant ID':candidate?'Variasi nama; identitas/cabang perlu diverifikasi':'Nama belum ditemukan dalam snapshot produksi',destination:match?{id:match.id,name:match.name,status:match.status,slug:match.slug}:null,candidate:candidate?{id:candidate.id,name:candidate.name,status:candidate.status,slug:candidate.slug}:null};
 });
 const count=(state:string)=>rows.filter(r=>r.state===state).length;
 return {checkedAt:snapshot.checkedAt,source:'Pemeriksaan baca-saja database produksi; snapshot, bukan sinkronisasi live.',production:{accounts:snapshot.merchants.length,destinations:snapshot.destinations.length,published:snapshot.destinations.filter(d=>d.status==='published').length,draft:snapshot.destinations.filter(d=>d.status==='draft').length},counts:{total:rows.length,published:count('published'),draft:count('draft'),candidate:count('candidate'),account_only:count('account_only'),missing:count('missing')},rows};
}
