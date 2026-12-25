import {z} from "zod";
import {storage,user,error,origin} from "@/lib/storage";
import {daySchema,shiftDay} from "@/lib/nutrition";
import {berlinNow} from "@/lib/entry";
const schema=z.object({date:daySchema,water:z.number().finite().int().min(0).max(10000).optional(),weight:z.number().finite().min(30).max(350).nullable().optional(),addWater:z.number().finite().int().min(-10000).max(10000).optional(),complete:z.enum(["no","yes","low-ok"]).optional()}).refine(x=>x.complete!==undefined?x.water===undefined&&x.weight===undefined&&x.addWater===undefined:x.addWater!==undefined?x.water===undefined&&x.weight===undefined:x.water!==undefined||x.weight!==undefined);
const marks={no:0,yes:1,"low-ok":2} as const;
export async function POST(req:Request){try{origin(req);const u=user(req),p=schema.safeParse(await req.json());if(!p.success)return Response.json({error:"Bitte Trinkmenge (0–10.000 ml) und Gewicht (30–350 kg) prüfen."},{status:400});const d=p.data,db=storage();
// „Tag vollständig“ für die Verbrauchsschätzung. Ein Tag in der Zukunft kann noch nicht vollständig sein (ein Tag Spiel für Zeitzonen).
if(d.complete!==undefined){
 if(d.complete!=="no"&&d.date>shiftDay(berlinNow(new Date()).date,1))return Response.json({error:"Ein künftiger Tag kann noch nicht vollständig sein."},{status:400});
 await db.prepare("INSERT INTO daily(user,date,complete) VALUES(?,?,?) ON CONFLICT(user,date) DO UPDATE SET complete=excluded.complete").bind(u,d.date,marks[d.complete]).run();
}
// addWater rechnet auf dem Server: „+ 250 ml“ überschreibt so nichts, was inzwischen ein Assistent eingetragen hat.
else if(d.addWater!==undefined)await db.prepare("INSERT INTO daily(user,date,water) VALUES(?,?,MAX(0,MIN(10000,?))) ON CONFLICT(user,date) DO UPDATE SET water=MAX(0,MIN(10000,daily.water+?))").bind(u,d.date,d.addWater,d.addWater).run();
else if(d.water!==undefined&&d.weight!==undefined)await db.prepare("INSERT INTO daily(user,date,water,weight) VALUES(?,?,?,?) ON CONFLICT(user,date) DO UPDATE SET water=excluded.water,weight=excluded.weight").bind(u,d.date,d.water,d.weight).run();
else if(d.water!==undefined)await db.prepare("INSERT INTO daily(user,date,water) VALUES(?,?,?) ON CONFLICT(user,date) DO UPDATE SET water=excluded.water").bind(u,d.date,d.water).run();
else await db.prepare("INSERT INTO daily(user,date,weight) VALUES(?,?,?) ON CONFLICT(user,date) DO UPDATE SET weight=excluded.weight").bind(u,d.date,d.weight??null).run();
return Response.json({ok:true});}catch(e){if(e instanceof SyntaxError)return Response.json({error:"Ungültige Eingabe"},{status:400});return error(e);}}
