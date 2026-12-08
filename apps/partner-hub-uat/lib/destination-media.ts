import { eq, sql } from 'drizzle-orm';
import { getDb } from '../db';
import { destinations, siteContent } from '../db/schema';
import galleries from '../public/destination-galleries.json';
export type DestinationMedia = { gallery: string[]; logo: string; acronym: string; revision: string; managed: boolean };
export const mediaKey=(id:number)=>`destination.media.${id}`;
export function parseDestinationMedia(place:{id:number;slug:string;coverImage:string},raw?:string):DestinationMedia {
  if(raw){try{const x=JSON.parse(raw);if(Array.isArray(x.gallery))return {gallery:x.gallery.filter((s:unknown):s is string=>typeof s==='string').slice(0,12),logo:typeof x.logo==='string'?x.logo:'',acronym:typeof x.acronym==='string'?x.acronym:'',revision:typeof x.revision==='string'?x.revision:'',managed:true};}catch{}}
  const original=(galleries as Record<string,string[]>)[place.slug]||[];
  return {gallery:[...new Set([place.coverImage,...original].filter(Boolean))].slice(0,12),logo:'',acronym:'',revision:'',managed:false};
}
export async function readDestinationMedia(place:{id:number;slug:string;coverImage:string}) {
  const [row]=await getDb().select().from(siteContent).where(eq(siteContent.key,mediaKey(place.id))).limit(1);
  return {media:parseDestinationMedia(place,row?.body),raw:row?.body};
}
export async function saveDestinationMedia(place:{id:number;merchantId:number},media:DestinationMedia,previousRaw:string|undefined,coverImage?:string) {
  const db=getDb(),key=mediaKey(place.id),body=JSON.stringify({...media,managed:true,revision:crypto.randomUUID()}),now=new Date().toISOString();
  const content=db.insert(siteContent).values({key,title:'Media destinasi',body,updatedAt:now}).onConflictDoUpdate({target:siteContent.key,set:{body,updatedAt:now},setWhere:previousRaw===undefined?sql`0`:eq(siteContent.body,previousRaw)}).returning({key:siteContent.key});
  const results=coverImage===undefined?[await content]:await db.batch([content,db.update(destinations).set({coverImage,updatedAt:now}).where(sql`${destinations.id} = ${place.id} AND ${destinations.merchantId} = ${place.merchantId} AND EXISTS (SELECT 1 FROM site_content WHERE key = ${key} AND body = ${body})`)]);
  if(!results[0].length)throw Error('Data foto baru saja berubah. Muat ulang halaman dan coba lagi.');
}
