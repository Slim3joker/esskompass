"use client";
import {useCallback,useEffect,useState,useSyncExternalStore} from "react";
import {Mic,Sparkles} from "lucide-react";
import {speechConstructor} from "@/lib/speech-input";
import {api} from "./ui";

type State="ready"|"missing"|"invalid";
export type Setup={owner:boolean,ai:{state:State,provider:string,variable:string},whisper:{state:State,model:string}};
const GUIDE="https://github.com/Slim3joker/esskompass#ki-zugang-einrichten";
const WHISPER_GUIDE="https://github.com/Slim3joker/esskompass#eigener-whisper-server-freiwillig";

// Einmal je Seitenaufruf fragen, Fehlschläge nicht merken.
let known:Promise<Setup>|null=null;
export function loadSetup(){return known??=(api("/api/setup",{cache:"no-store"}) as Promise<Setup>).catch(e=>{known=null;throw e;});}
export function useSetup(){
 const [setup,setSetup]=useState<Setup|null>(null);
 useEffect(()=>{let alive=true;loadSetup().then(s=>{if(alive)setSetup(s);}).catch(()=>{});return()=>{alive=false;};},[]);
 return setup;
}

// Kurzer Hinweis an der Stelle, an der die KI gebraucht würde. Nur das erste Konto kann etwas daran ändern.
export function AiMissingHint({setup,photo=false}:{setup:Setup|null,photo?:boolean}){
 const what=photo?"Kalorien aus dem Foto schätzen":"Essen aus deinen Worten eintragen";
 return <div className="message setuphint" role="status">{setup?.owner===false
  ?<p>{photo?"Fotos auswerten":"Eintragen per Sprache oder Text"} ist hier noch nicht eingeschaltet. Das macht die Person, die den Server betreibt.</p>
  :<p><strong>{setup?.ai.state==="invalid"?"Der KI-Zugang ist falsch eingetragen.":"Hier fehlt noch der KI-Zugang."}</strong> {what} geht erst, wenn er auf dem Server hinterlegt ist. Die Schritte stehen im Profil unter „KI und Sprache“.</p>}</div>;
}

function Check({kind,label}:{kind:"ai"|"whisper",label:string}){
 const [busy,setBusy]=useState(false),[result,setResult]=useState<{ok:boolean,message:string}|null>(null);
 async function run(){setBusy(true);setResult(null);
  try{setResult(await api("/api/setup",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({check:kind})}));}
  catch(e){setResult({ok:false,message:(e as Error).message});}finally{setBusy(false);}}
 return <><button type="button" className="secondary" disabled={busy} onClick={()=>void run()}>{busy?"Wird geprüft …":label}</button>
  {result&&<p className={"message"+(result.ok?"":" error")} role={result.ok?"status":"alert"}>{result.message}</p>}</>;
}
// Steht fest, solange die Seite offen ist.
const noChange=()=>()=>{};
const browserSpeech=()=>!window.isSecureContext?"insecure" as const:speechConstructor()?"yes" as const:"no" as const;
const stateLabel:Record<State,string>={ready:"Eingerichtet",missing:"Fehlt noch",invalid:"Falsch eingetragen"};

