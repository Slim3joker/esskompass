import {createHash,randomBytes,randomUUID} from "node:crypto";
import {nativeDb} from "./database";

// Persönliche Schlüssel für KI-Assistenten (zum Beispiel Claude). Gespeichert wird nur der SHA-256.
function hashToken(token:string){return createHash("sha256").update(token).digest("hex");}

export function createToken(user:string,name:string):{id:string,token:string}{
 const clean=name.trim().slice(0,60);
 if(!clean)throw new Error("Bitte einen Namen für den Schlüssel angeben.");
 const id=randomUUID(),token=randomBytes(32).toString("base64url");
 nativeDb().prepare("INSERT INTO api_tokens(id,user,name,hash,created) VALUES(?,?,?,?,?)").run(id,user,clean,hashToken(token),Date.now());
 return {id,token};
}

export function tokenUser(req:Request):string|null{
 const match=/^Bearer\s+([A-Za-z0-9_-]{43})$/i.exec(req.headers.get("authorization")?.trim()??"");
 if(!match)return null;
 const hash=hashToken(match[1]),db=nativeDb();
 // Ein Schlüssel gilt nur, solange sein Konto existiert.
 const row=db.prepare("SELECT t.user AS user FROM api_tokens t JOIN auth_accounts a ON a.id=t.user WHERE t.hash=?").get(hash) as {user:string}|undefined;
 if(!row)return null;
 db.prepare("UPDATE api_tokens SET last_used=? WHERE hash=?").run(Date.now(),hash);
 return row.user;
}

export function listTokens(user:string):{id:string,name:string,created:number,lastUsed:number|null}[]{
 return (nativeDb().prepare("SELECT id,name,created,last_used FROM api_tokens WHERE user=? ORDER BY created DESC").all(user) as {id:string,name:string,created:number,last_used:number|null}[])
  .map(r=>({id:r.id,name:r.name,created:r.created,lastUsed:r.last_used??null}));
}

export function revokeToken(user:string,id:string):boolean{
 return Number(nativeDb().prepare("DELETE FROM api_tokens WHERE id=? AND user=?").run(id,user).changes)>0;
}
