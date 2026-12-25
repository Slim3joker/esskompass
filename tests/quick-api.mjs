// HTTP-Test für den Schnell-Eintrag gegen einen laufenden Testserver OHNE KI-Schlüssel.
// Aufruf: ESS_BASE=http://127.0.0.1:3998 ESS_PASSWORD=<testpasswort> node tests/quick-api.mjs
import assert from 'node:assert/strict';
const base=process.env.ESS_BASE,pw=process.env.ESS_PASSWORD;if(!base||!pw)throw new Error('ESS_BASE und ESS_PASSWORD setzen');
const login=await fetch(base+'/api/auth',{method:'POST',headers:{'content-type':'application/json',origin:base},body:JSON.stringify({action:'login',password:pw})});
assert.equal(login.status,200);const cookie=login.headers.get('set-cookie').split(';')[0];
const post=(body,h={})=>fetch(base+'/api/meal/quick',{method:'POST',headers:{'content-type':'application/json',origin:base,...h},body:JSON.stringify(body)});
assert.equal((await post({text:'Apfel',date:'2026-11-07'})).status,401);
assert.equal((await post({text:'Apfel',date:'2026-11-07'},{cookie,origin:'https://evil.example'})).status,403);
const empty=await post({text:'',date:'2026-11-07'},{cookie});assert.equal(empty.status,400);assert.match((await empty.json()).error,/beschreibe/);
assert.equal((await post({text:'Apfel',date:'gestern'},{cookie})).status,400);
assert.equal((await post({draftId:'6a4ba583-6c12-4d28-b748-6dd26093e7e3'},{cookie})).status,422);
const state=await (await fetch(base+'/api/state?date=2026-11-07',{headers:{cookie}})).json();
assert.ok(Array.isArray(state.readings));assert.ok(Array.isArray(state.lateMeals));
assert.ok(Array.isArray(state.drafts));assert.ok(Array.isArray(state.recent));
// Entwurf verwerfen
const drop=(query,h)=>fetch(base+'/api/meal/quick'+query,{method:'DELETE',headers:{origin:base,...h}});
assert.equal((await drop('?draftId=6a4ba583-6c12-4d28-b748-6dd26093e7e3',{})).status,401);
assert.equal((await drop('?draftId=6a4ba583-6c12-4d28-b748-6dd26093e7e3',{cookie,origin:'https://evil.example'})).status,403);
assert.equal((await drop('',{cookie})).status,400);
assert.equal((await drop('?draftId=6a4ba583-6c12-4d28-b748-6dd26093e7e3',{cookie})).status,404);
// Nochmal eintragen
const send=(path,body,h={})=>fetch(base+path,{method:'POST',headers:{'content-type':'application/json',origin:base,cookie,...h},body:JSON.stringify(body)});
const source={id:crypto.randomUUID(),date:'2026-11-06',time:'12:00',name:'API-Probe '+Date.now(),kcal:500,portion:'',kind:'Mittagessen',ingredients:[]};
const form=new FormData();form.set('type','meal');form.set('data',JSON.stringify(source));
assert.equal((await fetch(base+'/api/state',{method:'POST',headers:{origin:base,cookie},body:form})).status,200);
assert.equal((await send('/api/meal/repeat',{id:source.id,date:'2026-11-07'},{cookie:''})).status,401);
assert.equal((await send('/api/meal/repeat',{id:source.id,date:'2026-11-07'},{origin:'https://evil.example'})).status,403);
assert.equal((await send('/api/meal/repeat',{id:'x',date:'2026-11-07'})).status,400);
assert.equal((await send('/api/meal/repeat',{id:source.id,date:'2026-13-45'})).status,422);
assert.equal((await send('/api/meal/repeat',{id:crypto.randomUUID(),date:'2026-11-07'})).status,422);
const key=crypto.randomUUID(),copy=await (await send('/api/meal/repeat',{id:source.id,date:'2026-11-07',time:'08:30',key})).json();
assert.equal(copy.status,'saved');assert.equal(copy.meal.kind,'Frühstück');assert.equal(copy.meal.kcal,500);
assert.equal((await (await send('/api/meal/repeat',{id:source.id,date:'2026-11-07',time:'08:31',key})).json()).status,'duplicate');
const after=await (await fetch(base+'/api/state?date=2026-11-07',{headers:{cookie}})).json();
assert.equal(after.recent.filter(x=>x.name===source.name).length,1);
for(const id of [source.id,copy.meal.id])assert.equal((await fetch(base+'/api/state?id='+id,{method:'DELETE',headers:{origin:base,cookie}})).status,200);
// Wasser wird auf dem Server addiert
const water=async()=>((await (await fetch(base+'/api/state?date=2026-11-07',{headers:{cookie}})).json()).daily.find(d=>d.date==='2026-11-07')?.water??0);
const start=await water();
for(const [body,status] of [[{addWater:250},200],[{addWater:250},200],[{addWater:-250},200],[{addWater:250,water:5},400],[{},400]])assert.equal((await send('/api/daily',{date:'2026-11-07',...body})).status,status,JSON.stringify(body));
assert.equal(await water(),start+250);
assert.equal((await send('/api/daily',{date:'2026-11-07',addWater:-10000})).status,200);assert.equal(await water(),0);
console.log('quick-api: ok');
