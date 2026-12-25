import {user,error} from "@/lib/storage";
import {blankNutrients,Food} from "@/lib/nutrition";
const cache=new Map<string,{expires:number,food:Food}>();let lastRequest=0;
export async function GET(req:Request){try{user(req);const code=new URL(req.url).searchParams.get("code")??"";if(!/^\d{8,14}$/.test(code))return Response.json({error:"Bitte 8 bis 14 Ziffern des Barcodes eingeben."},{status:400});const saved=cache.get(code);if(saved&&saved.expires>Date.now())return Response.json({food:saved.food});
if(Date.now()-lastRequest<4500)return Response.json({error:"Bitte einige Sekunden warten, bevor du den nächsten Barcode suchst."},{status:429});lastRequest=Date.now();
const r=await fetch("https://world.openfoodfacts.org/api/v3/product/"+code+"?fields=code,product_name,product_name_de,brands,nutriments,ingredients_text_de,ingredients_text,allergens,nutrition_data_per",{headers:{"User-Agent":"Esskompass/2.0 (https://world.openfoodfacts.org)"},signal:AbortSignal.timeout(12000)});
if(r.status===404)return Response.json({error:"Dieses Produkt wurde nicht gefunden. Du kannst es manuell eintragen."},{status:404});
if(!r.ok)return Response.json({error:"Die Produktdatenbank ist gerade nicht erreichbar. Bitte später versuchen oder manuell eintragen."},{status:503});
const raw:any=await r.json(),p=raw.product;if(!p)return Response.json({error:"Produkt nicht gefunden."},{status:404});
const nutrients=blankNutrients(),mapping:Record<string,string>={kcal:"energy-kcal",protein:"proteins",fat:"fat",carbs:"carbohydrates",fiber:"fiber",sugar:"sugars",saturatedFat:"saturated-fat",salt:"salt",calcium:"calcium",iron:"iron",potassium:"potassium",sodium:"sodium"};
for(const [key,field] of Object.entries(mapping)){const value=p.nutriments?.[field+"_100g"];if(typeof value==="number"&&Number.isFinite(value)&&value>=0){const multiplier=["calcium","iron","potassium","sodium"].includes(key)?1000:1;(nutrients as any)[key]=value*multiplier;}}
const food:Food={id:"off:"+code,name:(p.product_name_de||p.product_name||"Produkt "+code)+(p.brands?" · "+p.brands:""),category:"Markenprodukt",basis:"100g",nutrients,ingredients:p.ingredients_text_de||p.ingredients_text||"",allergens:p.allergens||"",source:{name:"Open Food Facts",url:"https://world.openfoodfacts.org/product/"+code,id:code,license:"ODbL / DbCL"},note:"Community-Daten: mit der Verpackung vergleichen. Vor Übernahme auswählen, ob die Angaben pro 100 g oder pro 100 ml gelten. Keine Umrechnung zwischen Gewicht und Volumen."};
if(cache.size>=100)cache.delete(cache.keys().next().value!);cache.set(code,{expires:Date.now()+86400000,food});return Response.json({food});
}catch(e){return error(e);}}
