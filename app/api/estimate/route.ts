import {z} from "zod";
import {user,error,origin} from "@/lib/storage";
import {berlinNow} from "@/lib/entry";
import {acceptTarget,resetTarget} from "@/lib/estimate-store";
import {limited,tooMany} from "@/lib/rate-limit";

export const runtime="nodejs";
export const dynamic="force-dynamic";
// Tagesziel aus den eigenen Einträgen: Vorschlag bestätigen oder zum Formelziel zurück. Nichts ändert sich von selbst.
const schema=z.discriminatedUnion("action",[
 z.object({action:z.literal("accept"),kcal:z.number().int().min(500).max(10000)}).strict(),
 z.object({action:z.literal("reset")}).strict(),
]);
export async function POST(req:Request){try{
 origin(req);const u=user(req);
 if(limited(u,"estimate"))return tooMany();
 const p=schema.safeParse(await req.json().catch(()=>null));
 if(!p.success)return Response.json({error:"Ungültige Eingabe."},{status:400});
 const today=berlinNow(new Date()).date;
 if(p.data.action==="reset")resetTarget(u,today);
 else if(!acceptTarget(u,today,p.data.kcal))return Response.json({error:"Der Vorschlag hat sich inzwischen geändert. Bitte sieh ihn dir noch einmal an."},{status:409});
 return Response.json({ok:true},{headers:{"Cache-Control":"no-store"}});
}catch(e){return error(e);}}
