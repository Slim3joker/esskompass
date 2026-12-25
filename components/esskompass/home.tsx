"use client";
import {quantityLabel} from "@/lib/portions";
import {hasAIEstimate} from "@/lib/photo-analysis";
import {newEntryId} from "@/lib/client-id";
import {useState,useEffect,useRef,FormEvent} from "react";
import {Utensils,UserRound,ChartNoAxesColumnIncreasing,Search,BookOpen,HeartPulse,ChevronLeft,ChevronRight,Trash2,Pencil,Copy,ArrowRight,House,Mic,Droplets,LogOut,RotateCcw} from "lucide-react";
import {Tabs,TabsList,TabsTrigger,TabsContent} from "@/components/ui/tabs";
import {Progress} from "@/components/ui/progress";
import {Profile,Meal,Food,Recipe,Ingredient,Daily,profileSchema,today,shiftDay,dailyNutrients,fmt,nutrientKeys,labels,units} from "@/lib/nutrition";
import {api,showAccount,NutritionTable,SourceLink} from "@/components/esskompass/ui";
import {AccountSettings} from "@/components/esskompass/account-settings";
import {SharedCooking} from "@/components/esskompass/shared-cooking";
import {FoodBrowser} from "@/components/esskompass/food-browser";
import {MealComposer,MealDraft,freshDraft,clockNow} from "@/components/esskompass/meal-composer";
import {OpenDrafts} from "@/components/esskompass/open-drafts";
import type {OpenDraft} from "@/lib/drafts";
import {Recipes,type ListedRecipe} from "@/components/esskompass/recipes";
import {DailyTracker,Trends} from "@/components/esskompass/tracking";
import {PurineGuide} from "@/components/esskompass/purine-guide";
import {ProfileForm} from "@/components/esskompass/profile-form"
import {AgentSettings} from "@/components/esskompass/agent-settings";
import {QuickEntry} from "@/components/esskompass/quick-entry";
import {SetupCard,useSetup} from "@/components/esskompass/setup";
import {CompleteDay,EstimateCard,type Mark} from "@/components/esskompass/estimate-card";
import {effectiveTarget,type ConfirmedTarget,type Estimate} from "@/lib/estimate";
type Reading={time:string,kind:string,value:number|null,durationH:number|null,note:string};
type Me={id:string,name:string|null,partner:string|null};
type Snapshot={me:Me|null,profile:Profile|null,meals:Meal[],favorites:Food[],recipes:ListedRecipe[],daily:Daily[],history:{date:string,kcal:number,count:number}[],readings:Reading[],lateMeals:{time:string,name:string,kcal:number}[],drafts:OpenDraft[],recent:{id:string,name:string,kcal:number}[],estimate:Estimate|null,confirmed:ConfirmedTarget|null};
const blank:Snapshot={me:null,profile:null,meals:[],favorites:[],recipes:[],daily:[],history:[],readings:[],lateMeals:[],drafts:[],recent:[],estimate:null,confirmed:null};
const usualTime:Record<string,string>={"Frühstück":"08:00","Mittagessen":"12:30","Snack":"15:30","Abendessen":"19:00"};
function dayLabel(day:string){if(!day)return "";const d=new Date(day+"T12:00:00"),t=today(),short=d.toLocaleDateString("de-DE",{day:"numeric",month:"short"});return day===t?"Heute, "+short:day===shiftDay(t,-1)?"Gestern, "+short:day===shiftDay(t,1)?"Morgen, "+short:d.toLocaleDateString("de-DE",{weekday:"short",day:"numeric",month:"short"});}
function whenText(date:string,time?:string){const t=today(),d=date===t?"heute":date===shiftDay(t,-1)?"gestern":"den "+new Date(date+"T12:00:00").toLocaleDateString("de-DE",{day:"numeric",month:"numeric"});return time?d+" "+time:d;}
const emptyProfile={name:"",age:"",weight:"",height:"",sex:"none",activity:"1.4",goal:"maintain",appetite:"medium",tendency:"average",diet:"all",special:"no",notes:"",askMode:"unclear"};
export default function Home(){
 const [tab,setTab]=useState("today"),[day,setDay]=useState(""),[data,setData]=useState<Snapshot>(blank),[profileDraft,setProfileDraft]=useState<any>(emptyProfile),[draft,setDraft]=useState<MealDraft>(freshDraft),[catalogCategory,setCatalogCategory]=useState("");
 const [loading,setLoading]=useState(true),[loaded,setLoaded]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[deleteId,setDeleteId]=useState(""),[expanded,setExpanded]=useState("");
 const [quick,setQuick]=useState(false),[toast,setToast]=useState<{text:string,undo?:()=>Promise<void>}|null>(null);
 useEffect(()=>{if(data.me)showAccount(data.me.id);},[data.me]);
 const setup=useSetup(),noAi=!!setup&&setup.ai.state!=="ready";
 const revision=useRef(0),initial=useRef(true),selectedDay=useRef(day),toastTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);selectedDay.current=day;
 function showToast(text:string,undo?:()=>Promise<void>){clearTimeout(toastTimer.current);setToast({text,undo});toastTimer.current=setTimeout(()=>setToast(null),undo?6000:2500);}
 useEffect(()=>{const u=new URL(window.location.href);if(u.searchParams.get("sprechen")==="1"){setQuick(true);u.searchParams.delete("sprechen");window.history.replaceState(null,"",u.pathname+u.search+u.hash);}},[]);
 useEffect(()=>{setDay(today());setDraft(d=>d.id||d.name||d.ingredients.length?d:freshDraft());},[]);
 // Still nachladen (ohne „Wird geladen“), damit Einträge und Rückfragen von Assistenten auftauchen.
 async function refresh(){const date=selectedDay.current,rev=revision.current;if(!date)return;try{const result=await api("/api/state?date="+date);if(rev===revision.current&&date===selectedDay.current)setData(result);}catch{}}
 // Tageswechsel bei offener App: beim Zurückkehren und einmal pro Minute prüfen. Stand die Ansicht auf dem bisherigen Heute, springt sie mit.
 const todayRef=useRef(""),[,setTodayDate]=useState("");
 useEffect(()=>{
  todayRef.current=today();
  const check=(back:boolean)=>{
   if(document.hidden)return;
   const now=today(),before=todayRef.current;
   if(now!==before){
    todayRef.current=now;setTodayDate(now);
    // Ein angefangener Entwurf behält den Tag, an dem er begonnen wurde.
    if(selectedDay.current===before){setDraft(d=>d.id||d.date||!(d.name||d.kcal||d.ingredients.length)?d:{...d,date:before});setDay(now);return;}
   }
   if(back)void refresh();
  };
  const back=()=>check(true),timer=setInterval(()=>check(false),60000);
  document.addEventListener("visibilitychange",back);window.addEventListener("focus",back);
  return()=>{clearInterval(timer);document.removeEventListener("visibilitychange",back);window.removeEventListener("focus",back);};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[]);
 async function load(date=selectedDay.current){const rev=++revision.current;setLoading(true);setError("");try{const result=await api("/api/state?date="+date);if(rev!==revision.current||date!==selectedDay.current)return;setData(result);setLoaded(true);if(initial.current){setProfileDraft(result.profile||emptyProfile);if(!result.profile)setTab("profile");initial.current=false;}}catch(e){if(rev===revision.current&&date===selectedDay.current){setError((e as Error).message);setLoaded(false);}}finally{if(rev===revision.current&&date===selectedDay.current)setLoading(false);}}
 useEffect(()=>{if(day)void load(day);},[day]);
 const p=data.profile,target=effectiveTarget(p,data.confirmed,data.estimate?.measured??null),totals=dailyNutrients(data.meals),total=totals.kcal.value;
 useEffect(()=>{const context=(document as any).modelContext;if(!context?.registerTool)return;const life=new AbortController();try{Promise.resolve(context.registerTool({name:"read_food_diary",description:"Read the selected day's saved meals, nutrient totals with missing-value counts, and calorie estimate. Does not change data.",inputSchema:{type:"object",properties:{},additionalProperties:false},annotations:{readOnlyHint:true,untrustedContentHint:true},execute:(input:unknown)=>{if(!input||typeof input!=="object"||Object.keys(input).length)throw new Error("Expected an empty object.");if(!loaded||loading)throw new Error("Diary not loaded.");return{date:day,target:target?.target??null,nutrients:totals,meals:data.meals};}},{signal:life.signal})).catch(()=>{});}catch{}return()=>life.abort();},[day,data,loaded,loading]);
 function navigate(v:string){setTab(v);setNotice("");}
 // Von Hand eintragen. Schon Getipptes wird zum Namen, ein angefangener Entwurf bleibt.
 function manual(text:string){if(!draft.id&&!draft.ingredients.length&&!draft.name)setDraft({...freshDraft(),name:text.replace(/\s+/g," ").slice(0,120)});navigate("meal");}
 function openSetup(){navigate("profile");setTimeout(()=>document.getElementById("ki-und-sprache")?.scrollIntoView({block:"start"}),50);}
 function find(category=""){setCatalogCategory(category);navigate("foods");}
 function add(item:Ingredient){setDraft(d=>({...d,name:d.name||item.food.name.slice(0,120),ingredients:[...d.ingredients,item]}));}
 async function favorite(food:Food){const exists=data.favorites.some(x=>x.id===food.id);if(exists){await api("/api/library?id="+encodeURIComponent(food.id),{method:"DELETE"});setData(d=>({...d,favorites:d.favorites.filter(x=>x.id!==food.id)}));}else{await api("/api/library",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind:"favorite",data:food})});setData(d=>({...d,favorites:[food,...d.favorites.filter(x=>x.id!==food.id)]}));}}
 async function saveRecipe(recipe:Recipe){await api("/api/library",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind:"recipe",data:recipe})});setData(d=>({...d,recipes:[{...recipe,shared:d.recipes.some(x=>!x.by&&x.id===recipe.id&&x.shared)},...d.recipes.filter(x=>!!x.by||x.id!==recipe.id)]}));}
 async function removeRecipe(recipe:Recipe){await api("/api/library?id="+encodeURIComponent(recipe.id),{method:"DELETE"});setData(d=>({...d,recipes:d.recipes.filter(x=>!!x.by||x.id!==recipe.id)}));}
 async function shareRecipe(recipe:ListedRecipe,shared:boolean){await api("/api/library",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:recipe.id,shared})});setData(d=>({...d,recipes:d.recipes.map(x=>!x.by&&x.id===recipe.id?{...x,shared}:x)}));showToast(shared?`Geteilt: ${recipe.name}`:`Nicht mehr geteilt: ${recipe.name}`);}
 function useRecipe(recipe:Recipe,n:number){setDraft({...freshDraft(),name:recipe.name,portion:fmt(n)+" Portion(en)",ingredients:recipe.ingredients.map(x=>({...x,grams:x.grams*n/recipe.servings}))});navigate("meal");}
 function edit(m:Meal,copy=false){setDraft({session:newEntryId(),id:copy?undefined:m.id,name:m.name,kcal:String(m.kcal),portion:m.portion,kind:m.kind,nutrients:Object.fromEntries(nutrientKeys.filter(k=>m.nutrients?.[k]!=null).map(k=>[k,String(m.nutrients![k])])),ingredients:m.ingredients||[],photo:copy?0:m.photo,time:copy?undefined:m.time,...(copy?{}:{date:m.date,origin:m.origin,weighed:m.weighed})});navigate("meal");}
 async function remove(id:string){setBusy(true);setError("");try{await api("/api/state?id="+id,{method:"DELETE"});setData(d=>({...d,meals:d.meals.filter(m=>m.id!==id)}));setDeleteId("");showToast("Mahlzeit gelöscht.");await load();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 async function saveProfile(e:FormEvent){e.preventDefault();const parsed=profileSchema.safeParse(profileDraft);if(!parsed.success){setError("Bitte prüfe die Profilangaben (Alter ab 18 Jahren).");return;}setBusy(true);setError("");try{const f=new FormData();f.set("type","profile");f.set("data",JSON.stringify(parsed.data));await api("/api/state",{method:"POST",body:f});setData(d=>({...d,profile:parsed.data}));setNotice("Profil gespeichert.");setTab("today");void refresh();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 const partner=data.me?.partner??null;
 const isToday=day===today(),meals=[...data.meals].sort((a,b)=>(a.time??usualTime[a.kind]??"12:00").localeCompare(b.time??usualTime[b.kind]??"12:00"));
 const water=data.daily.find(d=>d.date===day)?.water??0;
 const estimate=data.estimate,dayMark=data.daily.find(d=>d.date===day)?.complete??0;
 async function markDay(date:string,complete:Mark){await api("/api/daily",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({date,complete})});await refresh();}
 const sleep=data.readings.find(r=>r.kind==="schlaf_garmin")??data.readings.find(r=>r.kind==="schlaf_selbst"),energy=data.readings.find(r=>r.kind==="energie"),battery=data.readings.find(r=>r.kind==="body_battery");
 const lastLate=data.lateMeals[data.lateMeals.length-1],lateKcal=data.lateMeals.reduce((s,m)=>s+(m.kcal||0),0),showMorning=loaded&&!loading&&(data.lateMeals.length>0||!!sleep||!!energy);
 async function changeWater(amount:number){await api("/api/daily",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({date:day,addWater:amount})});await load();}
 async function addWater(){if(water>9750)return;setBusy(true);setError("");try{await changeWater(250);showToast("+250 ml Wasser",async()=>{setBusy(true);try{await changeWater(-250);}finally{setBusy(false);}});}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 function quickSaved(meal:Meal,repeated:boolean){void load();const when=whenText(meal.date,meal.time);if(repeated){showToast(`Schon eingetragen für ${when}: ${meal.name}`);return;}showToast(`Eingetragen für ${when}: ${meal.name}, ${fmt(meal.kcal,0)} kcal`,async()=>{await api("/api/state?id="+meal.id,{method:"DELETE"});await load();showToast("Eintrag entfernt.");});}
 // Eine frühere Mahlzeit mit einem Tipp noch einmal eintragen, ohne KI.
 const repeating=useRef(false);
 async function repeat(id:string,date=today()){
  if(repeating.current)return;repeating.current=true;setError("");
  try{const r=await api("/api/meal/repeat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,date,...(date===today()?{time:clockNow()}:{}),key:newEntryId()})});quickSaved(r.meal,r.status==="duplicate");}
  catch(e){showToast((e as Error).message);}
  finally{repeating.current=false;}
 }
 function dropDraft(id:string){setData(d=>({...d,drafts:d.drafts.filter(x=>x.id!==id)}));}
 async function saveOpen(id:string,answer?:string){
  try{const r=await api("/api/meal/quick",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({draftId:id,...(answer?{answer}:{})})});dropDraft(id);quickSaved(r.meal,r.status==="duplicate");}
  catch(e){void refresh();throw e;}
 }
 async function discardOpen(id:string){
  try{await api("/api/meal/quick?draftId="+id,{method:"DELETE"});dropDraft(id);showToast("Entwurf verworfen.");}
  catch(e){void refresh();throw e;}
 }
 async function logout(){try{await api("/api/auth",{method:"DELETE"});window.location.replace("/login");}catch(e){setError((e as Error).message);}}
 return <div className="shell app2"><header className="appbar"><div className="daynav"><button className="iconbutton" aria-label="Vorheriger Tag" onClick={()=>setDay(shiftDay(day,-1))} disabled={!day||busy}><ChevronLeft/></button><label className="daylabel"><span>{dayLabel(day)}</span><input aria-label="Tag auswählen" type="date" value={day} onClick={e=>{try{e.currentTarget.showPicker?.();}catch{}}} onChange={e=>{if(e.target.value)setDay(e.target.value);}} disabled={busy}/></label><button className="iconbutton" aria-label="Nächster Tag" onClick={()=>setDay(shiftDay(day,1))} disabled={!day||busy}><ChevronRight/></button></div><div className="whoami">{partner&&<span className="accountname" title={"Angemeldet als "+data.me!.name}>{data.me!.name}</span>}<button className="avatar" aria-label="Profil öffnen" onClick={()=>navigate("profile")}>{(partner?data.me!.name:p?.name)?.slice(0,1).toUpperCase()||<UserRound size={18}/>}</button></div></header><main className="appmain">
 <Tabs value={tab} onValueChange={v=>{if(!busy)navigate(v);}}>
 {error&&<div className="message error" role="alert">{error} <button onClick={()=>load()}>Erneut laden</button>{error.includes("melde dich an")&&<a href="/login" target="_top">Anmelden</a>}</div>}{notice&&<div className="message" role="status">{notice}</div>}{loading&&!loaded&&<p role="status" className="muted">Tagebuch wird geladen…</p>}
 <TabsContent value="today">
  <section className="caloriecard compact" aria-label="Tagesbilanz"><div className="row"><div className="calorienumber num">{loaded&&!loading?fmt(total,0):"—"}<span>kcal</span></div>{target&&loaded?<div className="left"><b className="num">{fmt(Math.abs(target.target-total),0)}</b>{total<=target.target?"übrig":"über"} von {fmt(target.target,0)}</div>:<button className="lightbutton" onClick={()=>navigate("profile")}>Ziel festlegen<ArrowRight size={16}/></button>}</div>
   {target&&loaded&&<Progress value={Math.min(100,total/target.target*100)} aria-label="Anteil des täglichen Kalorienziels"/>}
   <div className="macros">{(["protein","fat","carbs"] as const).map(k=><div key={k}>{{protein:"Protein",fat:"Fett",carbs:"Kohlenh."}[k]}<b className="num">{loaded&&!loading&&!(data.meals.length>0&&totals[k].missing===data.meals.length)?fmt(totals[k].value,0):"—"} g{totals[k].missing>0?" *":""}</b></div>)}</div>
  </section>
  {loaded&&data.drafts.length>0&&<OpenDrafts drafts={data.drafts} onSave={saveOpen} onDiscard={discardOpen}/>}
  {showMorning&&<article className="morning" aria-label="Vorabend und Morgen"><header><span className="label">{isToday?"Gestern Abend → heute Morgen":"Vorabend → dieser Morgen"}</span></header><div className="mgrid"><div className="side"><p>Letztes Essen ab 17 Uhr</p>{lastLate?<><strong className="num">{lastLate.time} {lastLate.name}</strong><p className="num">{fmt(lateKcal,0)} kcal ab 17 Uhr</p></>:<strong>nichts eingetragen</strong>}</div><ArrowRight className="arrow" size={20} aria-hidden="true"/><div className="side"><p>Schlaf · Energie</p><strong className="num">{sleep?.value!=null?fmt(sleep.value,0):"–"} · {energy?.value!=null?fmt(energy.value)+"/10":"–"}</strong><p className="num">{sleep?.durationH!=null?fmt(sleep.durationH)+" h":"Schlafdauer fehlt"}{battery?.value!=null?" · Body Battery "+fmt(battery.value,0):""}</p></div></div></article>}
  <section className="diary"><div className="sectionhead"><h2>Mahlzeiten</h2><span className="muted num">{meals.length===1?"1 Eintrag":meals.length+" Einträge"}</span></div>
   {loading?<p className="muted" role="status">Wird geladen…</p>:loaded&&!meals.length?<div className="empty"><span className="emptyicon"><Mic size={28}/></span><h3>{isToday?"Was hast du heute gegessen?":"An diesem Tag ist noch nichts eingetragen."}</h3>{noAi?<><p>Such dein Essen in der Datenbank oder trag es von Hand ein.</p><button className="primary" onClick={()=>manual("")}><Pencil size={18}/>Essen eintragen</button>{setup.owner&&<p className="setupnudge">Du willst dein Essen einfach sagen oder fotografieren? <button type="button" className="textbutton" onClick={openSetup}>KI-Zugang einrichten</button></p>}</>:<><p>Tipp unten aufs Mikrofon und sag einfach, was und wie viel.</p><button className="primary" onClick={()=>setQuick(true)}><Mic size={18}/>Essen eintragen</button></>}</div>:
   <ul className="meallist">{meals.map(m=><li key={m.id}><article className="mealrow2"><time className="num">{m.time??"–"}<small>{({"Frühstück":"Frühstück","Mittagessen":"Mittag","Abendessen":"Abend","Snack":"Snack"} as Record<string,string>)[m.kind]??m.kind}</small></time><div className="mealtext"><h3>{m.name}</h3><p className="caption">{hasAIEstimate(m.ingredients)?"KI-Schätzung · ":""}P {fmt(m.nutrients?.protein,0)} · F {fmt(m.nutrients?.fat,0)} · KH {fmt(m.nutrients?.carbs,0)} g</p><button className="repeatbutton" aria-label={"Nochmal heute: "+m.name} onClick={()=>repeat(m.id)} disabled={busy||loading}><RotateCcw size={14} aria-hidden="true"/>Nochmal heute</button></div><div className="mealend"><strong className="num">{hasAIEstimate(m.ingredients)?"≈ ":""}{fmt(m.kcal,0)}<small> kcal</small></strong><button className="detailbutton" aria-expanded={expanded===m.id} onClick={()=>setExpanded(expanded===m.id?"":m.id)}>{expanded===m.id?"Weniger":"Details"}</button></div></article>{expanded===m.id&&<div className="mealdetails">{m.photo?<img className="mealphoto" src={"/api/photo?id="+m.id} alt={m.name} width={320} height={240}/>:null}<NutritionTable values={m.nutrients||{kcal:m.kcal}}/>{m.ingredients?.length>0&&<ul>{m.ingredients.map((i,j)=><li key={j}>{quantityLabel(i)} {i.food.name}{hasAIEstimate([i])&&" · KI-Schätzung"}</li>)}</ul>}<div className="actions"><button className="secondary" onClick={()=>edit(m)}><Pencil size={15}/>Bearbeiten</button><button className="secondary" onClick={()=>edit(m,true)}><Copy size={15}/>Erneut vorbereiten</button>{deleteId===m.id?<><button className="secondary" disabled={busy} onClick={()=>remove(m.id)}>Wirklich löschen</button><button className="secondary" onClick={()=>setDeleteId("")}>Behalten</button></>:<button className="iconbutton" aria-label={m.name+" löschen"} onClick={()=>setDeleteId(m.id)}><Trash2 size={17}/></button>}</div>{partner&&<SharedCooking meal={m} partner={partner} onShared={async name=>{await load();showToast(`„${name}“ ist jetzt ein Rezept für euch beide.`);}}/>}</div>}</li>)}</ul>}
  </section>
  {loaded&&!loading&&estimate&&estimate.status!=="excluded"&&data.meals.length>0&&day<=today()&&<CompleteDay key={day} mark={dayMark} low={estimate.ask.find(a=>a.date===day)?.kcal} onMark={complete=>markDay(day,complete)}/>}
  {loaded&&<section className="waterrow" aria-label="Wasser"><Droplets size={22} aria-hidden="true"/><div className="drops"><b className="num">{fmt(water,0)} ml</b> Wasser<div className="glass" aria-hidden="true">{Array.from({length:8},(_,i)=><i key={i} className={i<water/250?"on":""}/>)}</div></div><button className="plus" onClick={addWater} disabled={busy||loading||water>9750}>+ 250 ml</button></section>}
  {loaded&&data.meals.length>0&&<details className="more-nutrients"><summary>Weitere Nährwerte des Tages</summary><dl className="nutritionlist">{nutrientKeys.filter(k=>!["kcal","protein","fat","carbs"].includes(k)).map(k=><div key={k}><dt>{labels[k]}{totals[k].missing>0&&<small> · {totals[k].missing} Werte fehlen</small>}</dt><dd>{loaded&&!loading&&!(data.meals.length>0&&totals[k].missing===data.meals.length)?fmt(totals[k].value):"—"} {units[k]}</dd></div>)}</dl><p className="helper">* Fehlende Nährwerte werden nicht als 0 gewertet. Bei fehlenden Angaben ist dies nur die Summe der bekannten Werte.</p></details>}
 </TabsContent>
 <TabsContent value="foods"><div className="quicklinks"><button className="secondary" onClick={()=>navigate("recipes")}><BookOpen size={17}/>Rezepte</button><button className="secondary" onClick={()=>navigate("health")}><HeartPulse size={17}/>Purine & Gicht</button></div><FoodBrowser favorites={data.favorites} onFavorite={favorite} onAdd={add} onCompose={()=>navigate("meal")} cartCount={draft.ingredients.length} initialCategory={catalogCategory}/></TabsContent>
 <TabsContent value="meal" forceMount hidden={tab!=="meal"}><MealComposer active={tab==="meal"} day={day} draft={draft} setDraft={setDraft} enabled={loaded&&!loading} onFind={()=>find()} onSaved={async date=>{await load();showToast(date===day?"Mahlzeit gespeichert.":`Mahlzeit für ${whenText(date)} gespeichert.`);setTab("today");}} onRecipeSaved={saveRecipe}/></TabsContent>
 <TabsContent value="recipes"><Recipes recipes={data.recipes} partner={partner} onShare={shareRecipe} onUse={useRecipe} onRemove={removeRecipe} onCreate={()=>find()} onDishes={()=>find("dishes")}/></TabsContent>
 <TabsContent value="trends">{day&&loaded&&!loading&&<>{estimate&&<EstimateCard estimate={estimate} target={target} confirmed={data.confirmed} onMark={markDay} onChanged={refresh}/>}<Trends day={day} daily={data.daily} history={data.history}/><DailyTracker day={day} daily={data.daily} onSaved={()=>load()}/></>}</TabsContent>
 <TabsContent value="health"><PurineGuide/></TabsContent>
 <TabsContent value="profile"><ProfileForm p={p} draft={profileDraft} setField={(k:string,v:string)=>setProfileDraft((d:any)=>({...d,[k]:v}))} saveProfile={saveProfile} busy={busy} loaded={loaded} loading={loading}/>{loaded&&p&&<SetupCard/>}{p&&<AgentSettings/>}{loaded&&<AccountSettings profileName={p?.name??""} onChanged={()=>load()}/>}<div className="logoutrow"><button className="secondary" onClick={logout}><LogOut size={17}/>Abmelden</button></div></TabsContent>
 <nav className="bottombar" aria-label="Bereiche"><TabsList className="bottomtabs"><TabsTrigger value="today"><House/>Heute</TabsTrigger><TabsTrigger value="foods" className={["recipes","health"].includes(tab)?"pseudoactive":""}><Search/>Suchen</TabsTrigger><span className="navgap" aria-hidden="true"/><TabsTrigger value="trends"><ChartNoAxesColumnIncreasing/>Verlauf</TabsTrigger><TabsTrigger value="profile"><UserRound/>Profil</TabsTrigger></TabsList><button className="micfab" aria-label="Essen eintragen, Mikrofon starten" onClick={()=>setQuick(true)} disabled={!loaded}><Mic size={28}/></button></nav>
 </Tabs><footer>esskompass <span><SourceLink name="BLS 4.0 · CC BY 4.0" url="https://doi.org/10.25826/Data20251217-134202-0"/> · Marken: Open Food Facts · Purine: USDA / NIH · <a href="/sources/bls-4.0-metadata.json">Datenstand & Verarbeitung</a></span></footer></main>
 <QuickEntry open={quick} onOpenChange={setQuick} day={day} dayText={dayLabel(day)} recent={data.recent} onRepeat={id=>void repeat(id,day)} onPending={()=>{void load();showToast("Noch nicht gespeichert. Du findest es auf der Startseite.");}} onSaved={quickSaved} onManual={manual} onSetup={openSetup}/>
 <div className={"toast"+(toast?" on":"")} role="status" aria-live="polite">{toast&&<><span>{toast.text}</span>{toast.undo&&<button onClick={async()=>{const u=toast.undo!;setToast(null);try{await u();}catch(e){setError((e as Error).message);}}}>Rückgängig</button>}</>}</div>
 </div>;
}
