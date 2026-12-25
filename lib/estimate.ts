import {calories,shiftDay,type Profile} from "./nutrition";

// Verbrauch aus den eigenen Einträgen: mittlere Kalorien der vollständigen Tage minus 7700 kcal je kg Gewichtstrend.
// Reine Rechenlogik ohne Datenbank. Eine Näherung, keine Messung und keine medizinische Aussage.
export const WINDOW_DAYS=28,MIN_COMPLETE_DAYS=20,MIN_WEIGHTS=8,MIN_SPAN_DAYS=21,KCAL_PER_KG=7700;
export const MAX_STEP=150,STEP_DAYS=14,MIN_CHANGE=50,MIN_HALF_RANGE=100,MAX_HALF_RANGE=500;
// Außerhalb davon passen Einträge und Gewichte offensichtlich nicht zusammen.
const PLAUSIBLE_MIN=800,PLAUSIBLE_MAX=6000;

// mark: 0 offen, 1 „Tag vollständig“, 2 vollständig und trotz auffällig niedriger Summe bestätigt.
export type DayData={date:string,kcal:number,entries:number,mark:number,weight:number|null};
// kcal null: der Nutzer ist zum Formelziel zurückgekehrt; das Datum zählt trotzdem als letzte Änderung.
export type ConfirmedTarget={kcal:number|null,goal:string,date:string};
export type Exclusion="profile"|"special"|"sex"|"underweight";
export type Estimate={from:string,to:string,measured:number|null,ask:{date:string,kcal:number}[],have:{days:number,weights:number,span:number}}&(
 |{status:"excluded",reason:Exclusion}
 |{status:"missing"}
 |{status:"unclear"}
 |{status:"ready",low:number,high:number,meanKcal:number,kgPerWeek:number,formula:number,
   suggestion:{kcal:number,current:number,floored:boolean}|null,blocked:"wait"|"wide"|"weight"|"fits"|null,nextDate:string|null}
);

const underweight=(kg:number,cm:number)=>kg/((cm/100)**2)<18.5;
// Dieselben Ausschlüsse wie beim Formelziel; das Untergewicht gilt auch für ein gemessenes Gewicht.
export function exclusion(p:Profile|null,measured:number|null=null):Exclusion|null{
 if(!p)return "profile";
 if(p.special==="yes")return "special";
 if(p.sex==="none")return "sex";
 if(p.goal==="lose"&&(underweight(p.weight,p.height)||(measured!=null&&underweight(measured,p.height))))return "underweight";
 return null;
}
// Das gültige Tagesziel: ein bestätigtes Ziel zum selben Vorhaben, sonst die Formel. Nie unter dem Grundumsatz.
export function effectiveTarget(p:Profile|null,confirmed:ConfirmedTarget|null,measured:number|null=null){
 if(!p||exclusion(p,measured))return null;
 const formula=calories(p);
 if(!formula)return null;
 if(confirmed?.kcal!=null&&confirmed.goal===p.goal)return {...formula,target:Math.max(confirmed.kcal,formula.rest),fromData:true};
 return {...formula,fromData:false};
}
// „Auffällig niedrig“: unter 70 % des Grundumsatzes oder unter 60 % eines üblichen eigenen Tages (Median).
export function lowLimit(marked:number[],rest:number){
 const s=[...marked].sort((a,b)=>a-b),half=s.length>>1,median=!s.length?0:s.length%2?s[half]:(s[half-1]+s[half])/2;
 return Math.round(Math.max(.7*rest,.6*median));
}
const sum=(values:number[])=>values.reduce((a,b)=>a+b,0);
// Lineare Regression (kleinste Quadrate): Steigung je Einheit von x und ihr Standardfehler.
export function trend(points:{x:number,y:number}[]){
 const n=points.length;
 if(n<2)return null;
 const mx=sum(points.map(p=>p.x))/n,my=sum(points.map(p=>p.y))/n,sxx=sum(points.map(p=>(p.x-mx)**2));
 if(!sxx)return null;
 const slope=sum(points.map(p=>(p.x-mx)*(p.y-my)))/sxx,rest=sum(points.map(p=>(p.y-my-slope*(p.x-mx))**2));
 return {slope,se:n>2?Math.sqrt(rest/(n-2)/sxx):0};
}
const dayNumber=(date:string)=>Math.round(Date.parse(date+"T00:00:00Z")/86400000);

