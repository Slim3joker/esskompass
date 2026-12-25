import data from "../data/portions-data.json" with {type:"json"};
import type {Food,Ingredient,Portion} from "./nutrition";
const byId=new Map<string,{portion:Portion,aliases:string}>();
for(const group of data.groups)for(const id of group.ids)byId.set(id,{portion:group.portion as Portion,aliases:group.aliases});
export function foodPortions(food:Pick<Food,"id"|"basis">):Portion[]{const item=byId.get(food.id);return item&&item.portion.basis===food.basis?[item.portion]:[];}
export function portionSearchTerms(food:Pick<Food,"id">){const item=byId.get(food.id);return item?item.portion.label+" "+item.aliases:"";}
export type Quantity=Pick<Ingredient,"grams"|"portion">;
export function initialQuantity(food:Food):Quantity{const portion=foodPortions(food)[0];return{grams:portion?.amount??100,portion};}
export function quantityFor(grams:number,portion?:Portion){return portion?grams/portion.amount:grams;}
export function quantityLabel(item:Ingredient){const f=(n:number)=>n.toLocaleString("de-DE",{maximumFractionDigits:2}),unit=item.food.basis==="100ml"?"ml":"g";return item.portion?f(quantityFor(item.grams,item.portion))+" × "+item.portion.label+" (≈ "+f(item.grams)+" "+unit+")":f(item.grams)+" "+unit;}
