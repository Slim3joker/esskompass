"use client";
import {useState} from "react";
import {fmt,shiftDay,today} from "@/lib/nutrition";
import {MAX_STEP,STEP_DAYS,MIN_COMPLETE_DAYS,MIN_WEIGHTS,MIN_SPAN_DAYS,type ConfirmedTarget,type Estimate,type Exclusion} from "@/lib/estimate";
import {api} from "./ui";

export type Mark="no"|"yes"|"low-ok";
const dayText=(date:string)=>new Date(date+"T12:00:00").toLocaleDateString("de-DE",{weekday:"short",day:"numeric",month:"numeric"});
function useAction(){
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 async function run(action:()=>Promise<void>){setBusy(true);setError("");try{await action();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 return {busy,error,run};
}
// Auffällig niedrige Tage werden nachgefragt, nicht stillschweigend mitgerechnet.
function LowDay({date,kcal,busy,onMark}:{date?:string,kcal:number,busy:boolean,onMark:(mark:Mark)=>void}){
 return <div className="quickq lowask">
  <p className="qtext">{date?dayText(date)+": nur":"Nur"} {fmt(kcal,0)} kcal eingetragen. War das wirklich alles?</p>
  <p className="helper">Bis du antwortest, zählt der Tag nicht mit.</p>
  <div className="actions"><button type="button" className="secondary" disabled={busy} onClick={()=>onMark("low-ok")}>Ja, das war alles</button><button type="button" className="secondary" disabled={busy} onClick={()=>onMark("no")}>Nein, es fehlt etwas</button></div>
 </div>;
}
// Schalter unter den Mahlzeiten eines Tages.
export function CompleteDay({mark,low,onMark}:{mark:number,low?:number,onMark:(mark:Mark)=>Promise<void>}){
 const {busy,error,run}=useAction();
 return <section className="completerow" aria-label="Tag vollständig">
  <label className="switchrow"><input type="checkbox" role="switch" checked={mark>0} disabled={busy} onChange={e=>{const next=e.target.checked?"yes":"no";void run(()=>onMark(next));}}/><span><b>Tag vollständig</b><small>Alles eingetragen, was du an diesem Tag gegessen und getrunken hast.</small></span></label>
  {error&&<p className="message error" role="alert">{error}</p>}
  {low!==undefined&&<LowDay kcal={low} busy={busy} onMark={m=>void run(()=>onMark(m))}/>}
 </section>;
}
const reasons:Record<Exclusion,string>={
 profile:"Speichere zuerst dein Profil, dann kann die App rechnen.",
 special:"In deinem Profil steht ein besonderer Ernährungsbedarf. Dafür wird nichts berechnet, du führst nur Tagebuch.",
 sex:"Ohne Angabe zum Geschlecht wird nichts berechnet, weil der Grundumsatz fehlt.",
 underweight:"Beim Wunsch „Abnehmen“ und Untergewicht (BMI unter 18,5) wird nichts berechnet.",
};
type Props={estimate:Estimate,target:{target:number,fromData:boolean}|null,confirmed:ConfirmedTarget|null,onMark:(date:string,mark:Mark)=>Promise<void>,onChanged:()=>Promise<void>};
export function EstimateCard({estimate:e,target,confirmed,onMark,onChanged}:Props){
 const {busy,error,run}=useAction(),[leaving,setLeaving]=useState(false);
 const send=(body:{action:"accept",kcal:number}|{action:"reset"})=>run(async()=>{try{await api("/api/estimate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});setLeaving(false);}finally{await onChanged();}});
 return <section className="chartcard estimatecard" aria-label="Verbrauch aus deinen Einträgen">
  <p className="eyebrow">DEIN ESS-TYP IN ZAHLEN</p>
  <h2>Was du am Tag verbrauchst</h2>
  {error&&<p className="message error" role="alert">{error}</p>}
  {e.status==="excluded"&&<p className="helper">{reasons[e.reason]}</p>}
  {e.status==="missing"&&<>
   <p>Noch zu wenig Daten für eine ehrliche Schätzung. Stand in den letzten 28 Tagen:</p>
   <ul className="needs">
    <li className={e.have.days>=MIN_COMPLETE_DAYS?"done":""}><span>Vollständige Tage</span><b className="num">{e.have.days} von {MIN_COMPLETE_DAYS}</b></li>
    <li className={e.have.weights>=MIN_WEIGHTS?"done":""}><span>Tage mit Gewicht</span><b className="num">{e.have.weights} von {MIN_WEIGHTS}</b></li>
    <li className={e.have.span>=MIN_SPAN_DAYS?"done":""}><span>Tage zwischen erstem und letztem Gewicht</span><b className="num">{e.have.span} von {MIN_SPAN_DAYS}</b></li>
   </ul>
   <p className="helper">Schalte unter „Heute“ den Schalter „Tag vollständig“ ein, wenn alles drinsteht, und trage weiter unten dein Gewicht ein.</p>
  </>}
  {e.status==="unclear"&&<p>Deine Einträge und Gewichte passen noch nicht zusammen, es kommt kein glaubwürdiger Wert heraus. Prüfe, ob ein Gewicht vertippt ist oder an vollständigen Tagen Essen fehlt.</p>}
  {e.status==="ready"&&<>
   <p className="estimaterange num">{fmt(e.low,0)} bis {fmt(e.high,0)} <span>kcal am Tag</span></p>
   <p><b>Aus deinen Einträgen geschätzt.</b></p>
   <p className="helper">Grundlage: {e.have.days} vollständige Tage mit im Schnitt {fmt(e.meanKcal,0)} kcal und {e.have.weights} Gewichte (Trend {e.kgPerWeek>0?"+":""}{fmt(e.kgPerWeek,2)} kg je Woche). Die Formel aus deinem Profil rechnet zum Halten mit {fmt(e.formula,0)} kcal. Gerechnet wird näherungsweise mit 7.700 kcal je kg, das ist keine Messung.</p>
   {e.suggestion&&<div className="suggestion">
    <p><b>Vorschlag für dein Tagesziel: {fmt(e.suggestion.kcal,0)} kcal</b> (bisher {fmt(e.suggestion.current,0)} kcal). Es ändert sich erst, wenn du bestätigst.</p>
    {e.suggestion.floored&&<p className="helper">Unter deinen berechneten Grundumsatz geht der Vorschlag nicht.</p>}
    <button type="button" className="primary" disabled={busy} onClick={()=>send({action:"accept",kcal:e.suggestion!.kcal})}>{busy?"Moment …":"Als Ziel übernehmen"}</button>
    <p className="helper">Je Schritt höchstens {MAX_STEP} kcal, danach {STEP_DAYS} Tage kein neuer Vorschlag.</p>
   </div>}
   {e.blocked==="wait"&&e.nextDate&&<p className="helper">Den nächsten Vorschlag gibt es frühestens am {dayText(e.nextDate)}</p>}
   {e.blocked==="fits"&&<p className="helper">Dein Tagesziel passt zu deinen Einträgen, es gibt keinen neuen Vorschlag.</p>}
   {e.blocked==="wide"&&<p className="helper">Die Spanne ist noch zu groß für einen Vorschlag. Mehr Gewichte und vollständige Tage machen sie enger.</p>}
   {e.blocked==="weight"&&<p className="helper">Dein gemessenes Gewicht liegt deutlich über dem im Profil. Aktualisiere zuerst das Gewicht im Profil.</p>}
  </>}
  {target?.fromData&&confirmed&&<div className="owntarget">
   <p>Dein Tagesziel: <b className="num">{fmt(target.target,0)} kcal</b>, bestätigt am {dayText(confirmed.date)}</p>
   <div className="actions">{leaving?<><button type="button" className="secondary" disabled={busy} onClick={()=>send({action:"reset"})}>Wirklich zurück</button><button type="button" className="secondary" onClick={()=>setLeaving(false)}>Behalten</button></>:<button type="button" className="secondary" onClick={()=>setLeaving(true)}>Zurück zum Formelziel</button>}</div>
   {leaving&&<p className="helper">Den nächsten Vorschlag gibt es dann frühestens am {dayText(shiftDay(today(),STEP_DAYS))}</p>}
  </div>}
  {e.status!=="excluded"&&e.ask.map(a=><LowDay key={a.date} date={a.date} kcal={a.kcal} busy={busy} onMark={m=>void run(()=>onMark(a.date,m))}/>)}
 </section>;
}
