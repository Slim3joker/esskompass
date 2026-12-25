// Werte aus der Umgebung säubern: „docker --env-file“ lässt Anführungszeichen stehen, andere Wege entfernen sie.
export function envValue(value:string|undefined){
 const text=value?.trim()??"";
 return /^(["']).*\1$/.test(text)&&text.length>1?text.slice(1,-1).trim():text;
}
