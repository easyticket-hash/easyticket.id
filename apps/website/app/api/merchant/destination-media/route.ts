import { env } from 'cloudflare:workers';
import { and,eq } from 'drizzle-orm';
import { getDb } from '../../../../db';
import { destinations } from '../../../../db/schema';
import { getMerchantSession,merchantOrigin } from '../../../../lib/merchant-auth';
import { readDestinationMedia,saveDestinationMedia } from '../../../../lib/destination-media';
const fail=(error:string,status=400)=>Response.json({error},{status});
export async function POST(request:Request){
 if(!merchantOrigin(request))return fail('Permintaan tidak valid.',403);
 const merchant=await getMerchantSession(request);if(!merchant)return fail('Akses Admin Merchant diperlukan.',401);
 if(!env.BUCKET)return fail('Penyimpanan gambar belum tersedia.',503);
 if(Number(request.headers.get('content-length')||0)>10*1024*1024)return fail('Ukuran gambar maksimal 8 MB.',413);
 let form:FormData;try{form=await request.formData()}catch{return fail('File tidak terbaca.')}
 const [place]=await getDb().select().from(destinations).where(and(eq(destinations.id,Number(form.get('destinationId'))),eq(destinations.merchantId,merchant.id))).limit(1);
 if(!place)return fail('Wisata tidak ditemukan pada akun Anda.',404);
 const kind=form.get('kind');if(kind!=='gallery'&&kind!=='logo'&&kind!=='hero')return fail('Jenis gambar tidak valid.');
 const file=form.get('image');if(!(file instanceof File)||file.size<1||file.size>8*1024*1024)return fail('Pilih gambar dengan ukuran maksimal 8 MB.');
 const bytes=new Uint8Array(await file.arrayBuffer());
 const png=bytes.length>8&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v),jpg=bytes.length>3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
 const tag=(from:number,to:number)=>String.fromCharCode(...bytes.slice(from,to));
 const webp=tag(0,4)==='RIFF'&&tag(8,12)==='WEBP';
 const types:Record<string,[boolean,string]>={'image/jpeg':[jpg,'jpg'],'image/png':[png,'png'],'image/webp':[webp,'webp']};
 const type=types[file.type];if(!type||!type[0])return fail('Gunakan file gambar JPG, PNG, atau WebP yang valid.');
 const {media,raw}=await readDestinationMedia(place);
 if(String(form.get('revision')||'')!==media.revision)return fail('Data gambar berubah. Muat ulang halaman.',409);
 if(kind==='gallery'&&media.gallery.length>=12)return fail('Maksimal 12 foto per wisata. Hapus foto dari galeri sebelum menambahkan.');
 const key=`destinations/${crypto.randomUUID()}.${type[1]}`,url=`/media/${key.split('/')[1]}`;
 await env.BUCKET.put(key,bytes,{httpMetadata:{contentType:file.type,cacheControl:'public, max-age=31536000, immutable'}});
 if(kind==='gallery')media.gallery.push(url);else if(kind==='logo')media.logo=url;
 try{await saveDestinationMedia(place,media,raw,kind==='hero'||(kind==='gallery'&&!place.coverImage)?url:undefined)}catch(e){return fail(e instanceof Error?e.message:'Gambar belum tersimpan.',409)}
 return Response.json({ok:true,url,message:kind==='hero'?'Foto hero diperbarui.':kind==='logo'?'Logo wisata diunggah.':'Foto wisata ditambahkan ke galeri.'});
}
export async function PATCH(request:Request){
 if(!merchantOrigin(request))return fail('Permintaan tidak valid.',403);
 const merchant=await getMerchantSession(request);if(!merchant)return fail('Akses Admin Merchant diperlukan.',401);
 const body=await request.json() as Record<string,unknown>;
 const [place]=await getDb().select().from(destinations).where(and(eq(destinations.id,Number(body.destinationId)),eq(destinations.merchantId,merchant.id))).limit(1);
 if(!place)return fail('Wisata tidak ditemukan pada akun Anda.',404);
 const {media,raw}=await readDestinationMedia(place);
 if(String(body.revision||'')!==media.revision)return fail('Data gambar berubah. Muat ulang halaman.',409);
 let cover:string|undefined;
 if(body.action==='cover'||body.action==='remove'){
  const url=typeof body.url==='string'?body.url:'';
  if(!media.gallery.includes(url))return fail('Foto tidak ditemukan di galeri wisata Anda.',404);
  if(body.action==='cover')cover=url;
  else {media.gallery=media.gallery.filter(s=>s!==url);if(place.coverImage===url)cover=media.gallery[0]||'';}
 }else if(body.action==='removeLogo')media.logo='';
 else return fail('Tindakan tidak tersedia.');
 try{await saveDestinationMedia(place,media,raw,cover)}catch(e){return fail(e instanceof Error?e.message:'Perubahan belum tersimpan.',409)}
 return Response.json({ok:true,message:body.action==='cover'?'Foto utama diperbarui.':body.action==='removeLogo'?'Logo dilepas dari wisata.':'Foto dihapus dari galeri. File lama dan riwayat tetap tersimpan.'});
}
