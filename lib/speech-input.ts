export type SpeechStatus="idle"|"starting"|"listening"|"stopping";
type SpeechResults=ArrayLike<{isFinal:boolean;0:{transcript:string}}>;
export interface SpeechEngine{
 lang:string;continuous:boolean;interimResults:boolean;maxAlternatives:number;
 onstart:(()=>void)|null;onend:(()=>void)|null;
 onresult:((event:{results:SpeechResults})=>void)|null;
 onerror:((event:{error:string})=>void)|null;
 start:()=>void;stop:()=>void;abort:()=>void;
}
export function speechConstructor(){
 if(typeof window==="undefined"||!window.isSecureContext)return undefined;
 const browser=window as typeof window&{SpeechRecognition?:new()=>SpeechEngine;webkitSpeechRecognition?:new()=>SpeechEngine};
 return browser.SpeechRecognition??browser.webkitSpeechRecognition;
}
export function speechError(code:string){
 switch(code){
  case "not-allowed":case "service-not-allowed":return "Das Mikrofon wurde nicht freigegeben. Bitte in den Browser-Einstellungen erlauben oder den Text eintippen.";
  case "audio-capture":return "Kein Mikrofon verfügbar. Bitte das Mikrofon prüfen oder den Text eintippen.";
  case "network":return "Die Spracherkennung ist nicht erreichbar. Du kannst den Text eintippen oder das Mikrofon deiner Handytastatur nutzen.";
  case "no-speech":return "Es wurde keine Sprache erkannt. Bitte erneut versuchen oder den Text eintippen.";
  case "aborted":return "";
  default:return "Die Spracherkennung konnte nicht fortgesetzt werden. Dein bisheriger Text bleibt erhalten.";
 }
}

// Rebuild from the complete recognition result list: interim revisions must not
// duplicate words. A new dictation appends to the previously edited text.
export function speechText(initial:string,results:SpeechResults){
 return [initial.trim(),...Array.from(results,r=>r[0].transcript.trim())].filter(Boolean).join(" ").slice(0,2000);
}
export function createDictation(engine:SpeechEngine,initial:string,callbacks:{text:(value:string)=>void,status:(value:SpeechStatus)=>void,error:(value:string)=>void}){
 let active=false,disposed=false,stopping=false;
 let duration:ReturnType<typeof setTimeout>|undefined,ending:ReturnType<typeof setTimeout>|undefined;
 function clear(){clearTimeout(duration);clearTimeout(ending);}
 function finish(){clear();active=false;stopping=false;if(!disposed)callbacks.status("idle");}
 function abort(){active=false;try{engine.abort();}catch{}finish();}
 function stop(){if(!active||disposed||stopping)return;stopping=true;callbacks.status("stopping");try{engine.stop();if(active)ending=setTimeout(abort,2000);}catch{abort();}}
 engine.lang="de-DE";engine.continuous=true;engine.interimResults=true;engine.maxAlternatives=1;
 engine.onstart=()=>{if(active&&!disposed&&!stopping)callbacks.status("listening");};
 engine.onresult=event=>{if(!active||disposed)return;const text=speechText(initial,event.results);callbacks.text(text);if(text.length>=2000){callbacks.error("2000 Zeichen erreicht. Bitte die Aufnahme prüfen und kürzen, falls nötig.");stop();}};
 engine.onerror=event=>{if(!active||disposed)return;const message=speechError(event.error);if(message)callbacks.error(message);abort();};
 engine.onend=finish;
 return {
  start(){if(active||disposed)return;active=true;callbacks.status("starting");duration=setTimeout(()=>{callbacks.error("Die Aufnahme wurde nach zwei Minuten beendet. Du kannst den Text ergänzen oder auswerten.");stop();},120000);try{engine.start();}catch{callbacks.error("Die Spracherkennung konnte nicht gestartet werden. Bitte erneut versuchen oder den Text eintippen.");abort();}},
  stop,
  dispose(){disposed=true;active=false;clear();engine.onstart=null;engine.onend=null;engine.onresult=null;engine.onerror=null;try{engine.abort();}catch{}},
 };
}
