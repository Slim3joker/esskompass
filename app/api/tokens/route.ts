import {z} from "zod";
import {user,error,origin} from "@/lib/storage";
import {createToken,listTokens,revokeToken} from "@/lib/tokens";

export const dynamic="force-dynamic";
// Schlüssel für KI-Assistenten verwalten. Nur mit Sitzung (eingeloggt in der App).
const noStore={"Cache-Control":"no-store"};
export async function GET(req:Request){try{return Response.json({tokens:listTokens(user(req))},{headers:noStore});}catch(e){return error(e);}}
export async function POST(req:Request){try{
 origin(req);const u=user(req),p=z.object({name:z.string().trim().min(1).max(60)}).safeParse(await req.json().catch(()=>null));
 if(!p.success)return Response.json({error:"Bitte einen Namen angeben, z. B. Claude."},{status:400});
 if(listTokens(u).length>=10)return Response.json({error:"Höchstens 10 Schlüssel. Bitte erst einen widerrufen."},{status:400});
 return Response.json(createToken(u,p.data.name),{headers:noStore});
}catch(e){return error(e);}}
export async function DELETE(req:Request){try{
 origin(req);const u=user(req),p=z.object({id:z.string().uuid()}).safeParse(await req.json().catch(()=>null));
 if(!p.success)return Response.json({error:"Ungültige Eingabe."},{status:400});
 return revokeToken(u,p.data.id)?Response.json({ok:true},{headers:noStore}):Response.json({error:"Schlüssel nicht gefunden."},{status:404});
}catch(e){return error(e);}}
