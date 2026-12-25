import assert from 'node:assert/strict';
const {photoProviderConfig,photoProviderEndpoints}=await import('../lib/photo-provider.ts');
const {analyzePhoto,analyzeDescription}=await import('../lib/photo-analysis-server.ts');
const {photoAnalysisSchema}=await import('../lib/photo-analysis.ts');

// DeepSeek über das Chat-Format

const estimate={name:'Schnitzel mit Pommes',notes:'Übliche Portion angenommen.',question:'Wie groß war die Portion Pommes?',items:[{name:'Schnitzel, paniert',grams:150,kcalPer100g:246,proteinPer100g:21,fatPer100g:13,carbsPer100g:11}]};
const chat=(value,finish='stop')=>Response.json({choices:[{finish_reason:finish,message:{role:'assistant',content:typeof value==='string'?value:JSON.stringify(value)}}]});
const cfg={provider:'deepseek',key:'ds-test',model:'deepseek-flash'};
const bytes=Buffer.from([255,216,255,224]);
let sent,url,headers;
const capture=async(u,o)=>{url=u;headers=o.headers;sent=JSON.parse(o.body);assert.equal(o.redirect,'error');return chat(estimate);};

assert.deepEqual(await analyzeDescription('gestern Schnitzel mit Pommes',cfg,capture),estimate);
assert.equal(url,'https://api.deepseek.com/chat/completions');
assert.equal(headers.Authorization,'Bearer ds-test');
assert.equal(sent.model,'deepseek-flash');
assert.deepEqual(sent.response_format,{type:'json_object'});
assert.equal(sent.messages[0].role,'system');assert.ok(sent.messages[0].content.includes('question'));
assert.equal(sent.messages[1].role,'user');assert.equal(sent.messages[1].content[0].type,'text');
assert.ok(sent.messages[1].content[0].text.includes('Schnitzel mit Pommes'));

await analyzePhoto(bytes,'image/jpeg','gewogen 150 g',cfg,capture);
assert.equal(sent.messages[1].content[1].type,'image_url');
assert.equal(sent.messages[1].content[1].image_url.url,'data:image/jpeg;base64,'+bytes.toString('base64'));
assert.ok(sent.messages[1].content[0].text.includes('gewogen 150 g'));

// Rückfrage-Feld: optional, null erlaubt, zu lang abgelehnt
assert.equal(photoAnalysisSchema.parse({...estimate,question:null}).question,null);
assert.equal(photoAnalysisSchema.safeParse({...estimate,question:'x'.repeat(301)}).success,false);
const {question,...withoutQuestion}=estimate;assert.equal(photoAnalysisSchema.safeParse(withoutQuestion).success,true);

// Fehlerfälle im Chat-Format
for(const r of [()=>chat('kein json'),()=>Response.json({choices:[]}),()=>chat({...estimate,items:[{...estimate.items[0],grams:-5}]})])
 await assert.rejects(()=>analyzeDescription('Schnitzel',cfg,async()=>r()),e=>e.status===502&&/Beschreibung/.test(e.message));
await assert.rejects(()=>analyzeDescription('Schnitzel',cfg,async()=>chat(estimate,'length')),e=>/abgeschnitten/.test(e.message));
await assert.rejects(()=>analyzeDescription('Schnitzel',cfg,async()=>{throw new Error('timeout');}),e=>e.status===504);
await assert.rejects(()=>analyzeDescription('Schnitzel',cfg,async()=>new Response('GEHEIM',{status:401})),e=>e.status===503&&!e.message.includes('GEHEIM'));
// Leeres oder ungültiges JSON: genau eine Wiederholung; HTTP-Fehler und Zeitüberschreitung nicht
for(const bad of [()=>chat(''),()=>chat('kein json'),()=>chat(estimate,'length')]){
 let n=0;assert.deepEqual(await analyzeDescription('Schnitzel',cfg,async()=>++n===1?bad():chat(estimate)),estimate);assert.equal(n,2);
 let m=0;await assert.rejects(()=>analyzeDescription('Schnitzel',cfg,async()=>{m++;return bad();}),e=>e.status===502);assert.equal(m,2);
}
let http=0;await assert.rejects(()=>analyzeDescription('Schnitzel',cfg,async()=>{http++;return new Response('x',{status:500});}),e=>e.status===502);assert.equal(http,1);
// Kleinstwerte und Zahlen als Text verwerfen die Antwort nicht mehr
const loose=photoAnalysisSchema.parse({name:'Salat',notes:'',items:[{name:'Salz',grams:0.5,kcalPer100g:'0',proteinPer100g:'',fatPer100g:'null',carbsPer100g:null},{name:'Gurke',grams:'150 g',kcalPer100g:'12,5',proteinPer100g:'0,7',fatPer100g:0,carbsPer100g:'2'},{name:'Nichts',grams:0,kcalPer100g:0,proteinPer100g:null,fatPer100g:null,carbsPer100g:null}]});
assert.deepEqual(loose.items.map(i=>[i.name,i.grams,i.kcalPer100g,i.proteinPer100g,i.fatPer100g]),[['Salz',1,0,null,null],['Gurke',150,12.5,.7,0]]);
for(const grams of [-1,'viel',null])assert.equal(photoAnalysisSchema.safeParse({...estimate,items:[{...estimate.items[0],grams}]}).success,false,String(grams));

// DeepSeek direkt über die DeepSeek-API
const ds=photoProviderConfig({PHOTO_AI_PROVIDER:'deepseek',DEEPSEEK_API_KEY:'ds-key',OPENCODE_API_KEY:'zen-key'});
assert.equal(ds.provider,'deepseek');assert.equal(ds.model,'deepseek-flash');assert.equal(ds.key,'ds-key');
assert.equal(photoProviderConfig({DEEPSEEK_API_KEY:'ds-key'}).provider,'deepseek');
assert.equal(photoProviderConfig({DEEPSEEK_API_KEY:'ds-key',DEEPSEEK_MODEL:'deepseek-v4-pro'}).model,'deepseek-v4-pro');
assert.equal(photoProviderConfig({PHOTO_AI_PROVIDER:'deepseek',OPENCODE_API_KEY:'zen-key'}).key,'');
assert.equal(photoProviderEndpoints.deepseek,'https://api.deepseek.com/chat/completions');
await analyzeDescription('Apfel',{provider:'deepseek',key:'ds',model:'deepseek-flash'},async(u,o)=>{assert.equal(u,'https://api.deepseek.com/chat/completions');assert.equal(o.headers.Authorization,'Bearer ds');assert.ok(JSON.parse(o.body).messages);return chat(estimate);});
// OpenAI: Denkaufwand nur bei Modellen, die ihn kennen
const answer={status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(estimate)}]}]};
for(const [model,effort] of [['gpt-6-luna','low'],['gpt-5.4-mini','low'],['gpt-4.1-mini',undefined]])
 await analyzeDescription('Apfel',{provider:'openai',key:'k',model},async(u,o)=>{assert.equal(JSON.parse(o.body).reasoning?.effort,effort,model);return Response.json(answer);});
console.log('photo-provider: ok');
