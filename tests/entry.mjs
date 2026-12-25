import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,readFileSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
const root=resolve('.local-test-data');mkdirSync(root,{recursive:true});
const dir=mkdtempSync(join(root,'entry-'));
process.env.APP_DATA_DIR=dir;process.env.APP_MIGRATIONS_DIR=resolve('drizzle');
const {enterMeal,confirmDraft,changeMeal,deleteMeal,dayOverview,berlinNow,timeFromText,daysAgoFromText,repeatMeal}=await import('../lib/entry.ts');
const {openDrafts,discardDraft}=await import('../lib/drafts.ts');
const {saveUpload,loadUpload,savePhotoForMeal}=await import('../lib/uploads.ts');
const {nativeDb}=await import('../lib/database.ts');
const db=()=>nativeDb();
const count=u=>db().prepare('SELECT COUNT(*) n FROM meals WHERE user=?').get(u).n;
const setAsk=(u,askMode)=>db().prepare('INSERT INTO profiles(user,data) VALUES(?,?) ON CONFLICT(user) DO UPDATE SET data=excluded.data').run(u,JSON.stringify({name:'T',age:35,weight:85,height:180,sex:'male',activity:'1.4',goal:'maintain',appetite:'medium',tendency:'average',diet:'all',special:'no',notes:'',askMode}));
const result=(question=null)=>({name:'Schnitzel mit Pommes',notes:'Übliche Portion angenommen.',question,items:[{name:'Schnitzel, paniert',grams:150,kcalPer100g:246,proteinPer100g:21,fatPer100g:13,carbsPer100g:11},{name:'Pommes frites',grams:150,kcalPer100g:290,proteinPer100g:3,fatPer100g:15,carbsPer100g:36}]});
let calls=0;const ai=(q=null)=>({analyze:async()=>{calls++;return result(q);}});
const at=iso=>({now:()=>new Date(iso)});
try{
 // Zeitzone: 23:30 UTC am 04.11. ist in Berlin schon der 05.11.
 assert.deepEqual(berlinNow(new Date('2026-11-04T23:30:00Z')),{date:'2026-11-05',time:'00:30'});
 // Übergebenes Datum gewinnt, Art aus der Uhrzeit
 let r=await enterMeal({user:'owner',text:'gestern 20 Uhr Schnitzel mit Pommes',date:'2026-11-04',time:'20:00',clientKey:'tg-1'},{...ai(),...at('2026-11-04T23:30:00Z')});
 assert.equal(r.status,'saved');assert.equal(r.meal.date,'2026-11-04');assert.equal(r.meal.time,'20:00');assert.equal(r.meal.kind,'Abendessen');
 // 'Pommes frites' steht genau so im BLS (X654042, 239 kcal): BLS ersetzt die Schätzung, das Schnitzel bleibt Schätzung.
 assert.equal(r.meal.kcal,728);assert.equal(r.meal.origin,'agent');assert.equal(r.dayKcal,728);
 assert.equal(r.meal.ingredients[0].food.source.id,'description-estimate');assert.equal(r.meal.ingredients[1].food.id,'X654042');
 // Gleiche Kennung: ein Eintrag, keine zweite KI-Abfrage
 const before=calls;
 r=await enterMeal({user:'owner',text:'gestern 20 Uhr Schnitzel mit Pommes',date:'2026-11-04',time:'20:00',clientKey:'tg-1'},{...ai(),...at('2026-11-04T23:31:00Z')});
 assert.equal(r.status,'duplicate');assert.equal(calls,before);assert.equal(count('owner'),1);
 // Ohne Datum: jetzt in Berlin
 r=await enterMeal({user:'owner',text:'Apfel'},{...ai(),...at('2026-11-04T23:30:00Z')});
 assert.equal(r.meal.date,'2026-11-05');assert.equal(r.meal.time,'00:30');assert.equal(r.meal.kind,'Snack');
 // Gleicher Text ohne Kennung: nach 5 Minuten doppelt, nach 11 Minuten neu
 r=await enterMeal({user:'owner',text:'Apfel'},{...ai(),...at('2026-11-04T23:35:00Z')});assert.equal(r.status,'duplicate');
 r=await enterMeal({user:'owner',text:'Apfel'},{...ai(),...at('2026-11-04T23:41:00Z')});assert.equal(r.status,'saved');
 assert.equal(count('owner'),3);
 // Nachfrage-Schalter
 setAsk('anna','never');
 r=await enterMeal({user:'anna',text:'Nudeln'},{...ai('Wie groß war der Teller?'),...at('2026-11-05T10:00:00Z')});assert.equal(r.status,'saved');assert.equal(r.meal.kind,'Mittagessen');
 setAsk('anna','unclear');
 r=await enterMeal({user:'anna',text:'Nudeln 2'},{...ai(null),...at('2026-11-05T10:00:00Z')});assert.equal(r.status,'saved');
 r=await enterMeal({user:'anna',text:'Nudeln 3'},{...ai('Wie groß war der Teller?'),...at('2026-11-05T10:00:00Z')});
 assert.equal(r.status,'question');assert.equal(r.question,'Wie groß war der Teller?');assert.ok(r.draftId);
 const n=count('anna');
 const c=await confirmDraft('anna',r.draftId,'großer Teller, 400 g',{...ai(null),...at('2026-11-05T10:01:00Z')});
 assert.equal(c.status,'saved');assert.equal(count('anna'),n+1);
 assert.equal((await confirmDraft('anna',r.draftId,undefined,ai())).status,'duplicate');
 setAsk('anna','always');
 r=await enterMeal({user:'anna',text:'Müsli'},{...ai(null),...at('2026-11-05T06:00:00Z')});assert.equal(r.status,'draft');assert.equal(r.meal.kind,'Frühstück');
 await assert.rejects(()=>confirmDraft('owner',r.draftId,undefined,ai()),/Entwurf/);
 // KI-Fehler: nichts gespeichert
 const m=count('owner');
 await assert.rejects(()=>enterMeal({user:'owner',text:'Kaputt'},{analyze:async()=>{throw new Error('KI weg');},...at('2026-11-05T12:00:00Z')}),/KI weg/);
 assert.equal(count('owner'),m);
 // Ändern und Löschen nur für den eigenen Nutzer
 const own=db().prepare("SELECT id FROM meals WHERE user='owner' LIMIT 1").get().id;
 await assert.rejects(()=>changeMeal('anna',own,{factor:.5}),/nicht gefunden/);
 assert.equal(await deleteMeal('anna',own),false);
 const half=await changeMeal('owner',own,{factor:.5});assert.equal(half.kcal,364);
 const day=await dayOverview('owner','2026-11-04');assert.equal(day.meals.length,1);assert.equal(day.totalKcal,364);
 assert.equal(await deleteMeal('owner',own),true);assert.equal((await dayOverview('owner','2026-11-04')).meals.length,0);

 // C1: zwei gleichzeitige Aufrufe mit derselben Kennung, langsame KI -> ein Eintrag
 const slow={analyze:async()=>{await new Promise(r=>setTimeout(r,80));return result();}};
 const m0=count('owner');
 const both=await Promise.allSettled([enterMeal({user:'owner',text:'Kebab',clientKey:'tg-race'},slow),new Promise(r=>setTimeout(r,20)).then(()=>enterMeal({user:'owner',text:'Kebab',clientKey:'tg-race'},slow))]);
 assert.equal(count('owner'),m0+1);
 assert.ok(both.some(x=>x.status==='fulfilled'&&x.value.status==='saved'));
 // C2: eine Telegram-Kennung, zwei verschiedene Mahlzeiten -> beide gespeichert
 let a1=await enterMeal({user:'owner',text:'Müsli',time:'07:00',clientKey:'tg-77'},ai());
 let a2=await enterMeal({user:'owner',text:'Döner',time:'13:00',clientKey:'tg-77'},ai());
 assert.equal(a1.status,'saved');assert.equal(a2.status,'saved');assert.notEqual(a1.meal.id,a2.meal.id);
 // KI-Fehler gibt die Kennung wieder frei
 await assert.rejects(()=>enterMeal({user:'owner',text:'Suppe',clientKey:'tg-err'},{analyze:async()=>{throw new Error('KI weg');}}),/KI weg/);
 assert.equal((await enterMeal({user:'owner',text:'Suppe',clientKey:'tg-err'},ai())).status,'saved');
 // Rückfrage-Weg: Wiederholung gibt denselben Entwurf zurück, keine zweite KI-Abfrage
 setAsk('anna','unclear');
 const q1=await enterMeal({user:'anna',text:'Pasta',clientKey:'tg-q'},ai('Wie viel?'));
 const before2=calls;
 const q2=await enterMeal({user:'anna',text:'Pasta',clientKey:'tg-q'},ai('Wie viel?'));
 assert.equal(q2.status,'question');assert.equal(q2.draftId,q1.draftId);assert.equal(calls,before2);
 // Gleichzeitige Bestätigungen -> ein Eintrag; Wiederholung danach meldet den Eintrag
 const na=count('anna');
 const conf=await Promise.allSettled([confirmDraft('anna',q1.draftId,'200 g',slow),confirmDraft('anna',q1.draftId,'200 g',slow)]);
 assert.equal(count('anna'),na+1);
 const again=await confirmDraft('anna',q1.draftId,'200 g',ai());assert.equal(again.status,'duplicate');
 // I2: Ändern prüft das Schema und ist mit Kennung wiederholungssicher
 const big=(await enterMeal({user:'owner',text:'Riesenportion',time:'12:00'},{analyze:async()=>({name:'Reis',notes:'',question:null,items:[{name:'Reis',grams:1500,kcalPer100g:246,proteinPer100g:3,fatPer100g:1,carbsPer100g:28}]})})).meal;
 await assert.rejects(()=>changeMeal('owner',big.id,{factor:10}),/zu groß|ungültig/i);
 const h1=await changeMeal('owner',big.id,{factor:.5,clientKey:'tg-half'});
 const h2=await changeMeal('owner',big.id,{factor:.5,clientKey:'tg-half'});
 assert.equal(h1.kcal,h2.kcal);assert.equal(h2.kcal,Math.round(1500*.5*246/100));

 // Uhrzeit aus dem Text: genannte Uhrzeit oder Mahlzeitwort schlägt "jetzt"; anderer Tag ohne Hinweis bleibt ohne Uhrzeit
 setAsk('owner','never');
 let h=await enterMeal({user:'owner',text:'zum Frühstück Müsli',date:'2026-11-05'},{...ai(),...at('2026-11-05T19:00:00Z')});
 assert.equal(h.meal.time,'08:00');assert.equal(h.meal.kind,'Frühstück');
 h=await enterMeal({user:'owner',text:'Pizza um 21 Uhr',date:'2026-11-05'},{...ai(),...at('2026-11-05T19:00:00Z')});
 assert.equal(h.meal.time,'21:00');assert.equal(h.meal.kind,'Abendessen');
 h=await enterMeal({user:'owner',text:'gestern Abend Nudeln',date:'2026-11-04'},{...ai(),...at('2026-11-05T07:00:00Z')});
 assert.equal(h.meal.time,'19:00');assert.equal(h.meal.kind,'Abendessen');
 h=await enterMeal({user:'owner',text:'Toast',date:'2026-11-01'},{...ai(),...at('2026-11-05T07:00:00Z')});
 assert.equal(h.meal.time,undefined);
 h=await enterMeal({user:'owner',text:'Kuchen zum Frühstück',date:'2026-11-05',time:'16:00'},{...ai(),...at('2026-11-05T19:00:00Z')});
 assert.equal(h.meal.time,'16:00');

 // E1: Uhrzeiten aus dem Text
 const time=(text,now)=>timeFromText(text,now).time;
 assert.equal(time('um 12 Uhr 30 Suppe'),'12:30');
 assert.equal(time('12.30 Uhr Suppe'),'12:30');
 assert.equal(time('um 12.45 Suppe'),'12:45');
 assert.equal(time('um 12 Uhr 30 g Nüsse'),'12:00');
 assert.equal(time('halb neun Müsli'),'08:30');
 assert.equal(time('abends um halb neun Chips'),'20:30');
 assert.equal(time('halb neun Chips','21:00'),'20:30');
 assert.equal(time('halb neun Müsli zum Frühstück','21:00'),'08:30');
 assert.equal(time('um halb eins Nudeln'),'12:30');
 assert.equal(time('halb 3 Kuchen'),'14:30');
 assert.equal(time('ein halb ein Brötchen'),undefined);
 assert.equal(time('zwei Frühstückseier'),undefined);
 assert.equal(time('Protein-Frühstücksriegel eben gerade'),undefined);
 assert.equal(time('ein Feierabendbier'),undefined);
 assert.equal(time('zum Frühstück Müsli'),'08:00');
 assert.equal(time('heute Morgen Toast'),'08:00');
 assert.equal(time('mittags Salat'),'12:30');
 assert.equal(time('Pizza um 21 Uhr'),'21:00');
 assert.equal(time('um 200 g Reis'),undefined);
 // E1: gestern und vorgestern
 assert.equal(daysAgoFromText('gestern Abend einen Döner gegessen'),1);
 assert.equal(daysAgoFromText('Vorgestern Pizza'),2);
 assert.equal(daysAgoFromText('die Reste von gestern'),0);
 assert.equal(daysAgoFromText('das gleiche wie gestern'),0);
 assert.equal(daysAgoFromText('gestern gekocht, jetzt gegessen'),0);
 assert.equal(daysAgoFromText('heute die Suppe, die ich gestern gekocht habe'),0);
 // Vorgekochtes von gestern ist heute gegessen, gestern Geholtes ohne Hinweis auf jetzt war gestern.
 for(const t of ['Linsen, gestern vorgekocht','Brot, gestern frisch geholt','gestern Abend schon vorbereitet','Ich habe gestern Lasagne gemacht, jetzt ein Stück'])assert.equal(daysAgoFromText(t),0,t);
 for(const t of ['gestern Döner geholt','gestern Abend Pizza bestellt','gestern Nudeln gekocht und gegessen','gestern gekocht und gegessen'])assert.equal(daysAgoFromText(t),1,t);
 // Reste vom Abend davor sagen nichts über die Uhrzeit von heute.
 for(const t of ['kalte Pizza von gestern Abend','die Reste vom Abendessen','Rest vom gestrigen Abendessen'])assert.deepEqual(timeFromText(t,'12:00'),{},t);
 assert.equal(timeFromText('Frühstück: Reste vom Abendessen','12:00').kind,'Frühstück');
 assert.equal(timeFromText('gestern Abend Nudeln').kind,'Abendessen');
 const evening=at('2026-11-05T07:00:00Z');
 let y=await enterMeal({user:'owner',text:'gestern Abend einen Döner gegessen',date:'2026-11-05',origin:'app',clientKey:'e1-a'},{...ai(),...evening});
 assert.equal(y.meal.date,'2026-11-04');assert.equal(y.meal.time,'19:00');assert.equal(y.meal.kind,'Abendessen');
 y=await enterMeal({user:'owner',text:'vorgestern Pizza',date:'2026-11-05',origin:'app',clientKey:'e1-b'},{...ai(),...evening});
 assert.equal(y.meal.date,'2026-11-03');assert.equal(y.meal.time,undefined);
 // anderer Tag gewählt oder Eintrag vom Assistenten: Datum bleibt
 y=await enterMeal({user:'owner',text:'gestern Abend Döner',date:'2026-11-02',origin:'app',clientKey:'e1-c'},{...ai(),...evening});
 assert.equal(y.meal.date,'2026-11-02');
 y=await enterMeal({user:'owner',text:'gestern Abend Döner',date:'2026-11-05',clientKey:'e1-d'},{...ai(),...evening});
 assert.equal(y.meal.date,'2026-11-05');

 // E3 und E5: offene Rückfrage auflisten, mit Zusammenhang beantworten, verwerfen
 setAsk('olga','unclear');
 let prompt='';const capture=(question=null)=>({analyze:async i=>{prompt=i.text;return result(question);}});
 const open=await enterMeal({user:'olga',text:'Salat mit Dressing',clientKey:'e3',origin:'app'},capture('Wie viele Esslöffel Öl?'));
 assert.equal(open.status,'question');
 assert.equal(openDrafts('olga').length,1);
 assert.equal(openDrafts('olga',Date.now()+8*86400000).length,0,'abgelaufen');
 const open2=await enterMeal({user:'olga',text:'Salat mit Dressing 2',origin:'app'},capture('Wie viele Esslöffel Öl?'));
 assert.ok(openDrafts('olga').some(d=>d.id===open2.draftId&&d.question==='Wie viele Esslöffel Öl?'&&d.meal.kcal>0));
 assert.equal(openDrafts('owner').some(d=>d.id===open2.draftId),false);
 await confirmDraft('olga',open2.draftId,'zwei',capture());
 for(const part of ['Salat mit Dressing 2','Rückfrage: Wie viele Esslöffel Öl?','Antwort auf die Rückfrage: zwei','Bisheriger Entwurf','150 g Schnitzel, paniert','246 kcal','150 g Pommes frites'])assert.ok(prompt.includes(part),part);
 assert.equal(discardDraft('owner',open.draftId),false);
 assert.equal(discardDraft('olga',open.draftId),true);
 assert.equal(discardDraft('olga',open.draftId),false);
 // nach dem Verwerfen geht derselbe Eintrag neu
 assert.equal((await enterMeal({user:'olga',text:'Salat mit Dressing',clientKey:'e3',origin:'app'},capture('?'))).status,'question');
 // Foto-Entwurf: Foto überlebt das 24-h-Aufräumen; fehlt es doch, lässt sich ohne Foto speichern
 const jpg=new Uint8Array(readFileSync('public/bowl.jpg'));
 const up=await saveUpload('olga',jpg,'image/jpeg');
 const pd=await enterMeal({user:'olga',uploadId:up,text:'Bowl'},{...capture('Wie groß?'),loadUpload});
 await saveUpload('olga',jpg,'image/jpeg',new Date(Date.now()+25*3600000));
 assert.equal((await loadUpload('olga',up)).bytes.length,jpg.length);
 const up2=await saveUpload('olga',jpg,'image/jpeg');
 const pd2=await enterMeal({user:'olga',uploadId:up2,text:'Bowl 2'},{...capture('Wie groß?'),loadUpload});
 db().prepare('DELETE FROM uploads WHERE id=?').run(up2);
 const withPhoto=await confirmDraft('olga',pd.draftId,undefined,{loadUpload,savePhoto:savePhotoForMeal});assert.equal(withPhoto.meal.photo,1);
 await assert.rejects(()=>confirmDraft('olga',pd2.draftId,'groß',{...capture(),loadUpload,savePhoto:savePhotoForMeal}),/Foto nicht gefunden/);
 const without=await confirmDraft('olga',pd2.draftId,undefined,{loadUpload,savePhoto:savePhotoForMeal});
 assert.equal(without.status,'saved');assert.equal(without.meal.photo,0);assert.match(without.assumptions,/Foto/);

 // E10: Handeintrag ohne Zutaten skaliert alle Nährwerte mit
 const manual={id:'6a4ba583-6c12-4d28-b748-6dd26093e7e4',date:'2026-11-05',time:'12:00',name:'Handeintrag',kcal:800,portion:'',kind:'Mittagessen',ingredients:[],nutrients:{kcal:800,protein:40,fat:30,carbs:90,fiber:null},weighed:true};
 db().prepare('INSERT INTO meals(id,user,date,data,photo) VALUES(?,?,?,?,0)').run(manual.id,'owner',manual.date,JSON.stringify(manual));
 const halved=await changeMeal('owner',manual.id,{factor:.5});
 assert.equal(halved.kcal,400);assert.equal(halved.nutrients.kcal,400);assert.equal(halved.nutrients.protein,20);assert.equal(halved.nutrients.fat,15);assert.equal(halved.nutrients.fiber,null);assert.equal(halved.weighed,true);
 // E11: noch einmal eintragen, ohne KI
 const before3=calls;
 const rep=repeatMeal('owner',manual.id,{date:'2026-11-07',time:'08:15',clientKey:'r1'});
 assert.equal(rep.status,'saved');assert.equal(rep.meal.date,'2026-11-07');assert.equal(rep.meal.time,'08:15');assert.equal(rep.meal.kind,'Frühstück');assert.equal(rep.meal.kcal,400);assert.equal(rep.meal.nutrients.protein,20);assert.equal(rep.meal.photo,0);assert.equal(rep.meal.origin,'app');assert.notEqual(rep.meal.id,manual.id);
 assert.equal(repeatMeal('owner',manual.id,{date:'2026-11-07',time:'08:16',clientKey:'r1'}).status,'duplicate');
 assert.equal(repeatMeal('owner',manual.id,{date:'2026-11-07'}).meal.time,'12:00');
 assert.throws(()=>repeatMeal('anna',manual.id,{date:'2026-11-07'}),/Eintrag nicht gefunden/);
 assert.equal(calls,before3);

 // Entwürfe älter als 7 Tage werden beim nächsten Eintrag aufgeräumt
 db().prepare("INSERT INTO drafts(id,user,data,created) VALUES('alt','owner','{}',?)").run(Date.parse('2026-10-01T00:00:00Z'));
 await enterMeal({user:'owner',text:'Birne'},{...ai(),...at('2026-11-05T10:00:00Z')});
 assert.equal(db().prepare("SELECT COUNT(*) n FROM drafts WHERE id='alt'").get().n,0);
 console.log('entry: ok');
}finally{nativeDb().close();rmSync(dir,{recursive:true,force:true});}
