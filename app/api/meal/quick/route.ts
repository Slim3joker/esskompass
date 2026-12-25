import {z} from "zod";
import {user,error,origin} from "@/lib/storage";
import {enterMeal,confirmDraft} from "@/lib/entry";
import {discardDraft} from "@/lib/drafts";
import {loadUpload,savePhotoForMeal} from "@/lib/uploads";
import {PhotoAnalysisError} from "@/lib/photo-analysis-server";
import {limited,tooMany} from "@/lib/rate-limit";

export const runtime="nodejs";
export const dynamic="force-dynamic";
// Schnell-Eintrag aus der App: Text (diktiert oder getippt) rein, fertige Mahlzeit oder Rückfrage raus.
const entry=z.object({text:z.string().trim().min(2).max(2000),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),time:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),key:z.string().max(100).optional()}).strict();
const confirm=z.object({draftId:z.string().uuid(),answer:z.string().trim().max(1000).optional()}).strict();
export async function POST(req:Request){
 try{
  origin(req);const u=user(req);
  if(Number(req.headers.get("content-length")||0)>8000)return Response.json({error:"Die Beschreibung ist zu lang."},{status:413});
  if(limited(u,"quick",10))return tooMany();
  const body=await req.json().catch(()=>null);
  const c=confirm.safeParse(body);
  // Die Startseite zeigt auch Entwürfe der Assistenten, darum hier mit Foto-Zugriff.
  if(c.success)return Response.json(await confirmDraft(u,c.data.draftId,c.data.answer||undefined,{loadUpload,savePhoto:savePhotoForMeal}),{headers:{"Cache-Control":"no-store"}});
  const e=entry.safeParse(body);
  if(!e.success)return Response.json({error:"Bitte beschreibe, was du gegessen hast."},{status:400});
  return Response.json(await enterMeal({user:u,text:e.data.text,date:e.data.date,time:e.data.time,clientKey:e.data.key,origin:"app"}),{headers:{"Cache-Control":"no-store"}});
 }catch(err){
  if(err instanceof PhotoAnalysisError)return Response.json({error:err.message},{status:err.status});
  const m=err instanceof Error?err.message:"";
  if(m==="AUTH"||m==="ORIGIN")return error(err);
  if(m.startsWith("Diese Mahlzeit"))return Response.json({error:m},{status:409});
  if(/^(Bitte|Entwurf|Foto|Darin|Die KI)/.test(m))return Response.json({error:m},{status:422});
  return error(err);
 }
}
// Offene Rückfrage verwerfen (nur auf ausdrücklichen Wunsch von der Startseite).
export async function DELETE(req:Request){
 try{
  origin(req);const u=user(req),id=z.string().uuid().safeParse(new URL(req.url).searchParams.get("draftId"));
  if(!id.success)return Response.json({error:"Ungültige Eingabe."},{status:400});
  return discardDraft(u,id.data)?Response.json({ok:true}):Response.json({error:"Entwurf nicht gefunden oder schon erledigt."},{status:404});
 }catch(err){return error(err);}
}
