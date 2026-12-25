// Verbrauchsschätzung: Rechenlogik samt Grenzfällen, Migration auf einer Datenbank von main und die echten Routen.
// Ohne Server, ohne Netz und ohne KI. Aufruf: npx tsx tests/estimate.mjs
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,rmSync,readdirSync,copyFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';

const root=resolve('.local-test-data');mkdirSync(root,{recursive:true});
const dir=mkdtempSync(join(root,'estimate-'));
process.env.APP_DATA_DIR=dir;process.env.APP_ORIGINS='http://localhost:5174';
const {estimate,effectiveTarget,exclusion,lowLimit,trend}=await import('../lib/estimate.ts');
const {calories,shiftDay}=await import('../lib/nutrition.ts');

// ===== Rechenlogik =====
const profile={name:'Test',age:35,weight:85,height:180,sex:'male',activity:'1.4',goal:'maintain',appetite:'medium',tendency:'average',diet:'all',special:'no',notes:'',askMode:'unclear'};
const rest=calories(profile).rest,formula=calories(profile).target; // 1805 und 2527
assert.deepEqual([rest,formula],[1805,2527]);
const today='2026-12-28';
// 28 Tage bis heute; kcal, Gewicht und Markierung je Tag über Funktionen (i=0 ist heute).
function days({kcal=()=>2400,weight=()=>85,mark=()=>1,entries=()=>3,count=28}={}){
 return Array.from({length:count},(_,i)=>({date:shiftDay(today,-i),kcal:kcal(i),entries:entries(i),mark:mark(i),weight:weight(i)}));
}
const run=(options={},extra={})=>estimate({profile,confirmed:null,today,days:days(options),...extra});

assert.deepEqual(trend([{x:0,y:80},{x:1,y:81},{x:2,y:82}]),{slope:1,se:0});
assert.equal(trend([{x:1,y:80}]),null);assert.equal(trend([{x:1,y:80},{x:1,y:81}]),null);

// Verbrauch = mittlere kcal − 7700 × kg je Tag: 0,5 kg je Woche abgenommen bei 2400 kcal ergibt 2950.
let e=run({weight:i=>85+i*.5/7});
assert.equal(e.status,'ready');assert.deepEqual([e.low,e.high,e.meanKcal,e.kgPerWeek],[2850,3050,2400,-.5]);
assert.deepEqual(e.have,{days:28,weights:28,span:27});assert.equal(e.from,shiftDay(today,-27));
// Zugenommen: derselbe Trend nach oben ergibt 1850.
e=run({weight:i=>85-i*.5/7});assert.deepEqual([e.low,e.high],[1750,1950]);

// Mindestmengen, jeweils eins darunter und genau darauf
assert.equal(run({mark:i=>i<19?1:0}).status,'missing');
assert.equal(run({mark:i=>i<20?1:0}).status,'ready');
const only=list=>i=>list.includes(i)?85:null;
assert.equal(run({weight:only([0,3,6,9,12,15,21])}).status,'missing','7 Gewichte');
assert.equal(run({weight:only([0,3,6,9,12,15,18,21])}).status,'ready','8 Gewichte, 21 Tage');
e=run({weight:only([0,3,6,9,12,15,18,20])});
assert.equal(e.status,'missing','20 Tage Spanne reichen nicht');assert.deepEqual(e.have,{days:28,weights:8,span:20});
assert.deepEqual(run({count:0}).have,{days:0,weights:0,span:0});
// Älteres und Künftiges zählt nicht.
e=run({count:60,mark:i=>i>=28?1:0});assert.deepEqual([e.status,e.have.days],['missing',0]);
e=estimate({profile,confirmed:null,today,days:[{date:shiftDay(today,1),kcal:2400,entries:3,mark:1,weight:85}]});
assert.deepEqual([e.have,e.measured],[{days:0,weights:0,span:0},null]);
// Unplausible Gewichte bleiben außen vor.
assert.equal(run({weight:i=>i===0?3:85}).have.weights,27);

// Vollständig heißt markiert und mit Eintrag; offene Tage zählen nicht mit.
assert.equal(run({entries:i=>i<9?0:3}).have.days,19);
assert.equal(run({mark:()=>0}).have.days,0);
// Auffällig niedrig: nachfragen statt mitrechnen; nach „Ja“ zählt der Tag.
assert.equal(lowLimit([],1805),1264);assert.equal(lowLimit([3000,3000,500],1805),1800);assert.equal(lowLimit([2000,2400],1805),1320);
e=run({kcal:i=>i===2?600:2400});
assert.deepEqual(e.ask,[{date:shiftDay(today,-2),kcal:600}]);assert.deepEqual([e.have.days,e.meanKcal],[27,2400]);
e=run({kcal:i=>i===2?600:2400,mark:i=>i===2?2:1});
assert.deepEqual(e.ask,[]);assert.equal(e.have.days,28);assert.ok(e.meanKcal<2400);
assert.equal(run({kcal:i=>i===2?1439:2400}).ask.length,1,'unter 60 % des Medians');
assert.equal(run({kcal:i=>i===2?1440:2400}).ask.length,0);
// Zu viele niedrige Tage: keine Schätzung, aber die Nachfragen bleiben sichtbar.
e=run({kcal:i=>i<9?500:2400});assert.deepEqual([e.status,e.have.days,e.ask.length],['missing',19,9]);

