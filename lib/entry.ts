import {createHash,randomUUID} from "node:crypto";
import {nativeDb} from "./database";
import {foods,normalize} from "./catalog";
import {daySchema,mealSchema,nutrientKeys,recipeNutrients,shiftDay,type Food,type Ingredient,type Meal,type Nutrients} from "./nutrition";
import {photoIngredients,type PhotoAnalysis} from "./photo-analysis";
import {analyzeDescription,analyzePhoto,requireProvider} from "./photo-analysis-server";
import {DRAFT_TTL} from "./drafts";
import {effectiveTarget} from "./estimate";
import {loadProfile,loadTarget,measuredWeight} from "./estimate-store";

// Ein Eintrag von einem Agenten oder der App: KI-Auswertung, BLS-Abgleich,
// Nachfrage-Schalter und Schutz vor doppelten Einträgen an einer Stelle.

export type PhotoInput={bytes:Uint8Array,type:string};
export type Deps={
 analyze?:(input:{text:string,photo?:PhotoInput})=>Promise<PhotoAnalysis>,
 now?:()=>Date,
 loadUpload?:(user:string,id:string)=>Promise<PhotoInput>,
 savePhoto?:(user:string,mealId:string,photo:PhotoInput)=>Promise<void>,
};
export type EntryInput={user:string,text?:string,uploadId?:string,date?:string,time?:string,clientKey?:string,origin?:"app"|"agent"};
export type EntryResult=
 |{status:"saved",meal:Meal,dayKcal:number,assumptions:string}
 |{status:"question",question:string,draftId:string,meal:Meal}
 |{status:"draft",meal:Meal,draftId:string}
 |{status:"duplicate",meal:Meal,dayKcal:number};

const DUPLICATE_WINDOW=10*60*1000;

