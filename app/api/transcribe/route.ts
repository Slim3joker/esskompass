import {user,error,origin} from "@/lib/storage";
import {transcribe,whisperConfig,TranscribeError,MAX_AUDIO} from "@/lib/transcribe";
import {limited,tooMany} from "@/lib/rate-limit";

export const runtime="nodejs";
export const dynamic="force-dynamic";
// Aufnahme aus der App (roher Ton im Body) → Text. Nur mit Sitzung.
export async function GET(req:Request){try{user(req);return Response.json({available:whisperConfig().available},{headers:{"Cache-Control":"no-store"}});}catch(e){return error(e);}}
export async function POST(req:Request){
 try{
  origin(req);const u=user(req);
  if(limited(u,"transcribe",15))return tooMany();
  if(Number(req.headers.get("content-length")||0)>MAX_AUDIO)return Response.json({error:"Die Aufnahme ist zu lang. Bitte kürzer sprechen."},{status:413});
  const reader=req.body?.getReader();if(!reader)return Response.json({error:"Keine Aufnahme erhalten."},{status:400});
  const chunks:Uint8Array[]=[];let size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>MAX_AUDIO){await reader.cancel();return Response.json({error:"Die Aufnahme ist zu lang. Bitte kürzer sprechen."},{status:413});}chunks.push(value);}}finally{reader.releaseLock();}
  const text=await transcribe(new Uint8Array(Buffer.concat(chunks)),req.headers.get("content-type")||"");
  return Response.json({text},{headers:{"Cache-Control":"no-store"}});
 }catch(e){
  if(e instanceof TranscribeError)return Response.json({error:e.message},{status:e.status});
  return error(e);
 }
}
