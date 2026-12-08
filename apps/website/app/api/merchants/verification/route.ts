import { and, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "../../../../db";
import { merchantApplications, merchantRegistrationDetails as details } from "../../../../db/schema";
import { digest } from "../../../../lib/merchant-auth";
import { sameOrigin, sendMerchantCode } from "../../../../lib/merchant-registration";
export async function POST(request:Request){
 if(!sameOrigin(request))return Response.json({error:"Permintaan tidak valid."},{status:403});
 try{
 const body=await request.json() as Record<string,unknown>;
 const id=Number(body.id),token=typeof body.accessToken==="string"?body.accessToken:"";
 if(!Number.isSafeInteger(id)||token.length>200||token.length<32)return Response.json({error:"Pendaftaran tidak valid."},{status:400});
 const db=getDb(), accessHash=await digest(token);
 const [row]=await db.select().from(details).where(and(eq(details.applicationId,id),eq(details.accessHash,accessHash))).limit(1);
 if(!row)return Response.json({error:"Pendaftaran tidak valid."},{status:403});
 if(row.emailVerifiedAt)return Response.json({ok:true,verified:true});
 if(body.code===undefined){const result=await sendMerchantCode(id);return Response.json(result.sent?{ok:true,...result}:{error:result.message},{status:result.sent?200:429});}
 const code=typeof body.code==="string"?body.code:"";
 if(!/^\d{6}$/.test(code))return Response.json({error:"Masukkan kode 6 digit."},{status:400});
 const now=new Date().toISOString();
 if(!row.codeHash||!row.codeExpiresAt||row.codeExpiresAt<=now||row.attempts>=5)return Response.json({error:"Kode kedaluwarsa atau batas percobaan tercapai. Minta kode baru."},{status:400});
 const claimed=await db.update(details).set({attempts:sql`${details.attempts}+1`}).where(and(eq(details.applicationId,id),eq(details.codeHash,row.codeHash),sql`${details.attempts}<5`,isNull(details.emailVerifiedAt))).returning({id:details.applicationId});
 if(!claimed.length)return Response.json({error:"Minta kode baru untuk melanjutkan."},{status:400});
 const nonce=row.codeHash.split(":")[0];
 if(row.codeHash!==nonce+":"+await digest(nonce+":"+code))return Response.json({error:"Kode belum sesuai. Periksa kembali email bisnis."},{status:400});
 const updated=await db.update(details).set({emailVerifiedAt:now,codeHash:null,codeExpiresAt:null}).where(and(eq(details.applicationId,id),eq(details.codeHash,row.codeHash),isNull(details.emailVerifiedAt))).returning({id:details.applicationId});
 if(!updated.length)return Response.json({error:"Kode sudah diganti. Gunakan kode terbaru."},{status:400});
 await db.update(merchantApplications).set({status:"Menunggu review Admin"}).where(and(eq(merchantApplications.id,id),eq(merchantApplications.status,"Menunggu verifikasi email")));
 return Response.json({ok:true,verified:true});
 }catch{return Response.json({error:"Verifikasi belum berhasil. Coba lagi nanti."},{status:503});}
}
