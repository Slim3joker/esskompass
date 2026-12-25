import {z} from "zod";
import {storage,user,error,origin,env,photoKey} from "@/lib/storage";
import {analyzePhoto,PhotoAnalysisError,requireProvider,readPhotoForm,validPhoto} from "@/lib/photo-analysis-server";
import {aiStatus} from "@/lib/photo-provider";

export const runtime="nodejs";
const state=globalThis as typeof globalThis&{photoAnalysisLimits?:Map<string,{started:number,count:number,busy:boolean}>};
const limits=state.photoAnalysisLimits??=new Map();
export async function GET(req:Request){try{user(req);const ai=aiStatus();return Response.json({available:ai.state==="ready",provider:ai.state==="ready"?ai.provider:""},{headers:{"Cache-Control":"no-store"}});}catch(e){return error(e);}}
export async function POST(req:Request){
 let release:(()=>void)|undefined;
 try{
  origin(req);const u=user(req),settings=requireProvider();
  const now=Date.now();let limit=limits.get(u);
  if(limit?.busy)throw new PhotoAnalysisError("Ein Foto wird bereits analysiert. Bitte kurz warten.",429);
  if(!limit||now-limit.started>60000){limit={started:now,count:0,busy:false};limits.set(u,limit);}
  if(limit.count>=6)throw new PhotoAnalysisError("Bitte kurz warten. Es sind bis zu sechs Fotoanalysen pro Minute möglich.",429);
  limit.busy=true;release=()=>{limit.busy=false;};
  const form=await readPhotoForm(req),file=form.get("photo"),hint=form.get("hint")??"";
  if(typeof hint!=="string"||hint.length>500)throw new PhotoAnalysisError("Der Hinweis darf höchstens 500 Zeichen enthalten.",400);
  let bytes:Uint8Array,type:string;
  if(file instanceof File){bytes=new Uint8Array(await file.arrayBuffer());type=file.type;}
  else{
   const id=z.string().uuid().safeParse(form.get("mealId"));
   if(!id.success)throw new PhotoAnalysisError("Bitte ein Foto auswählen.",400);
   const meal=await storage().prepare("SELECT photo FROM meals WHERE id=? AND user=?").bind(id.data,u).first<{photo:number}>();
   const saved=meal?.photo?await env.BUCKET.get(photoKey(u,id.data)):null;
   if(!saved)throw new PhotoAnalysisError("Das Foto wurde nicht gefunden.",404);
   bytes=saved.body;type=saved.httpMetadata.contentType;
  }
  if(!bytes.length||bytes.length>5_000_000||!validPhoto(bytes,type))throw new PhotoAnalysisError("Bitte ein lesbares JPG-, PNG- oder WebP-Foto bis 5 MB wählen.",400);
  limit.count++;
  const analysis=await analyzePhoto(bytes,type,hint,settings);
  return Response.json({analysis},{headers:{"Cache-Control":"no-store"}});
 }catch(e){if(e instanceof PhotoAnalysisError)return Response.json({error:e.message},{status:e.status,headers:{"Cache-Control":"no-store"}});return error(e);}
 finally{release?.();}
}