export function berlinNow(d:Date){
 const p=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Berlin",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(d).map(x=>[x.type,x.value]));
 return {date:`${p.year}-${p.month}-${p.day}`,time:`${p.hour}:${p.minute}`};
}
export function kindFor(time:string):Meal["kind"]{
 const m=Number(time.slice(0,2))*60+Number(time.slice(3,5));
 return m>=240&&m<630?"Frühstück":m>=630&&m<900?"Mittagessen":m>=1020?"Abendessen":"Snack";
}
function defaultAnalyze(input:{text:string,photo?:PhotoInput}){
 const config=requireProvider();
 return input.photo?analyzePhoto(input.photo.bytes,input.photo.type,input.text,config):analyzeDescription(input.text,config);
}
function askMode(user:string){
 const row=nativeDb().prepare("SELECT data FROM profiles WHERE user=?").get(user) as {data:string}|undefined;
 if(!row)return "unclear";
 try{const mode=JSON.parse(row.data).askMode;return mode==="never"||mode==="always"?mode:"unclear";}catch{return "unclear";}
}
// Nur eindeutige Namensgleichheit übernimmt BLS-Werte, sonst bleibt die gekennzeichnete Schätzung.
const byName=new Map<string,Food|null>();
for(const f of foods){const k=normalize(f.name);byName.set(k,byName.has(k)?null:f);}
function blsMatches(result:PhotoAnalysis){
 const out:Record<number,Food>={};
 result.items.forEach((item,i)=>{const f=byName.get(normalize(item.name));if(f)out[i]=f;});
 return out;
}
// Uhrzeit aus dem Text: „um 21 Uhr“, „12 Uhr 30“, „halb neun“, „21:30“ schlagen Mahlzeitwörter („Frühstück“, „abends“ …).
const usualTimes:Record<Meal["kind"],string>={"Frühstück":"08:00","Mittagessen":"12:30","Snack":"15:30","Abendessen":"19:00"};
// Ganze Wörter, auch mit Umlauten: „Frühstückseier“ ist keine Zeitangabe.
const words=(list:string)=>new RegExp(`(?<![\\p{L}\\p{N}])(?:${list})(?![\\p{L}\\p{N}])`,"u");
const kindWords:[Meal["kind"],RegExp][]=[
 ["Frühstück",words("frühstück|fruehstueck|frühstücken|gefrühstückt|morgens|zum kaffee am morgen|(?:heute|gestern|vorgestern) (?:morgen|früh)")],
 ["Abendessen",words("abendessen|abendbrot|abends|abend")],
 ["Mittagessen",words("mittagessen|mittags|mittag")],
 ["Snack",words("snack|zwischendurch|nachmittags|nachmittag")],
];
const halfHours:Record<string,number>={eins:1,zwei:2,drei:3,vier:4,"fünf":5,sechs:6,sieben:7,acht:8,neun:9,zehn:10,elf:11,"zwölf":12};
const unit="\\s*(?:g|gr|gramm|ml|l|liter|kg|kcal|stück|scheiben?|x|%)(?![\\p{L}])";
const halfPattern=new RegExp(`(?<![\\p{L}])halb\\s+(${Object.keys(halfHours).join("|")}|1[0-2]|[1-9])(?![\\p{L}\\p{N}]|[.,:]\\d|${unit})`,"u");
const uhrPattern=new RegExp(`\\b([01]?\\d|2[0-3])(?:[:.]([0-5]\\d))?\\s*uhr(?![\\p{L}])(?:\\s+([0-5]\\d)(?![\\p{L}\\p{N}]|[.,:]\\d|${unit}))?`,"u");
const colonPattern=/\b([01]?\d|2[0-3]):([0-5]\d)\b/;
const umPattern=new RegExp(`\\bum\\s+([01]?\\d|2[0-3])(?:\\.([0-5]\\d))?\\b(?!${unit})`,"u");
const clockText=(h:number,m:string)=>String(h).padStart(2,"0")+":"+m;
// „halb neun“ ist 8:30 oder 20:30: Tageszeit im Text entscheidet, sonst gilt die Uhrzeit, die schon vorbei ist.
function halfTime(t:string,n:number,now?:string){
 const h=n-1||12;
 if(h>12)return clockText(h,"30");
 if(words("abend|abends|abendessen|abendbrot|nachmittag|nachmittags").test(t))return clockText(h<12?h+12:h,"30");
 if(words("morgen|morgens|früh|vormittag|vormittags|frühstück|gefrühstückt").test(t))return clockText(h,"30");
 if(h<=4)return clockText(h+12,"30");
 if(h<=9&&now&&clockText(h+12,"30")<=now)return clockText(h+12,"30");
 return clockText(h,"30");
}
// „Pizza von gestern Abend“ oder „Reste vom Abendessen“ sagen, woher das Essen stammt, nicht wann es gegessen wurde.
const leftoverPattern=/(?<![\p{L}])(?:(?:von|vom)\s+(?:vor)?gestern(?:\s+(?:abend|nachmittag|mittag|vormittag|morgen|früh))?|reste?\s+vo[nm]\s+(?:(?:vor)?gestrigen\s+)?(?:abendessen|abendbrot|abend|mittagessen|mittag|frühstück))(?![\p{L}])/gu;
// now („HH:MM“) nur mitgeben, wenn der Eintrag für heute gilt.
export function timeFromText(text:string,now?:string):{time?:string,kind?:Meal["kind"]}{
 const t=text.toLowerCase();
 const half=halfPattern.exec(t);
 if(half)return {time:halfTime(t,halfHours[half[1]]??Number(half[1]),now)};
 const uhr=uhrPattern.exec(t);
 if(uhr)return {time:clockText(Number(uhr[1]),uhr[2]??uhr[3]??"00")};
 const m=colonPattern.exec(t)??umPattern.exec(t);
 if(m)return {time:clockText(Number(m[1]),m[2]??"00")};
 const own=t.replace(leftoverPattern," ");
 const kind=kindWords.find(([,pattern])=>pattern.test(own))?.[0];
 return kind?{time:usualTimes[kind],kind}:{};
}
// Wie viele Tage zurück laut Text? „Reste von gestern“, „wie gestern“ oder „gestern (frisch) gekocht“ zählen nicht.
// Steht zwischen „gestern“ und dem Zubereiten eine Speise, zählt es nur mit „jetzt“ oder Ähnlichem als heute gegessen.
const prepared="(?:vor|auf)?(?:gekocht|gemacht|gebacken|zubereitet|bereitet)|(?:ein)?gekauft|übrig|geholt|bestellt";
const preparedDirect=new RegExp(`^(?:\\s+(?:abend|nachmittag|mittag|vormittag|morgen|früh|frisch|schon|noch|selbst|extra))*\\s+(?:${prepared})(?![\\p{L}])`,"u");
const preparedDish=new RegExp(`^(?:\\s+[\\p{L}-]+){1,5}\\s+(?:${prepared})(?![\\p{L}])`,"u");
export function daysAgoFromText(text:string):0|1|2{
 const t=text.toLowerCase();
 if(words("heute").test(t))return 0;
 const m=/(?<![\p{L}])(?<!(?:von|vom|wie|seit|als|für)\s+)(vorgestern|gestern)(?![\p{L}])/u.exec(t);
 if(!m)return 0;
 const rest=t.slice(m.index+m[0].length),now=words("jetzt|eben|gerade").test(rest);
 const eatenThen=/^[^,.;]*\sund\s[^,.;]*gegessen/u.test(rest)&&!now;
 if(!eatenThen&&(preparedDirect.test(rest)||(now&&preparedDish.test(rest))))return 0;
 return m[1]==="vorgestern"?2:1;
}
function buildMeal(result:PhotoAnalysis,origin:"photo"|"description",date:string,time:string|undefined,from:"app"|"agent"="agent"):Meal{
 const ingredients:Ingredient[]=photoIngredients(result,origin,blsMatches(result));
 const nutrients=recipeNutrients(ingredients);
 return {...mealSchema.parse({id:randomUUID(),date,...(time?{time}:{}),name:result.name,kcal:Math.round(nutrients.kcal??0),portion:"",kind:time?kindFor(time):"Snack",nutrients,ingredients,weighed:false,origin:from}),photo:0};
}
function dayKcal(user:string,date:string){
 return Math.round((nativeDb().prepare("SELECT COALESCE(SUM(CAST(json_extract(data,'$.kcal') AS REAL)),0) AS k FROM meals WHERE user=? AND date=?").get(user,date) as {k:number}).k);
}
function loadMeal(user:string,id:string):Meal|null{
 const row=nativeDb().prepare("SELECT data,photo FROM meals WHERE id=? AND user=?").get(id,user) as {data:string,photo:number}|undefined;
 return row?{...JSON.parse(row.data),photo:row.photo}:null;
}
function insertMeal(user:string,meal:Meal){
 const {photo,...data}=meal;
 nativeDb().prepare("INSERT INTO meals(id,user,date,data,photo) VALUES(?,?,?,?,?)").run(meal.id,user,meal.date,JSON.stringify(data),photo?1:0);
}
function contentHash(input:EntryInput){
 return createHash("sha256").update((input.text??"").trim().toLowerCase()+"|"+(input.uploadId??"")+"|"+(input.date??"")+"|"+(input.time??"")).digest("hex");
}
// Kennung gilt pro Eintrag: dieselbe Telegram-ID mit anderem Inhalt ist ein neuer Eintrag.
function keyFor(input:EntryInput){
 return input.clientKey?"client:"+input.clientKey.slice(0,200)+":"+contentHash(input):"text:"+contentHash(input);
}
type Claim={kind:"new",token:string}|{kind:"meal",meal:Meal}|{kind:"draft",draftId:string}|{kind:"pending"};
const PENDING_STALE=2*60*1000;
// Belegt die Kennung, bevor die KI läuft. So erzeugen gleichzeitige Wiederholungen keinen zweiten Eintrag.
function claimKey(user:string,key:string,now:number,windowed:boolean):Claim{
 const db=nativeDb(),token="pending:"+randomUUID();
 if(Number(db.prepare("INSERT INTO write_keys(user,key,result,created) VALUES(?,?,?,?) ON CONFLICT(user,key) DO NOTHING").run(user,key,token,now).changes))return {kind:"new",token};
 const row=db.prepare("SELECT result,created FROM write_keys WHERE user=? AND key=?").get(user,key) as {result:string,created:number};
 const pending=row.result.startsWith("pending:"),draft=row.result.startsWith("draft:");
 const meal=!pending&&!draft?loadMeal(user,row.result):null;
 const draftOpen=draft?!!db.prepare("SELECT 1 FROM drafts WHERE id=? AND user=?").get(row.result.slice(6),user):false;
 const reusable=(windowed&&now-row.created>DUPLICATE_WINDOW)||(pending&&now-row.created>PENDING_STALE)||(!pending&&!draft&&!meal)||(draft&&!draftOpen);
 if(reusable){
  if(Number(db.prepare("UPDATE write_keys SET result=?,created=? WHERE user=? AND key=? AND result=? AND created=?").run(token,now,user,key,row.result,row.created).changes))return {kind:"new",token};
  return {kind:"pending"};
 }
 if(pending)return {kind:"pending"};
 if(draft)return {kind:"draft",draftId:row.result.slice(6)};
 return {kind:"meal",meal:meal!};
}
function settleKey(user:string,key:string,token:string,result:string){nativeDb().prepare("UPDATE write_keys SET result=? WHERE user=? AND key=? AND result=?").run(result,user,key,token);}
function releaseKey(user:string,key:string,token:string){nativeDb().prepare("DELETE FROM write_keys WHERE user=? AND key=? AND result=?").run(user,key,token);}
function setKey(user:string,key:string,result:string,now:number){
 nativeDb().prepare("INSERT INTO write_keys(user,key,result,created) VALUES(?,?,?,?) ON CONFLICT(user,key) DO UPDATE SET result=excluded.result,created=excluded.created").run(user,key,result,now);
}
const busy=()=>new Error("Diese Mahlzeit wird gerade schon eingetragen. Bitte gleich nachsehen, bevor du sie noch einmal schickst.");
type DraftData={input:EntryInput,meal:Meal,key:string,question:string|null};
function draftResult(user:string,draftId:string):EntryResult{
 const row=nativeDb().prepare("SELECT data FROM drafts WHERE id=? AND user=?").get(draftId,user) as {data:string};
 const d=JSON.parse(row.data) as DraftData;
 return d.question?{status:"question",question:d.question,draftId,meal:d.meal}:{status:"draft",meal:d.meal,draftId};
}
async function persist(user:string,meal:Meal,photo:PhotoInput|undefined,deps:Deps){
 insertMeal(user,photo?{...meal,photo:1}:meal);
 if(photo&&deps.savePhoto){
  try{await deps.savePhoto(user,meal.id,photo);}
  catch(e){nativeDb().prepare("DELETE FROM meals WHERE id=? AND user=?").run(meal.id,user);throw e;}
  return {...meal,photo:1};
 }
 return meal;
}

