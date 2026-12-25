// Zwei Personen: Anmeldung, Einladung, Trennung und geteilte Rezepte, geprüft über die echten Routen.
// Ohne Server, ohne Netz und ohne KI. Aufruf: npx tsx tests/household.mjs
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,rmSync,readFileSync,readdirSync,copyFileSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash,randomBytes,randomUUID,scryptSync} from 'node:crypto';

const root=resolve('.local-test-data');mkdirSync(root,{recursive:true});
const dir=mkdtempSync(join(root,'household-'));
process.env.APP_DATA_DIR=dir;process.env.APP_ORIGINS='http://localhost:5174';
for(const k of ['OPENAI_API_KEY','OPENCODE_API_KEY','DEEPSEEK_API_KEY','PHOTO_AI_PROVIDER'])delete process.env[k];

// Zuerst die Datenbank so, wie main sie anlegt (Migrationen 0000 bis 0003).
const mainDir=join(dir,'migrations-main');mkdirSync(mainDir);
for(const f of readdirSync('drizzle').filter(f=>/^000[0-3]_.*\.sql$/.test(f)))copyFileSync(join('drizzle',f),join(mainDir,f));
process.env.APP_MIGRATIONS_DIR=mainDir;

const {nativeDb}=await import('../lib/database.ts');
const auth=await import('../app/api/auth/route.ts');
const account=await import('../app/api/account/route.ts');
const state=await import('../app/api/state/route.ts');
const library=await import('../app/api/library/route.ts');
const share=await import('../app/api/meal/share/route.ts');
const daily=await import('../app/api/daily/route.ts');
const exportRoute=await import('../app/api/export/route.ts');
const photo=await import('../app/api/photo/route.ts');
const tokens=await import('../app/api/tokens/route.ts');
const upload=await import('../app/api/upload/route.ts');
const mcp=await import('../app/api/mcp/route.ts');
const {tokenUser}=await import('../lib/tokens.ts');
const {authenticatedUser}=await import('../lib/auth.ts');
const {addReading}=await import('../lib/readings.ts');
const {enterMeal}=await import('../lib/entry.ts');

const db=()=>nativeDb();
const sha=text=>createHash('sha256').update(text).digest('hex');
const base='http://localhost:5174';
function req(path,{method='GET',cookie,json,form,body,headers={}}={}){
 return new Request(base+path,{method,headers:{origin:base,...(cookie?{cookie}:{}),...(json?{'content-type':'application/json'}:{}),...headers},body:json?JSON.stringify(json):form??body});
}
const cookieOf=r=>r.headers.get('set-cookie').split(';')[0];
const userOf=cookie=>authenticatedUser(req('/',{cookie}));
async function expect(promise,status){const r=await promise,text=await r.text();assert.equal(r.status,status,text);return text&&text.startsWith('{')?JSON.parse(text):text;}
const login=(password,name,ip='10.0.0.1')=>auth.POST(req('/api/auth',{method:'POST',json:{action:'login',password,...(name===undefined?{}:{name})},headers:{'cf-connecting-ip':ip}}));
const joinWith=(code,name,password,ip='10.0.0.2')=>auth.POST(req('/api/auth',{method:'POST',json:{action:'join',code,name,password},headers:{'cf-connecting-ip':ip}}));
const clearAttempts=()=>db().exec('DELETE FROM auth_attempts');
const snapshot=async(cookie,date='2026-12-20')=>expect(state.GET(req('/api/state?date='+date,{cookie})),200);
const exported=async cookie=>expect(exportRoute.GET(req('/api/export',{cookie})),200);
const accountPost=(cookie,json)=>account.POST(req('/api/account',{method:'POST',cookie,json}));
const mealForm=(meal,file)=>{const f=new FormData();f.set('type','meal');f.set('data',JSON.stringify(meal));if(file)f.set('photo',file);return f;};
const bytes=readFileSync('public/bowl.jpg');
const picture=()=>new File([bytes],'bowl.jpg',{type:'image/jpeg'});
const food={id:'C133000',name:'Haferflocken',category:'Getreide',basis:'100g',nutrients:{kcal:348,protein:13,fat:7,carbs:55},source:{name:'BLS 4.0',url:'',id:'C133000'}};
const meal=(name,extra={})=>({id:randomUUID(),date:'2026-12-20',time:'12:00',name,kcal:522,portion:'',kind:'Mittagessen',ingredients:[{food,grams:150}],...extra});
const photoFiles=()=>existsSync(join(dir,'photos'))?readdirSync(join(dir,'photos')).sort():[];
const profile=name=>({name,age:35,weight:85,height:180,sex:'male',activity:'1.4',goal:'maintain',appetite:'medium',tendency:'average',diet:'all',special:'no',notes:''});

