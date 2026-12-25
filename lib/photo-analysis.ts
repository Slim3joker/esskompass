import {z} from "zod";
import type {Food,Ingredient} from "./nutrition";

// DeepSeek liefert Zahlen gelegentlich als Text („150“, „0,5 g“): umwandeln statt die ganze Antwort zu verwerfen.
function fromText(v:unknown){
 if(typeof v!=="string")return v;
 const m=/^\s*(\d+(?:[.,]\d+)?)\s*(?:g|gramm|kcal)?\s*$/i.exec(v);
 return m?Number(m[1].replace(",",".")):v;
}
const macro=z.preprocess(v=>v===""||v==="null"?null:fromText(v),z.number().finite().min(0).max(100).nullable());
// Kleinstmengen (eine Prise, 0,5 g) zählen als 1 g.
const grams=z.preprocess(v=>{const n=fromText(v);return typeof n==="number"&&n>0&&n<1?1:n;},z.number().finite().min(1).max(5000));
export const photoAnalysisSchema=z.object({
 name:z.string().trim().min(1).max(120),
 notes:z.string().max(1000),
 question:z.string().trim().max(300).nullable().optional(),
 // Zutaten mit 0 g fallen weg.
 items:z.preprocess(v=>Array.isArray(v)?v.filter(i=>!i||fromText(i.grams)!==0):v,z.array(z.object({
  name:z.string().trim().min(1).max(120),
  grams,
  kcalPer100g:z.preprocess(fromText,z.number().finite().min(0).max(1000)),
  proteinPer100g:macro,fatPer100g:macro,carbsPer100g:macro,
 })).max(20)),
}).refine(v=>v.items.reduce((sum,i)=>sum+i.grams*i.kcalPer100g/100,0)<=10000,{message:"Die geschätzte Mahlzeit ist zu groß."});
export type PhotoAnalysis=z.infer<typeof photoAnalysisSchema>;

// All values are estimates from the image, never attributed to the BLS catalog.
// replacements: KI-Namen, die der Nutzer durch einen echten Katalog-Eintrag ersetzt
// hat (Index -> Food). Dann kommen die Naehrwerte aus dem BLS statt aus der Schaetzung.
export function photoIngredients(result:PhotoAnalysis,origin:"photo"|"description"="photo",replacements:Record<number,Food>={}):Ingredient[]{
 return result.items.map((item,index)=>({grams:item.grams,food:replacements[index]??{
  id:`${origin}-estimate:${index}`,name:item.name,category:origin==="photo"?"Foto-Schätzung":"KI aus Beschreibung",basis:"100g",
  source:{name:origin==="photo"?"KI-Fotoschätzung · bitte prüfen":"KI aus Beschreibung · bitte prüfen",url:"",id:`${origin}-estimate`},
  note:result.notes,
  nutrients:{kcal:item.kcalPer100g,protein:item.proteinPer100g,fat:item.fatPer100g,carbs:item.carbsPer100g,fiber:null,sugar:null,saturatedFat:null,salt:null,calcium:null,iron:null,potassium:null,sodium:null},
 }}));
}
// Beim Entfernen eines Vorschlags rutschen die Indizes; die Ersatz-Zutaten muessen mit.
export function shiftReplacements(replacements:Record<number,Food>,removed:number){return Object.fromEntries(Object.entries(replacements).map(([k,v])=>[Number(k),v] as [number,Food]).filter(([i])=>i!==removed).map(([i,v])=>[i>removed?i-1:i,v])) as Record<number,Food>;}

export function hasAIEstimate(items:Ingredient[]=[]){return items.some(i=>i.food.source.id==="photo-estimate"||i.food.source.id==="description-estimate");}

// Die KI-Notiz beschreibt den ganzen Eintrag („nach deiner Angabe …“) und geht deshalb nicht an die andere Person.
export function withoutEstimateNotes(items:Ingredient[]):Ingredient[]{return items.map(i=>i.food.source.id.endsWith("-estimate")?{...i,food:{...i.food,note:undefined}}:i);}

export const photoOutputFormat={type:"json_schema",name:"meal_photo",strict:true,schema:{
 type:"object",additionalProperties:false,required:["name","notes","question","items"],properties:{
  name:{type:"string"},notes:{type:"string"},question:{type:["string","null"]},items:{type:"array",items:{type:"object",additionalProperties:false,
   required:["name","grams","kcalPer100g","proteinPer100g","fatPer100g","carbsPer100g"],properties:{
    name:{type:"string"},grams:{type:"number"},kcalPer100g:{type:"number"},
    proteinPer100g:{type:["number","null"]},fatPer100g:{type:["number","null"]},carbsPer100g:{type:["number","null"]},
   }},
  },
 },
}};