export async function enterMeal(input:EntryInput,deps:Deps={}):Promise<EntryResult>{
 const now=(deps.now??(()=>new Date()))(),db=nativeDb(),key=keyFor(input);
 const text=(input.text??"").trim();
 if(!text&&!input.uploadId)throw new Error("Bitte beschreibe die Mahlzeit oder schicke ein Foto.");
 db.prepare("DELETE FROM drafts WHERE created<?").run(now.getTime()-DRAFT_TTL);
 const claim=claimKey(input.user,key,now.getTime(),!input.clientKey);
 if(claim.kind==="pending")throw busy();
 if(claim.kind==="meal")return {status:"duplicate",meal:claim.meal,dayKcal:dayKcal(input.user,claim.meal.date)};
 if(claim.kind==="draft")return draftResult(input.user,claim.draftId);
 try{
  // „gestern“/„vorgestern“ gilt nur für Einträge aus der App, solange dort der heutige Tag gewählt ist.
  // Agenten rechnen das Datum selbst aus.
  const here=berlinNow(now),picked=input.date??here.date,back=input.origin==="app"&&picked===here.date?daysAgoFromText(text):0;
  const date=back?shiftDay(picked,-back):picked,today=date===here.date;
  const time=input.time??timeFromText(text,today?here.time:undefined).time??(today?here.time:undefined);
  const photo=input.uploadId?await (deps.loadUpload??(()=>{throw new Error("Foto nicht gefunden.");}))(input.user,input.uploadId):undefined;
  const result=await (deps.analyze??defaultAnalyze)({text,photo});
  if(!result.items.length)throw new Error("Darin war keine Mahlzeit zu erkennen."+(result.notes?" "+result.notes:""));
  const meal=buildMeal(result,photo?"photo":"description",date,time,input.origin);
  const mode=askMode(input.user);
  if(mode==="always"||(mode==="unclear"&&result.question)){
   const draftId=randomUUID(),question=result.question??null;
   db.prepare("INSERT INTO drafts(id,user,data,created) VALUES(?,?,?,?)").run(draftId,input.user,JSON.stringify({input:{...input,date,time},meal,key,question}),now.getTime());
   settleKey(input.user,key,claim.token,"draft:"+draftId);
   return question?{status:"question",question,draftId,meal}:{status:"draft",meal,draftId};
  }
  const saved=await persist(input.user,meal,photo,deps);
  settleKey(input.user,key,claim.token,saved.id);
  return {status:"saved",meal:saved,dayKcal:dayKcal(input.user,date),assumptions:result.notes};
 }catch(e){releaseKey(input.user,key,claim.token);throw e;}
}

