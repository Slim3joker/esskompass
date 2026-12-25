import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {mkdtempSync,mkdirSync,rmSync,readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
const root=resolve('.local-test-data');mkdirSync(root,{recursive:true});
const dir=mkdtempSync(join(root,'readings-'));
process.env.APP_DATA_DIR=dir;process.env.APP_MIGRATIONS_DIR=resolve('drizzle');
const {saveUpload,loadUpload,savePhotoForMeal}=await import('../lib/uploads.ts');
const {addReading,readingsForDay}=await import('../lib/readings.ts');
const {enterMeal}=await import('../lib/entry.ts');
const {nativeDb}=await import('../lib/database.ts');
const jpg=new Uint8Array(readFileSync('public/bowl.jpg'));
try{
 // Uploads: nur Bilder, nur für den eigenen Nutzer, nach 24 h weg
 await assert.rejects(()=>saveUpload('owner',new TextEncoder().encode('kein bild'),'image/jpeg'),/Foto/);
 await assert.rejects(()=>saveUpload('owner',jpg,'application/pdf'),/Foto/);
 const id=await saveUpload('owner',jpg,'image/jpeg',new Date('2026-11-05T10:00:00Z'));
 assert.equal((await loadUpload('owner',id)).bytes.length,jpg.length);
 await assert.rejects(()=>loadUpload('anna',id),/Foto nicht gefunden/);
 await saveUpload('owner',jpg,'image/jpeg',new Date('2026-11-06T10:01:00Z'));
 await assert.rejects(()=>loadUpload('owner',id),/Foto nicht gefunden/);
 // Foto-Eintrag mit fremder Upload-Kennung scheitert
 const fresh=await saveUpload('owner',jpg,'image/jpeg');
 const analyze=async()=>({name:'Bowl',notes:'',question:null,items:[{name:'Reis',grams:200,kcalPer100g:130,proteinPer100g:3,fatPer100g:0,carbsPer100g:28}]});
 await assert.rejects(()=>enterMeal({user:'anna',uploadId:fresh},{analyze,loadUpload}),/Foto nicht gefunden/);
 const r=await enterMeal({user:'owner',uploadId:fresh,text:'Bowl'},{analyze,loadUpload,savePhoto:savePhotoForMeal});
 assert.equal(r.status,'saved');assert.equal(r.meal.photo,1);
 assert.equal(r.meal.ingredients[0].food.source.id,'photo-estimate');
 // Tageswerte
 assert.throws(()=>addReading('owner',{date:'2026-01-05',time:'08:00',kind:'laune',value:5}),/Art/);
 assert.throws(()=>addReading('owner',{date:'2026-13-05',time:'08:00',kind:'energie',value:5}),/Datum/);
 addReading('owner',{date:'2026-01-05',time:'08:00',kind:'energie',value:5,note:'Testnotiz',clientKey:'tg-9'});
 addReading('owner',{date:'2026-01-05',time:'08:00',kind:'energie',value:5,note:'Testnotiz',clientKey:'tg-9'});
 addReading('owner',{date:'2026-01-05',time:'07:00',kind:'schlaf_garmin',value:70,durationH:7});
 const day=readingsForDay('owner','2026-01-05');
 assert.equal(day.length,2);assert.equal(day[0].kind,'schlaf_garmin');assert.equal(day[1].note,'Testnotiz');
 assert.equal(readingsForDay('anna','2026-01-05').length,0);

 // C2: eine Kennung, zwei Arten -> beide gespeichert; echte Wiederholung wird als doppelt gemeldet
 const e7=addReading('owner',{date:'2026-01-06',time:'08:00',kind:'energie',value:7,clientKey:'tg-5'});
 const s6=addReading('owner',{date:'2026-01-06',time:'08:00',kind:'schlaf_selbst',value:6,durationH:7.5,clientKey:'tg-5'});
 assert.equal(readingsForDay('owner','2026-01-06').length,2);assert.equal(e7.duplicate,false);assert.equal(s6.kind,'schlaf_selbst');
 assert.equal(addReading('owner',{date:'2026-01-06',time:'08:00',kind:'energie',value:7,clientKey:'tg-5'}).duplicate,true);
 // E4: Gewicht und Wasser stehen auch im Tagesstand (Verlauf und Tagesansicht)
 const daily=(u,d)=>nativeDb().prepare('SELECT water,weight FROM daily WHERE user=? AND date=?').get(u,d);
 const add=(time,kind,value,extra={})=>addReading('owner',{date:'2026-11-08',time,kind,value,...extra});
 add('07:00','gewicht',70.2,{clientKey:'w1'});assert.equal(daily('owner','2026-11-08').weight,70.2);
 add('19:00','gewicht',71);assert.equal(daily('owner','2026-11-08').weight,70.2,'erste Messung zählt');
 add('06:30','gewicht',70);assert.equal(daily('owner','2026-11-08').weight,70,'frühere Messung ersetzt');
 add('05:00','gewicht',7);assert.equal(daily('owner','2026-11-08').weight,70,'unplausibel bleibt außen vor');
 nativeDb().prepare("UPDATE daily SET weight=69 WHERE user='owner' AND date='2026-11-08'").run();
 add('05:30','gewicht',72);assert.equal(daily('owner','2026-11-08').weight,69,'Handeingabe bleibt');
 add('08:00','wasser',300,{clientKey:'a'});add('08:00','wasser',300,{clientKey:'a'});assert.equal(daily('owner','2026-11-08').water,300,'Wiederholung zählt nicht doppelt');
 add('09:00','wasser',500);assert.equal(add('09:00','wasser',500).duplicate,true);assert.equal(daily('owner','2026-11-08').water,800);
 add('10:00','wasser',null);assert.equal(daily('owner','2026-11-08').water,800);assert.equal(daily('owner','2026-11-08').weight,69);
 assert.equal(daily('anna','2026-11-08'),undefined);

 // Ein Assistent schickt dieselbe Nachricht ohne Uhrzeit später noch einmal: Wasser zählt nur einmal.
 const {createToken}=await import('../lib/tokens.ts');
 const mcp=await import('../app/api/mcp/route.ts');
 nativeDb().prepare("INSERT OR IGNORE INTO auth_accounts(id,salt,hash) VALUES('owner','test','test')").run();
 const token=createToken('owner','Test').token;
 const tool=async args=>{const r=await mcp.POST(new Request('http://localhost/api/mcp',{method:'POST',headers:{'content-type':'application/json',accept:'application/json, text/event-stream',authorization:'Bearer '+token},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'tageswerte_eintragen',arguments:args}})}));assert.equal(r.status,200);return (await r.json()).result.content[0].text.split('\n')[0];};
 mock.timers.enable({apis:['Date'],now:new Date('2026-11-12T11:00:30Z')});
 try{
  const drink={art:'wasser',wert:500,kennung:'tg-4711'};
  assert.match(await tool(drink),/^Eingetragen: wasser 500 am 2026-11-12 12:00\. Tagesstand 500 ml/);
  assert.match(await tool(drink),/^Schon eingetragen/);
  mock.timers.setTime(Date.parse('2026-11-12T11:01:30Z'));
  assert.match(await tool(drink),/^Schon eingetragen: wasser 500 am 2026-11-12 12:00\. Tagesstand 500 ml/);
  // Andere Menge oder andere Nachricht zählt dazu; eine mitgeschickte Uhrzeit unterscheidet Einträge wie bisher.
  assert.match(await tool({...drink,wert:250}),/Tagesstand 750 ml/);
  assert.match(await tool({...drink,kennung:'tg-4712'}),/Tagesstand 1250 ml/);
  assert.match(await tool({...drink,uhrzeit:'15:00'}),/Tagesstand 1750 ml/);
  assert.match(await tool({...drink,uhrzeit:'15:00'}),/^Schon eingetragen/);
  // Wiederholung kurz nach Mitternacht (ohne Datum): kein neuer Eintrag am nächsten Tag.
  mock.timers.setTime(Date.parse('2026-11-12T22:59:30Z'));
  const late={art:'wasser',wert:300,kennung:'tg-4713'};
  assert.match(await tool(late),/am 2026-11-12 23:59\. Tagesstand 2050 ml/);
  mock.timers.setTime(Date.parse('2026-11-12T23:00:30Z'));
  assert.match(await tool(late),/^Schon eingetragen: wasser 300 am 2026-11-12 23:59/);
  assert.equal(daily('owner','2026-11-13'),undefined);
  // Dieselbe Kennung an einem späteren Tag ist wieder ein neuer Eintrag.
  mock.timers.setTime(Date.parse('2026-11-14T11:00:00Z'));
  assert.match(await tool(late),/^Eingetragen: wasser 300 am 2026-11-14 12:00\. Tagesstand 300 ml/);
  assert.match(await tool(late),/^Schon eingetragen/);
 }finally{mock.timers.reset();}

 // I1: höchstens 20 offene Uploads je Nutzer
 for(let i=0;i<25;i++){try{await saveUpload('viel',jpg,'image/jpeg');}catch(e){assert.match(e.message,/zu viele/i);}}
 assert.equal(nativeDb().prepare("SELECT COUNT(*) n FROM uploads WHERE user='viel'").get().n,20);
 console.log('readings: ok');
}finally{nativeDb().close();rmSync(dir,{recursive:true,force:true});}
