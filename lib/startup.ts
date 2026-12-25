import {resolve} from "node:path";
import {accountExists,ensureSetupCode} from "./auth";
import {allowedOrigins} from "./storage";
import {envValue} from "./env";
import {aiStatus,UNKNOWN_PROVIDER} from "./photo-provider";
import {whisperConfig} from "./transcribe";

// Was noch fehlt, steht beim Start im Log. Nie Schlüssel oder Codes ausgeben.
export function startupReport(env:Record<string,string|undefined>=process.env){
 const lines:string[]=[],ai=aiStatus(env),whisper=whisperConfig(env);
 const extra=envValue(env.APP_ORIGINS)?allowedOrigins(env):[];
 lines.push("Erlaubte Adressen: localhost"+(extra.length?", "+extra.join(", "):". Weitere, zum Beispiel für das Handy, stehen in APP_ORIGINS."));
 lines.push(ai.state==="ready"?`KI-Auswertung: ${ai.provider}`:ai.state==="invalid"?UNKNOWN_PROVIDER:envValue(env.PHOTO_AI_PROVIDER).toLowerCase()==="aus"?"KI-Auswertung: abgeschaltet (PHOTO_AI_PROVIDER=aus). Sprache, Text und Foto brauchen sie, alles andere geht ohne.":`KI-Auswertung: nicht eingerichtet${ai.variable?` (${ai.variable} fehlt)`:""}. Sprache, Text und Foto brauchen sie, alles andere geht ohne. Anleitung im README unter „KI-Zugang einrichten“.`);
 lines.push(whisper.state==="ready"?`Whisper: ${whisper.url}, Modell ${whisper.model}`:whisper.state==="invalid"?"Whisper: WHISPER_URL ist ungültig. Erwartet wird http://host:port ohne Pfad.":"Whisper: nicht eingerichtet (freiwillig), es gilt die Spracherkennung des Browsers.");
 return lines;
}
export function startup(){
 for(const line of startupReport())console.log("[Esskompass] "+line);
 const dir=resolve(process.env.APP_DATA_DIR||".local-data");
 try{
  ensureSetupCode();
  if(!accountExists())console.log(`[Esskompass] Noch kein Konto. Der Einrichtungscode steht in ${resolve(dir,"setup-code")}`);
 }catch(e){console.error(`[Esskompass] Der Datenordner ${dir} ist nicht nutzbar: ${e instanceof Error?e.message:"unbekannter Fehler"}`);}
}
