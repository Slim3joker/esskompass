import {createHash} from "node:crypto";
import {z} from "zod";
import {storage,user,error,origin} from "@/lib/storage";
import {accounts} from "@/lib/auth";
import {recipeSchema,type Ingredient} from "@/lib/nutrition";
import {limited,tooMany} from "@/lib/rate-limit";
import {withoutEstimateNotes} from "@/lib/photo-analysis";

export const runtime="nodejs";
export const dynamic="force-dynamic";
// „Gemeinsam gekocht“: aus den Zutaten eines Tagebucheintrags wird ein geteiltes Rezept.
// Datum, Uhrzeit, Foto, Ziele und die KI-Notizen zum Eintrag bleiben privat.
const schema=z.object({mealId:z.string().uuid(),amount:z.enum(["pot","portion"]),servings:z.number().finite().min(1).max(100).optional()}).strict().refine(x=>x.amount==="portion"||x.servings!==undefined);
// Dieselbe Mahlzeit ergibt immer dasselbe Rezept: erneutes Teilen ändert es, statt ein zweites anzulegen.
function recipeId(owner:string,mealId:string){const h=createHash("sha256").update("cooked|"+owner+"|"+mealId).digest("hex");return `${h.slice(0,8)}-${h.slice(8,12)}-4${h.slice(13,16)}-8${h.slice(17,20)}-${h.slice(20,32)}`;}
export async function POST(req:Request){try{
 origin(req);const u=user(req);
 if(limited(u,"share"))return tooMany();
 const p=schema.safeParse(await req.json().catch(()=>null));
 if(!p.success)return Response.json({error:"Bitte angeben, ob die Mengen der ganze Topf (für wie viele Portionen) oder deine Portion sind."},{status:400});
 if(accounts().length<2)return Response.json({error:"Es gibt noch kein zweites Konto zum Teilen."},{status:400});
 const db=storage(),row=await db.prepare("SELECT data FROM meals WHERE id=? AND user=?").bind(p.data.mealId,u).first<{data:string}>();
 if(!row)return Response.json({error:"Eintrag nicht gefunden"},{status:404});
 const meal=JSON.parse(row.data) as {name:string,ingredients?:Ingredient[]};
 if(!meal.ingredients?.length)return Response.json({error:"Dieser Eintrag hat keine Zutaten und lässt sich so nicht teilen."},{status:422});
 const recipe=recipeSchema.safeParse({id:recipeId(u,p.data.mealId),name:meal.name,servings:p.data.amount==="portion"?1:p.data.servings,ingredients:withoutEstimateNotes(meal.ingredients),instructions:""});
 if(!recipe.success)return Response.json({error:"Aus diesem Eintrag lässt sich kein Rezept anlegen."},{status:422});
 await db.prepare("INSERT INTO library(user,id,kind,data,shared) VALUES(?,?,'recipe',?,1) ON CONFLICT(user,id) DO UPDATE SET kind='recipe',data=excluded.data,shared=1").bind(u,recipe.data.id,JSON.stringify(recipe.data)).run();
 return Response.json({recipe:recipe.data},{headers:{"Cache-Control":"no-store"}});
}catch(e){return error(e);}}
