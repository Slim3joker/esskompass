// Einfaches Minutenlimit je Nutzer und Bereich (pro Serverprozess).
const state=globalThis as typeof globalThis&{esskompassLimits?:Map<string,{start:number,count:number}>};
const limits=state.esskompassLimits??=new Map();
export function limited(user:string,area:string,max=30){
 const now=Date.now(),key=area+":"+user;let l=limits.get(key);
 if(!l||now-l.start>60000){l={start:now,count:0};limits.set(key,l);}
 return ++l.count>max;
}
export const tooMany=()=>Response.json({error:"Zu viele Aufrufe. Bitte eine Minute warten."},{status:429,headers:{"Retry-After":"60"}});
