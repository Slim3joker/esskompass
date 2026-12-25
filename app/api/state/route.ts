import {storage,user,error,origin,env,photoKey} from "@/lib/storage";
import {profileSchema,mealSchema,daySchema,shiftDay} from "@/lib/nutrition";
import {openDrafts} from "@/lib/drafts";
import {accounts} from "@/lib/auth";
import {berlinNow} from "@/lib/entry";
import {estimateFor,loadTarget} from "@/lib/estimate-store";
import {withoutEstimateNotes} from "@/lib/photo-analysis";
export async function GET(req:Request){try{
 const u=user(req),db=storage(),day=daySchema.safeParse(new URL(req.url).searchParams.get("date"));if(!day.success)return Response.json({error:"Ungültiges Datum"},{status:400});
 const [p,m,l,d,h,r,late,last]=await Promise.all([
 db.prepare("SELECT data FROM profiles WHERE user=?").bind(u).first<{data:string}>(),
 db.prepare("SELECT data,photo FROM meals WHERE user=? AND date=? ORDER BY rowid DESC").bind(u,day.data).all<{data:string,photo:number}>(),
 // Eigenes, dazu von der anderen Person nur die geteilten Rezepte.
 db.prepare("SELECT user AS owner,kind,data,shared FROM library WHERE user=? OR (shared=1 AND kind='recipe' AND user IN (SELECT id FROM auth_accounts)) ORDER BY rowid DESC").bind(u).all<{owner:string,kind:string,data:string,shared:number}>(),
 db.prepare("SELECT date,water,weight,complete FROM daily WHERE user=? AND date BETWEEN ? AND ? ORDER BY date").bind(u,shiftDay(day.data,-89),day.data).all(),
 db.prepare("SELECT date, SUM(CAST(json_extract(data,'$.kcal') AS REAL)) AS kcal, COUNT(*) AS count FROM meals WHERE user=? AND date BETWEEN ? AND ? GROUP BY date ORDER BY date").bind(u,shiftDay(day.data,-29),day.data).all(),
 db.prepare("SELECT time,kind,value,duration_h AS durationH,note FROM readings WHERE user=? AND date=? ORDER BY time").bind(u,day.data).all(),
 db.prepare("SELECT json_extract(data,'$.time') AS time,json_extract(data,'$.name') AS name,CAST(json_extract(data,'$.kcal') AS REAL) AS kcal FROM meals WHERE user=? AND date=? AND json_extract(data,'$.time')>='17:00' ORDER BY json_extract(data,'$.time')").bind(u,shiftDay(day.data,-1)).all(),
 db.prepare("SELECT id,json_extract(data,'$.name') AS name,CAST(json_extract(data,'$.kcal') AS REAL) AS kcal FROM meals WHERE user=? AND date<=date('now','+1 day') ORDER BY date DESC,json_extract(data,'$.time') DESC,rowid DESC LIMIT 100").bind(u).all<{id:string,name:string,kcal:number}>()]);
 const people=accounts(),nameOf=(id:string)=>people.find(a=>a.id===id)?.name??null,other=people.find(a=>a.id!==u);
 const me={id:u,name:nameOf(u),partner:other?other.name:null};
 // Fremde Rezepte ohne KI-Notizen ausliefern, das gilt auch für früher geteilte.
 const recipes=l.results.filter(x=>x.kind==="recipe").map(x=>{const r=JSON.parse(x.data);return x.owner===u?{...r,shared:!!x.shared}:{...r,ingredients:withoutEstimateNotes(r.ingredients),by:nameOf(x.owner)};});
 // „Zuletzt gegessen“: jede Mahlzeit nur einmal, die neueste zuerst.
 const names=new Set<string>(),recent=last.results.filter(x=>{const n=String(x.name).trim().toLowerCase();if(names.has(n))return false;names.add(n);return true;}).slice(0,6);
 return Response.json({profile:p?JSON.parse(p.data):null,meals:m.results.map(x=>({ingredients:[],...JSON.parse(x.data),photo:x.photo})),me,favorites:l.results.filter(x=>x.kind==="favorite").map(x=>JSON.parse(x.data)),recipes,daily:d.results,history:h.results,readings:r.results,lateMeals:late.results,drafts:openDrafts(u),recent,estimate:estimateFor(u,berlinNow(new Date()).date),confirmed:loadTarget(u)},{headers:{"Cache-Control":"no-store"}});
}catch(e){return error(e);}}
async function save(req:Request,editing=false){try{
 origin(req);const u=user(req),db=storage();
 if(Number(req.headers.get("content-length")||0)>6_000_000)return Response.json({error:"Datei zu groß (max. 5 MB)."}, {status:413});
 const f=await req.formData(),type=f.get("type");let data;try{data=JSON.parse(String(f.get("data")));}catch{return Response.json({error:"Ungültige Eingabe"},{status:400});}
 if(type==="profile"&&!editing){const p=profileSchema.safeParse(data);if(!p.success)return Response.json({error:"Bitte prüfe die Profilangaben (Alter ab 18)."}, {status:400});await db.prepare("INSERT INTO profiles(user,data) VALUES(?,?) ON CONFLICT(user) DO UPDATE SET data=excluded.data").bind(u,JSON.stringify(p.data)).run();return Response.json({ok:true});}
 if(type!=="meal")return Response.json({error:"Unbekannte Aktion"},{status:400});
 const m=mealSchema.safeParse(data);if(!m.success)return Response.json({error:"Bitte Mahlzeit, Mengen und Nährwerte prüfen."},{status:400});
 const exists=await db.prepare("SELECT user,photo FROM meals WHERE id=?").bind(m.data.id).first<{user:string,photo:number}>();
 if(exists&&exists.user!==u)return Response.json({error:"Eintrag nicht gefunden"},{status:404});
 if(editing&&!exists)return Response.json({error:"Eintrag nicht gefunden"},{status:404});
 if(exists&&!editing)return Response.json({ok:true});
 const file=f.get("photo");let hasPhoto=exists?.photo??0;
 if(file instanceof File&&file.size){if(file.size>5_000_000||!["image/jpeg","image/png","image/webp"].includes(file.type))return Response.json({error:"Bitte JPG, PNG oder WebP bis 5 MB wählen."},{status:400});
 const bytes=new Uint8Array(await file.arrayBuffer()),valid=file.type==="image/jpeg"?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:file.type==="image/png"?bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71:String.fromCharCode(...bytes.slice(0,4))==="RIFF"&&String.fromCharCode(...bytes.slice(8,12))==="WEBP";
 if(!valid)return Response.json({error:"Das Bildformat konnte nicht gelesen werden."},{status:400});
 if(!env.BUCKET)throw new Error("Fotospeicher nicht verfügbar");await env.BUCKET.put(photoKey(u,m.data.id),bytes,{httpMetadata:{contentType:file.type}});hasPhoto=1;}
 if(f.get("removePhoto")==="true"&&!(file instanceof File&&file.size)){if(hasPhoto){if(!env.BUCKET)throw new Error("Fotospeicher nicht verfügbar");await env.BUCKET.delete(photoKey(u,m.data.id));}hasPhoto=0;}
 if(editing)await db.prepare("UPDATE meals SET date=?,data=?,photo=? WHERE id=? AND user=?").bind(m.data.date,JSON.stringify(m.data),hasPhoto,m.data.id,u).run();
 else await db.prepare("INSERT INTO meals(id,user,date,data,photo) VALUES(?,?,?,?,?)").bind(m.data.id,u,m.data.date,JSON.stringify(m.data),hasPhoto).run();
 return Response.json({ok:true});
}catch(e){return error(e);}}
export function POST(req:Request){return save(req);}
export function PATCH(req:Request){return save(req,true);}
export async function DELETE(req:Request){try{origin(req);const u=user(req),id=new URL(req.url).searchParams.get("id");if(!id||!/^[-a-f0-9]{36}$/.test(id))return Response.json({error:"Ungültige ID"},{status:400});const db=storage(),row=await db.prepare("SELECT photo FROM meals WHERE id=? AND user=?").bind(id,u).first<{photo:number}>();if(row?.photo){if(!env.BUCKET)throw new Error("Fotospeicher nicht verfügbar");await env.BUCKET.delete(photoKey(u,id));}await db.prepare("DELETE FROM meals WHERE id=? AND user=?").bind(id,u).run();return Response.json({ok:true});}catch(e){return error(e);}}

