import html from "../site-pages/home.html?raw";
import {getDb} from "../db";
import {siteContent} from "../db/schema";
import {eq} from "drizzle-orm";
export async function GET(){
 let output=html;
 try{const [row]=await getDb().select().from(siteContent).where(eq(siteContent.key,"home.header_images")).limit(1);const images=JSON.parse(row?.body||"{}").images;
 if(Array.isArray(images)){const valid=images.filter((v:unknown)=>typeof v==='string'&&/^\/media\/[a-f0-9-]+\.(?:jpe?g|png|webp|avif)$/i.test(v)).slice(0,12);if(valid.length)output=output.replace("<!-- GONDOLA_CMS_SLIDES -->",valid.map((url:string)=>`<div class="gondola-panorama" hidden style="background-image:url('${url}')"></div>`).join(""));}}catch{}
 return new Response(output,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}});
}