// Ausschlüsse wie beim Formelziel, Untergewicht auch nach gemessenem Gewicht
assert.equal(exclusion(null),'profile');
for(const [change,reason] of [[{special:'yes'},'special'],[{sex:'none'},'sex'],[{goal:'lose',weight:55},'underweight']]){
 const p={...profile,...change},r=estimate({profile:p,confirmed:{kcal:2000,goal:p.goal,date:'2026-01-01'},today,days:days()});
 assert.deepEqual([r.status,r.reason,r.ask],['excluded',reason,[]]);
 assert.equal(effectiveTarget(p,{kcal:2000,goal:p.goal,date:'2026-01-01'}),null);
}
const slim={...profile,goal:'lose',weight:61};
assert.equal(run({weight:()=>59},{profile:slim}).reason,'underweight','BMI 18,2 gemessen');
assert.equal(effectiveTarget(slim,null,59),null);assert.ok(effectiveTarget(slim,null,61));
assert.ok(effectiveTarget({...profile,goal:'gain',weight:55},null),'Untergewicht sperrt nur das Abnehmen');

// Werte, die nicht zusammenpassen, und eine zu große Unsicherheit
assert.equal(run({weight:i=>85+i*.8}).status,'unclear');
e=run({weight:i=>85+(i%2?3:-3)});
assert.deepEqual([e.status,e.blocked,e.suggestion],['ready','wide',null]);assert.ok(e.high-e.low>1000);

// Vorschlag: höchstens 150 kcal je Schritt, ausgehend vom gültigen Ziel
e=run({kcal:()=>3200});assert.deepEqual(e.suggestion,{kcal:formula+150,current:formula,floored:false});
e=run({kcal:()=>2000});assert.deepEqual(e.suggestion,{kcal:formula-150,current:formula,floored:false});
e=run({kcal:()=>2427});assert.deepEqual(e.suggestion,{kcal:2430,current:formula,floored:false});
e=run({kcal:()=>2500});assert.deepEqual([e.suggestion,e.blocked],[null,'fits'],'unter 50 kcal Unterschied');
// Zu- und Abnehmen rechnen mit ±10 %.
e=run({kcal:()=>2400},{profile:{...profile,goal:'lose'}});
assert.deepEqual(e.suggestion,{kcal:2160,current:2274,floored:false});
e=run({kcal:()=>2600},{profile:{...profile,goal:'gain'}});
assert.equal(e.suggestion.kcal,2860);assert.equal(e.suggestion.current,2780);
// Nie unter den Grundumsatz
const dieting={...profile,goal:'lose'},near={kcal:1900,goal:'lose',date:shiftDay(today,-14)};
e=run({kcal:()=>1500},{profile:dieting,confirmed:near});
assert.deepEqual(e.suggestion,{kcal:rest,current:1900,floored:true});
e=run({kcal:()=>1500},{profile:dieting,confirmed:{...near,kcal:rest}});assert.deepEqual([e.suggestion,e.blocked],[null,'fits']);
e=run({kcal:()=>2427},{confirmed:{kcal:1200,goal:'maintain',date:'2026-01-01'}});
assert.ok(e.suggestion.kcal>=rest);assert.equal(e.suggestion.current,rest,'ein zu niedriges Ziel zählt als Grundumsatz');
// Gemessen viel schwerer als im Profil: erst das Profil aktualisieren, sonst bräche eine der beiden Regeln.
e=run({kcal:()=>1500,weight:()=>130},{profile:dieting,confirmed:near});assert.deepEqual([e.suggestion,e.blocked],[null,'weight']);
// Zwei Wochen Ruhe nach jeder Änderung, auch nach „zurück zur Formel“
for(const kcal of [2677,null]){
 e=run({kcal:()=>3200},{confirmed:{kcal,goal:'maintain',date:shiftDay(today,-13)}});
 assert.deepEqual([e.suggestion,e.blocked,e.nextDate],[null,'wait',shiftDay(today,1)]);
 e=run({kcal:()=>3200},{confirmed:{kcal,goal:'maintain',date:shiftDay(today,-14)}});
 assert.equal(e.suggestion.kcal,(kcal??formula)+150);
}
// Ein bestätigtes Ziel gilt nur für dasselbe Vorhaben.
assert.equal(effectiveTarget(profile,{kcal:2677,goal:'maintain',date:today}).target,2677);
assert.equal(effectiveTarget(profile,{kcal:2677,goal:'lose',date:today}).target,formula);
assert.equal(effectiveTarget(profile,{kcal:null,goal:'maintain',date:today}).fromData,false);
// Viele zufällige Fälle: beide Grenzen halten immer.
let seed=7,suggestions=0;const random=()=>(seed=(seed*48271)%2147483647)/2147483647;
for(let n=0;n<3000;n++){
 const p={...profile,weight:50+random()*90,height:155+random()*40,activity:['1.2','1.4','1.6','1.8'][n%4],goal:['maintain','lose','gain'][n%3],sex:n%2?'male':'female'};
 const level=900+random()*3500,change=(random()-.5)*.2,shift=(random()-.5)*20;
 const confirmed=n%5?null:{kcal:Math.round(900+random()*3000),goal:p.goal,date:'2026-01-01'};
 const r=estimate({profile:p,confirmed,today,days:days({kcal:()=>level,weight:i=>p.weight+shift-i*change})});
 if(r.status!=='ready'||!r.suggestion)continue;
 suggestions++;
 assert.ok(Math.abs(r.suggestion.kcal-r.suggestion.current)<=150,JSON.stringify(r));
 assert.ok(r.suggestion.kcal>=calories(p).rest,JSON.stringify(r));
}
assert.ok(suggestions>500,'genug Fälle mit Vorschlag: '+suggestions);

