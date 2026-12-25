"use client";
import {useEffect,useRef,useState} from "react";
import {Mic,Square,Sparkles,Trash2,X} from "lucide-react";
import {Dialog,DialogClose,DialogContent,DialogDescription,DialogHeader,DialogTitle,DialogTrigger} from "@/components/ui/dialog";
import {Food,Ingredient,recipeNutrients,fmt} from "@/lib/nutrition";
import {photoAnalysisSchema,photoIngredients,shiftReplacements,PhotoAnalysis} from "@/lib/photo-analysis";
import {createDictation,speechConstructor,SpeechStatus} from "@/lib/speech-input";
import {api,NutritionTable,SourceLink} from "./ui";
import {FoodSwapButton} from "./food-swap";
import {AiMissingHint,useSetup} from "./setup";

export function VoiceMealEntry({hasIngredients,onApply}:{hasIngredients:boolean,onApply:(name:string,items:Ingredient[])=>void}){
 const [open,setOpen]=useState(false),setup=useSetup(),missing=!!setup&&setup.ai.state!=="ready";
 return <Dialog open={open} onOpenChange={setOpen}>
  <DialogTrigger asChild><button type="button" className="voice-entry"><span className="voice-entry-icon"><Mic size={25}/></span><span><strong>Mit KI eintragen</strong><span>{missing?"Noch nicht eingerichtet":"Essen einsprechen oder beschreiben"}</span></span><Sparkles size={21}/></button></DialogTrigger>
  <DialogContent className="voice-dialog" showCloseButton={false}>
   <DialogClose asChild><button className="voice-close iconbutton" type="button" aria-label="KI-Aufnahme schließen"><X size={20}/></button></DialogClose>
   <DialogHeader><DialogTitle><Mic size={24}/> Dein Essen, in deinen Worten</DialogTitle><DialogDescription>Zum Beispiel: „Ich hatte zwei Eier, ein Brötchen mit zehn Gramm Butter und einen Kaffee mit etwas Milch.“</DialogDescription></DialogHeader>
   {open&&(missing?<AiMissingHint setup={setup}/>:<VoiceMealForm hasIngredients={hasIngredients} onApply={(name,items)=>{onApply(name,items);setOpen(false);}}/>)}
  </DialogContent>
 </Dialog>;
}

