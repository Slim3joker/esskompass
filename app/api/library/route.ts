import {z} from "zod";
import {storage,user,error,origin} from "@/lib/storage";
import {foodSchema,recipeSchema} from "@/lib/nutrition";
export async function POST(req:Request){try{origin(req);const u=user(req);if(Number(req.headers.get("content-length")||0)>500000)return Response.json({error:"Eintrag zu groß"},{status:413});const body=await req.json() as {kind?:string,data?:unknown};
const parsed=body.kind==="favorite"?foodSchema.safeParse(body.data):body.kind==="recipe"?recipeSchema.safeParse(body.data):null;
if(!parsed?.success)return Response.json({error:"Bitte Zutaten, Mengen und Name prüfen."},{status:400});
await storage().prepare("INSERT INTO library(user,id,kind,data) VALUES(?,?,?,?) ON CONFLICT(user,id) DO UPDATE SET kind=excluded.kind,data=excluded.data").bind(u,parsed.data.id,body.kind!,JSON.stringify(parsed.data)).run();return Response.json({ok:true});
}catch(e){if(e instanceof SyntaxError)return Response.json({error:"Ungültige Eingabe"},{status:400});return error(e);}}
// Schalter „Teilen“: nur eigene Rezepte, Standard ist aus.
export async function PATCH(req:Request){try{origin(req);const u=user(req),p=z.object({id:z.string().min(1).max(100),shared:z.boolean()}).strict().safeParse(await req.json().catch(()=>null));
 if(!p.success)return Response.json({error:"Ungültige Eingabe"},{status:400});
 const r=await storage().prepare("UPDATE library SET shared=? WHERE user=? AND id=? AND kind='recipe'").bind(p.data.shared?1:0,u,p.data.id).run();
 return r.meta.changes?Response.json({ok:true}):Response.json({error:"Rezept nicht gefunden"},{status:404});}catch(e){return error(e);}}
export async function DELETE(req:Request){try{origin(req);const u=user(req),id=new URL(req.url).searchParams.get("id");if(!id||id.length>100)return Response.json({error:"Ungültiger Eintrag"},{status:400});await storage().prepare("DELETE FROM library WHERE user=? AND id=?").bind(u,id).run();return Response.json({ok:true});}catch(e){return error(e);}}
