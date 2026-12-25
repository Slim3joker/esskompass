import {user,error} from "@/lib/storage";
import {foods,searchable,categories,normalize} from "@/lib/catalog";
export async function GET(req:Request){try{user(req);const params=new URL(req.url).searchParams,q=(params.get("q")||"").slice(0,120),cat=params.get("category")||"",offset=Math.max(0,Math.min(8000,Number(params.get("offset"))||0));
if(params.get("id")){const food=foods.find(x=>x.id===params.get("id"));return food?Response.json({food}):Response.json({error:"Lebensmittel nicht gefunden"},{status:404});}
const terms=normalize(q).split(/\s+/).filter(Boolean),result=searchable.filter(x=>(!cat||(cat==="dishes"?["X","Y"].includes(x.food.categoryCode):x.food.categoryCode===cat))&&terms.every(t=>x.text.includes(t))).map(x=>x.food);
return Response.json({foods:result.slice(offset,offset+30),total:result.length,offset,categories,count:foods.length},{headers:{"Cache-Control":"private,max-age=60"}});}catch(e){return error(e);}}
