"use client";
import {useEffect,useState} from "react";
import {KeyRound,Copy,Trash2} from "lucide-react";
import {api} from "./ui";

type Token={id:string,name:string,created:number,lastUsed:number|null};
const when=(t:number|null)=>t?new Date(t).toLocaleString("de-DE",{dateStyle:"short",timeStyle:"short"}):"noch nie";

// Schlüssel für KI-Assistenten (zum Beispiel Claude). Der Schlüssel wird genau einmal angezeigt.
export function AgentSettings(){
 const [tokens,setTokens]=useState<Token[]>([]),[name,setName]=useState(""),[fresh,setFresh]=useState<{name:string,token:string}|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 async function load(){try{const b=await api("/api/tokens",{cache:"no-store"});setTokens(b.tokens);}catch(e){setError((e as Error).message);}}
 useEffect(()=>{void load();},[]);
 async function create(e:React.FormEvent){e.preventDefault();setBusy(true);setError("");
  try{const b=await api("/api/tokens",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name})});setFresh({name,token:b.token});setName("");void load();}
  catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 async function revoke(t:Token){if(!confirm(`Schlüssel „${t.name}“ widerrufen? Der Assistent kann dann nichts mehr eintragen.`))return;
  try{await api("/api/tokens",{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:t.id})});void load();if(fresh&&t.name===fresh.name)setFresh(null);}catch(e){setError((e as Error).message);}}
 return (<section className="formcard agentcard"><p className="eyebrow">KI-ASSISTENTEN</p><h2>Einen Assistenten eintragen lassen</h2>
  <p className="muted">Freiwillig: Damit darf ein KI-Assistent wie Claude in deinem Namen Essen und Tageswerte eintragen. Das ist nicht der KI-Zugang der App, der steht oben unter „KI und Sprache“. Jeder Assistent bekommt einen eigenen, damit du ihn einzeln sperren kannst.</p>
  {fresh&&<div className="tokenfresh" role="status"><strong>Neuer Schlüssel für {fresh.name}</strong><p>Wird nur jetzt angezeigt. Kopieren und direkt beim Assistenten eintragen, nicht in einen Chat schicken.</p><code>{fresh.token}</code><button type="button" className="secondary" onClick={()=>navigator.clipboard?.writeText(fresh.token)}><Copy size={16}/>Kopieren</button></div>}
  <form className="tokenform" onSubmit={create}><label>Name des Assistenten<input required maxLength={60} value={name} onChange={e=>setName(e.target.value)} placeholder="z. B. Claude"/></label><button className="primary" type="submit" disabled={busy||!name.trim()}><KeyRound size={16}/>{busy?"Wird erzeugt …":"Zugang für Assistenten erzeugen"}</button></form>
  {error&&<p className="error" role="alert">{error}</p>}
  {tokens.length?<ul className="tokenlist">{tokens.map(t=><li key={t.id}><span><strong>{t.name}</strong><small>erstellt {when(t.created)} · zuletzt benutzt {when(t.lastUsed)}</small></span><button type="button" className="secondary" onClick={()=>revoke(t)}><Trash2 size={16}/>Widerrufen</button></li>)}</ul>:<p className="helper">Noch kein Schlüssel angelegt.</p>}
 </section>);
}
