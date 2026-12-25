import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,mkdtemp,readFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';

const root=resolve('.local-test-data');await mkdir(root,{recursive:true});
const data=await mkdtemp(join(root,'photo-api-'));
const noProvider=process.argv.includes('--without-provider');
const opencode=process.argv.includes('--opencode');
const port=noProvider?3188:3187,base=`http://localhost:${port}`,serve=process.argv.includes('--serve');
const server=spawn(process.execPath,[...noProvider?[]:['--import',pathToFileURL(resolve('tests/photo-provider-mock.mjs')).href],resolve('node_modules/next/dist/bin/next'),'start','--hostname','127.0.0.1','--port',String(port)],{env:{...process.env,NEXT_TELEMETRY_DISABLED:'1',APP_DATA_DIR:data,APP_ORIGINS:base,PHOTO_AI_PROVIDER:opencode?'opencode':'openai',OPENAI_API_KEY:noProvider||opencode?'':'photo-test-key',OPENCODE_API_KEY:!noProvider&&opencode?'photo-test-key':'',ESSKOMPASS_PHOTO_TEST:'1'},stdio:['ignore','pipe','pipe']});
let log='';server.stdout.on('data',x=>log+=x);server.stderr.on('data',x=>log+=x);
let cookie='';const request=(path,options={})=>fetch(base+path,{...options,headers:{origin:base,cookie,...options.headers}});
const form=(hint='',file)=>{const value=new FormData();if(file)value.set('photo',file);value.set('hint',hint);return value;};
const photo=new File([await readFile('public/bowl.jpg')],'bowl.jpg',{type:'image/jpeg'});
try{
 let ready=false;for(let i=0;i<100;i++){try{if((await fetch(base+'/api/health')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,300));}assert.ok(ready,log);
 assert.equal((await request('/api/photo/analyze')).status,401);
 assert.equal((await request('/api/meal/analyze')).status,401);
 assert.equal((await request('/api/meal/analyze',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({description:'Ein Ei'})})).status,401);
 assert.equal((await request('/api/photo/analyze',{method:'POST',body:form('',photo)})).status,401);
 await request('/api/auth');const code=(await readFile(join(data,'setup-code'),'utf8')).trim();
 const login=await request('/api/auth',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'setup',code,password:'Photo-test-password-2026'})});assert.equal(login.status,200);cookie=login.headers.get('set-cookie').split(';')[0];
 const capability=await request('/api/photo/analyze');assert.equal(capability.headers.get('cache-control'),'no-store');assert.deepEqual(await capability.json(),{available:!noProvider,provider:noProvider?'':opencode?'OpenCode Zen':'OpenAI'});
 const mealCapability=await request('/api/meal/analyze');assert.deepEqual(await mealCapability.json(),{available:!noProvider,provider:noProvider?'':opencode?'OpenCode Zen':'OpenAI'});
 // Einrichtungskarte: Stand und Probelauf
 assert.equal((await fetch(base+'/api/setup')).status,401);
 const setup=await (await request('/api/setup')).json();assert.equal(setup.owner,true);assert.equal(setup.ai.state,noProvider?'missing':'ready');assert.equal(setup.whisper.state,'missing');assert.ok(!JSON.stringify(setup).includes('photo-test-key'));
 const check=(kind,headers={})=>request('/api/setup',{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify({check:kind})});
 assert.equal((await check('ai',{origin:'https://untrusted.example'})).status,403);assert.equal((await check('quatsch')).status,400);
 const probe=await (await check('ai')).json();assert.equal(probe.ok,!noProvider);assert.match(probe.message,noProvider?/noch nicht eingerichtet/:/320 kcal/);
 assert.equal((await (await check('whisper')).json()).ok,false);
 const describe=(description,headers={})=>request('/api/meal/analyze',{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify({description})});
 if(noProvider){
  const response=await request('/api/photo/analyze',{method:'POST',body:form('',photo)});assert.equal(response.status,503);assert.ok((await response.json()).error.includes('noch nicht eingerichtet'));
  assert.equal((await describe('Ein Ei')).status,503);
  console.log('PASS: unconfigured provider is reported clearly, authenticated capability check and no accidental API call.');
 }else{
 assert.equal((await request('/api/photo/analyze',{method:'POST',headers:{origin:'https://untrusted.example'},body:form('',photo)})).status,403);
 assert.equal((await request('/api/photo/analyze',{method:'POST',body:form()})).status,400);
 assert.equal((await request('/api/photo/analyze',{method:'POST',body:form('',new File(['invalid'],'fake.jpg',{type:'image/jpeg'}))})).status,400);
 const foreign=form();foreign.set('mealId',randomUUID());assert.equal((await request('/api/photo/analyze',{method:'POST',body:foreign})).status,404);
 const noFood=await request('/api/photo/analyze',{method:'POST',body:form('no-food-fixture',photo)});assert.equal(noFood.status,200);assert.deepEqual((await noFood.json()).analysis.items,[]);
 const analyzed=await request('/api/photo/analyze',{method:'POST',body:form('',photo)});assert.equal(analyzed.status,200);const estimate=(await analyzed.json()).analysis;assert.equal(estimate.items[0].grams,200);
 const slow=request('/api/photo/analyze',{method:'POST',body:form('slow-fixture',photo)});await new Promise(r=>setTimeout(r,100));assert.equal((await request('/api/photo/analyze',{method:'POST',body:form('',photo)})).status,429);assert.equal((await slow).status,200);
 const id=randomUUID(),food={id:'photo-estimate:0',name:'Reis, gekocht',category:'Foto-Schätzung',basis:'100g',source:{name:'KI-Fotoschätzung · bitte prüfen',url:'',id:'photo-estimate'},nutrients:{kcal:130,protein:2.7,fat:.3,carbs:28}};
 const meal={id,date:'2026-09-19',name:estimate.name,kind:'Mittagessen',portion:'',kcal:390,nutrients:{kcal:390,protein:8.1,fat:.9,carbs:84},ingredients:[{food,grams:300}]};
 const save=form('',photo);save.set('type','meal');save.set('data',JSON.stringify(meal));assert.equal((await request('/api/state',{method:'POST',body:save})).status,200);
 const saved=(await (await request('/api/state?date=2026-09-19')).json()).meals.find(m=>m.id===id);assert.equal(saved.kcal,390);assert.equal(saved.ingredients[0].food.source.id,'photo-estimate');assert.equal(saved.ingredients[0].food.nutrients.salt,null);assert.equal(saved.photo,1);
 const existing=form();existing.set('mealId',id);assert.equal((await request('/api/photo/analyze',{method:'POST',body:existing})).status,200);
 for(let i=0;i<2;i++)assert.equal((await request('/api/photo/analyze',{method:'POST',body:form('',photo)})).status,200);
 assert.equal((await request('/api/photo/analyze',{method:'POST',body:form('',photo)})).status,429);
 // Dictated/typed descriptions are draft-only until explicitly saved.
 assert.equal((await describe('Ein Ei',{origin:'https://untrusted.example'})).status,403);
 assert.equal((await describe('')).status,400);assert.equal((await describe('x'.repeat(2001))).status,400);
 assert.equal((await describe('x'.repeat(15000))).status,413);
 assert.equal((await request('/api/meal/analyze',{method:'POST',headers:{'content-type':'application/json'},body:'invalid json'})).status,400);
 const described=await describe('200 g Reis, gekocht, und 150 g Gemüse');assert.equal(described.status,200);assert.equal(described.headers.get('cache-control'),'no-store');const proposal=(await described.json()).analysis;assert.equal(proposal.items[0].grams,200);
 assert.equal((await (await request('/api/state?date=2026-09-19')).json()).meals.length,1);
 const noMeal=await describe('no-food-fixture');assert.equal(noMeal.status,200);assert.deepEqual((await noMeal.json()).analysis.items,[]);
 const slowMeal=describe('slow-fixture');await new Promise(r=>setTimeout(r,100));assert.equal((await describe('Ein Ei')).status,429);assert.equal((await slowMeal).status,200);
 const describedMeal={...meal,id:randomUUID(),name:proposal.name,ingredients:[{food:{...food,id:'description-estimate:0',source:{name:'KI aus Beschreibung',url:'',id:'description-estimate'}},grams:300}]};
 const saveDescription=new FormData();saveDescription.set('type','meal');saveDescription.set('data',JSON.stringify(describedMeal));assert.equal((await request('/api/state',{method:'POST',body:saveDescription})).status,200);
 const persistedDescription=(await (await request('/api/state?date=2026-09-19')).json()).meals.find(m=>m.id===describedMeal.id);assert.equal(persistedDescription.ingredients[0].food.source.id,'description-estimate');assert.equal(persistedDescription.kcal,390);assert.equal(persistedDescription.photo,0);
 for(let i=0;i<3;i++)assert.equal((await describe('Ein Ei')).status,200);assert.equal((await describe('Ein Ei')).status,429);
 const responseHeaders=await request('/login');assert.ok(responseHeaders.headers.get('permissions-policy').includes('microphone=(self)'));
 console.log('PASS: description auth/CSRF, bounded input, no food, concurrent requests, draft-only analysis, explicit save with source and microphone policy.');
 console.log('PASS: real HTTP authentication, CSRF, uploads, no food, concurrent requests, saved photos, estimated meal persistence, missing nutrients and rate limit. Mock provider; no live AI call.');
 }
 if(serve){console.log(`UI fixture available at ${base}. Login: Photo-test-password-2026. Temporary test data: ${data}`);await new Promise(()=>{});}
}catch(e){console.error(log);throw e;}finally{server.kill();}
