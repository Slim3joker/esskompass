import {nativeDb} from "./database";
import type {Meal} from "./nutrition";

// Offene Rückfragen und unbestätigte Entwürfe: auflisten und verwerfen.
export const DRAFT_TTL=7*86400000;
export type OpenDraft={id:string,question:string|null,expires:number,meal:{name:string,kcal:number,date:string,time:string|null}};

export function openDrafts(user:string,now=Date.now()):OpenDraft[]{
 const rows=nativeDb().prepare("SELECT id,data,created FROM drafts WHERE user=? AND created>=? ORDER BY created DESC").all(user,now-DRAFT_TTL) as {id:string,data:string,created:number}[];
 return rows.flatMap(r=>{
  try{
   const d=JSON.parse(r.data) as {meal:Meal,question:string|null};
   return [{id:r.id,question:d.question??null,expires:r.created+DRAFT_TTL,meal:{name:d.meal.name,kcal:d.meal.kcal,date:d.meal.date,time:d.meal.time??null}}];
  }catch{return [];}
 });
}
export function discardDraft(user:string,id:string):boolean{
 return Number(nativeDb().prepare("DELETE FROM drafts WHERE id=? AND user=?").run(id,user).changes)>0;
}
