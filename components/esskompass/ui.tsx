"use client";
import {Select,SelectTrigger,SelectValue,SelectContent,SelectItem} from "@/components/ui/select";
import {Nutrients,NutrientKey,nutrientKeys,labels,units,fmt} from "@/lib/nutrition";
export function Choice({label,value,onChange,options}:{label:string,value:string,onChange:(s:string)=>void,options:string[][]}){return <div className="field"><span>{label}</span><Select value={value} onValueChange={onChange}><SelectTrigger aria-label={label}><SelectValue/></SelectTrigger><SelectContent>{options.map(([v,l])=><SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent></Select></div>;}
export function NutritionTable({values,keys=nutrientKeys}:{values:Partial<Nutrients>,keys?:readonly NutrientKey[]}){return <dl className="nutritionlist">{keys.map(k=><div key={k}><dt>{labels[k]}</dt><dd>{fmt(values[k],k==="kcal"?0:1)} <span>{units[k]}</span></dd></div>)}</dl>;}
// Antwortet der Server nicht mit JSON (Fehlerseite, Netz weg), erscheint eine deutsche Meldung statt eines Parserfehlers.
// Die Seite schickt mit, welches Konto sie zeigt. So schreibt ein alter Tab nach einem Kontowechsel nichts ins falsche Konto.
let shownAccount="";
export function showAccount(id:string){shownAccount=id;}
export async function api(url:string,options?:RequestInit){
 const aborted=(e:unknown)=>(e as Error)?.name==="AbortError";
 if(shownAccount){const headers=new Headers(options?.headers);headers.set("x-ess-account",shownAccount);options={...options,headers};}
 let r:Response;try{r=await fetch(url,options);}catch(e){if(aborted(e))throw e;throw new Error("Keine Verbindung zum Server. Bitte prüfe dein Netz und versuche es noch einmal.");}
 if(r.status===401){window.location.replace("/login");throw new Error("Bitte melde dich an.");}
 const d:any=await r.json().catch(e=>{if(aborted(e))throw e;return null;});
 if(d?.accountChanged){window.location.reload();throw new Error(d.error);}
 if(!r.ok)throw new Error(d?.error||(r.status===413?"Die Eingabe ist zu groß.":`Der Server ist gerade nicht erreichbar (Fehler ${r.status}). Bitte versuche es gleich noch einmal.`));
 if(d===null)throw new Error("Die Antwort des Servers war nicht lesbar. Bitte lade die Seite neu.");
 return d;
}
export function SourceLink({name,url}:{name:string,url:string}){let safe=false;try{safe=new URL(url).protocol==="https:";}catch{}return safe?<a href={url} target="_blank" rel="noreferrer">{name}</a>:<span>{name}</span>;}
