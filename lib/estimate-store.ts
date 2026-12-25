import {nativeDb} from "./database";
import {profileSchema,shiftDay,type Profile} from "./nutrition";
import {estimate,WINDOW_DAYS,type ConfirmedTarget,type DayData,type Estimate} from "./estimate";

// Liest die Grundlagen der Verbrauchsschätzung aus der Datenbank, immer nur für den angegebenen Nutzer.
export function loadProfile(user:string):Profile|null{
 const row=nativeDb().prepare("SELECT data FROM profiles WHERE user=?").get(user) as {data:string}|undefined;
 if(!row)return null;
 try{const p=profileSchema.safeParse(JSON.parse(row.data));return p.success?p.data:null;}catch{return null;}
}
export function loadTarget(user:string):ConfirmedTarget|null{
 const row=nativeDb().prepare("SELECT kcal,goal,date FROM targets WHERE user=?").get(user) as ConfirmedTarget|undefined;
 return row?{kcal:row.kcal,goal:row.goal,date:row.date}:null;
}
export function loadDays(user:string,today:string):DayData[]{
 const db=nativeDb(),from=shiftDay(today,1-WINDOW_DAYS),days=new Map<string,DayData>();
 const day=(date:string)=>{let d=days.get(date);if(!d)days.set(date,d={date,kcal:0,entries:0,mark:0,weight:null});return d;};
 for(const m of db.prepare("SELECT date,SUM(CAST(json_extract(data,'$.kcal') AS REAL)) AS kcal,COUNT(*) AS entries FROM meals WHERE user=? AND date BETWEEN ? AND ? GROUP BY date").all(user,from,today) as {date:string,kcal:number|null,entries:number}[])Object.assign(day(m.date),{kcal:m.kcal??0,entries:m.entries});
 for(const d of db.prepare("SELECT date,weight,complete FROM daily WHERE user=? AND date BETWEEN ? AND ?").all(user,from,today) as {date:string,weight:number|null,complete:number}[])Object.assign(day(d.date),{weight:d.weight,mark:d.complete});
 return [...days.values()];
}
// Letztes gemessenes Gewicht im Fenster, für den Untergewicht-Ausschluss auch außerhalb der Schätzung.
export function measuredWeight(user:string,today:string):number|null{
 const row=nativeDb().prepare("SELECT weight FROM daily WHERE user=? AND date BETWEEN ? AND ? AND weight BETWEEN 30 AND 350 ORDER BY date DESC LIMIT 1").get(user,shiftDay(today,1-WINDOW_DAYS),today) as {weight:number}|undefined;
 return row?.weight??null;
}
export function estimateFor(user:string,today:string):Estimate{
 return estimate({profile:loadProfile(user),days:loadDays(user,today),confirmed:loadTarget(user),today});
}
// Übernimmt nur genau den Vorschlag, den die App jetzt berechnet. Alles andere wird abgelehnt.
export function acceptTarget(user:string,today:string,kcal:number):boolean{
 const e=estimateFor(user,today),profile=loadProfile(user);
 if(!profile||e.status!=="ready"||e.suggestion?.kcal!==kcal)return false;
 nativeDb().prepare("INSERT INTO targets(user,kcal,goal,date) VALUES(?,?,?,?) ON CONFLICT(user) DO UPDATE SET kcal=excluded.kcal,goal=excluded.goal,date=excluded.date").run(user,kcal,profile.goal,today);
 return true;
}
export function resetTarget(user:string,today:string):boolean{
 return Number(nativeDb().prepare("UPDATE targets SET kcal=NULL,date=? WHERE user=? AND kcal IS NOT NULL").run(today,user).changes)>0;
}
