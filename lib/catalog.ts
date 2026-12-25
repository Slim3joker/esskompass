import raw from "@/data/foods-data";
import {portionSearchTerms} from "@/lib/portions";
import type {Food} from "@/lib/nutrition";
export const foods=raw as (Food&{categoryCode:string,nutrientStatus?:Record<string,string>})[];
export function normalize(s:string){return s.toLowerCase().replace(/ß/g,"ss").normalize("NFD").replace(/[\u0300-\u036f]/g,"");}
export const searchable=foods.map(f=>({food:f,text:normalize(f.name+" "+f.name.replace(/\s+/g,"")+" "+(f.nameEn||"")+" "+portionSearchTerms(f))}));
const categoryMap=new Map<string,{code:string,name:string,count:number}>();
for(const f of foods){const c=categoryMap.get(f.categoryCode);if(c)c.count++;else categoryMap.set(f.categoryCode,{code:f.categoryCode,name:f.category,count:1});}
export const categories=Array.from(categoryMap.values()).sort((a,b)=>a.code.localeCompare(b.code));