// Die zweite KI-Abfrage sieht die Rückfrage und den bisherigen Entwurf, damit sie nur das Betroffene ändert.
function followUp(draft:DraftData,answer:string){
 const value=(n:number|null)=>n==null?"unbekannt":String(Math.round(n*10)/10);
 const items=draft.meal.ingredients.map(i=>{const n=i.food.nutrients;return `- ${i.grams} g ${i.food.name} (je 100 g: ${value(n.kcal)} kcal, Protein ${value(n.protein)} g, Fett ${value(n.fat)} g, Kohlenhydrate ${value(n.carbs)} g)`;});
 return [draft.input.text??"","",`Bisheriger Entwurf „${draft.meal.name}“:`,...items,...(draft.question?[`Rückfrage: ${draft.question}`]:[]),`Antwort auf die Rückfrage: ${answer}`].join("\n");
}

export async function confirmDraft(user:string,draftId:string,answer?:string,deps:Deps={}):Promise<EntryResult>{
 const db=nativeDb(),now=(deps.now??(()=>new Date()))().getTime(),confirmKey="confirm:"+draftId;
 // Bis zum ersten await läuft alles am Stück: Entwurf beanspruchen und Bestätigung belegen.
 const done=db.prepare("SELECT result FROM write_keys WHERE user=? AND key=?").get(user,confirmKey) as {result:string}|undefined;
 if(done&&!done.result.startsWith("pending:")){const m=loadMeal(user,done.result);if(m)return {status:"duplicate",meal:m,dayKcal:dayKcal(user,m.date)};}
 const row=db.prepare("DELETE FROM drafts WHERE id=? AND user=? RETURNING data,created").get(draftId,user) as {data:string,created:number}|undefined;
 if(!row){if(done)throw busy();throw new Error("Entwurf nicht gefunden oder schon erledigt.");}
 const token="pending:"+randomUUID();
 setKey(user,confirmKey,token,now);
 const draft=JSON.parse(row.data) as DraftData;
 try{
  let meal=draft.meal,photo:PhotoInput|undefined,lostPhoto=false;
  if(draft.input.uploadId&&deps.loadUpload){
   // Ist das Foto nicht mehr da, lässt sich der Entwurf ohne Antwort trotzdem speichern.
   try{photo=await deps.loadUpload(user,draft.input.uploadId);}
   catch(e){if(answer?.trim()||!(e instanceof Error&&e.message.startsWith("Foto nicht gefunden")))throw e;lostPhoto=true;}
  }
  if(answer?.trim()){
   const result=await (deps.analyze??defaultAnalyze)({text:followUp(draft,answer.trim()),photo});
   if(!result.items.length)throw new Error("Darin war keine Mahlzeit zu erkennen."+(result.notes?" "+result.notes:""));
   meal=buildMeal(result,photo?"photo":"description",draft.input.date!,draft.input.time,draft.input.origin);
  }
  const saved=await persist(user,meal,photo,deps);
  settleKey(user,confirmKey,token,saved.id);
  setKey(user,draft.key,saved.id,now);
  return {status:"saved",meal:saved,dayKcal:dayKcal(user,saved.date),assumptions:lostPhoto?"Das Foto war nicht mehr vorhanden.":""};
 }catch(e){
  db.prepare("INSERT INTO drafts(id,user,data,created) VALUES(?,?,?,?)").run(draftId,user,row.data,row.created);
  releaseKey(user,confirmKey,token);
  throw e;
 }
}

