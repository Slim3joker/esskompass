import {envValue} from "./env";
// Spracherkennung über einen eigenen Whisper-Server (z. B. speaches, OpenAI-kompatibel).
// Der Ton geht nur an die Adresse aus WHISPER_URL. Adresse und Modell kommen nur aus der Server-Umgebung.
export class TranscribeError extends Error{constructor(message:string,public status=502){super(message);}}
export const AUDIO_TYPES=["audio/webm","audio/ogg","audio/mp4","audio/mpeg","audio/wav","audio/x-wav","audio/aac"];
export const MAX_AUDIO=10_000_000;
// Hinweis für Whisper: Es geht um Essen. So trifft es Lebensmittelnamen und Mengen besser.
export const FOOD_PROMPT="Ernährungstagebuch. Gegessen und getrunken: zwei Brötchen mit Käse, Müsli mit Haferflocken und Milch, Skyr, Quark, Döner, Bulgur, Halloumi, Spiegeleier, Kaffee mit Hafermilch, 150 Gramm, drei Scheiben, ein Esslöffel Olivenöl.";

// Ein angehängtes /v1 (steht in vielen Anleitungen) wird abgeschnitten, die App ergänzt den Pfad selbst.
export function whisperConfig(env:Record<string,string|undefined>=process.env){
 const url=envValue(env.WHISPER_URL).replace(/\/+$/,"").replace(/\/v1$/,"").replace(/\/+$/,"");
 const available=/^https?:\/\/[^/\s@?#]+$/.test(url)&&URL.canParse(url);
 const state:"ready"|"missing"|"invalid"=available?"ready":url?"invalid":"missing";
 return {url,model:envValue(env.WHISPER_MODEL)||"deepdml/faster-whisper-large-v3-turbo-ct2",available,state};
}

export async function transcribe(audio:Uint8Array,type:string,config=whisperConfig(),fetcher:typeof fetch=fetch):Promise<string>{
 if(!config.available)throw new TranscribeError("Die Spracherkennung ist auf dem Server nicht eingerichtet.",503);
 const base=type.split(";")[0].trim();
 if(!AUDIO_TYPES.includes(base))throw new TranscribeError("Dieses Tonformat wird nicht unterstützt.",415);
 if(!audio.byteLength)throw new TranscribeError("Die Aufnahme ist leer. Bitte noch einmal sprechen.",400);
 if(audio.byteLength>MAX_AUDIO)throw new TranscribeError("Die Aufnahme ist zu lang. Bitte kürzer sprechen.",413);
 const ext=base==="audio/mp4"||base==="audio/aac"?"m4a":base==="audio/mpeg"?"mp3":base.includes("wav")?"wav":base==="audio/ogg"?"ogg":"webm";
 const form=new FormData();
 form.set("file",new Blob([new Uint8Array(audio)],{type:base}),"aufnahme."+ext);
 form.set("model",config.model);form.set("language","de");form.set("prompt",FOOD_PROMPT);form.set("response_format","json");form.set("temperature","0");
 let response:Response;
 try{response=await fetcher(config.url+"/v1/audio/transcriptions",{method:"POST",body:form,redirect:"error",signal:AbortSignal.timeout(60000)});}
 catch(e){
  console.error("Whisper nicht erreichbar:",config.url,e instanceof Error?e.message:"");
  throw new TranscribeError("Die Spracherkennung antwortet gerade nicht. Bitte eintippen oder gleich noch einmal versuchen.",504);
 }
 if(!response.ok){
  // Der Grund gehört ins Server-Log, sonst sucht man beim Einrichten im Dunkeln.
  console.error("Whisper antwortet mit",response.status,(await response.text().catch(()=>"")).replace(/\s+/g," ").slice(0,300));
  if(response.status===404)throw new TranscribeError(`Der Whisper-Server kennt das Modell „${config.model}“ nicht. Es muss dort zuerst geladen werden.`,502);
  if(response.status===401||response.status===403)throw new TranscribeError("Der Whisper-Server verlangt einen Schlüssel. Die App unterstützt nur einen eigenen Server ohne Schlüssel.",502);
 }
 if(!response.ok)throw new TranscribeError("Die Spracherkennung konnte die Aufnahme nicht auswerten. Bitte noch einmal versuchen.",502);
 const body=await response.json().catch(()=>null) as {text?:unknown}|null;
 const text=typeof body?.text==="string"?body.text.trim():"";
 if(!text)throw new TranscribeError("In der Aufnahme war nichts zu verstehen. Bitte noch einmal sprechen.",422);
 return text.slice(0,2000);
}

// Eine Sekunde Stille als WAV (16 kHz, mono, 16 Bit).
export function silentWav(){
 const samples=16000,wav=Buffer.alloc(44+samples*2);
 wav.write("RIFF",0);wav.writeUInt32LE(36+samples*2,4);wav.write("WAVEfmt ",8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);
 wav.writeUInt32LE(16000,24);wav.writeUInt32LE(32000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write("data",36);wav.writeUInt32LE(samples*2,40);
 return new Uint8Array(wav);
}
// Verbindungstest: Bei Stille darf der erkannte Text leer sein, alles andere ist ein Fehler.
export async function checkWhisper(config=whisperConfig(),fetcher:typeof fetch=fetch){
 if(config.state==="invalid")throw new TranscribeError("Die Whisper-Adresse passt nicht. Erwartet wird http://host:port ohne Pfad.",503);
 try{await transcribe(silentWav(),"audio/wav",config,fetcher);}
 catch(e){if(!(e instanceof TranscribeError&&e.status===422))throw e;}
}
