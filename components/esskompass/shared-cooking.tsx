"use client";
import {useState} from "react";
import {Users} from "lucide-react";
import {api} from "./ui";
import type {Meal} from "@/lib/nutrition";

// „Gemeinsam gekocht“ an einem Tagebucheintrag: aus den Zutaten wird ein geteiltes Rezept.
export function SharedCooking({meal,partner,onShared}:{meal:Meal,partner:string,onShared:(name:string)=>Promise<void>}){
 const [open,setOpen]=useState(false),[amount,setAmount]=useState<"pot"|"portion">("pot"),[servings,setServings]=useState("2"),[busy,setBusy]=useState(false),[error,setError]=useState("");
 if(!meal.ingredients?.length)return <p className="helper">Ohne Zutaten lässt sich dieser Eintrag nicht als gemeinsames Rezept teilen.</p>;
 async function share(){
  const n=Number(servings.replace(",","."));
  if(amount==="pot"&&!(n>=1&&n<=100)){setError("Bitte angeben, für wie viele Portionen der Topf reicht (1 bis 100).");return;}
  setBusy(true);setError("");
  try{await api("/api/meal/share",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({mealId:meal.id,amount,...(amount==="pot"?{servings:n}:{})})});setOpen(false);await onShared(meal.name);}
  catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 if(!open)return <div className="actions"><button type="button" className="secondary" onClick={()=>setOpen(true)}><Users size={15}/>Gemeinsam gekocht</button></div>;
 return <div className="cooked">
  <fieldset disabled={busy}><legend>Was sind die Mengen in diesem Eintrag?</legend>
   <label className="option"><input type="radio" name={"amount-"+meal.id} checked={amount==="pot"} onChange={()=>setAmount("pot")}/>Der ganze Topf</label>
   <label className="option"><input type="radio" name={"amount-"+meal.id} checked={amount==="portion"} onChange={()=>setAmount("portion")}/>Nur meine Portion</label>
   {amount==="pot"&&<label>Für wie viele Portionen reicht der Topf?<input type="number" inputMode="decimal" min="1" max="100" step=".5" value={servings} onChange={e=>setServings(e.target.value)}/></label>}
  </fieldset>
  <p className="helper">{partner} sieht den Namen, die Zutaten und die Mengen als Rezept. Datum, Uhrzeit, Foto und dein Ziel bleiben bei dir. Dein Tagebucheintrag bleibt unverändert{amount==="pot"?"; steht dort der ganze Topf, passe ihn über „Bearbeiten“ an.":"."}</p>
  {error&&<p className="message error" role="alert">{error}</p>}
  <div className="actions"><button type="button" className="primary" disabled={busy} onClick={share}>{busy?"Moment …":"Als Rezept teilen"}</button><button type="button" className="secondary" disabled={busy} onClick={()=>{setOpen(false);setError("");}}>Abbrechen</button></div>
 </div>;
}
