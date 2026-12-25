"use client";
import {useState} from "react";
import {fmt,today,shiftDay} from "@/lib/nutrition";
import type {OpenDraft} from "@/lib/drafts";

// Offene Rückfragen und unbestätigte Entwürfe auf der Startseite, damit nichts still verloren geht.
const short=(d:Date)=>d.toLocaleDateString("de-DE",{day:"numeric",month:"numeric"});
function when(date:string,time:string|null){
 const t=today(),day=date===t?"Heute":date===shiftDay(t,-1)?"Gestern":short(new Date(date+"T12:00:00"));
 return time?day+", "+time:day;
}
export function OpenDrafts({drafts,onSave,onDiscard}:{drafts:OpenDraft[],onSave:(id:string,answer?:string)=>Promise<void>,onDiscard:(id:string)=>Promise<void>}){
 const [answers,setAnswers]=useState<Record<string,string>>({}),[confirm,setConfirm]=useState(""),[busy,setBusy]=useState(""),[error,setError]=useState("");
 async function run(id:string,action:()=>Promise<void>){
  setBusy(id);setError("");
  try{await action();setConfirm("");}catch(e){setError((e as Error).message);}finally{setBusy("");}
 }
 return <section className="opendrafts" aria-label="Noch nicht gespeichert">
  <h2>Noch nicht gespeichert</h2>
  {error&&<p className="message error" role="alert">{error}</p>}
  {drafts.map(d=>{const answer=(answers[d.id]??"").trim(),wait=busy!=="";return <article className="quickq" key={d.id}>
   {d.question&&<p className="qtext">{d.question}</p>}
   <p className="estimate strong"><span>{d.meal.name}</span><span className="num">ca. {fmt(d.meal.kcal,0)} kcal</span></p>
   <p className="estimate"><span>{when(d.meal.date,d.meal.time)}</span><span>bleibt bis {short(new Date(d.expires))} liegen</span></p>
   {d.question&&<input aria-label={"Antwort auf: "+d.question} value={answers[d.id]??""} onChange={e=>setAnswers({...answers,[d.id]:e.target.value})} placeholder="Deine Antwort…" autoComplete="off" maxLength={1000} disabled={wait} onKeyDown={e=>{if(e.key==="Enter"&&answer&&!wait)void run(d.id,()=>onSave(d.id,answer));}}/>}
   <div className="actions">
    {d.question&&<button type="button" className="primary" disabled={wait||!answer} onClick={()=>run(d.id,()=>onSave(d.id,answer))}>Antworten</button>}
    <button type="button" className={d.question?"secondary":"primary"} disabled={wait} onClick={()=>run(d.id,()=>onSave(d.id))}>{busy===d.id?"Moment …":"Speichern"}</button>
    {confirm===d.id?<><button type="button" className="secondary" disabled={wait} onClick={()=>run(d.id,()=>onDiscard(d.id))}>Wirklich verwerfen</button><button type="button" className="secondary" onClick={()=>setConfirm("")}>Behalten</button></>:<button type="button" className="secondary" disabled={wait} onClick={()=>setConfirm(d.id)}>Verwerfen</button>}
   </div>
   {d.question&&<p className="helper">„Speichern“ nimmt die übliche Portion.</p>}
  </article>;})}
 </section>;
}
