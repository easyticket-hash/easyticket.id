export const dynamic = "force-dynamic";
import { env } from 'cloudflare:workers';
import { isAdminRequest } from '../../../../../lib/admin-auth';
import { application } from '../../../../../lib/merchant-review';
export async function GET(request:Request){
 if(!isAdminRequest(request))return new Response('Akses ditolak',{status:403});
 const url=new URL(request.url),row=await application(Number(url.searchParams.get('id'))),index=Number(url.searchParams.get('index'));
 const doc=row?.documents[index];if(!doc||!/^merchant-verification\/[a-f0-9-]+\.(pdf|jpg|png)$/.test(doc.key))return new Response('Tidak ditemukan',{status:404});
 const file=await env.BUCKET!.get(doc.key);if(!file)return new Response('Tidak ditemukan',{status:404});
 return new Response(file.body,{headers:{'Content-Type':doc.type,'Content-Disposition':`attachment; filename="document-${index+1}.${doc.key.split('.').pop()}"`,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"sandbox; default-src 'none'"}});
}
