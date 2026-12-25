"use client";
import {useEffect,useRef,useState} from "react";
import {Mic,Square,X} from "lucide-react";
import {Dialog,DialogContent,DialogDescription,DialogTitle} from "@/components/ui/dialog";
import {createDictation,speechConstructor,SpeechStatus} from "@/lib/speech-input";
import {fmt,type Meal} from "@/lib/nutrition";
import {api} from "./ui";
import {newEntryId} from "@/lib/client-id";
import {recorderSupported,startRecording,type Recording} from "@/lib/audio-recorder";
import {AiMissingHint,loadSetup,useSetup} from "./setup";

// Ohne Antwort vom Server gilt die KI als vorhanden: Dann meldet sich spätestens das Absenden.
function readiness(){return loadSetup().then(s=>({ai:s.ai.state==="ready",whisper:s.whisper.state==="ready"})).catch(()=>({ai:true,whisper:false}));}

type Result={status:"saved"|"duplicate",meal:Meal,dayKcal:number}|{status:"question",question:string,draftId:string,meal:Meal}|{status:"draft",meal:Meal,draftId:string};

// Schnell-Eintrag: sprechen oder tippen, „Fertig“, gespeichert. Rückfrage nur je nach Einstellung.
export function QuickEntry({open,onOpenChange,day,dayText,recent,onRepeat,onPending,onSaved,onManual,onSetup}:{open:boolean,onOpenChange:(v:boolean)=>void,day:string,dayText:string,recent:{id:string,name:string,kcal:number}[],onRepeat:(id:string)=>void,onPending:()=>void,onSaved:(meal:Meal,repeated:boolean)=>void,onManual:(text:string)=>void,onSetup:()=>void}){
 const [text,setText]=useState(""),[phase,setPhase]=useState<SpeechStatus>("idle"),[error,setError]=useState(""),[busy,setBusy]=useState(false),[pending,setPending]=useState<Result|null>(null),[answer,setAnswer]=useState("");
 const dictation=useRef<ReturnType<typeof createDictation>|null>(null),key=useRef(""),sendAfterStop=useRef(false),textRef=useRef("");textRef.current=text;
 const [mode,setMode]=useState<"checking"|"speech"|"record"|"none"|"noai">("checking"),[rec,setRec]=useState<"idle"|"recording"|"transcribing">("idle"),recording=useRef<Recording|null>(null);
 // Aufnahmen, die Whisper noch nicht verstanden hat, bleiben erhalten (auch nach dem Schließen).
 const kept=useRef<Blob[]>([]),[keptCount,setKeptCount]=useState(0);
 function keep(list:Blob[]){kept.current=list;setKeptCount(list.length);}
 const setup=useSetup(),noAi=mode==="noai";
 const supported=mode==="record"||mode==="speech",listening=mode==="record"?rec!=="idle":phase!=="idle";
 function stopListening(){if(mode==="record"){void stopRecording(false);return;}dictation.current?.stop();}
 async function beginRecording(){
  setError("");
  try{recording.current=await startRecording();setRec("recording");}
  catch{recording.current=null;setRec("idle");setError("Das Mikrofon wurde nicht freigegeben. Bitte in den Browser-Einstellungen erlauben oder den Text eintippen.");}
 }
 // Ton an Whisper schicken und den erkannten Text anhängen.
 async function recognise(blob:Blob){
  let res:Response;
  try{res=await fetch("/api/transcribe",{method:"POST",headers:{"Content-Type":blob.type||"audio/webm"},body:blob});}
  catch{throw new Error("Keine Verbindung zum Server.");}
  const body=await res.json().catch(()=>({}));
  if(res.status===401){window.location.replace("/login");throw new Error("Bitte melde dich an.");}
  if(!res.ok)throw new Error(body.error||"Die Spracherkennung hat nicht geklappt.");
  const joined=[textRef.current.trim(),String(body.text||"").trim()].filter(Boolean).join(" ").slice(0,2000);
  setText(joined);textRef.current=joined;
 }
 // Aufnahme beenden und erkennen; mit andThenSend direkt eintragen.
 async function stopRecording(andThenSend:boolean){
  const r=recording.current;if(!r)return;recording.current=null;setRec("transcribing");
  let blob:Blob|undefined;
  try{
   blob=await r.stop();
   await recognise(blob);
   setRec("idle");
   // Liegt noch eine ältere Aufnahme bereit, nicht ohne sie abschicken.
   if(andThenSend&&!kept.current.length)submit();
  }catch(e){if(blob)keep([...kept.current,blob]);setRec("idle");setError((e as Error).message);}
 }
 async function retryKept(){
  setError("");setRec("transcribing");
  try{while(kept.current.length){await recognise(kept.current[0]);keep(kept.current.slice(1));}}
  catch(e){setError((e as Error).message);}
  setRec("idle");
 }
 function listen(initial=""){
  const Constructor=speechConstructor();if(!Constructor)return;
  dictation.current?.dispose();setError("");
  dictation.current=createDictation(new Constructor(),initial,{text:setText,status:setPhase,error:setError});
  dictation.current.start();
 }
 useEffect(()=>{
  if(!open){dictation.current?.dispose();dictation.current=null;setPhase("idle");recording.current?.cancel();recording.current=null;setRec("idle");return;}
  setText("");setError("");setPending(null);setAnswer("");sendAfterStop.current=false;key.current=newEntryId();setRec("idle");
  let alive=true;
  void readiness().then(ready=>{
   if(!alive)return;
   // Ohne KI gar nicht erst zuhören: Das Gesagte könnte niemand auswerten.
   if(!ready.ai){setMode("noai");return;}
   const m=ready.whisper&&recorderSupported()?"record":speechConstructor()?"speech":"none";setMode(m);
   if(m==="record"){if(!kept.current.length)void beginRecording();}else if(m==="speech")listen();
  });
  const pause=()=>{if(document.hidden){dictation.current?.stop();if(recording.current)void stopRecording(false);}};document.addEventListener("visibilitychange",pause);
  return()=>{alive=false;document.removeEventListener("visibilitychange",pause);dictation.current?.dispose();recording.current?.cancel();recording.current=null;};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[open]);
 async function send(body:object){
  setBusy(true);setError("");
  try{
   const r:Result=await api("/api/meal/quick",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
   if(r.status==="saved"||r.status==="duplicate"){keep([]);onSaved(r.meal,r.status==="duplicate");onOpenChange(false);}
   else setPending(r);
  }catch(e){setError((e as Error).message);}
  finally{setBusy(false);}
 }
 function submit(){
  const value=textRef.current.trim();
  if(value.length<2){setError("Sag oder tippe kurz, was du gegessen hast.");return;}
  void send({text:value,date:day,key:key.current});
 }
 // Schließen während einer Rückfrage: Der Entwurf liegt auf dem Server und erscheint auf der Startseite.
 function close(){if(pending){keep([]);onPending();}onOpenChange(false);}
 // „Fertig“ während der Aufnahme: erst die letzten Wörter abwarten, dann senden.
 function finish(){if(mode==="record"){if(rec==="recording"){void stopRecording(true);return;}if(rec==="transcribing")return;submit();return;}if(listening){sendAfterStop.current=true;stopListening();return;}submit();}
 useEffect(()=>{if(phase==="idle"&&sendAfterStop.current){sendAfterStop.current=false;submit();}
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[phase]);
 const canUseBrowser=mode==="record"&&rec==="idle"&&keptCount>0&&!!speechConstructor();
 const noMic=mode==="none"&&typeof window!=="undefined"?(window.isSecureContext?"Dieser Browser kann nicht mitschreiben. Tippen oder das Mikrofon deiner Tastatur geht immer.":"Sprechen geht nur über eine https-Adresse. Tippen oder das Mikrofon deiner Tastatur geht immer."):"";
 const title=noAi?"Essen eintragen":pending?.status==="question"?"Kurze Rückfrage":pending?.status==="draft"?"Passt das so?":"Was hast du gegessen?";
 return <Dialog open={open} onOpenChange={v=>{if(busy)return;if(v)onOpenChange(true);else close();}}>
  <DialogContent className="quicksheet" showCloseButton={false}>
   <div className="grab" aria-hidden="true"/>
   <button className="quickclose iconbutton" type="button" aria-label="Schließen" onClick={close} disabled={busy}><X size={20}/></button>
   <DialogTitle>{title}</DialogTitle>
   <DialogDescription>{noAi?"Von Hand geht es sofort.":pending?.status==="question"?"Damit die Kalorien stimmen.":pending?"Einstellung „Immer bestätigen“.":rec==="transcribing"?"Einen Moment, ich schreibe es auf.":listening?"Ich höre zu. Sag einfach, was und wie viel.":supported?"Tippe aufs Mikrofon oder schreib es auf.":"Schreib kurz, was und wie viel du gegessen hast."}</DialogDescription>
   {!pending&&noAi&&<><AiMissingHint setup={setup}/><button type="button" className="primary wide" onClick={()=>{onOpenChange(false);onManual("");}}>Selbst eintragen</button>{setup?.owner&&<button type="button" className="secondary wide" onClick={()=>{onOpenChange(false);onSetup();}}>KI-Zugang einrichten</button>}</>}
   {!pending&&!noAi&&<>
    <p className="quickday">Wird eingetragen für: <b>{dayText}</b></p>
    <label className="sr-only" htmlFor="quicktext">Was du gegessen hast</label>
    <textarea id="quicktext" className="quicktext" value={text} onChange={e=>setText(e.target.value)} readOnly={listening} placeholder="z. B. zwei Brötchen mit Käse und ein Kaffee mit Milch…" rows={3} maxLength={2000} disabled={busy} autoComplete="off"/>
    {supported&&<button type="button" className={"quickmic"+(listening?" on":"")} onClick={()=>mode==="record"?(rec==="recording"?void stopRecording(false):rec==="idle"?void beginRecording():undefined):listening?stopListening():listen(text)} disabled={busy||rec==="transcribing"} aria-pressed={listening} aria-label={listening?"Aufnahme stoppen":"Aufnahme starten"}>{listening?<><span className="wave" aria-hidden="true"><i/><i/><i/><i/><i/></span><Square size={16}/>Stopp</>:<><Mic size={18}/>{text?"Weiter sprechen":"Sprechen"}</>}</button>}
    {supported&&<p className="quicksource">{mode==="record"?"Der Ton geht an euren eigenen Whisper-Server.":"Dein Browser schreibt mit und kann den Ton an seinen Anbieter schicken."}</p>}
    {noMic&&<p className="quicksource">{noMic}</p>}
    <button type="button" className="primary wide" onClick={finish} disabled={busy||rec==="transcribing"}>{busy?"Wird eingetragen…":rec==="transcribing"?"Wird erkannt…":phase==="stopping"||sendAfterStop.current?"Letzte Wörter…":"Fertig"}</button>
   </>}
   {pending?.status==="question"&&<div className="quickq">
    <p className="qtext">{pending.question}</p>
    <label className="sr-only" htmlFor="quickanswer">Deine Antwort</label>
    <input id="quickanswer" value={answer} onChange={e=>setAnswer(e.target.value)} placeholder="Deine Antwort…" autoComplete="off" disabled={busy} onKeyDown={e=>{if(e.key==="Enter"&&answer.trim())void send({draftId:pending.draftId,answer});}}/>
    <p className="estimate"><span>{pending.meal.name}</span><span className="num">ca. {fmt(pending.meal.kcal,0)} kcal</span></p>
    <button type="button" className="primary wide" disabled={busy} onClick={()=>send(answer.trim()?{draftId:pending.draftId,answer}:{draftId:pending.draftId})}>{busy?"Wird eingetragen…":answer.trim()?"Mit Antwort speichern":"Mit üblicher Portion speichern"}</button>
   </div>}
   {pending?.status==="draft"&&<div className="quickq">
    <p className="estimate strong"><span>{pending.meal.name}</span><span className="num">ca. {fmt(pending.meal.kcal,0)} kcal</span></p>
    <button type="button" className="primary wide" disabled={busy} onClick={()=>send({draftId:pending.draftId})}>{busy?"Wird eingetragen…":"Speichern"}</button>
   </div>}
   {error&&<p className="message error" role="alert">{error}</p>}
   {!pending&&<>
    {keptCount>0&&rec==="idle"&&<div className="quickkept" role="status"><span>{keptCount===1?"Eine Aufnahme ist noch nicht erkannt.":keptCount+" Aufnahmen sind noch nicht erkannt."}</span><button type="button" className="secondary" onClick={()=>void retryKept()} disabled={busy}>Noch einmal erkennen</button>{canUseBrowser&&<button type="button" className="secondary" onClick={()=>{setMode("speech");listen(textRef.current);}} disabled={busy}>Lieber den Browser mitschreiben lassen</button>}<button type="button" className="textbutton" onClick={()=>{keep([]);setError("");}} disabled={busy}>Aufnahme verwerfen</button></div>}
    {recent.length>0&&<div className="quickrecent"><p>Zuletzt gegessen · ein Tipp trägt es ein</p><ul>{recent.map(m=><li key={m.id}><button type="button" onClick={()=>{onOpenChange(false);onRepeat(m.id);}} disabled={busy}><span>{m.name}</span><small className="num">{fmt(m.kcal,0)} kcal</small></button></li>)}</ul></div>}
   </>}
   {!noAi&&<button type="button" className="textbutton centered" onClick={()=>{const typed=pending?"":textRef.current.trim();close();onManual(typed);}} disabled={busy}>Foto oder selbst eintragen</button>}
  </DialogContent>
 </Dialog>;
}
