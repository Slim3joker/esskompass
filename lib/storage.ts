import {createHash,randomUUID} from "node:crypto";
import {mkdir,readFile,writeFile,rename,unlink} from "node:fs/promises";
import {join} from "node:path";
import {dataDir,database} from "./database";
import {authenticatedUser} from "./auth";
import {envValue} from "./env";
const MAX_PHOTO=5_000_000;
function filePath(key:string){return join(dataDir(),"photos",createHash("sha256").update(key).digest("hex")+".photo");}
const bucket={
 async put(key:string,bytes:Uint8Array,options:{httpMetadata:{contentType:string}}){
 if(bytes.byteLength>MAX_PHOTO)throw new Error("Bild zu groß");
 const header=Buffer.from(JSON.stringify({contentType:options.httpMetadata.contentType})+"\n","utf8"),dest=filePath(key),temp=dest+"."+randomUUID()+".tmp";
 await mkdir(join(dataDir(),"photos"),{recursive:true,mode:0o700});await writeFile(temp,Buffer.concat([header,bytes]),{mode:0o600});await rename(temp,dest);
 },
 async get(key:string){try{const file=await readFile(filePath(key)),newline=file.indexOf(10);if(newline<0||newline>500)throw new Error("Ungültige Fotodatei");const meta=JSON.parse(file.subarray(0,newline).toString("utf8"));return{body:new Uint8Array(file.subarray(newline+1)),httpMetadata:{contentType:meta.contentType as string}};}catch(e){if((e as NodeJS.ErrnoException).code==="ENOENT")return null;throw e;}},
 async delete(key:string){try{await unlink(filePath(key));}catch(e){if((e as NodeJS.ErrnoException).code!=="ENOENT")throw e;}}
};
export function storage(){return database;}
// x-ess-account: welches Konto die offene Seite zeigt. Wurde inzwischen ein anderes angemeldet, wird nichts gespeichert.
export function user(req:Request){const u=authenticatedUser(req);if(!u)throw new Error("AUTH");const shown=req.headers.get("x-ess-account");if(shown&&shown!==u)throw new Error("ACCOUNT");return u;}
export function error(e:unknown){console.error("Esskompass request failed:",e instanceof Error?e.message:"Unbekannter Fehler");const message=e instanceof Error?e.message:"";if(message==="ACCOUNT")return Response.json({error:"Auf diesem Gerät ist inzwischen ein anderes Konto angemeldet. Die Seite wird neu geladen.",accountChanged:true},{status:409});return Response.json({error:message==="AUTH"?"Bitte melde dich an.":message==="ORIGIN"?"Diese Adresse ist auf dem Server nicht freigegeben. Trage unter APP_ORIGINS genau die Adresse aus der Browserzeile ein (zum Beispiel http://localhost:3000) und starte die App neu.":"Das Speichern oder Laden ist gerade nicht möglich. Bitte versuche es erneut."},{status:message==="AUTH"?401:message==="ORIGIN"?403:503});}
// Schrägstrich am Ende, Großbuchstaben und Anführungszeichen sollen nicht über die Anmeldung entscheiden.
const LOCAL_ORIGINS=["http://localhost:3000","http://127.0.0.1:3000","http://localhost:5174","http://127.0.0.1:5174"];
export function allowedOrigins(env:Record<string,string|undefined>=process.env){
 const list=envValue(env.APP_ORIGINS).split(",").map(s=>envValue(s)).filter(Boolean).map(s=>{try{const o=new URL(s).origin;return o==="null"?s:o;}catch{return s;}});
 return list.length?list:LOCAL_ORIGINS;
}
// Auf dem eigenen Rechner gilt jeder Port, solange Seite und Server derselbe sind. APP_ORIGINS braucht es nur für andere Adressen.
function ownLocalhost(req:Request,supplied:string){
 try{const o=new URL(supplied);return o.protocol==="http:"&&(o.hostname==="localhost"||o.hostname==="127.0.0.1")&&o.host===req.headers.get("host");}catch{return false;}
}
export function origin(req:Request){
 if(req.headers.get("sec-fetch-site")==="cross-site")throw new Error("ORIGIN");
 const supplied=req.headers.get("origin");if(!supplied)return;
 if(ownLocalhost(req,supplied))return;
 const allowed=allowedOrigins();
 if(!allowed.includes(supplied)){console.error("Adresse nicht freigegeben:",JSON.stringify(supplied.slice(0,200)),"erlaubt:",allowed.join(", "));throw new Error("ORIGIN");}
}
export function photoKey(u:string,id:string){return encodeURIComponent(u)+"/"+id;}
export const env={BUCKET:bucket};
