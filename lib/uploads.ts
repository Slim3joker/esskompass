import {randomUUID} from "node:crypto";
import {nativeDb} from "./database";
import {env,photoKey} from "./storage";
import {validPhoto} from "./photo-analysis-server";
import type {PhotoInput} from "./entry";

// Fotos von Agenten (z. B. aus Telegram) landen erst hier und werden dann per Kennung eingetragen.
const MAX=5_000_000,MAX_OPEN=20,TTL=24*60*60*1000,TYPES=["image/jpeg","image/png","image/webp"];
const uploadKey=(user:string,id:string)=>encodeURIComponent(user)+"/upload/"+id;

export async function saveUpload(user:string,bytes:Uint8Array,type:string,now=new Date()):Promise<string>{
 if(!TYPES.includes(type)||bytes.byteLength>MAX||!validPhoto(bytes,type))throw new Error("Bitte ein Foto als JPG, PNG oder WebP bis 5 MB schicken.");
 // Fotos zu offenen Rückfragen bleiben, bis der Entwurf gespeichert, verworfen oder abgelaufen ist.
 const db=nativeDb(),old=db.prepare("SELECT id,user FROM uploads WHERE created<? AND id NOT IN (SELECT json_extract(data,'$.input.uploadId') FROM drafts WHERE json_extract(data,'$.input.uploadId') IS NOT NULL)").all(now.getTime()-TTL) as {id:string,user:string}[];
 for(const o of old){await env.BUCKET.delete(uploadKey(o.user,o.id));db.prepare("DELETE FROM uploads WHERE id=?").run(o.id);}
 if((db.prepare("SELECT COUNT(*) AS n FROM uploads WHERE user=?").get(user) as {n:number}).n>=MAX_OPEN)throw new Error("Bitte erst die offenen Fotos eintragen: zu viele Uploads in den letzten 24 Stunden.");
 const id=randomUUID();
 await env.BUCKET.put(uploadKey(user,id),bytes,{httpMetadata:{contentType:type}});
 db.prepare("INSERT INTO uploads(id,user,type,created) VALUES(?,?,?,?)").run(id,user,type,now.getTime());
 return id;
}

export async function loadUpload(user:string,id:string):Promise<PhotoInput>{
 const row=nativeDb().prepare("SELECT type FROM uploads WHERE id=? AND user=?").get(id,user) as {type:string}|undefined;
 const file=row?await env.BUCKET.get(uploadKey(user,id)):null;
 if(!row||!file)throw new Error("Foto nicht gefunden. Bitte das Foto erneut schicken.");
 return {bytes:file.body,type:row.type};
}

export async function savePhotoForMeal(user:string,mealId:string,photo:PhotoInput){
 await env.BUCKET.put(photoKey(user,mealId),photo.bytes,{httpMetadata:{contentType:photo.type}});
}
export async function deleteMealPhoto(user:string,mealId:string){await env.BUCKET.delete(photoKey(user,mealId));}
