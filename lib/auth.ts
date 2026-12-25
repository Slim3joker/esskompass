import {createHash,randomBytes,randomUUID,scrypt as scryptCallback,timingSafeEqual} from "node:crypto";
import {promisify} from "node:util";
import {existsSync,readFileSync,writeFileSync,unlinkSync} from "node:fs";
import {join} from "node:path";
import {nativeDb,dataDir} from "./database";
const scrypt=promisify(scryptCallback);
export const cookieName="esskompass_session";
// Auf dem Handy installiert soll man sich nicht jede Woche neu anmelden müssen.
const SESSION_DAYS=60;
// Ein Server ist ein Haushalt: das erste Konto (owner) und höchstens ein zweites.
export const OWNER="owner",MAX_ACCOUNTS=2,MIN_PASSWORD=12;
const INVITE_MS=24*60*60*1000;
// Meldungen, die so an die Oberfläche dürfen.
export class AccountError extends Error{}
export type Account={id:string,name:string|null};
export function accounts():Account[]{return nativeDb().prepare("SELECT id,name FROM auth_accounts ORDER BY rowid").all() as Account[];}
export function accountName(user:string){return accounts().find(a=>a.id===user)?.name??null;}
export function accountExists(){return !!nativeDb().prepare("SELECT id FROM auth_accounts WHERE id=?").get(OWNER);}
export function ensureSetupCode(){if(accountExists())return;const path=join(dataDir(),"setup-code");if(!existsSync(path)){try{writeFileSync(path,randomBytes(24).toString("base64url"),{flag:"wx",mode:0o600});}catch(e){if(!existsSync(path))throw e;}}}
function hashToken(token:string){return createHash("sha256").update(token).digest("hex");}
function cookieToken(req:Request){return req.headers.get("cookie")?.split(";").map(x=>x.trim()).find(x=>x.startsWith(cookieName+"="))?.slice(cookieName.length+1)||"";}
// Eine Sitzung gilt nur, solange ihr Konto existiert.
export function authenticatedUser(req:Request){const token=cookieToken(req);if(!/^[A-Za-z0-9_-]{43}$/.test(token))return null;const row=nativeDb().prepare("SELECT s.user AS user FROM auth_sessions s JOIN auth_accounts a ON a.id=s.user WHERE s.hash=? AND s.expires>?").get(hashToken(token),Date.now()) as {user:string}|undefined;return row?.user??null;}
function equal(a:string,b:string){const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
async function passwordHash(password:string,salt:string){return (await scrypt(password,salt,64) as Buffer).toString("hex");}
export async function createAccount(password:string,code:string){
 ensureSetupCode();if(accountExists())throw new Error("Ein Konto ist bereits eingerichtet.");
 const expected=readFileSync(join(dataDir(),"setup-code"),"utf8").trim();if(!equal(code,expected))throw new Error("Einrichtungscode ungültig.");
 const salt=randomBytes(16).toString("hex"),hash=await passwordHash(password,salt);
 const db=nativeDb();db.prepare("INSERT INTO auth_accounts(id,salt,hash) VALUES(?,?,?)").run(OWNER,salt,hash);
 unlinkSync(join(dataDir(),"setup-code"));return OWNER;
}

// Anmeldenamen: Groß- und Kleinschreibung zählt nicht.
export function cleanName(name:string){return name.normalize("NFC").trim().replace(/\s+/g," ");}
const sameName=(a:string,b:string)=>a.toLocaleLowerCase("de-DE")===b.toLocaleLowerCase("de-DE");
function freeName(name:string,self?:string){
 const n=cleanName(name);
 if(!n||n.length>40||/\p{C}/u.test(n))throw new AccountError("Bitte einen Namen mit 1 bis 40 Zeichen wählen.");
 if(accounts().some(a=>a.id!==self&&a.name!==null&&sameName(a.name,n)))throw new AccountError("Diesen Namen gibt es schon. Bitte wähle einen anderen.");
 return n;
}
export function setAccountName(user:string,name:string){
 nativeDb().prepare("UPDATE auth_accounts SET name=? WHERE id=?").run(freeName(name,user),user);
}
// Welches Konto ist gemeint? Ohne Namen nur, solange es genau eines gibt.
export function findAccount(name:string):Account|null{
 const all=accounts(),n=cleanName(name);
 if(all.length===1&&(!n||all[0].name===null))return all[0];
 return n?all.find(a=>a.name!==null&&sameName(a.name,n))??null:null;
}
export async function checkPassword(name:string,password:string):Promise<string|null>{
 const account=findAccount(name);
 const row=account?nativeDb().prepare("SELECT salt,hash FROM auth_accounts WHERE id=?").get(account.id) as {salt:string,hash:string}|undefined:undefined;
 // Auch ohne Treffer rechnen, damit die Antwortzeit keine Namen verrät.
 const hash=await passwordHash(password,row?.salt??"kein-konto");
 return account&&row&&equal(row.hash,hash)?account.id:null;
}
// Neues Passwort: beendet alle Sitzungen dieses Kontos, die Route stellt für das eigene Gerät eine neue aus.
export async function changePassword(user:string,current:string,next:string){
 const db=nativeDb(),row=db.prepare("SELECT salt,hash FROM auth_accounts WHERE id=?").get(user) as {salt:string,hash:string}|undefined;
 if(!row||!equal(row.hash,await passwordHash(current,row.salt)))return false;
 const salt=randomBytes(16).toString("hex"),hash=await passwordHash(next,salt);
 db.exec("BEGIN IMMEDIATE");
 try{
  db.prepare("UPDATE auth_accounts SET salt=?,hash=? WHERE id=?").run(salt,hash,user);
  db.prepare("DELETE FROM auth_sessions WHERE user=?").run(user);
  // Ein noch offener Einladungscode verfällt mit.
  if(user===OWNER)db.exec("DELETE FROM invites");
  db.exec("COMMIT");
 }catch(e){db.exec("ROLLBACK");throw e;}
 return true;
}

// Einladung: ein Code, 24 Stunden, einmal gültig. Gespeichert wird nur der SHA-256.
const CODE_CHARS="23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const normalizeCode=(code:string)=>code.toUpperCase().replace(/[^A-Z0-9]/g,"");
export function createInvite(now=Date.now()){
 if(accounts().length>=MAX_ACCOUNTS)throw new AccountError("Es gibt schon zwei Konten. Mehr sind nicht möglich.");
 if(!accountName(OWNER))throw new AccountError("Bitte zuerst deinen Anmeldenamen festlegen.");
 const raw=Array.from(randomBytes(12),b=>CODE_CHARS[b&31]).join(""),expires=now+INVITE_MS,db=nativeDb();
 db.exec("DELETE FROM invites");
 db.prepare("INSERT INTO invites(hash,expires) VALUES(?,?)").run(hashToken(raw),expires);
 return {code:raw.match(/.{4}/g)!.join("-"),expires};
}
export function openInvite(now=Date.now()){return (nativeDb().prepare("SELECT expires FROM invites WHERE expires>? LIMIT 1").get(now) as {expires:number}|undefined)??null;}
export function cancelInvite(){nativeDb().exec("DELETE FROM invites");}
export async function joinAccount(code:string,name:string,password:string):Promise<string>{
 const db=nativeDb(),hash=hashToken(normalizeCode(code));
 const check=()=>{
  if(!db.prepare("SELECT 1 FROM invites WHERE hash=? AND expires>?").get(hash,Date.now())||!accountExists()||accounts().length>=MAX_ACCOUNTS)throw new AccountError("Der Einladungscode ist ungültig oder abgelaufen.");
  return freeName(name);
 };
 check();
 const salt=randomBytes(16).toString("hex"),key=await passwordHash(password,salt),id=randomUUID();
 db.exec("BEGIN IMMEDIATE");
 try{
  // Nach dem Rechnen noch einmal prüfen: der Code zählt nur ein einziges Mal.
  const free=check();
  db.prepare("DELETE FROM invites WHERE hash=?").run(hash);
  db.prepare("INSERT INTO auth_accounts(id,salt,hash,name) VALUES(?,?,?,?)").run(id,salt,key,free);
  db.exec("COMMIT");
 }catch(e){db.exec("ROLLBACK");throw e;}
 return id;
}

// Anmeldesperre: je Konto und Absender, dazu eine höhere Grenze für alle zusammen.
const ATTEMPT_WINDOW=15*60*1000,ATTEMPTS_PER_KEY=10,ATTEMPTS_TOTAL=40;
// Hinter dem Cloudflare-Tunnel steht die Adresse in cf-connecting-ip, sonst setzt Next x-forwarded-for.
export function sender(req:Request){return (req.headers.get("cf-connecting-ip")||req.headers.get("x-forwarded-for")?.split(",")[0]||"").trim().slice(0,64);}
export function loginKey(name:string,req:Request){const account=findAccount(name);return (account?account.id:"name:"+cleanName(name).toLocaleLowerCase("de-DE").slice(0,40))+"|"+sender(req);}
export function authRateLimited(key:string){
 const db=nativeDb();db.prepare("DELETE FROM auth_attempts WHERE at<?").run(Date.now()-ATTEMPT_WINDOW);
 const count=db.prepare("SELECT COUNT(*) AS total,COALESCE(SUM(key=?),0) AS own FROM auth_attempts").get(key) as {total:number,own:number};
 return count.own>=ATTEMPTS_PER_KEY||count.total>=ATTEMPTS_TOTAL;
}
export function noteAttempt(key:string){nativeDb().prepare("INSERT INTO auth_attempts(at,key) VALUES(?,?)").run(Date.now(),key);}
// Nach Erfolg zählen nur die eigenen Versuche nicht mehr.
export function clearAttempts(key:string){nativeDb().prepare("DELETE FROM auth_attempts WHERE key=?").run(key);}

export function sessionCookie(req:Request,user:string){
 const token=randomBytes(32).toString("base64url"),db=nativeDb();
 db.prepare("DELETE FROM auth_sessions WHERE expires<=?").run(Date.now());
 db.prepare("INSERT INTO auth_sessions(hash,user,expires) VALUES(?,?,?)").run(hashToken(token),user,Date.now()+SESSION_DAYS*86400000);
 return cookieName+"="+token+"; HttpOnly; SameSite=Lax; Path=/; Max-Age="+SESSION_DAYS*86400+(req.headers.get("x-forwarded-proto")==="https"||new URL(req.url).protocol==="https:"?"; Secure":"");
}
export function logout(req:Request){nativeDb().prepare("DELETE FROM auth_sessions WHERE hash=?").run(hashToken(cookieToken(req)));return cookieName+"=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0";}