export async function changeMeal(user:string,mealId:string,change:{factor?:number,text?:string,clientKey?:string},deps:Deps={}):Promise<Meal>{
 const meal=loadMeal(user,mealId);
 if(!meal)throw new Error("Eintrag nicht gefunden.");
 const now=(deps.now??(()=>new Date()))().getTime();
 const key=change.clientKey?"change:"+change.clientKey.slice(0,200)+":"+mealId+":"+(change.factor??"")+":"+createHash("sha256").update(change.text??"").digest("hex"):null;
 let token="";
 if(key){
  const claim=claimKey(user,key,now,false);
  if(claim.kind==="pending")throw busy();
  if(claim.kind!=="new")return meal;
  token=claim.token;
 }
 try{
  let next:Meal;
  if(change.text?.trim()){
   const result=await (deps.analyze??defaultAnalyze)({text:change.text.trim()});
   if(!result.items.length)throw new Error("Darin war keine Mahlzeit zu erkennen."+(result.notes?" "+result.notes:""));
   next={...buildMeal(result,"description",meal.date,meal.time??"12:00"),id:meal.id,kind:meal.kind,photo:meal.photo};
  }else{
   const f=change.factor??1;
   if(!(f>0&&f<=10))throw new Error("Der Faktor muss zwischen 0 und 10 liegen.");
   const ingredients=meal.ingredients.map(i=>({...i,grams:Math.max(.1,Math.round(i.grams*f*10)/10)}));
   // Aus den Zutaten neu rechnen; sonst (Handeintrag, fehlende Zutatenwerte) die gespeicherten Werte skalieren.
   const calculated=ingredients.length?recipeNutrients(ingredients):null;
   if(calculated&&calculated.kcal!=null)next={...meal,ingredients,nutrients:calculated,kcal:Math.round(calculated.kcal)};
   else{
    const kcal=Math.round(meal.kcal*f);
    const nutrients=meal.nutrients?{...Object.fromEntries(nutrientKeys.map(k=>{const v=meal.nutrients![k];return [k,v==null?null:Math.round(v*f*100)/100];})) as Nutrients,kcal}:undefined;
    next={...meal,ingredients,...(nutrients?{nutrients}:{}),kcal};
   }
  }
  const {photo,...data}=next;
  if(!mealSchema.safeParse(data).success)throw new Error("Die geänderte Mahlzeit wäre zu groß oder ungültig. Bitte einen kleineren Faktor nehmen.");
  nativeDb().prepare("UPDATE meals SET data=? WHERE id=? AND user=?").run(JSON.stringify(data),mealId,user);
  if(key)settleKey(user,key,token,mealId);
  return next;
 }catch(e){if(key)releaseKey(user,key,token);throw e;}
}