// ===== Migration auf einer Datenbank, wie main sie anlegt (0000 bis 0003), mit vorhandenen Daten =====
const mainDir=join(dir,'migrations-main');mkdirSync(mainDir);
for(const f of readdirSync('drizzle').filter(f=>/^000[0-3]_.*\.sql$/.test(f)))copyFileSync(join('drizzle',f),join(mainDir,f));
process.env.APP_MIGRATIONS_DIR=mainDir;
const {nativeDb}=await import('../lib/database.ts');
const db=()=>nativeDb();
const sha=text=>createHash('sha256').update(text).digest('hex');
try{
 const session=randomBytes(32).toString('base64url'),cookie='esskompass_session='+session;
 db().prepare("INSERT INTO auth_accounts(id,salt,hash) VALUES('owner','00','00')").run();
 db().prepare("INSERT INTO auth_sessions(hash,user,expires) VALUES(?,'owner',?)").run(sha(session),Date.now()+86400000);
 db().prepare("INSERT INTO profiles(user,data) VALUES('owner',?)").run(JSON.stringify(profile));
 db().prepare("INSERT INTO daily(user,date,water,weight) VALUES('owner','2026-01-05',750,84.5)").run();
 assert.ok(!db().prepare('PRAGMA table_info(daily)').all().some(c=>c.name==='complete'));
 db().close();delete globalThis.esskompassDb;
 process.env.APP_MIGRATIONS_DIR=resolve('drizzle');
 assert.deepEqual({...db().prepare("SELECT water,weight,complete FROM daily WHERE user='owner'").get()},{water:750,weight:84.5,complete:0});
 assert.equal(db().prepare('SELECT COUNT(*) n FROM targets').get().n,0);

 // ===== Echte Routen =====
 const state=await import('../app/api/state/route.ts');
 const daily=await import('../app/api/daily/route.ts');
 const route=await import('../app/api/estimate/route.ts');
 const exportRoute=await import('../app/api/export/route.ts');
 const {berlinNow,dayOverview}=await import('../lib/entry.ts');
 const now=berlinNow(new Date()).date;
 const req=(path,{method='GET',json,headers={},who=cookie}={})=>new Request('http://localhost:5174'+path,{method,headers:{origin:'http://localhost:5174',...(who?{cookie:who}:{}),...(json?{'content-type':'application/json'}:{}),...headers},body:json?JSON.stringify(json):undefined});
 const post=async(handler,path,json,status=200,options={})=>{const r=await handler.POST(req(path,{method:'POST',json,...options})),text=await r.text();assert.equal(r.status,status,text);return JSON.parse(text);};
 const snapshot=async(who=cookie)=>(await state.GET(req('/api/state?date='+now,{who}))).json();
 const mark=(date,complete,status)=>post(daily,'/api/daily',{date,complete},status);
 // 28 Tage mit je einer Mahlzeit zu 3200 kcal und gleichbleibendem Gewicht
 for(let i=0;i<28;i++){
  const date=shiftDay(now,-i),id=randomUUID();
  db().prepare("INSERT INTO meals(id,user,date,data,photo) VALUES(?,'owner',?,?,0)").run(id,date,JSON.stringify({id,date,name:'Tagesessen',kcal:3200,portion:'',kind:'Mittagessen',ingredients:[]}));
  await post(daily,'/api/daily',{date,weight:85});
 }
 let s=await snapshot();
 assert.equal(s.estimate.status,'missing');assert.deepEqual(s.estimate.have,{days:0,weights:28,span:27});assert.equal(s.confirmed,null);
 for(let i=0;i<28;i++)await mark(shiftDay(now,-i),'yes');
 assert.equal(db().prepare("SELECT weight FROM daily WHERE user='owner' AND date=?").get(now).weight,85,'Schalter lässt das Gewicht stehen');
 await post(daily,'/api/daily',{date:now,water:500});
 assert.equal(db().prepare("SELECT complete FROM daily WHERE user='owner' AND date=?").get(now).complete,1,'Trinkmenge lässt den Schalter stehen');
 await mark(shiftDay(now,-3),'no');assert.equal((await snapshot()).estimate.have.days,27);
 await mark(shiftDay(now,-3),'low-ok');assert.equal((await snapshot()).estimate.have.days,28);
 await mark(shiftDay(now,2),'yes',400);
 await post(daily,'/api/daily',{date:now,complete:'yes',water:100},400);
 await post(daily,'/api/daily',{date:now,complete:'yes',addWater:250},400);
 await post(daily,'/api/daily',{date:now,complete:'vielleicht'},400);
 await post(daily,'/api/daily',{date:now,complete:'yes'},401,{who:''});

 s=await snapshot();
 assert.deepEqual(s.estimate.suggestion,{kcal:2677,current:2527,floored:false});assert.equal(s.confirmed,null,'ohne Bestätigung ändert sich nichts');
 assert.equal((await dayOverview('owner',now)).targetKcal,2527);
 await post(route,'/api/estimate',{action:'accept',kcal:3200},409);
 await post(route,'/api/estimate',{action:'accept'},400);
 await post(route,'/api/estimate',{action:'accept',kcal:2677},401,{who:''});
 await post(route,'/api/estimate',{action:'accept',kcal:2677},403,{headers:{origin:'https://evil.example'}});
 await post(route,'/api/estimate',{action:'accept',kcal:2677},409,{headers:{'x-ess-account':'jemand-anders'}});
 assert.equal((await snapshot()).confirmed,null);
 await post(route,'/api/estimate',{action:'accept',kcal:2677});
 s=await snapshot();
 assert.deepEqual(s.confirmed,{kcal:2677,goal:'maintain',date:now});assert.deepEqual([s.estimate.blocked,s.estimate.nextDate],['wait',shiftDay(now,14)]);
 assert.equal((await dayOverview('owner',now)).targetKcal,2677,'auch für die Assistenten');
 await post(route,'/api/estimate',{action:'accept',kcal:2827},409);
 let out=await (await exportRoute.GET(req('/api/export'))).json();
 assert.deepEqual(out.target,{kcal:2677,goal:'maintain',date:now});assert.equal(out.daily.find(d=>d.date===now).complete,1);

 // Die zweite Person sieht davon nichts und kann mit ihren Daten nichts übernehmen.
 const session2=randomBytes(32).toString('base64url'),second='esskompass_session='+session2;
 db().prepare("INSERT INTO auth_accounts(id,salt,hash,name) VALUES('zwei','00','00','Zwei')").run();
 db().prepare("INSERT INTO auth_sessions(hash,user,expires) VALUES(?,'zwei',?)").run(sha(session2),Date.now()+86400000);
 s=await snapshot(second);
 assert.deepEqual([s.estimate.status,s.estimate.reason,s.confirmed],['excluded','profile',null]);
 await post(route,'/api/estimate',{action:'accept',kcal:2677},409,{who:second});
 await post(route,'/api/estimate',{action:'reset'},200,{who:second});
 assert.equal((await snapshot()).confirmed.kcal,2677);

 await post(route,'/api/estimate',{action:'reset'});
 s=await snapshot();
 assert.deepEqual(s.confirmed,{kcal:null,goal:'maintain',date:now});assert.equal(s.estimate.blocked,'wait');
 assert.equal((await dayOverview('owner',now)).targetKcal,2527);
 // Konto entfernen nimmt auch das Ziel der zweiten Person mit, nicht das der ersten.
 db().prepare("INSERT INTO targets(user,kcal,goal,date) VALUES('zwei',2000,'maintain',?)").run(now);
 const removed=spawnSync(process.execPath,['server/remove-account.mjs','Zwei','--wirklich'],{env:{...process.env,APP_DATA_DIR:dir},encoding:'utf8'});
 assert.equal(removed.status,0,removed.stderr);assert.deepEqual(db().prepare('SELECT user FROM targets').all().map(r=>r.user),['owner']);
 console.log('estimate: ok ('+suggestions+' Zufallsfälle mit Vorschlag)');
}finally{nativeDb().close();rmSync(dir,{recursive:true,force:true});}
