import {z} from "zod";
import {user,error,origin} from "@/lib/storage";
import {repeatMeal} from "@/lib/entry";
import {limited,tooMany} from "@/lib/rate-limit";

export const runtime="nodejs";
export const dynamic="force-dynamic";
// „Nochmal heute“ und „Zuletzt gegessen“: eine vorhandene Mahlzeit ohne KI noch einmal eintragen.
const schema=z.object({id:z.string().uuid(),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),time:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),key:z.string().max(100).optional()}).strict();
export async function POST(req:Request){
 try{
  origin(req);const u=user(req);
  if(limited(u,"repeat"))return tooMany();
  const p=schema.safeParse(await req.json().catch(()=>null));
  if(!p.success)return Response.json({error:"Ungültige Eingabe."},{status:400});
  return Response.json(repeatMeal(u,p.data.id,{date:p.data.date,time:p.data.time,clientKey:p.data.key}),{headers:{"Cache-Control":"no-store"}});
 }catch(err){
  const m=err instanceof Error?err.message:"";
  if(m.startsWith("Diese Mahlzeit"))return Response.json({error:m},{status:409});
  if(/^(Bitte|Eintrag)/.test(m))return Response.json({error:m},{status:422});
  return error(err);
 }
}
