"use client";
import {useCallback,useEffect,useState,FormEvent} from "react";
import {api} from "./ui";

type Overview={id:string,name:string|null,owner:boolean,partner:{name:string|null}|null,invite:{expires:number}|null,canInvite:boolean};
const when=(t:number)=>new Date(t).toLocaleString("de-DE",{dateStyle:"short",timeStyle:"short"});
const json=(body:unknown)=>({method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});

// Eigenes Konto: Anmeldename, zweite Person einladen, Passwort ändern.
export function AccountSettings({profileName,onChanged}:{profileName:string,onChanged:()=>Promise<void>}){
 const [info,setInfo]=useState<Overview|null>(null),[edited,setName]=useState<string|null>(null),[code,setCode]=useState<{code:string,expires:number}|null>(null);
 const [current,setCurrent]=useState(""),[next,setNext]=useState(""),[repeat,setRepeat]=useState("");
 const [error,setError]=useState(""),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 // Solange nichts getippt wurde: der Anmeldename, sonst als Vorschlag der Name aus dem Profil.
 const name=edited??info?.name??profileName;
 const load=useCallback(()=>api("/api/account",{cache:"no-store"}).then((b:Overview)=>setInfo(b)),[]);
 useEffect(()=>{load().catch(e=>setError((e as Error).message));},[load]);
 async function run(action:()=>Promise<void>){setBusy(true);setError("");setMessage("");try{await action();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 function saveName(e:FormEvent){e.preventDefault();void run(async()=>{await api("/api/account",json({action:"name",name}));await load();await onChanged();setMessage("Anmeldename gespeichert.");});}
 function invite(){void run(async()=>{const b=await api("/api/account",json({action:"invite",name}));setCode(b);await load();await onChanged();});}
 function cancel(){void run(async()=>{await api("/api/account",{method:"DELETE"});setCode(null);await load();setMessage("Der Einladungscode gilt nicht mehr.");});}
 function password(e:FormEvent){e.preventDefault();
  if(next!==repeat){setError("Die neuen Passwörter stimmen nicht überein.");setMessage("");return;}
  void run(async()=>{await api("/api/account",json({action:"password",current,next}));setCurrent("");setNext("");setRepeat("");setCode(null);await load();setMessage("Passwort geändert. Alle anderen Geräte sind abgemeldet. Schlüssel für KI-Assistenten gelten weiter.");});
 }
 return <section className="formcard accountcard"><p className="eyebrow">DEIN KONTO</p><h2>{info?.partner?"Zu zweit":"Anmeldung und zweite Person"}</h2>
  {info?.partner&&<p className="muted">Angemeldet als <strong>{info.name}</strong>. Das zweite Konto gehört <strong>{info.partner.name}</strong>. Gewicht, Tagebuch, Schlaf, Fotos und Favoriten bleiben getrennt. Ihr seht voneinander nur Rezepte, die jemand teilt. Nutzt am besten jeder das eigene Handy.</p>}
  {info&&!info.partner&&<p className="muted">Du kannst eine zweite Person einladen. Sie bekommt ein eigenes, getrenntes Tagebuch. Teilen könnt ihr nur einzelne Rezepte.</p>}
  {message&&<p className="message" role="status">{message}</p>}
  {error&&<p className="message error" role="alert">{error}</p>}
  {info&&<>
   <form onSubmit={saveName}><label>Dein Anmeldename<input required maxLength={40} value={name} onChange={e=>setName(e.target.value)} autoComplete="username"/></label><button className="secondary" disabled={busy||!name.trim()||name.trim()===info.name}>Name speichern</button></form>
   {info.canInvite&&<>
    <h3>Zweite Person einladen</h3>
    {code?<div className="tokenfresh" role="status"><strong>Einladungscode</strong><code className="invitecode">{code.code}</code><p>Wird nur jetzt angezeigt. Gilt bis {when(code.expires)} und nur einmal. Die zweite Person öffnet die Anmeldeseite, tippt auf „Ich habe einen Einladungscode“ und gibt Code, Name und ein eigenes Passwort ein.</p></div>
     :info.invite&&<p className="helper">Es gibt einen offenen Code bis {when(info.invite.expires)}. Ein neuer Code ersetzt ihn.</p>}
    <div className="actions"><button type="button" className="primary" disabled={busy||!name.trim()} onClick={invite}>{info.invite?"Neuen Code erzeugen":"Einladungscode erzeugen"}</button>{info.invite&&<button type="button" className="secondary" disabled={busy} onClick={cancel}>Code zurückziehen</button>}</div>
   </>}
   <details><summary>Passwort ändern</summary><form onSubmit={password}>
    <label>Bisheriges Passwort<input type="password" required maxLength={256} autoComplete="current-password" value={current} onChange={e=>setCurrent(e.target.value)}/></label>
    <label>Neues Passwort (mindestens 12 Zeichen)<input type="password" required minLength={12} maxLength={256} autoComplete="new-password" value={next} onChange={e=>setNext(e.target.value)}/></label>
    <label>Neues Passwort wiederholen<input type="password" required maxLength={256} autoComplete="new-password" value={repeat} onChange={e=>setRepeat(e.target.value)}/></label>
    <button className="secondary" disabled={busy}>Passwort ändern</button>
   </form></details>
  </>}
 </section>;
}