export function estimate({profile,days,confirmed,today}:{profile:Profile|null,days:DayData[],confirmed:ConfirmedTarget|null,today:string}):Estimate{
 const from=shiftDay(today,1-WINDOW_DAYS);
 const window=days.filter(d=>d.date>=from&&d.date<=today).sort((a,b)=>a.date.localeCompare(b.date));
 const weights=window.filter(d=>d.weight!=null&&d.weight>=30&&d.weight<=350);
 const measured=weights.length?weights[weights.length-1].weight:null;
 const base={from,to:today,measured};
 const reason=exclusion(profile,measured),formula=reason?null:calories(profile!);
 if(!formula)return {...base,ask:[],have:{days:0,weights:0,span:0},status:"excluded",reason:reason??"profile"};
 // Ein Tag ohne Eintrag zählt nie, auch wenn er als vollständig markiert ist.
 const marked=window.filter(d=>d.mark>0&&d.entries>0),limit=lowLimit(marked.map(d=>d.kcal),formula.rest);
 const doubtful=(d:DayData)=>d.mark===1&&d.kcal<limit;
 const complete=marked.filter(d=>!doubtful(d));
 const ask=marked.filter(doubtful).map(d=>({date:d.date,kcal:Math.round(d.kcal)}));
 const span=weights.length?dayNumber(weights[weights.length-1].date)-dayNumber(weights[0].date):0;
 const common={...base,ask,have:{days:complete.length,weights:weights.length,span}};
 if(complete.length<MIN_COMPLETE_DAYS||weights.length<MIN_WEIGHTS||span<MIN_SPAN_DAYS)return {...common,status:"missing"};

 const line=trend(weights.map(d=>({x:dayNumber(d.date),y:d.weight!})))!;
 const n=complete.length,meanKcal=sum(complete.map(d=>d.kcal))/n;
 const variance=sum(complete.map(d=>(d.kcal-meanKcal)**2))/(n-1);
 // Auf ganze kcal gerundet, damit Rechenreste die Spanne nicht um eine Stufe verschieben.
 const used=Math.round(meanKcal-KCAL_PER_KG*line.slope);
 if(used<PLAUSIBLE_MIN||used>PLAUSIBLE_MAX)return {...common,status:"unclear"};
 // Unsicherheit aus Gewichtstrend und Tagesschwankung, mindestens ±100 kcal.
 const uncertainty=Math.sqrt((KCAL_PER_KG*line.se)**2+variance/n),half=Math.max(MIN_HALF_RANGE,uncertainty);
 const result={...common,status:"ready" as const,low:Math.floor((used-half)/50)*50,high:Math.ceil((used+half)/50)*50,
  meanKcal:Math.round(meanKcal),kgPerWeek:Math.round(line.slope*700)/100,formula:formula.maintain,suggestion:null,blocked:null,nextDate:null};

 const current=effectiveTarget(profile,confirmed,measured)!.target;
 const floor=Math.max(formula.rest,calories({...profile!,weight:measured!})!.rest);
 const nextDate=confirmed?shiftDay(confirmed.date,STEP_DAYS):null;
 if(nextDate&&today<nextDate)return {...result,blocked:"wait",nextDate};
 if(uncertainty>MAX_HALF_RANGE)return {...result,blocked:"wide"};
 // Grundumsatz und Schrittweite lassen sich nicht beide einhalten: erst das Profilgewicht aktualisieren.
 if(floor>current+MAX_STEP)return {...result,blocked:"weight"};
 const wished=used*(profile!.goal==="lose"?.9:profile!.goal==="gain"?1.1:1);
 const stepped=Math.min(current+MAX_STEP,Math.max(current-MAX_STEP,Math.round(wished/10)*10));
 const kcal=Math.max(stepped,floor);
 if(Math.abs(kcal-current)<MIN_CHANGE)return {...result,blocked:"fits"};
 return {...result,suggestion:{kcal,current,floored:wished<floor&&kcal===floor}};
}
