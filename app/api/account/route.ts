import {z} from "zod";
import {user,error,origin} from "@/lib/storage";
import {accounts,setAccountName,changePassword,createInvite,openInvite,cancelInvite,authRateLimited,noteAttempt,clearAttempts,sessionCookie,AccountError,MIN_PASSWORD,MAX_ACCOUNTS,OWNER} from "@/lib/auth";

export const dynamic="force-dynamic";
// Eigenes Konto: Anmeldename, Passwort und (nur beim ersten Konto) die Einladung. Nur mit Sitzung.
const noStore={"Cache-Control":"no-store"};
const schema=z.discriminatedUnion("action",[
 z.object({action:z.literal("name"),name:z.string().max(100)}),
 z.object({action:z.literal("password"),current:z.string().min(1).max(256),next:z.string().min(1).max(256)}),
 z.object({action:z.literal("invite"),name:z.string().max(100).optional()}),
]);
const forbidden=()=>Response.json({error:"Nur das erste Konto kann einladen."},{status:403});
function overview(id:string){
 const all=accounts(),owner=id===OWNER,partner=all.find(a=>a.id!==id);
 return {id,name:all.find(a=>a.id===id)?.name??null,owner,partner:partner?{name:partner.name}:null,invite:owner?openInvite():null,canInvite:owner&&all.length<MAX_ACCOUNTS};
}
export async function GET(req:Request){try{return Response.json(overview(user(req)),{headers:noStore});}catch(e){return error(e);}}
export async function POST(req:Request){try{
 origin(req);const u=user(req);
 if(Number(req.headers.get("content-length")||0)>4096)return Response.json({error:"Anfrage zu groß."},{status:413});
 const p=schema.safeParse(await req.json().catch(()=>null));
 if(!p.success)return Response.json({error:"Bitte Eingaben prüfen."},{status:400});
 const d=p.data;
 if(d.action==="name"){setAccountName(u,d.name);return Response.json({ok:true},{headers:noStore});}
 if(d.action==="invite"){
  if(u!==OWNER)return forbidden();
  if(d.name!==undefined)setAccountName(u,d.name);
  return Response.json(createInvite(),{headers:noStore});
 }
 if(d.next.length<MIN_PASSWORD)return Response.json({error:"Bitte ein Passwort mit mindestens 12 Zeichen wählen."},{status:400});
 const key="change|"+u;
 if(authRateLimited(key))return Response.json({error:"Zu viele Versuche. Bitte nach 15 Minuten erneut versuchen."},{status:429,headers:{"Retry-After":"900"}});
 noteAttempt(key);
 // 400 statt 401: die Sitzung ist gültig, nur das alte Passwort passt nicht.
 if(!await changePassword(u,d.current,d.next))return Response.json({error:"Das bisherige Passwort stimmt nicht."},{status:400});
 clearAttempts(key);
 return Response.json({ok:true},{headers:{...noStore,"Set-Cookie":sessionCookie(req,u)}});
}catch(e){if(e instanceof AccountError)return Response.json({error:e.message},{status:400});return error(e);}}
export async function DELETE(req:Request){try{
 origin(req);if(user(req)!==OWNER)return forbidden();
 cancelInvite();return Response.json({ok:true},{headers:noStore});
}catch(e){return error(e);}}
