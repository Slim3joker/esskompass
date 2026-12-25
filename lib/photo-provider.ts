import {envValue} from "./env";

export type PhotoProvider="deepseek"|"openai"|"opencode";
type Env=Record<string,string|undefined>;
const providers:Record<PhotoProvider,{label:string,variable:string,modelVariable:string,model:string}>={
 deepseek:{label:"DeepSeek",variable:"DEEPSEEK_API_KEY",modelVariable:"DEEPSEEK_MODEL",model:"deepseek-flash"},
 openai:{label:"OpenAI",variable:"OPENAI_API_KEY",modelVariable:"OPENAI_VISION_MODEL",model:"gpt-6-luna"},
 opencode:{label:"OpenCode Zen",variable:"OPENCODE_API_KEY",modelVariable:"OPENCODE_VISION_MODEL",model:"gpt-5.4-mini"},
};
const isProvider=(name:string):name is PhotoProvider=>Object.hasOwn(providers,name);
export const UNKNOWN_PROVIDER="Die KI ist auf dem Server falsch eingetragen. PHOTO_AI_PROVIDER muss deepseek, openai, opencode oder aus sein.";

// Ohne Vorgabe entscheidet der erste vorhandene Schlüssel: DeepSeek, OpenCode Zen, sonst OpenAI.
export function photoProviderConfig(env:Env=process.env){
 const wanted=envValue(env.PHOTO_AI_PROVIDER).toLowerCase();
 // „aus“ schaltet die KI ab, auch wenn auf dem Rechner noch ein Schlüssel als Umgebungsvariable liegt.
 if(wanted==="aus")return {provider:"openai" as PhotoProvider,label:"",variable:"",key:"",model:""};
 const name=wanted||(envValue(env.DEEPSEEK_API_KEY)?"deepseek":envValue(env.OPENCODE_API_KEY)?"opencode":"openai");
 if(!isProvider(name))throw new Error(UNKNOWN_PROVIDER);
 const p=providers[name];
 return {provider:name,label:p.label,variable:p.variable,key:envValue(env[p.variable]),model:envValue(env[p.modelVariable])||p.model};
}
// Stand für Oberfläche und Startmeldung. Nennt nie den Schlüssel selbst.
export type AiStatus={state:"ready"|"missing"|"invalid",provider:string,variable:string};
export function aiStatus(env:Env=process.env):AiStatus{
 try{
  const c=photoProviderConfig(env),chosen=!!envValue(env.PHOTO_AI_PROVIDER);
  if(c.key)return {state:"ready",provider:c.label,variable:c.variable};
  // Ohne Wahl gibt es noch keinen Anbieter, dann auch keinen nennen.
  return {state:"missing",provider:chosen?c.label:"",variable:chosen?c.variable:""};
 }catch{return {state:"invalid",provider:"",variable:""};}
}
// Fixed destinations prevent a provider's key from reaching another service.
export const photoProviderEndpoints:Record<PhotoProvider,string>={
 openai:"https://api.openai.com/v1/responses",
 opencode:"https://opencode.ai/zen/v1/responses",
 deepseek:"https://api.deepseek.com/chat/completions",
};