// „Nochmal heute“ und „Zuletzt gegessen“: eine vorhandene Mahlzeit ohne KI noch einmal eintragen (ohne Foto).
export function repeatMeal(user:string,mealId:string,to:{date:string,time?:string,clientKey?:string},deps:Pick<Deps,"now">={}):EntryResult{
 if(!daySchema.safeParse(to.date).success)throw new Error("Bitte ein gültiges Datum wählen.");
 const source=loadMeal(user,mealId);
 if(!source)throw new Error("Eintrag nicht gefunden.");
 const now=(deps.now??(()=>new Date()))().getTime();
 const key=to.clientKey?"repeat:"+to.clientKey.slice(0,200)+":"+mealId+":"+to.date:null;
 let token="";
 if(key){
  const claim=claimKey(user,key,now,false);
  if(claim.kind==="meal")return {status:"duplicate",meal:claim.meal,dayKcal:dayKcal(user,claim.meal.date)};
  if(claim.kind!=="new")throw busy();
  token=claim.token;
 }
 try{
  const time=to.time??source.time;
  const parsed=mealSchema.safeParse({id:randomUUID(),date:to.date,...(time?{time}:{}),name:source.name,kcal:source.kcal,portion:source.portion??"",kind:time?kindFor(time):source.kind,...(source.nutrients?{nutrients:source.nutrients}:{}),ingredients:source.ingredients??[],weighed:false,origin:"app"});
  if(!parsed.success)throw new Error("Eintrag lässt sich nicht kopieren. Bitte trage die Mahlzeit neu ein.");
  const meal:Meal={...parsed.data,photo:0};
  insertMeal(user,meal);
  if(key)settleKey(user,key,token,meal.id);
  return {status:"saved",meal,dayKcal:dayKcal(user,meal.date),assumptions:""};
 }catch(e){if(key)releaseKey(user,key,token);throw e;}
}

