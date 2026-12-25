import {z} from "zod";
export const profileSchema=z.object({
 name:z.string().trim().min(1).max(60),age:z.coerce.number().int().min(18).max(100),weight:z.coerce.number().min(30).max(350),height:z.coerce.number().min(120).max(230),
 sex:z.enum(["male","female","none"]),activity:z.enum(["1.2","1.4","1.6","1.8"]),goal:z.enum(["maintain","lose","gain"]),appetite:z.enum(["small","medium","large"]),tendency:z.enum(["easy","average","hard"]),diet:z.enum(["all","vegetarian","vegan"]),special:z.enum(["no","yes"]),notes:z.string().max(500),askMode:z.enum(["never","unclear","always"]).default("unclear")
});
export type Profile=z.infer<typeof profileSchema>;
export const daySchema=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v=>!Number.isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v);
export const nutrientKeys=["kcal","protein","fat","carbs","fiber","sugar","saturatedFat","salt","calcium","iron","potassium","sodium"] as const;
export type NutrientKey=typeof nutrientKeys[number];
export type Nutrients=Record<NutrientKey,number|null>;
const amount=z.number().finite().min(0).max(1_000_000).nullable();
export const nutrientSchema=z.object(Object.fromEntries(nutrientKeys.map(k=>[k,amount.default(null)])) as Record<NutrientKey,z.ZodDefault<typeof amount>>);
export const labels:Record<NutrientKey,string>={kcal:"Kalorien",protein:"Protein",fat:"Fett",carbs:"Kohlenhydrate",fiber:"Ballaststoffe",sugar:"Zucker",saturatedFat:"Gesättigte Fettsäuren",salt:"Salz",calcium:"Calcium",iron:"Eisen",potassium:"Kalium",sodium:"Natrium"};
export const units:Record<NutrientKey,string>={kcal:"kcal",protein:"g",fat:"g",carbs:"g",fiber:"g",sugar:"g",saturatedFat:"g",salt:"g",calcium:"mg",iron:"mg",potassium:"mg",sodium:"mg"};
export const sourceSchema=z.object({name:z.string().max(150),url:z.union([z.string().url().max(500),z.literal("")]),id:z.string().max(100),license:z.string().max(100).optional()});
export const foodSchema=z.object({id:z.string().min(1).max(100),name:z.string().min(1).max(300),nameEn:z.string().max(400).optional(),category:z.string().max(200),basis:z.enum(["100g","100ml"]).default("100g"),nutrients:nutrientSchema,source:sourceSchema,ingredients:z.string().max(8000).optional(),allergens:z.string().max(3000).optional(),note:z.string().max(1000).optional()});
export type Food=z.infer<typeof foodSchema>;
export const portionSchema=z.object({id:z.string().min(1).max(80),label:z.string().min(1).max(80),amount:z.number().finite().positive().max(10000),basis:z.enum(["100g","100ml"]),estimated:z.literal(true),sourceName:z.string().max(160),sourceUrl:z.union([z.string().url().max(500),z.literal("")])});
export type Portion=z.infer<typeof portionSchema>;
export const ingredientSchema=z.object({food:foodSchema,grams:z.number().finite().positive().max(10000),portion:portionSchema.optional()}).refine(x=>!x.portion||x.portion.basis===x.food.basis,{message:"Portion und Nährwertbasis müssen dieselbe Einheit verwenden."});
export type Ingredient=z.infer<typeof ingredientSchema>;
export const mealSchema=z.object({id:z.string().uuid(),date:daySchema,name:z.string().trim().min(1).max(120),kcal:z.coerce.number().min(0).max(10000),portion:z.string().max(120),kind:z.enum(["Frühstück","Mittagessen","Abendessen","Snack"]),nutrients:nutrientSchema.optional(),ingredients:z.array(ingredientSchema).max(100).default([]),time:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),weighed:z.boolean().optional(),origin:z.enum(["app","agent"]).optional()});
export type Meal=z.infer<typeof mealSchema>&{photo:number};
export const recipeSchema=z.object({id:z.string().uuid(),name:z.string().trim().min(1).max(120),servings:z.number().finite().min(.1).max(100),ingredients:z.array(ingredientSchema).min(1).max(100),instructions:z.string().max(4000).default("")});
export type Recipe=z.infer<typeof recipeSchema>;
export type Daily={date:string,water:number,weight:number|null,complete?:number};
export function blankNutrients():Nutrients{return Object.fromEntries(nutrientKeys.map(k=>[k,null])) as Nutrients;}
export function recipeNutrients(items:Ingredient[],divisor=1):Nutrients{return Object.fromEntries(nutrientKeys.map(k=>[k,items.length&&items.every(x=>x.food.nutrients[k]!=null)?items.reduce((s,x)=>s+(x.food.nutrients[k]??0)*x.grams/100,0)/divisor:null])) as Nutrients;}
export function dailyNutrients(meals:Meal[]){return Object.fromEntries(nutrientKeys.map(k=>{const known=meals.filter(m=>k==="kcal"||m.nutrients?.[k]!=null);return[k,{value:known.reduce((s,m)=>s+(k==="kcal"?m.kcal:m.nutrients?.[k]??0),0),missing:meals.length-known.length}];})) as Record<NutrientKey,{value:number,missing:number}>;}
export function fmt(n:number|null|undefined,decimals=1){return n==null?"—":n.toLocaleString("de-DE",{maximumFractionDigits:decimals});}
export function calories(p:Profile){if(p.special==="yes"||p.sex==="none"||(p.goal==="lose"&&p.weight/((p.height/100)**2)<18.5))return null;const rest=10*p.weight+6.25*p.height-5*p.age+(p.sex==="male"?5:-161),maintain=rest*Number(p.activity);return{rest:Math.round(rest),maintain:Math.round(maintain),target:Math.round(maintain*(p.goal==="lose"?.9:p.goal==="gain"?1.1:1))};}
export function today(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;}
export function shiftDay(day:string,n:number){const d=new Date(day+"T12:00:00");d.setDate(d.getDate()+n);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;}

