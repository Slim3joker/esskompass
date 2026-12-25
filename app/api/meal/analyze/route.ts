import {z} from "zod";
import {user,error,origin} from "@/lib/storage";
import {analyzeDescription,PhotoAnalysisError,requireProvider} from "@/lib/photo-analysis-server";
import {aiStatus} from "@/lib/photo-provider";

export const runtime="nodejs";
const state=globalThis as typeof globalThis&{descriptionAnalysisLimits?:Map<string,{started:number,count:number,busy:boolean}>};
const limits=state.descriptionAnalysisLimits??=new Map();
const inputSchema=z.object({description:z.string().trim().min(3).max(2000)}).strict();
export async function GET(req:Request){try{user(req);const ai=aiStatus();return Response.json({available:ai.state==="ready",provider:ai.state==="ready"?ai.provider:""},{headers:{"Cache-Control":"no-store"}});}catch(e){return error(e);}}
export async function POST(req:Request){
 let release:(()=>void)|undefined;
 try{
  origin(req);const u=user(req),settings=requireProvider();
  if(!req.headers.get("content-type")?.startsWith("application/json"))throw new PhotoAnalysisError("Bitte die Essensbeschreibung als Text senden.",400);
  const reader=req.body?.getReader();if(!reader)throw new PhotoAnalysisError("Bitte beschreibe deine Mahlzeit.",400);
  const chunks:Uint8Array[]=[];let size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>12000){await reader.cancel();throw new PhotoAnalysisError("Die Beschreibung ist zu lang. Bitte auf 2000 Zeichen kürzen.",413);}chunks.push(value);}}finally{reader.releaseLock();}
  let input;try{input=inputSchema.parse(JSON.parse(Buffer.concat(chunks).toString("utf8")));}catch{throw new PhotoAnalysisError("Bitte beschreibe deine Mahlzeit mit 3 bis 2000 Zeichen.",400);}
  const now=Date.now();let limit=limits.get(u);
  if(limit?.busy)throw new PhotoAnalysisError("Eine Beschreibung wird bereits ausgewertet. Bitte kurz warten.",429);
  if(!limit||now-limit.started>60000){limit={started:now,count:0,busy:false};limits.set(u,limit);}
  if(limit.count>=6)throw new PhotoAnalysisError("Bitte kurz warten. Es sind bis zu sechs KI-Eingaben pro Minute möglich.",429);
  limit.count++;limit.busy=true;release=()=>{limit.busy=false;};
  const analysis=await analyzeDescription(input.description,settings);
  return Response.json({analysis},{headers:{"Cache-Control":"no-store"}});
 }catch(e){if(e instanceof PhotoAnalysisError)return Response.json({error:e.message},{status:e.status,headers:{"Cache-Control":"no-store"}});return error(e);}
 finally{release?.();}
}