export async function deleteMeal(user:string,mealId:string,deps:{deletePhoto?:(user:string,id:string)=>Promise<void>}={}):Promise<boolean>{
 const meal=loadMeal(user,mealId);
 if(!meal)return false;
 nativeDb().prepare("DELETE FROM meals WHERE id=? AND user=?").run(mealId,user);
 if(meal.photo&&deps.deletePhoto)await deps.deletePhoto(user,mealId);
 return true;
}

export async function dayOverview(user:string,date:string){
 const meals=(nativeDb().prepare("SELECT data,photo FROM meals WHERE user=? AND date=? ORDER BY json_extract(data,'$.time'),rowid").all(user,date) as {data:string,photo:number}[])
  .map(r=>{const m=JSON.parse(r.data) as Meal;return {id:m.id,name:m.name,time:m.time??null,kind:m.kind,kcal:m.kcal,estimate:m.ingredients?.some(i=>i.food.source.id.endsWith("-estimate"))??false};});
 // Dasselbe Ziel wie in der App: ein bestätigter Vorschlag geht der Formel vor.
 const target=effectiveTarget(loadProfile(user),loadTarget(user),measuredWeight(user,berlinNow(new Date()).date))?.target??null;
 return {date,meals,totalKcal:meals.reduce((s,m)=>s+m.kcal,0),targetKcal:target};
}
