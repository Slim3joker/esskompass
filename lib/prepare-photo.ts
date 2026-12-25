// Re-encoding also removes camera metadata before storing/sending the image.
export async function preparePhoto(file:File):Promise<File>{
 if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>25_000_000||!file.size)throw new Error("Bitte JPG, PNG oder WebP bis 25 MB wählen. HEIC-Fotos bitte zuerst als JPG exportieren.");
 const url=URL.createObjectURL(file);
 try{
  const image=new Image();image.src=url;await image.decode();
  const scale=Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight));
  const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
  const context=canvas.getContext("2d");if(!context)throw new Error("Canvas unavailable");
  context.fillStyle="#fff";context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(image,0,0,canvas.width,canvas.height);
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("Encoding failed")),"image/jpeg",.85));
  if(blob.size>5_000_000)throw new Error("Photo too large");
  return new File([blob],"mahlzeit.jpg",{type:"image/jpeg"});
 }catch{throw new Error("Das Foto konnte nicht geöffnet werden. Bitte ein anderes JPG-, PNG- oder WebP-Foto versuchen.");}
 finally{URL.revokeObjectURL(url);}
}