try{
 // ===== Stand von main mit vorhandenen Daten =====
 const passwordA='erstes-konto-passwort',passwordB='zweites-konto-passwort';
 const salt=randomBytes(16).toString('hex'),oldToken=randomBytes(32).toString('base64url'),oldKey=randomBytes(32).toString('base64url');
 const oldMeal=meal('Vorhandene Mahlzeit'),oldRecipe={id:randomUUID(),name:'Altes Rezept',servings:2,ingredients:[{food,grams:200}],instructions:''};
 db().prepare("INSERT INTO auth_accounts(id,salt,hash) VALUES('owner',?,?)").run(salt,scryptSync(passwordA,salt,64).toString('hex'));
 db().prepare("INSERT INTO auth_sessions(hash,user,expires) VALUES(?,'owner',?)").run(sha(oldToken),Date.now()+86400000);
 db().prepare("INSERT INTO auth_attempts(at) VALUES(?)").run(Date.now());
 db().prepare("INSERT INTO api_tokens(id,user,name,hash,created) VALUES(?,'owner','Hermes',?,?)").run(randomUUID(),sha(oldKey),Date.now());
 db().prepare("INSERT INTO meals(id,user,date,data,photo) VALUES(?,'owner',?,?,0)").run(oldMeal.id,oldMeal.date,JSON.stringify(oldMeal));
 db().prepare("INSERT INTO library(user,id,kind,data) VALUES('owner',?,'recipe',?)").run(oldRecipe.id,JSON.stringify(oldRecipe));
 db().prepare("INSERT INTO library(user,id,kind,data) VALUES('owner',?,'favorite',?)").run(food.id,JSON.stringify(food));
 db().prepare("INSERT INTO daily(user,date,water,weight) VALUES('owner','2026-12-20',750,84.5)").run();
 db().prepare("INSERT INTO profiles(user,data) VALUES('owner',?)").run(JSON.stringify(profile('Erste Person')));
 assert.ok(!db().prepare('PRAGMA table_info(library)').all().some(c=>c.name==='shared'));
 db().close();delete globalThis.esskompassDb;

 // ===== Neue Migrationen auf genau dieser Datenbank =====
 process.env.APP_MIGRATIONS_DIR=resolve('drizzle');
 const a=`esskompass_session=${oldToken}`;
 assert.equal(userOf(a),'owner');
 assert.equal(tokenUser(req('/',{headers:{authorization:'Bearer '+oldKey}})),'owner');
 let s=await snapshot(a);
 assert.equal(s.meals[0].name,'Vorhandene Mahlzeit');assert.equal(s.recipes[0].shared,false);assert.equal(s.favorites.length,1);assert.equal(s.daily[0].weight,84.5);assert.equal(s.profile.name,'Erste Person');
 assert.deepEqual(s.me,{id:'owner',name:null,partner:null});
 assert.equal(db().prepare("SELECT key FROM auth_attempts").get().key,'');
 clearAttempts();

 // Ein Konto: Anmeldung wie bisher nur mit Passwort, Name ist nicht nötig.
 let info=await expect(auth.GET(req('/api/auth')),200);
 assert.equal(info.nameRequired,false);assert.equal(info.joinPossible,true);assert.equal(info.aiProvider,'');
 process.env.DEEPSEEK_API_KEY='attrappe';assert.equal((await expect(auth.GET(req('/api/auth')),200)).aiProvider,'DeepSeek');delete process.env.DEEPSEEK_API_KEY;
 let r=await login(passwordA);assert.equal(r.status,200);assert.equal(userOf(cookieOf(r)),'owner');
 assert.equal((await login('falsch')).status,401);

 // Teilen und „gemeinsam gekocht“ gibt es erst mit zwei Konten.
 await expect(share.POST(req('/api/meal/share',{method:'POST',cookie:a,json:{mealId:oldMeal.id,amount:'portion'}})),400);

 // ===== Weitere private Daten des ersten Kontos =====
 const photoMeal=meal('Foto von Person eins');
 await expect(state.POST(req('/api/state',{method:'POST',cookie:a,form:mealForm(photoMeal,picture())})),200);
 addReading('owner',{date:'2026-12-20',time:'07:00',kind:'schlaf_selbst',value:6,durationH:7});
 const secret={id:randomUUID(),name:'Geheimes Rezept',servings:1,ingredients:[{food,grams:50}],instructions:''};
 await expect(library.POST(req('/api/library',{method:'POST',cookie:a,json:{kind:'recipe',data:secret}})),200);

 // ===== Einladung =====
 await expect(account.GET(req('/api/account')),401);
 info=await expect(account.GET(req('/api/account',{cookie:a})),200);
 assert.equal(info.canInvite,true);assert.equal(info.name,null);
 let out=await expect(accountPost(a,{action:'invite'}),400);assert.match(out.error,/Anmeldenamen/);
 await expect(accountPost(a,{action:'invite',name:'   '}),400);
 let invite=await expect(accountPost(a,{action:'invite',name:'Robin'}),200);
 assert.match(invite.code,/^[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}$/);
 assert.ok(invite.expires>Date.now()+23*3600000&&invite.expires<=Date.now()+24*3600000);
 // Nur der Hash liegt in der Datenbank.
 const stored=db().prepare('SELECT * FROM invites').all();
 assert.equal(stored.length,1);assert.equal(stored[0].hash,sha(invite.code.replaceAll('-','')));assert.ok(!JSON.stringify(stored).includes(invite.code.replaceAll('-','')));
 await expect(joinWith('AAAA-AAAA-AAAA','Alex',passwordB),400);
 out=await expect(joinWith(invite.code,'Alex','zu-kurz'),400);assert.match(out.error,/12 Zeichen/);
 out=await expect(joinWith(invite.code,'robin',passwordB),400);assert.match(out.error,/gibt es schon/);
 await expect(joinWith(invite.code,'  ',passwordB),400);
 assert.equal(db().prepare('SELECT COUNT(*) n FROM auth_accounts').get().n,1);
 // Abgelaufen, zurückgezogen und durch einen neuen Code ersetzt.
 db().exec('UPDATE invites SET expires=1');await expect(joinWith(invite.code,'Alex',passwordB),400);
 const second=await expect(accountPost(a,{action:'invite'}),200);
 await expect(account.DELETE(req('/api/account',{method:'DELETE',cookie:a})),200);
 await expect(joinWith(second.code,'Alex',passwordB),400);
 const third=await expect(accountPost(a,{action:'invite'}),200);
 invite=await expect(accountPost(a,{action:'invite'}),200);
 await expect(joinWith(third.code,'Alex',passwordB),400);
 clearAttempts();
 // Derselbe Code gleichzeitig zweimal: genau ein Konto entsteht. Kleinschreibung und Leerzeichen sind erlaubt.
 const typed=' '+invite.code.toLowerCase().replaceAll('-',' ');
 const both=await Promise.all([joinWith(typed,'Alex',passwordB,'10.0.0.3'),joinWith(typed,'Alex',passwordB,'10.0.0.4')]);
 assert.deepEqual(both.map(x=>x.status).sort(),[200,400]);
 const b=cookieOf(both.find(x=>x.status===200));
 assert.equal(db().prepare('SELECT COUNT(*) n FROM auth_accounts').get().n,2);
 assert.equal(db().prepare('SELECT COUNT(*) n FROM invites').get().n,0);
 await expect(joinWith(invite.code,'Chris',passwordB),400);
 out=await expect(accountPost(a,{action:'invite'}),400);assert.match(out.error,/zwei Konten/);
 await expect(accountPost(b,{action:'invite',name:'Boss'}),403);
 await expect(account.DELETE(req('/api/account',{method:'DELETE',cookie:b})),403);
 info=await expect(auth.GET(req('/api/auth')),200);assert.equal(info.nameRequired,true);assert.equal(info.joinPossible,false);

 // ===== Trennung: die neue Sitzung gehört der zweiten Person und sieht nichts Fremdes =====
 const idB=userOf(b);assert.ok(idB&&idB!=='owner');
 s=await snapshot(b);
 assert.deepEqual(s.me,{id:idB,name:'Alex',partner:'Robin'});assert.equal(s.profile,null);
 for(const list of ['meals','favorites','recipes','daily','history','readings','lateMeals','drafts','recent'])assert.deepEqual(s[list],[],list);
 let x=await exported(b);
 assert.equal(x.profile,null);for(const list of ['meals','library','daily','readings'])assert.deepEqual(x[list],[],list);
 await expect(photo.GET(req('/api/photo?id='+photoMeal.id,{cookie:b})),404);
 await expect(state.PATCH(req('/api/state',{method:'PATCH',cookie:b,form:mealForm({...oldMeal,name:'Gekapert'})})),404);
 await expect(state.POST(req('/api/state',{method:'POST',cookie:b,form:mealForm({...oldMeal,name:'Gekapert'})})),404);
 await expect(state.DELETE(req('/api/state?id='+oldMeal.id,{method:'DELETE',cookie:b})),200);
 await expect(library.DELETE(req('/api/library?id='+secret.id,{method:'DELETE',cookie:b})),200);
 await expect(library.PATCH(req('/api/library',{method:'PATCH',cookie:b,json:{id:oldRecipe.id,shared:true}})),404);
 await expect(share.POST(req('/api/meal/share',{method:'POST',cookie:b,json:{mealId:oldMeal.id,amount:'portion'}})),404);
 s=await snapshot(a);assert.deepEqual(s.meals.map(m=>m.name).sort(),['Foto von Person eins','Vorhandene Mahlzeit']);assert.equal(s.recipes.length,2);assert.ok(s.recipes.every(r=>!r.shared&&!r.by));

 // Schlüssel der zweiten Person führen nur in ihr Tagebuch.
 const keyB=(await expect(tokens.POST(req('/api/tokens',{method:'POST',cookie:b,json:{name:'Assistent'}})),200)).token;
 assert.equal(tokenUser(req('/',{headers:{authorization:'Bearer '+keyB}})),idB);
 const rpc=await mcp.POST(req('/api/mcp',{method:'POST',json:{jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'tag_anzeigen',arguments:{datum:'2026-12-20'}}},headers:{authorization:'Bearer '+keyB,accept:'application/json, text/event-stream'}}));
 const day=(await expect(Promise.resolve(rpc),200)).result.content[0].text;
 assert.match(day,/0 Mahlzeiten/);assert.ok(!day.includes('Vorhandene')&&!day.includes('schlaf'));

 // ===== Teilen: nur Rezepte, per Schalter, Standard aus =====
 await expect(library.PATCH(req('/api/library',{method:'PATCH',cookie:a,json:{id:oldRecipe.id,shared:true}})),200);
 await expect(library.PATCH(req('/api/library',{method:'PATCH',cookie:a,json:{id:food.id,shared:true}})),404);
 s=await snapshot(b);
 assert.deepEqual(s.recipes.map(r=>[r.name,r.by,r.shared]),[['Altes Rezept','Robin',undefined]]);
 for(const list of ['meals','favorites','daily','history','readings','recent'])assert.deepEqual(s[list],[],list);
 assert.deepEqual((await exported(b)).library,[]);
 await expect(library.DELETE(req('/api/library?id='+oldRecipe.id,{method:'DELETE',cookie:b})),200);
 await expect(library.PATCH(req('/api/library',{method:'PATCH',cookie:b,json:{id:oldRecipe.id,shared:false}})),404);
 // Ändert die erste Person das Rezept, bleibt es geteilt.
 await expect(library.POST(req('/api/library',{method:'POST',cookie:a,json:{kind:'recipe',data:{...oldRecipe,name:'Neuer Name'}}})),200);
 assert.deepEqual((await snapshot(b)).recipes.map(r=>r.name),['Neuer Name']);
 await expect(library.PATCH(req('/api/library',{method:'PATCH',cookie:a,json:{id:oldRecipe.id,shared:false}})),200);
 assert.deepEqual((await snapshot(b)).recipes,[]);

 // ===== Gemeinsam gekocht =====
 const cook=(cookie,json)=>share.POST(req('/api/meal/share',{method:'POST',cookie,json}));
 await expect(cook(a,{mealId:photoMeal.id,amount:'pot'}),400);
 await expect(cook(a,{mealId:randomUUID(),amount:'portion'}),404);
 const bare=meal('Ohne Zutaten',{ingredients:[]});
 await expect(state.POST(req('/api/state',{method:'POST',cookie:a,form:mealForm(bare)})),200);
 await expect(cook(a,{mealId:bare.id,amount:'portion'}),422);
 const pot=(await expect(cook(a,{mealId:photoMeal.id,amount:'pot',servings:3}),200)).recipe;
 assert.equal(pot.servings,3);
 s=await snapshot(b);
 assert.equal(s.recipes.length,1);assert.equal(s.recipes[0].by,'Robin');assert.equal(s.recipes[0].servings,3);assert.equal(s.recipes[0].ingredients[0].grams,150);
 // Nur Name, Portionen und Zutaten: kein Datum, keine Uhrzeit, kein Foto, kein Ziel.
 assert.deepEqual(Object.keys(s.recipes[0]).sort(),['by','id','ingredients','instructions','name','servings']);
 assert.deepEqual(s.meals,[]);await expect(photo.GET(req('/api/photo?id='+photoMeal.id,{cookie:b})),404);
 const portion=(await expect(cook(a,{mealId:photoMeal.id,amount:'portion'}),200)).recipe;
 assert.equal(portion.id,pot.id);assert.equal(portion.servings,1);
 assert.equal((await snapshot(b)).recipes.length,1);

 // ===== KI-Notizen zum privaten Eintrag gehen nicht an die zweite Person =====
 // Die Attrappe spiegelt die Beschreibung in notes, so wie es ein Modell bei Annahmen tun kann.
 const privateText='Haferbrei allein gegessen nach dem Termin beim Therapeuten';
 const analyze=async({text})=>({name:'Haferbrei',notes:'Angenommen nach deiner Angabe: '+text,question:null,items:[{name:'Haferbrei',grams:300,kcalPer100g:90,proteinPer100g:3,fatPer100g:2,carbsPer100g:15}]});
 const estimated=(await enterMeal({user:'owner',text:privateText,date:'2026-12-20',time:'08:00'},{analyze})).meal;
 assert.equal(estimated.ingredients[0].food.source.id,'description-estimate');
 const noNotes=async()=>{const text=JSON.stringify(await snapshot(b));assert.ok(!text.includes('Therapeuten'),'KI-Notiz beim Partner: '+text);};
 // „Gemeinsam gekocht“: schon das gespeicherte Rezept enthält keine Notiz.
 const porridge=(await expect(cook(a,{mealId:estimated.id,amount:'portion'}),200)).recipe;
 assert.equal(porridge.ingredients[0].food.note,undefined);
 assert.ok(!db().prepare('SELECT data FROM library WHERE id=?').get(porridge.id).data.includes('Therapeuten'));
 await noNotes();
 // Schalter „Teilen“ an einem Rezept mit KI-Zutaten (deckt auch schon geteilte Rezepte ab); eigene Angaben behalten ihren Hinweis.
 const withNotes={id:randomUUID(),name:'Foto-Rezept',servings:1,instructions:'',ingredients:[
  {food:{...estimated.ingredients[0].food,source:{...estimated.ingredients[0].food.source,id:'photo-estimate'}},grams:100},
  {food:estimated.ingredients[0].food,grams:100},
  {food:{...food,id:'custom:x',source:{name:'Eigene Angaben',url:'',id:'manuell'},note:'Nährwerte wurden manuell eingetragen.'},grams:20}]};
 await expect(library.POST(req('/api/library',{method:'POST',cookie:a,json:{kind:'recipe',data:withNotes}})),200);
 await expect(library.PATCH(req('/api/library',{method:'PATCH',cookie:a,json:{id:withNotes.id,shared:true}})),200);
 await noNotes();
 const seen=(await snapshot(b)).recipes.find(r=>r.id===withNotes.id);
 assert.deepEqual(seen.ingredients.map(i=>[i.food.note,i.grams]),[[undefined,100],[undefined,100],['Nährwerte wurden manuell eingetragen.',20]]);
 // Wer das Rezept angelegt hat, sieht seine Notizen weiter.
 assert.ok((await snapshot(a)).recipes.find(r=>r.id===withNotes.id).ingredients[0].food.note.includes('Therapeuten'));
 await expect(library.DELETE(req('/api/library?id='+withNotes.id,{method:'DELETE',cookie:a})),200);
 await expect(library.DELETE(req('/api/library?id='+porridge.id,{method:'DELETE',cookie:a})),200);

 // ===== Alter Tab nach Kontowechsel: nichts landet im falschen Konto =====
 out=await expect(daily.POST(req('/api/daily',{method:'POST',cookie:b,json:{date:'2026-12-20',water:999},headers:{'x-ess-account':'owner'}})),409);
 assert.equal(out.accountChanged,true);assert.deepEqual((await exported(b)).daily,[]);
 await expect(state.GET(req('/api/state?date=2026-12-20',{cookie:b,headers:{'x-ess-account':'owner'}})),409);
 await expect(daily.POST(req('/api/daily',{method:'POST',cookie:b,json:{date:'2026-12-20',water:250},headers:{'x-ess-account':idB}})),200);

 // ===== Anmeldung mit zwei Konten =====
 clearAttempts();
 out=await expect(login(passwordB),401);assert.equal(out.nameRequired,true);
 await expect(login(passwordA,'Alex'),401);
 await expect(login(passwordB,'Robin'),401);
 await expect(login(passwordB,'Niemand'),401);
 r=await login(passwordB,' ALEX ');assert.equal(r.status,200);assert.equal(userOf(cookieOf(r)),idB);
 r=await login(passwordA,'robin');assert.equal(r.status,200);assert.equal(userOf(cookieOf(r)),'owner');

 // ===== Anmeldesperre =====
 clearAttempts();
 for(let i=0;i<10;i++)assert.equal((await login('falsch-'+i,i%2?'Robin':'robin','9.9.9.9')).status,401);
 assert.equal((await login(passwordA,'Robin','9.9.9.9')).status,429);
 // Die zweite Person ist nicht mitgesperrt, ihr Erfolg setzt aber auch nichts Fremdes zurück.
 assert.equal((await login(passwordB,'Alex','9.9.9.9')).status,200);
 assert.equal((await login(passwordA,'Robin','9.9.9.9')).status,429);
 // Ein Fremder sperrt die Besitzerin von ihrer eigenen Adresse nicht aus.
 assert.equal((await login(passwordA,'Robin','8.8.8.8')).status,200);
 // Gesamtgrenze: auch wer die Adresse wechselt, rät nicht unbegrenzt.
 clearAttempts();
 for(let i=0;i<40;i++)assert.equal((await login('falsch','Alex','7.0.0.'+i)).status,401);
 assert.equal((await login(passwordB,'Alex','7.0.1.1')).status,429);
 clearAttempts();

 // ===== Passwort ändern =====
 const b2=cookieOf(await login(passwordB,'Alex'));
 const change=(cookie,current,next)=>accountPost(cookie,{action:'password',current,next});
 await expect(change(b,'falsch',passwordB+'-neu'),400);
 await expect(change(b,passwordB,'kurz'),400);
 r=await change(b,passwordB,passwordB+'-neu');assert.equal(r.status,200);
 const b3=cookieOf(r);
 assert.equal(userOf(b),null);assert.equal(userOf(b2),null);assert.equal(userOf(b3),idB);assert.equal(userOf(a),'owner');
 await expect(login(passwordB,'Alex'),401);
 assert.equal((await login(passwordB+'-neu','Alex')).status,200);
 assert.equal(tokenUser(req('/',{headers:{authorization:'Bearer '+keyB}})),idB);

 // ===== Sitzung und Schlüssel nur für vorhandene Konten =====
 const ghost=randomBytes(32).toString('base64url');
 db().prepare('INSERT INTO auth_sessions(hash,user,expires) VALUES(?,?,?)').run(sha(ghost),'geist',Date.now()+86400000);
 db().prepare('INSERT INTO api_tokens(id,user,name,hash,created) VALUES(?,?,?,?,?)').run(randomUUID(),'geist','x',sha(ghost),Date.now());
 assert.equal(userOf('esskompass_session='+ghost),null);
 assert.equal(tokenUser(req('/',{headers:{authorization:'Bearer '+ghost}})),null);
 await expect(exportRoute.GET(req('/api/export',{cookie:'esskompass_session='+ghost})),401);

 // ===== Konto entfernen (Konsolen-Skript) =====
 const filesBefore=photoFiles().length;
 const mealB=meal('Foto von Person zwei');
 await expect(state.POST(req('/api/state',{method:'POST',cookie:b3,form:mealForm(mealB,picture())})),200);
 await expect(upload.POST(req('/api/upload',{method:'POST',body:bytes,headers:{authorization:'Bearer '+keyB,'content-type':'image/jpeg'}})),200);
 await expect(library.POST(req('/api/library',{method:'POST',cookie:b3,json:{kind:'recipe',data:{...secret,id:randomUUID(),name:'Rezept von Person zwei'}}})),200);
 await expect(library.PATCH(req('/api/library',{method:'PATCH',cookie:b3,json:{id:(await snapshot(b3)).recipes.find(r=>!r.by).id,shared:true}})),200);
 assert.ok((await snapshot(a)).recipes.some(r=>r.by==='Alex'));
 assert.equal(photoFiles().length,filesBefore+2);
 const rows=user=>db().prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map(t=>t.name)
  .filter(t=>db().prepare('SELECT 1 FROM pragma_table_info(?) WHERE name=?').get(t,'user'))
  .reduce((sum,t)=>sum+db().prepare(`SELECT COUNT(*) n FROM "${t}" WHERE user=?`).get(user).n,0);
 const run=(...args)=>spawnSync(process.execPath,[resolve('server/remove-account.mjs'),...args],{env:{...process.env},encoding:'utf8'});
 const ownBefore=rows('owner'),otherBefore=rows(idB);
 let done=run();assert.equal(done.status,0,done.stderr);assert.match(done.stdout,/Robin · erstes Konto/);assert.match(done.stdout,/Alex/);
 done=run('Alex');assert.equal(done.status,0,done.stderr);assert.match(done.stdout,/Probelauf/);assert.match(done.stdout,/Nichts gelöscht/);assert.match(done.stdout,/Fotodateien: 2/);
 done=run('Alex','--probelauf');assert.equal(done.status,0);
 assert.equal(rows(idB),otherBefore);assert.equal(photoFiles().length,filesBefore+2);assert.equal(userOf(b3),idB);
 assert.equal(run('Robin','--wirklich').status,1);
 assert.equal(run('owner','--wirklich').status,1);
 assert.equal(run('Niemand','--wirklich').status,1);
 assert.equal(run('Alex','--jetzt').status,1);
 assert.equal(run('Alex','--probelauf','--wirklich').status,1);
 done=run('alex','--wirklich');assert.equal(done.status,0,done.stderr);assert.match(done.stdout,/Konto entfernt\./);
 assert.equal(rows(idB),0);assert.equal(rows('owner'),ownBefore);assert.equal(photoFiles().length,filesBefore);
 assert.equal(userOf(b3),null);assert.equal(tokenUser(req('/',{headers:{authorization:'Bearer '+keyB}})),null);
 await expect(photo.GET(req('/api/photo?id='+photoMeal.id,{cookie:a})),200);
 s=await snapshot(a);assert.deepEqual(s.me,{id:'owner',name:'Robin',partner:null});assert.ok(!s.recipes.some(r=>r.by));
 clearAttempts();
 assert.equal((await login(passwordA)).status,200);
 assert.equal((await expect(auth.GET(req('/api/auth')),200)).joinPossible,true);

 console.log('household: ok');
}finally{try{nativeDb().close();}catch{}rmSync(dir,{recursive:true,force:true});}
