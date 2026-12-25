// Tonaufnahme im Browser für den Whisper-Weg. Liefert am Ende eine Datei (webm/opus, auf iPhones mp4).
export function recorderSupported(){
 return typeof window!=="undefined"&&window.isSecureContext&&typeof MediaRecorder!=="undefined"&&!!navigator.mediaDevices?.getUserMedia;
}
function pickType(){
 for(const t of ["audio/webm;codecs=opus","audio/webm","audio/mp4","audio/ogg;codecs=opus"])if(MediaRecorder.isTypeSupported?.(t))return t;
 return "";
}
export type Recording={stop:()=>Promise<Blob>,cancel:()=>void};
export async function startRecording(maxMs=120000):Promise<Recording>{
 const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
 const type=pickType(),rec=new MediaRecorder(stream,type?{mimeType:type}:undefined),parts:BlobPart[]=[];
 let done:((b:Blob)=>void)|null=null,cancelled=false;
 const release=()=>stream.getTracks().forEach(t=>t.stop());
 rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data);};
 rec.onstop=()=>{release();if(!cancelled)done?.(new Blob(parts,{type:rec.mimeType||type||"audio/webm"}));};
 rec.start();
 const timer=setTimeout(()=>{if(rec.state==="recording")rec.stop();},maxMs);
 const finished=new Promise<Blob>(resolve=>{done=resolve;});
 return {
  stop(){clearTimeout(timer);if(rec.state==="recording")rec.stop();return finished;},
  cancel(){clearTimeout(timer);cancelled=true;if(rec.state==="recording")rec.stop();else release();},
 };
}
