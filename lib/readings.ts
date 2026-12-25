import {randomUUID} from "node:crypto";
import {nativeDb} from "./database";
import {daySchema} from "./nutrition";

// Tageswerte als Zeitreihe: mehrere Messungen pro Tag mit Uhrzeit (Energie, Schlaf, Garmin-Werte).
export const readingKinds=["energie","schlaf_garmin","schlaf_selbst","body_battery","hrv","gewicht","wasser"] as const;
export type ReadingKind=typeof readingKinds[number];
export type Reading={id:string,date:string,time:string,kind:ReadingKind,value:number|null,durationH:number|null,note:string,duplicate?:boolean};

export function addReading(user:string,r:{date:string,time:string,kind:string,value:number|null,durationH?:number|null,note?:string,clientKey?:string,filled?:{date:boolean,time:boolean}}):Reading{
 if(!readingKinds.includes(r.kind as ReadingKind))throw new Error("Unbekannte Art. Erlaubt: "+readingKinds.join(", ")+".");
 if(!daySchema.safeParse(r.date).success)throw new Error("Ungültiges Datum (JJJJ-MM-TT).");
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time))throw new Error("Ungültige Uhrzeit (HH:MM).");
 if(r.value!=null&&!(Number.isFinite(r.value)&&r.value>=0&&r.value<=1000))throw new Error("Ungültiger Wert.");
 // Kennung gilt pro Wert: gleiche Telegram-ID mit anderer Art, Zahl oder mitgeschickter Zeit ist ein neuer Eintrag.
 // Vom Server ergänzte Angaben (filled) gehören nicht dazu, sonst zählt eine spätere Wiederholung neu.
 const db=nativeDb(),key=r.clientKey?["reading",r.clientKey.slice(0,200),r.kind,r.filled?.date?"":r.date,r.filled?.time?"":r.time,r.value??"",r.durationH??""].join(":"):null;
 if(key){
  const done=db.prepare("SELECT result,created FROM write_keys WHERE user=? AND key=?").get(user,key) as {result:string,created:number}|undefined;
  // Ohne mitgeschicktes Datum gilt die Kennung einen Tag lang (auch über Mitternacht).
  if(done&&(!r.filled?.date||Date.now()-done.created<86400000)){const row=db.prepare("SELECT * FROM readings WHERE id=? AND user=?").get(done.result,user);if(row)return {...toReading(row as Row),duplicate:true};}
 }
 // Wasser wird zum Tagesstand addiert: ohne Kennung gilt derselbe Wert zur selben Zeit als Wiederholung.
 if(!key&&r.kind==="wasser"&&r.value!=null){
  const same=db.prepare("SELECT * FROM readings WHERE user=? AND date=? AND time=? AND kind='wasser' AND value=?").get(user,r.date,r.time,r.value);
  if(same)return {...toReading(same as Row),duplicate:true};
 }
 const id=randomUUID(),note=(r.note??"").slice(0,500);
 db.exec("BEGIN IMMEDIATE");
 try{
  const before=r.kind==="gewicht"?firstWeight(user,r.date):null;
  db.prepare("INSERT INTO readings(id,user,date,time,kind,value,duration_h,note,created) VALUES(?,?,?,?,?,?,?,?,?)").run(id,user,r.date,r.time,r.kind,r.value,r.durationH??null,note,Date.now());
  if(key)db.prepare("INSERT INTO write_keys(user,key,result,created) VALUES(?,?,?,?) ON CONFLICT(user,key) DO UPDATE SET result=excluded.result,created=excluded.created").run(user,key,id,Date.now());
  if(r.kind==="wasser"&&r.value)db.prepare("INSERT INTO daily(user,date,water) VALUES(?,?,MIN(10000,?)) ON CONFLICT(user,date) DO UPDATE SET water=MIN(10000,daily.water+?)").run(user,r.date,Math.round(r.value),Math.round(r.value));
  if(r.kind==="gewicht")copyWeight(user,r.date,before);
  db.exec("COMMIT");
 }catch(e){db.exec("ROLLBACK");throw e;}
 return {id,date:r.date,time:r.time,kind:r.kind as ReadingKind,value:r.value,durationH:r.durationH??null,note,duplicate:false};
}
// Tagesgewicht ist die erste Messung des Tages (30 bis 350 kg). Ein in der App eingetragener Wert bleibt stehen.
function firstWeight(user:string,date:string):number|null{
 const row=nativeDb().prepare("SELECT value FROM readings WHERE user=? AND date=? AND kind='gewicht' AND value BETWEEN 30 AND 350 ORDER BY time,created DESC,rowid DESC LIMIT 1").get(user,date) as {value:number}|undefined;
 return row?.value??null;
}
function copyWeight(user:string,date:string,before:number|null){
 const first=firstWeight(user,date);
 if(first==null)return;
 nativeDb().prepare("INSERT INTO daily(user,date,weight) VALUES(?,?,?) ON CONFLICT(user,date) DO UPDATE SET weight=excluded.weight WHERE daily.weight IS NULL OR daily.weight=?").run(user,date,first,before);
}
export function dayWater(user:string,date:string):number{
 return (nativeDb().prepare("SELECT water FROM daily WHERE user=? AND date=?").get(user,date) as {water:number}|undefined)?.water??0;
}
type Row={id:string,date:string,time:string,kind:ReadingKind,value:number|null,duration_h:number|null,note:string};
function toReading(r:Row):Reading{return {id:r.id,date:r.date,time:r.time,kind:r.kind,value:r.value,durationH:r.duration_h,note:r.note};}

export function readingsForDay(user:string,date:string):Reading[]{
 return (nativeDb().prepare("SELECT id,date,time,kind,value,duration_h,note FROM readings WHERE user=? AND date=? ORDER BY time,created").all(user,date) as Row[]).map(toReading);
}
