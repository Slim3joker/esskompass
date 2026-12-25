import {z} from "zod";
import {user,error,origin} from "@/lib/storage";
import {OWNER} from "@/lib/auth";
import {aiStatus} from "@/lib/photo-provider";
import {analyzeDescription,requireProvider,PhotoAnalysisError} from "@/lib/photo-analysis-server";
import {checkWhisper,whisperConfig,TranscribeError} from "@/lib/transcribe";
import {limited,tooMany} from "@/lib/rate-limit";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const noStore={"Cache-Control":"no-store"};
// Was auf dem Server eingerichtet ist. Namen von Variablen und Modellen sieht nur das erste Konto.
export async function GET(req:Request){try{
 const owner=user(req)===OWNER,ai=aiStatus(),whisper=whisperConfig();
 return Response.json({owner,ai:{state:ai.state,provider:ai.provider,variable:owner?ai.variable:""},whisper:{state:whisper.state,model:owner&&whisper.state==="ready"?whisper.model:""}},{headers:noStore});
}catch(e){return error(e);}}
const schema=z.object({check:z.enum(["ai","whisper"])}).strict();
const SAMPLE="ein mittelgroßer Apfel";
// Echter Probelauf über denselben Weg wie ein Eintrag. Gespeichert wird nichts.
export async function POST(req:Request){try{
 origin(req);const u=user(req);
 if(u!==OWNER)return Response.json({error:"Prüfen kann nur das erste Konto."},{status:403});
 const p=schema.safeParse(await req.json().catch(()=>null));
 if(!p.success)return Response.json({error:"Ungültige Eingabe."},{status:400});
 if(limited(u,"setup",5))return tooMany();
 if(p.data.check==="whisper"){
  await checkWhisper();
  return Response.json({ok:true,message:"Der Whisper-Server antwortet und hat das Modell geladen."},{headers:noStore});
 }
 const config=requireProvider(),result=await analyzeDescription(SAMPLE,config);
 const kcal=Math.round(result.items.reduce((sum,i)=>sum+i.grams*i.kcalPer100g/100,0));
 if(!kcal)return Response.json({ok:false,message:`${config.label} antwortet, hat „${SAMPLE}“ aber nicht erkannt. Bitte ein anderes Modell versuchen.`},{headers:noStore});
 return Response.json({ok:true,message:`${config.label} antwortet: „${SAMPLE}“ hat ungefähr ${kcal} kcal.`},{headers:noStore});
}catch(e){
 if(e instanceof PhotoAnalysisError||e instanceof TranscribeError)return Response.json({ok:false,message:e.message},{headers:noStore});
 return error(e);
}}
