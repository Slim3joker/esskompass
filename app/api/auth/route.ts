import {z} from "zod";
import {origin,error} from "@/lib/storage";
import {accountExists,accounts,ensureSetupCode,authenticatedUser,createAccount,checkPassword,joinAccount,authRateLimited,noteAttempt,clearAttempts,loginKey,sender,sessionCookie,logout,AccountError,MIN_PASSWORD,MAX_ACCOUNTS,OWNER} from "@/lib/auth";
import {aiStatus} from "@/lib/photo-provider";
export const dynamic="force-dynamic";
// Der KI-Empfänger steht auf der Beitrittsseite, bevor jemand etwas eingibt.
function aiProvider(){const ai=aiStatus();return ai.state==="ready"?ai.provider:"";}
export async function GET(req:Request){try{ensureSetupCode();const count=accounts().length,setupRequired=!accountExists();return Response.json({setupRequired,authenticated:!!authenticatedUser(req),nameRequired:count>1,joinPossible:!setupRequired&&count<MAX_ACCOUNTS,aiProvider:aiProvider()},{headers:{"Cache-Control":"no-store"}});}catch(e){return error(e);}}
const schema=z.object({password:z.string().min(1).max(256),code:z.string().max(200).optional(),name:z.string().max(100).optional(),action:z.enum(["login","setup","join"])});
export async function POST(req:Request){try{
 origin(req);
 if(Number(req.headers.get("content-length")||0)>4096)return Response.json({error:"Anfrage zu groß."},{status:413});
 const p=schema.safeParse(await req.json());
 if(!p.success)return Response.json({error:"Bitte Eingaben prüfen."},{status:400});
 const {action,password}=p.data,name=p.data.name??"",code=p.data.code??"";
 if(action==="login"&&accounts().length>1&&!name.trim())return Response.json({error:"Bitte gib auch deinen Namen ein.",nameRequired:true},{status:401});
 const key=action==="login"?loginKey(name,req):action+"|"+sender(req);
 if(authRateLimited(key))return Response.json({error:"Zu viele Anmeldeversuche. Bitte nach 15 Minuten erneut versuchen."},{status:429,headers:{"Retry-After":"900"}});
 noteAttempt(key);
 let id:string|null;
 if(action==="setup"){
  if(accountExists())return Response.json({error:"Das Konto ist bereits eingerichtet."},{status:409});
  if(password.length<MIN_PASSWORD)return Response.json({error:"Bitte ein Passwort mit mindestens 12 Zeichen wählen."},{status:400});
  try{await createAccount(password,code);id=OWNER;}catch{return Response.json({error:"Der Einrichtungscode ist ungültig oder das Konto wurde bereits eingerichtet."},{status:400});}
 }else if(action==="join"){
  if(password.length<MIN_PASSWORD)return Response.json({error:"Bitte ein Passwort mit mindestens 12 Zeichen wählen."},{status:400});
  try{id=await joinAccount(code,name,password);}catch(e){if(e instanceof AccountError)return Response.json({error:e.message},{status:400});throw e;}
 }else{
  id=await checkPassword(name,password);
  if(!id)return Response.json({error:accounts().length>1?"Anmeldung fehlgeschlagen. Bitte Name und Passwort prüfen.":"Anmeldung fehlgeschlagen. Bitte Passwort prüfen.",nameRequired:accounts().length>1},{status:401});
 }
 clearAttempts(key);
 return Response.json({ok:true},{headers:{"Set-Cookie":sessionCookie(req,id),"Cache-Control":"no-store"}});
}catch(e){if(e instanceof SyntaxError)return Response.json({error:"Ungültige Eingabe"},{status:400});return error(e);}}
export async function DELETE(req:Request){try{origin(req);return Response.json({ok:true},{headers:{"Set-Cookie":logout(req),"Cache-Control":"no-store"}});}catch(e){return error(e);}}
