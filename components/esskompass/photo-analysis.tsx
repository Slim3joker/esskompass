"use client";
import {useEffect,useRef,useState} from "react";
import {Sparkles,Trash2} from "lucide-react";
import {photoAnalysisSchema,photoIngredients,shiftReplacements,PhotoAnalysis} from "@/lib/photo-analysis";
import {Food,Ingredient,fmt,recipeNutrients} from "@/lib/nutrition";
import {api,NutritionTable,SourceLink} from "./ui";
import {FoodSwapButton} from "./food-swap";
import {AiMissingHint,useSetup} from "./setup";

export function PhotoAnalysisPanel({photo,mealId,hasIngredients,onApply}:{photo:File|null,mealId?:string,hasIngredients:boolean,onApply:(name:string,items:Ingredient[])=>void}){
 const [available,setAvailable]=useState<boolean|null>(null),[hint,setHint]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false),[result,setResult]=useState<PhotoAnalysis|null>(null),[applied,setApplied]=useState(false),[swaps,setSwaps]=useState<Record<number,Food>>({});
 const request=useRef<AbortController|null>(null);
 const [provider,setProvider]=useState(""),setup=useSetup();
 useEffect(()=>{const controller=new AbortController();api("/api/photo/analyze",{signal:controller.signal}).then(d=>{if(!controller.signal.aborted){setAvailable(d.available);setProvider(d.provider);}}).catch(()=>{if(!controller.signal.aborted)setError("Die Verfügbarkeit der Fotoerkennung konnte nicht geprüft werden. Bitte die Seite neu laden.");});return()=>controller.abort();},[]);
 // The composer gives each photo/draft a new key, discarding old suggestions.
 useEffect(()=>()=>request.current?.abort(),[]);
 async function analyze(){
  request.current?.abort();const controller=new AbortController();request.current=controller;setBusy(true);setError("");setResult(null);setApplied(false);setSwaps({});
  try{
   const form=new FormData();if(photo)form.set("photo",photo);else if(mealId)form.set("mealId",mealId);form.set("hint",hint);
   const data=await api("/api/photo/analyze",{method:"POST",body:form,signal:controller.signal});
   if(!controller.signal.aborted)setResult(photoAnalysisSchema.parse(data.analysis));
  }catch(e){if(!controller.signal.aborted)setError((e as Error).message);}
  finally{if(!controller.signal.aborted)setBusy(false);}
 }
 const items=result?photoIngredients(result,"photo",swaps):[],totals=recipeNutrients(items);
 const valid=items.length>0&&items.every(item=>Number.isFinite(item.grams)&&item.grams>=1&&item.grams<=5000)&&totals.kcal!=null&&totals.kcal<=10000;
 return <div className="photo-analysis" aria-busy={busy}>
  <h3><Sparkles size={18}/> Kalorien aus dem Foto schätzen</h3>
  {available!==false&&<p className="helper">{provider?`Beim Analysieren werden dieses Foto und dein Hinweis an ${provider}${provider==="OpenCode Zen"?" und dessen Modellanbieter":""} gesendet. `:"Der KI-Dienst wird geprüft. "}Speisen, Mengen und Nährwerte sind Schätzungen. Öl, Saucen und verdeckte Zutaten können abweichen.</p>}
  {available===false?<><AiMissingHint setup={setup} photo/><p className="helper">Dein Foto kannst du schon speichern und später auswerten lassen.</p></>:<>
   <label>Hinweis zur Portion (optional)<input maxLength={500} value={hint} disabled={busy} onChange={e=>setHint(e.target.value)} placeholder="z. B. 1 Teller, Reis gekocht, mit 1 EL Öl"/></label>
   <div className="actions"><button className="secondary" type="button" disabled={busy||available!==true} onClick={analyze}><Sparkles size={17}/>{busy?"Foto wird analysiert …":"Foto analysieren"}</button>{busy&&<button type="button" className="secondary" onClick={()=>{request.current?.abort();setBusy(false);}}>Abbrechen</button>}</div>
  </>}
  {busy&&<p role="status" className="helper">Speisen und Portionsmengen werden geschätzt. Das kann einige Sekunden dauern.</p>}
  {error&&<p role="alert" className="message error">{error}</p>}
  {result&&<div className="photo-result">
   <div className="row"><h3>{result.items.length?"Vorschlag prüfen":"Keine Speisen erkannt"}</h3>{result.items.length>0&&<span className="pill dark">≈ {fmt(totals.kcal,0)} kcal</span>}</div>
   {result.notes&&<p className="helper">{result.notes}</p>}
   {result.items.length>0&&<>
    <label>Name der Mahlzeit<input value={result.name} maxLength={120} onChange={e=>{setApplied(false);setResult({...result,name:e.target.value});}}/></label>
    <div className="photo-items">{result.items.map((item,index)=><div className="photo-item" key={index}>
     <div><strong>{swaps[index]?.name??item.name}</strong><span className="caption">{swaps[index]?<SourceLink name={swaps[index].source.name} url={swaps[index].source.url}/>:`≈ ${fmt(item.kcalPer100g,0)} kcal / 100 g`}</span><FoodSwapButton current={item.name} onPick={food=>{setApplied(false);setSwaps({...swaps,[index]:food});}}/></div>
     <label>Geschätzte Menge (g)<input aria-label={"Geschätzte Menge für "+item.name} type="number" min="1" max="5000" step="any" value={item.grams||""} onChange={e=>{setApplied(false);setResult({...result,items:result.items.map((x,i)=>i===index?{...x,grams:Number(e.target.value)}:x)});}}/></label>
     <button type="button" className="iconbutton" aria-label={item.name+" aus Vorschlag entfernen"} onClick={()=>{setApplied(false);setSwaps(shiftReplacements(swaps,index));setResult({...result,items:result.items.filter((_,i)=>i!==index)});}}><Trash2 size={17}/></button>
    </div>)}</div>
    <NutritionTable values={totals} keys={["protein","fat","carbs"]}/>
    <p className="helper">Bitte Speisen und Mengen prüfen. Über „Ändern“ ersetzt du einen erkannten Namen durch einen Eintrag aus dem BLS – z. B. Mischweizenbrot durch Dinkeltoast; die Menge bleibt dabei erhalten.{hasIngredients&&" Die Übernahme ersetzt die bisherigen Zutaten und Nährwerte dieser Mahlzeit."}</p>
    <button type="button" className="secondary" disabled={!valid||!result.name.trim()||applied} onClick={()=>{onApply(result.name,items);setApplied(true);}}>{applied?"Vorschlag übernommen":hasIngredients?"Bisherige Zutaten durch Vorschlag ersetzen":"Vorschlag in Mahlzeit übernehmen"}</button>
    {applied&&<p role="status" className="helper">Übernommen. Mit „Mahlzeit speichern“ bzw. „Änderungen speichern“ ins Tagebuch eintragen.</p>}
   </>}
  </div>}
 </div>;
}
