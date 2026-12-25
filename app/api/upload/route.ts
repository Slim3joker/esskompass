import {tokenUser} from "@/lib/tokens";
import {saveUpload} from "@/lib/uploads";
import {limited,tooMany} from "@/lib/rate-limit";

export const runtime="nodejs";
export const dynamic="force-dynamic";
// Rohes Bild im Body, Anmeldung nur per Bearer-Schlüssel (für KI-Assistenten).
export async function POST(req:Request){
 const user=tokenUser(req);
 if(!user)return Response.json({error:"Schlüssel fehlt oder ist ungültig."},{status:401});
 if(limited(user,"upload",10))return tooMany();
 const type=(req.headers.get("content-type")||"").split(";")[0].trim();
 if(Number(req.headers.get("content-length")||0)>5_000_000)return Response.json({error:"Bitte ein Foto bis 5 MB schicken."},{status:413});
 const reader=req.body?.getReader();if(!reader)return Response.json({error:"Kein Foto im Aufruf."},{status:400});
 const chunks:Uint8Array[]=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>5_000_000){await reader.cancel();return Response.json({error:"Bitte ein Foto bis 5 MB schicken."},{status:413});}chunks.push(value);}}finally{reader.releaseLock();}
 try{return Response.json({uploadId:await saveUpload(user,new Uint8Array(Buffer.concat(chunks)),type)},{headers:{"Cache-Control":"no-store"}});}
 catch(e){return Response.json({error:e instanceof Error&&/^Bitte/.test(e.message)?e.message:"Das Foto konnte nicht gespeichert werden."},{status:400});}
}
