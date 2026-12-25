"use client";
import {useEffect,useRef,useState} from "react";
import {Check,Pencil,Search} from "lucide-react";
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from "@/components/ui/dialog";
import {Food,fmt} from "@/lib/nutrition";
import {api} from "./ui";

/* Erkannte Namen treffen den BLS-Katalog selten woertlich: die KI sagt
 * "Mischweizenbrot", der Katalog kennt "Weizenmischtoastbrot" und "Roggenmischbrot".
 * Deshalb sucht der Dialog nach einem leeren Treffer das Grundwort: die kuerzeste
 * Endung, die noch Treffer liefert ("mischweizenbrot" -> "brot", "dinkeltoast" -> "toast").
 * Der Suchbegriff des Nutzers bleibt dabei unangetastet; die Vorschlaege werden nur
 * erklaert ("Kein Eintrag fuer ... Vorschlaege fuer brot"). */
async function searchFoods(term:string,offset:number,signal?:AbortSignal){
 const d=await api("/api/foods?q="+encodeURIComponent(term)+"&offset="+offset,{signal});
 return {foods:d.foods as Food[],total:Number(d.total)||0};
}
async function baseWord(term:string,signal?:AbortSignal){
 let best="",bestTotal=0,bestFoods:Food[]=[];
 for(let n=4;n<=term.length;n++){
  const candidate=term.slice(-n),found=await searchFoods(candidate,0,signal);
  if(!found.total){if(best)break;continue;}
  if(!best||found.total>=bestTotal){best=candidate;bestTotal=found.total;bestFoods=found.foods;}
  else break;
 }
 return best?{term:best,foods:bestFoods,total:bestTotal}:null;
}

export function FoodSwapButton({current,label="Ändern",onPick}:{current:string,label?:string,onPick:(food:Food)=>void}){
 const [open,setOpen]=useState(false);
 return <>
  <button type="button" className="textbutton swapbutton" onClick={()=>setOpen(true)} aria-label={current+" ändern"}><Pencil size={13}/>{label}</button>
  <Dialog open={open} onOpenChange={setOpen}>
   <DialogContent className="food-dialog">
    <DialogHeader><DialogTitle>Zutat ändern</DialogTitle><DialogDescription>„{current}“ durch einen Eintrag aus dem BLS 4.0 ersetzen. Die Menge bleibt erhalten.</DialogDescription></DialogHeader>
    {open&&<SwapSearch current={current} onPick={food=>{onPick(food);setOpen(false);}}/>}
   </DialogContent>
  </Dialog>
 </>;
}

function SwapSearch({current,onPick}:{current:string,onPick:(food:Food)=>void}){
 const [q,setQ]=useState(current.trim()),[foods,setFoods]=useState<Food[]>([]),[total,setTotal]=useState(0),[offset,setOffset]=useState(0),[note,setNote]=useState(""),[busy,setBusy]=useState(true),[error,setError]=useState("");
 const seq=useRef(0);
 useEffect(()=>{
  let cancelled=false;const controller=new AbortController(),rev=++seq.current;
  const timer=setTimeout(async()=>{
   setBusy(true);
   try{
    const term=q.trim();
    let found=await searchFoods(term,offset,controller.signal),hint="";
    if(!found.total&&!offset&&term&&!/\s/.test(term)){
     const base=await baseWord(term,controller.signal);
     if(base&&base.term!==term){found={foods:base.foods,total:base.total};hint=`Kein Eintrag für „${term}“. Vorschläge für „${base.term}“ – oben kannst du den Suchbegriff ändern.`;}
    }
    if(cancelled||rev!==seq.current)return;
    setFoods(found.foods);setTotal(found.total);setNote(hint);setError("");
   }catch(e){if(!cancelled&&(e as Error).name!=="AbortError"){setError((e as Error).message);setFoods([]);setTotal(0);}}
   finally{if(!cancelled&&rev===seq.current)setBusy(false);}
  },250);
  return ()=>{cancelled=true;clearTimeout(timer);controller.abort();};
 },[q,offset]);
 return <>
  <div className="searchbar"><Search size={20}/><input autoFocus aria-label="Lebensmittel suchen" placeholder="Brot, Dinkeltoast, Joghurt …" value={q} maxLength={120} onChange={e=>{setQ(e.target.value);setOffset(0);}}/></div>
  {note&&<p className="swapnote">{note}</p>}
  <div className="resulthead"><span>{busy?"Suche läuft …":total.toLocaleString("de-DE")+" Treffer"}</span><span>Werte je 100 g</span></div>
  <div className="swaprows" aria-busy={busy}>{!busy&&foods.map(food=><article className="foodrow" key={food.id}>
   <button type="button" className="foodselect" onClick={()=>onPick(food)}><span className="foodcategory">{food.category}</span><strong>{food.name}</strong><span className="foodmacros">{fmt(food.nutrients.kcal,0)} kcal · P {fmt(food.nutrients.protein)} · F {fmt(food.nutrients.fat)} · KH {fmt(food.nutrients.carbs)} g</span><span className="caption">je {food.basis==="100ml"?"100 ml":"100 g"} · {food.source.name}</span></button>
   <button type="button" className="secondary" aria-label={food.name+" übernehmen"} onClick={()=>onPick(food)}><Check size={16}/>Übernehmen</button>
  </article>)}{!busy&&!foods.length&&!error&&<p className="empty">Keine Treffer. Versuche einen kürzeren Begriff, z. B. „Brot“ statt „Mischweizenbrot“.</p>}</div>
  <div className="pager"><button type="button" className="secondary" disabled={offset===0||busy} onClick={()=>setOffset(Math.max(0,offset-30))}>Zurück</button><span>{total?offset+1:0}–{Math.min(offset+30,total)} von {total}</span><button type="button" className="secondary" disabled={offset+30>=total||busy} onClick={()=>setOffset(offset+30)}>Weiter</button></div>
  {error&&<p role="alert" className="message error">{error}</p>}
  <p className="helper">Die Menge dieser Zutat bleibt gleich. Der neue Eintrag bringt die vollständigen BLS-Nährwerte mit.</p>
 </>;
}