function VoiceMealForm({hasIngredients,onApply}:{hasIngredients:boolean,onApply:(name:string,items:Ingredient[])=>void}){
 const [description,setDescription]=useState(""),[phase,setPhase]=useState<SpeechStatus>("idle"),[error,setError]=useState(""),[busy,setBusy]=useState(false),[provider,setProvider]=useState(""),[available,setAvailable]=useState<boolean|null>(null),[result,setResult]=useState<PhotoAnalysis|null>(null);
 const dictation=useRef<ReturnType<typeof createDictation>|null>(null),request=useRef<AbortController|null>(null);
 const [swaps,setSwaps]=useState<Record<number,Food>>({});
 const supported=!!speechConstructor(),recording=phase!=="idle";
 useEffect(()=>{
  const controller=new AbortController();
  api("/api/meal/analyze",{signal:controller.signal}).then(data=>{if(!controller.signal.aborted){setAvailable(data.available);setProvider(data.provider);}}).catch(()=>{if(!controller.signal.aborted)setError("Der KI-Dienst konnte nicht geprüft werden. Bitte das Fenster schließen und erneut öffnen.");});
  const pause=()=>{if(document.hidden)dictation.current?.stop();};document.addEventListener("visibilitychange",pause);
  return()=>{controller.abort();request.current?.abort();dictation.current?.dispose();document.removeEventListener("visibilitychange",pause);};
 },[]);
 function start(){
  const Constructor=speechConstructor();if(!Constructor)return;
  dictation.current?.dispose();setError("");setResult(null);
  try{dictation.current=createDictation(new Constructor(),description,{text:setDescription,status:setPhase,error:setError});dictation.current.start();}
  catch{setPhase("idle");setError("Das Mikrofon konnte nicht gestartet werden. Bitte tippen oder das Mikrofon deiner Handytastatur nutzen.");}
 }
 async function analyze(){
  const text=description.trim();if(text.length<3)return;
  const controller=new AbortController();request.current=controller;setBusy(true);setError("");setResult(null);setSwaps({});
  try{const data=await api("/api/meal/analyze",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({description:text}),signal:controller.signal});if(!controller.signal.aborted)setResult(photoAnalysisSchema.parse(data.analysis));}
  catch(e){if(!controller.signal.aborted)setError((e as Error).message);}
  finally{if(!controller.signal.aborted)setBusy(false);}
 }
 const items=result?photoIngredients(result,"description",swaps):[],totals=recipeNutrients(items),valid=result&&result.name.trim()&&items.length>0&&photoAnalysisSchema.safeParse(result).success;
 return <div className="voice-form" aria-busy={busy}>
  <div className="voice-controls">
   {supported?<button type="button" className={"primary"+(recording?" recording":"")} disabled={busy||phase==="stopping"} onClick={()=>recording?dictation.current?.stop():start()}>{recording?<Square size={18}/>:<Mic size={20}/>}{{idle:description?"Weiter diktieren":"Aufnahme starten",starting:"Aufnahme abbrechen",listening:"Aufnahme beenden",stopping:"Aufnahme wird beendet …"}[phase]}</button>:<p className="message">Die direkte Spracherkennung ist in diesem Browser nicht verfügbar. Du kannst unten tippen oder das Mikrofon deiner Handytastatur verwenden. Für die Mikrofontaste bitte die HTTPS-Adresse in einem unterstützten Browser öffnen.</p>}
   <p className="helper" role="status">{phase==="starting"?"Bitte erlaube deinem Browser den Mikrofonzugriff.":phase==="listening"?"Ich höre zu … Nenne Lebensmittel, Menge und Zubereitung.":phase==="stopping"?"Die letzten Worte werden übernommen.":"Gramm, Stückzahlen, Getränke, Öl und Saucen helfen bei einer realistischen Schätzung."}</p>
  </div>
  {supported&&<p className="caption voice-privacy">Die Spracherkennung deines Browsers kann Audio an dessen Sprachdienst senden. Esskompass speichert keine Tonaufnahme.</p>}
  <label>Deine Essensbeschreibung<textarea maxLength={2000} rows={5} disabled={recording||busy} value={description} onChange={e=>{setDescription(e.target.value);setResult(null);}} placeholder="Was hast du gegessen und getrunken? Du kannst hier auch direkt schreiben."/></label>
  <p className="caption">{description.length} / 2000 Zeichen · Erkannten Text bitte prüfen.</p>
  <p className="helper">{provider?`Beim Auswerten geht ausschließlich dieser Text an ${provider}${provider==="OpenCode Zen"?" und dessen Modellanbieter":""}. `:available===null?"Der KI-Dienst wird geprüft. ":""}Mengen ohne genaue Angaben und Nährwerte werden geschätzt.</p>
  {available===false&&<p className="message">Der KI-Zugang ist noch nicht eingerichtet. Dein Text bleibt hier bearbeitbar.</p>}
  <div className="actions"><button type="button" className="primary" disabled={busy||recording||available!==true||description.trim().length<3} onClick={analyze}><Sparkles size={18}/>{busy?"Mahlzeit wird geschätzt …":"Mahlzeit auswerten"}</button>{busy&&<button type="button" className="secondary" onClick={()=>{request.current?.abort();setBusy(false);}}>Auswertung abbrechen</button>}</div>
  {busy&&<p role="status" className="helper">Die KI schätzt Speisen, Mengen und Nährwerte. Das kann einige Sekunden dauern.</p>}
  {error&&<p role="alert" className="message error">{error}</p>}
  {result&&<section className="voice-result" aria-label="Mahlzeitvorschlag">
   <div className="row"><h3>{items.length?"So habe ich dich verstanden":"Bitte genauer beschreiben"}</h3>{items.length>0&&<span className="pill dark">≈ {fmt(totals.kcal,0)} kcal</span>}</div>
   {result.notes&&<p className="message">{result.notes}</p>}
   {items.length>0&&<>
    <label>Name der Mahlzeit<input maxLength={120} value={result.name} onChange={e=>setResult({...result,name:e.target.value})}/></label>
    <div className="photo-items">{result.items.map((item,index)=><div className="photo-item" key={index}>
     <div><strong>{swaps[index]?.name??item.name}</strong><span className="caption">{swaps[index]?<SourceLink name={swaps[index].source.name} url={swaps[index].source.url}/>:`≈ ${fmt(item.kcalPer100g,0)} kcal / 100 g`}</span><FoodSwapButton current={item.name} onPick={food=>setSwaps({...swaps,[index]:food})}/></div>
     <label>Menge (g)<input aria-label={"Menge für "+item.name} type="number" min="1" max="5000" step="any" value={item.grams||""} onChange={e=>setResult({...result,items:result.items.map((x,i)=>i===index?{...x,grams:Number(e.target.value)}:x)})}/></label>
     <button type="button" className="iconbutton" aria-label={item.name+" aus Vorschlag entfernen"} onClick={()=>{setSwaps(shiftReplacements(swaps,index));setResult({...result,items:result.items.filter((_,i)=>i!==index)});}}><Trash2 size={17}/></button>
    </div>)}</div>
    <NutritionTable values={totals} keys={["protein","fat","carbs"]}/>
    <p className="helper">Bitte Mengen und Annahmen prüfen. Über „Ändern“ ersetzt du einen erkannten Namen durch einen Eintrag aus dem BLS – z. B. Mischweizenbrot durch Dinkeltoast; die Menge bleibt dabei erhalten. Nach der Übernahme kannst du weitere Zutaten ergänzen und die Mahlzeit speichern.{hasIngredients&&" Die bisherigen Zutaten und Nährwerte werden durch diesen Vorschlag ersetzt."}</p>
    <button type="button" className="primary" disabled={!valid} onClick={()=>onApply(result.name,items)}>{hasIngredients?"Bisherige Zutaten durch Vorschlag ersetzen":"Vorschlag übernehmen"}</button>
   </>}
  </section>}
 </div>;
}
