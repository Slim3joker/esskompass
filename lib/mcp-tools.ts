import {McpServer} from "@modelcontextprotocol/sdk/server/mcp.js";
import {z} from "zod";
import {searchable,normalize} from "./catalog";
import {enterMeal,confirmDraft,changeMeal,deleteMeal,dayOverview,berlinNow,type EntryResult} from "./entry";
import {addReading,dayWater,readingsForDay,readingKinds} from "./readings";
import {loadUpload,savePhotoForMeal,deleteMealPhoto} from "./uploads";

// Werkzeuge für KI-Assistenten (zum Beispiel Claude). Jede Antwort: ein deutscher Satz für den Chat plus die Daten.
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("Datum JJJJ-MM-TT (Europe/Berlin). Weglassen = heute.");
const clock=z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).describe("Uhrzeit HH:MM. Weglassen = jetzt.");
const key=z.string().max(200).describe("Kennung der Nachricht (z. B. Telegram-Nachrichten-ID). Gilt pro Eintrag: Wiederholst du genau denselben Aufruf, entsteht kein zweiter Eintrag. Mehrere verschiedene Einträge aus einer Nachricht dürfen dieselbe Kennung tragen.");
const deps={loadUpload,savePhoto:savePhotoForMeal};

function reply(text:string,data:unknown){return {content:[{type:"text" as const,text:text+"\n\n"+JSON.stringify(data)}]};}
const known=/^(Bitte|Entwurf|Eintrag|Foto|Diese Mahlzeit|Darin|Die KI|Der KI|Das eingestellte|Das API|Die Beschreibung|Aus diesem Foto|Die geänderte|Der Faktor|Unbekannte Art|Ungültig)/;
function fail(e:unknown){const m=e instanceof Error?e.message:"";return {isError:true,content:[{type:"text" as const,text:known.test(m)?m.slice(0,600):"Das hat nicht geklappt. Bitte erneut versuchen."}]};}
function describe(r:EntryResult){
 const m=r.meal,when=`${m.kind} ${m.date.slice(8,10)}.${m.date.slice(5,7)}.${m.time?" "+m.time:""}`;
 if(r.status==="question")return `Rückfrage: ${r.question} (Entwurf ${r.draftId}: ${m.name}, ca. ${m.kcal} kcal. Mit entwurf_bestaetigen und der Antwort speichern.)`;
 if(r.status==="draft")return `Entwurf: ${m.name}, ca. ${m.kcal} kcal, ${when}. Mit entwurf_bestaetigen speichern.`;
 if(r.status==="duplicate")return `Schon eingetragen: ${m.name}, ca. ${m.kcal} kcal, ${when}. Tagessumme ${r.dayKcal} kcal.`;
 return `Eingetragen: ${m.name}, ca. ${m.kcal} kcal, ${when}. Tagessumme ${r.dayKcal} kcal.${r.assumptions?" Annahme: "+r.assumptions:""}`;
}