// Profil: der eine Ort, an dem steht, was eingerichtet ist und was noch zu tun ist.
export function SetupCard(){
 const [setup,setSetup]=useState<Setup|null>(null),[error,setError]=useState("");
 const browser=useSyncExternalStore(noChange,browserSpeech,()=>"yes" as const);
 const load=useCallback(()=>loadSetup().then(s=>{setSetup(s);setError("");}).catch(e=>setError((e as Error).message)),[]);
 useEffect(()=>{void load();},[load]);
 const ai=setup?.ai,whisper=setup?.whisper,owner=!!setup?.owner,variable=ai?.variable||"DEEPSEEK_API_KEY";
 return <section className="formcard setupcard" id="ki-und-sprache"><p className="eyebrow">KI UND SPRACHE</p><h2>Was schon eingerichtet ist</h2>
  {error&&<p className="message error" role="alert">{error} <button type="button" className="textbutton" onClick={()=>void load()}>Noch einmal</button></p>}
  {!setup&&!error&&<p className="muted" role="status">Wird geprüft …</p>}
  {setup&&ai&&whisper&&<>
   <div className="setuprow"><div className="setuphead"><Sparkles size={18} aria-hidden="true"/><h3>KI-Auswertung</h3><span className={"setupstate "+ai.state}>{ai.state==="ready"?ai.provider:stateLabel[ai.state]}</span></div>
    {ai.state==="ready"?<>
     <p className="helper">Texte und Fotos vom Essen gehen zum Schätzen an {ai.provider}.</p>
     {owner&&<><Check kind="ai" label="KI testen"/><p className="helper">Schickt „ein mittelgroßer Apfel“ an {ai.provider} und speichert nichts. Der Anbieter rechnet das wie einen normalen Eintrag ab.</p></>}
    </>:!owner?<p className="helper">Eintragen per Sprache, Text und Foto ist noch nicht eingeschaltet. Das macht die Person, die den Server betreibt. Alles andere geht schon.</p>
    :<>
     <p className="helper">{ai.state==="invalid"?"PHOTO_AI_PROVIDER auf dem Server hat einen unbekannten Wert. Erlaubt sind deepseek, openai und opencode.":ai.variable?`Als Anbieter ist ${ai.provider} gewählt, aber ${ai.variable} ist leer.`:"Ohne KI gehen Tagebuch, Suche, Barcode und Rezepte. Damit du dein Essen einfach sagen oder fotografieren kannst, braucht die App einen Zugang zu einem KI-Anbieter:"}</p>
     <ol className="setupsteps">
      {ai.state==="missing"&&<li>{ai.variable?`Bei ${ai.provider} einen API-Schlüssel anlegen.`:<>Einen API-Schlüssel anlegen, zum Beispiel bei <a href="https://platform.deepseek.com/api_keys" target="_blank" rel="noreferrer">DeepSeek</a> oder <a href="https://platform.openai.com/api-keys" target="_blank" rel="noreferrer">OpenAI</a>, und dort etwas Guthaben laden. Abgerechnet wird nach Verbrauch.</>}</li>}
      <li>Auf dem Server in die Datei <code>.env</code> schreiben: <code>{ai.state==="invalid"?"PHOTO_AI_PROVIDER=deepseek":variable+"=dein-schlüssel"}</code></li>
      <li>Die App neu starten. Mit Docker: <code>docker compose up -d</code>, ein einfacher Neustart des Containers reicht nicht.</li>
      <li>Diese Seite neu laden und hier auf „KI testen“ tippen.</li>
     </ol>
     <a href={GUIDE} target="_blank" rel="noreferrer">Ausführliche Anleitung</a>
    </>}
   </div>
   <div className="setuprow"><div className="setuphead"><Mic size={18} aria-hidden="true"/><h3>Spracherkennung</h3><span className={"setupstate "+(whisper.state==="missing"?"optional":whisper.state)}>{whisper.state==="ready"?"Eigener Whisper-Server":whisper.state==="invalid"?stateLabel.invalid:browser==="yes"?"Dein Browser":"Nur Tippen"}</span></div>
    {browser==="insecure"&&<p className="helper">Das Mikrofon geht nur über eine https-Adresse oder direkt auf dem Rechner, auf dem die App läuft (localhost). Diese Seite ist beides nicht.</p>}
    {whisper.state==="ready"?<><p className="helper">Am Mikrofon-Knopf geht der Ton an euren eigenen Server{whisper.model?`, Modell ${whisper.model}`:""}.</p>{owner&&<Check kind="whisper" label="Whisper testen"/>}</>
    :<>
     {whisper.state==="invalid"&&owner&&<p className="message error">WHISPER_URL auf dem Server ist ungültig. Erwartet wird http://host:port ohne Pfad.</p>}
     {browser==="yes"&&<p className="helper">Der Browser schreibt mit. Er kann den Ton dafür an seinen Anbieter schicken, Chrome zum Beispiel an Google.</p>}
     {browser==="no"&&<p className="helper">Dieser Browser kann nicht mitschreiben. Tippen oder das Mikrofon deiner Tastatur geht immer.</p>}
     {owner&&<p className="helper">Freiwillig: Mit einem eigenen <a href={WHISPER_GUIDE} target="_blank" rel="noreferrer">Whisper-Server</a> bleibt der Ton bei dir. Zum Loslegen brauchst du ihn nicht.</p>}
    </>}
   </div>
  </>}
 </section>;
}
