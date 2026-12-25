import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {resolve,join} from 'node:path';

const root=resolve('.local-test-data');mkdirSync(root,{recursive:true});
process.env.APP_DATA_DIR=mkdtempSync(join(root,'setup-'));
for(const k of ['OPENAI_API_KEY','OPENCODE_API_KEY','DEEPSEEK_API_KEY','PHOTO_AI_PROVIDER','WHISPER_URL','WHISPER_MODEL','APP_ORIGINS'])delete process.env[k];
const {aiStatus,photoProviderConfig}=await import('../lib/photo-provider.ts');
const {whisperConfig,checkWhisper}=await import('../lib/transcribe.ts');
const {allowedOrigins,origin}=await import('../lib/storage.ts');
const {startupReport}=await import('../lib/startup.ts');

// Stand des KI-Zugangs, ohne den Schlüssel zu nennen
assert.deepEqual(aiStatus({}),{state:'missing',provider:'',variable:''});
assert.deepEqual(aiStatus({PHOTO_AI_PROVIDER:'openai'}),{state:'missing',provider:'OpenAI',variable:'OPENAI_API_KEY'});
assert.equal(aiStatus({PHOTO_AI_PROVIDER:'opencode-go'}).state,'invalid');
assert.equal(aiStatus({DEEPSEEK_API_KEY:'geheim'}).state,'ready');
assert.ok(!JSON.stringify(aiStatus({DEEPSEEK_API_KEY:'geheim'})).includes('geheim'));
// Anführungszeichen aus der .env stören nicht, ein leerer Eintrag zählt als fehlend
assert.equal(photoProviderConfig({DEEPSEEK_API_KEY:'"ds"'}).key,'ds');
assert.equal(aiStatus({DEEPSEEK_API_KEY:'""'}).state,'missing');
assert.equal(photoProviderConfig({OPENAI_API_KEY:'k'}).model,'gpt-6-luna');

// „aus“ schaltet die KI ab, auch wenn auf dem Rechner ein Schlüssel als Umgebungsvariable liegt
assert.deepEqual(aiStatus({PHOTO_AI_PROVIDER:'aus',OPENCODE_API_KEY:'fremd'}),{state:'missing',provider:'',variable:''});
assert.equal(photoProviderConfig({PHOTO_AI_PROVIDER:'Aus',OPENAI_API_KEY:'fremd'}).key,'');

// Whisper-Adresse: /v1 darf dranhängen, ein anderer Pfad nicht
for(const url of ['http://whisper:8000','http://whisper:8000/','http://whisper:8000/v1','http://whisper:8000/v1/','"http://whisper:8000"'])assert.deepEqual([whisperConfig({WHISPER_URL:url}).url,whisperConfig({WHISPER_URL:url}).state],['http://whisper:8000','ready'],url);
assert.equal(whisperConfig({}).state,'missing');assert.equal(whisperConfig({WHISPER_URL:'whisper:8000/api'}).state,'invalid');
const whisper=whisperConfig({WHISPER_URL:'http://whisper:8000'});
await checkWhisper(whisper,async(url,o)=>{assert.equal(url,'http://whisper:8000/v1/audio/transcriptions');assert.ok(o.body.get('file').size>32000);return Response.json({text:''});});
const quiet=console.error;console.error=()=>{};
await assert.rejects(()=>checkWhisper(whisper,async()=>new Response('',{status:404})),/zuerst geladen/);
await assert.rejects(()=>checkWhisper(whisper,async()=>new Response('',{status:401})),/ohne Schlüssel/);
await assert.rejects(()=>checkWhisper(whisper,async()=>{throw new Error('ECONNREFUSED');}),e=>e.status===504);
console.error=quiet;
await assert.rejects(()=>checkWhisper(whisperConfig({WHISPER_URL:'quatsch'})),/passt nicht/);

// Erlaubte Adressen
assert.ok(allowedOrigins({}).includes('http://localhost:3000')&&allowedOrigins({}).includes('http://localhost:5174'));
assert.deepEqual(allowedOrigins({APP_ORIGINS:'"https://Essen.Example/", http://192.0.2.5:3000'}),['https://essen.example','http://192.0.2.5:3000']);

// Auf dem eigenen Rechner gilt jeder Port ohne Eintrag, aber nur, wenn Seite und Server derselbe sind
const from=(origin,host,extra={})=>new Request('http://localhost/api/state',{method:'POST',headers:{origin,host,...extra}});
process.env.APP_ORIGINS='https://essen.example';
origin(from('http://localhost:3001','localhost:3001'));origin(from('http://127.0.0.1:4000','127.0.0.1:4000'));origin(from('https://essen.example','localhost:3000'));
{const log=console.error;console.error=()=>{};
 for(const [o,h] of [['http://localhost:4000','localhost:3000'],['http://evil.example','localhost:3000'],['http://evil.example','evil.example'],['http://localhost.evil.example','localhost.evil.example'],['http://192.0.2.5:3000','192.0.2.5:3000'],['null','localhost:3000']])assert.throws(()=>origin(from(o,h)),/ORIGIN/,o);
 assert.throws(()=>origin(from('http://localhost:3001','localhost:3001',{'sec-fetch-site':'cross-site'})),/ORIGIN/);
 console.error=log;}
delete process.env.APP_ORIGINS;

// Startmeldung nennt, was fehlt, aber nie einen Schlüssel
assert.match(startupReport({}).join('\n'),/KI-Auswertung: nicht eingerichtet/);
assert.match(startupReport({PHOTO_AI_PROVIDER:'aus',OPENAI_API_KEY:'sk-geheim'}).join('\n'),/KI-Auswertung: abgeschaltet/);
const ready=startupReport({OPENAI_API_KEY:'sk-geheim',WHISPER_URL:'http://whisper:8000/v1'}).join('\n');
assert.match(ready,/KI-Auswertung: OpenAI/);assert.match(ready,/Whisper: http:\/\/whisper:8000,/);assert.ok(!ready.includes('sk-geheim'));
try{rmSync(process.env.APP_DATA_DIR,{recursive:true,force:true});}catch{}
console.log('setup: ok');