export function createEsskompassServer(user:string){
 const server=new McpServer({name:"esskompass",version:"1.0.0"});
 server.registerTool("essen_eintragen",{description:"Trägt eine Mahlzeit aus Freitext ein (z. B. 'gestern 20 Uhr Schnitzel mit Pommes'). Datum und Uhrzeit selbst ausrechnen und mitgeben. Je nach Einstellung kommt eine Rückfrage zurück.",inputSchema:{text:z.string().min(2).max(2000),datum:day.optional(),uhrzeit:clock.optional(),kennung:key.optional()}},
  async a=>{try{const r=await enterMeal({user,text:a.text,date:a.datum,time:a.uhrzeit,clientKey:a.kennung},deps);return reply(describe(r),r);}catch(e){return fail(e);}});
 server.registerTool("foto_eintragen",{description:"Trägt eine Mahlzeit aus einem Foto ein. Das Foto vorher per POST /api/upload hochladen und die upload_id übergeben. Optional Text mit Mengen (z. B. 'gewogen 350 g').",inputSchema:{upload_id:z.string().uuid(),text:z.string().max(2000).optional(),datum:day.optional(),uhrzeit:clock.optional(),kennung:key.optional()}},
  async a=>{try{const r=await enterMeal({user,uploadId:a.upload_id,text:a.text,date:a.datum,time:a.uhrzeit,clientKey:a.kennung},deps);return reply(describe(r),r);}catch(e){return fail(e);}});
 server.registerTool("entwurf_bestaetigen",{description:"Speichert einen Entwurf nach einer Rückfrage. Die Antwort des Nutzers als antwort mitgeben, dann wird neu gerechnet.",inputSchema:{entwurf_id:z.string().uuid(),antwort:z.string().max(1000).optional()}},
  async a=>{try{const r=await confirmDraft(user,a.entwurf_id,a.antwort,deps);return reply(describe(r),r);}catch(e){return fail(e);}});
 server.registerTool("eintrag_aendern",{description:"Korrigiert einen Eintrag: faktor skaliert die Menge (0.5 = halbe Portion), text ersetzt die Mahlzeit durch eine neue Beschreibung.",inputSchema:{eintrag_id:z.string().uuid(),faktor:z.number().positive().max(10).optional(),text:z.string().min(2).max(2000).optional(),kennung:key.optional()}},
  async a=>{try{const m=await changeMeal(user,a.eintrag_id,{factor:a.faktor,text:a.text,clientKey:a.kennung});return reply(`Geändert: ${m.name}, jetzt ca. ${m.kcal} kcal.`,m);}catch(e){return fail(e);}});
 server.registerTool("eintrag_loeschen",{description:"Löscht einen Eintrag.",inputSchema:{eintrag_id:z.string().uuid()}},
  async a=>{try{const ok=await deleteMeal(user,a.eintrag_id,{deletePhoto:deleteMealPhoto});return ok?reply("Gelöscht.",{ok}):fail(new Error("Eintrag nicht gefunden."));}catch(e){return fail(e);}});
 server.registerTool("tag_anzeigen",{description:"Zeigt Mahlzeiten, Kaloriensumme, Ziel und Tageswerte (Energie, Schlaf, Body Battery) eines Tages.",inputSchema:{datum:day.optional()}},
  async a=>{try{const date=a.datum??berlinNow(new Date()).date,d=await dayOverview(user,date),readings=readingsForDay(user,date);
   return reply(`${date}: ${d.meals.length} Mahlzeiten, ${d.totalKcal} kcal${d.targetKcal?` von ${d.targetKcal}`:""}.`,{...d,readings});}catch(e){return fail(e);}});
 server.registerTool("lebensmittel_suchen",{description:"Sucht im Bundeslebensmittelschlüssel (BLS 4.0). Liefert Namen, IDs und kcal je 100 g.",inputSchema:{suche:z.string().min(2).max(120),anzahl:z.number().int().min(1).max(30).optional()}},
  async a=>{const terms=normalize(a.suche).split(/\s+/).filter(Boolean),hits=searchable.filter(x=>terms.every(t=>x.text.includes(t))).slice(0,a.anzahl??10).map(x=>({id:x.food.id,name:x.food.name,kcalPer100:x.food.nutrients.kcal,basis:x.food.basis}));
   return reply(`${hits.length} Treffer für „${a.suche}“.`,hits);});
 server.registerTool("tageswerte_eintragen",{description:"Trägt einen Tageswert ein: energie (1-10), schlaf_garmin (Score), schlaf_selbst (1-10), body_battery, hrv, gewicht (kg), wasser (ml). Mehrere Werte pro Tag mit Uhrzeit sind normal. wasser ist die gerade getrunkene Menge und wird zum Tagesstand addiert (nicht den Tagesstand schicken). Beim gewicht zählt für den Tag die erste Messung.",inputSchema:{art:z.enum(readingKinds),wert:z.number().min(0).max(1000).nullable(),datum:day.optional(),uhrzeit:clock.optional(),dauer_h:z.number().min(0).max(24).optional(),notiz:z.string().max(500).optional(),kennung:key.optional()}},
  async a=>{try{const now=berlinNow(new Date()),r=addReading(user,{date:a.datum??now.date,time:a.uhrzeit??now.time,kind:a.art,value:a.wert,durationH:a.dauer_h,note:a.notiz,clientKey:a.kennung,filled:{date:!a.datum,time:!a.uhrzeit}});
   return reply(`${r.duplicate?"Schon eingetragen":"Eingetragen"}: ${r.kind} ${r.value??""} am ${r.date} ${r.time}.${r.kind==="wasser"?` Tagesstand ${dayWater(user,r.date)} ml.`:""}`,r);}catch(e){return fail(e);}});
 return server;
}
export const toolNames=["essen_eintragen","foto_eintragen","entwurf_bestaetigen","eintrag_aendern","eintrag_loeschen","tag_anzeigen","lebensmittel_suchen","tageswerte_eintragen"];
