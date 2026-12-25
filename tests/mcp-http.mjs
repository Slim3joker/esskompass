// HTTP-Test gegen einen laufenden Testserver (next start) mit eigenem Datenordner.
// Aufruf: ESS_BASE=http://127.0.0.1:3999 APP_DATA_DIR=<ordner des servers> npx tsx tests/mcp-http.mjs
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
process.env.APP_MIGRATIONS_DIR=resolve('drizzle');
const base=process.env.ESS_BASE;if(!base||!process.env.APP_DATA_DIR)throw new Error('ESS_BASE und APP_DATA_DIR setzen');
const {createToken,revokeToken}=await import('../lib/tokens.ts');
const {nativeDb}=await import('../lib/database.ts');
// Schlüssel gelten nur für vorhandene Konten. Auf einem frischen Testserver gibt es noch keines.
nativeDb().prepare("INSERT OR IGNORE INTO auth_accounts(id,salt,hash) VALUES('owner','test','test')").run();
const own=createToken('owner','Test'),other=createToken('owner','Widerruf');revokeToken('owner',other.id);
let id=0;
const rpc=(token,method,params={})=>fetch(base+'/api/mcp',{method:'POST',headers:{'content-type':'application/json',accept:'application/json, text/event-stream',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify({jsonrpc:'2.0',id:++id,method,params})});
const call=async(name,args)=>{const r=await rpc(own.token,'tools/call',{name,arguments:args});assert.equal(r.status,200);const b=await r.json();assert.ok(!b.error,JSON.stringify(b.error));return b.result;};

// Ohne, mit falschem und mit widerrufenem Schlüssel: 401 ohne Daten
for(const t of [null,'x'.repeat(43),other.token]){const r=await rpc(t,'tools/list');assert.equal(r.status,401);const text=await r.text();assert.ok(!text.includes('owner'));}
const up0=await fetch(base+'/api/upload',{method:'POST',headers:{'content-type':'image/jpeg'},body:readFileSync('public/bowl.jpg')});assert.equal(up0.status,401);
// Sitzungs-Cookie allein öffnet die Tür nicht
assert.equal((await fetch(base+'/api/mcp',{method:'POST',headers:{cookie:'esskompass_session=abc','content-type':'application/json'},body:'{}'})).status,401);

const init=await rpc(own.token,'initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'test',version:'1'}});
assert.equal(init.status,200);assert.equal((await init.json()).result.serverInfo.name,'esskompass');
const list=await (await rpc(own.token,'tools/list')).json();
assert.deepEqual(list.result.tools.map(t=>t.name).sort(),['eintrag_aendern','eintrag_loeschen','entwurf_bestaetigen','essen_eintragen','foto_eintragen','lebensmittel_suchen','tag_anzeigen','tageswerte_eintragen']);

const w=await call('tageswerte_eintragen',{art:'energie',wert:5,datum:'2026-01-05',uhrzeit:'08:00',notiz:'Testnotiz',kennung:'tg-1'});
assert.ok(w.content[0].text.startsWith('Eingetragen: energie 5'));
await call('tageswerte_eintragen',{art:'energie',wert:5,datum:'2026-01-05',uhrzeit:'08:00',kennung:'tg-1'});
const d=await call('tag_anzeigen',{datum:'2026-01-05'});
assert.equal(JSON.parse(d.content[0].text.split('\n\n')[1]).readings.length,1);
const s=await call('lebensmittel_suchen',{suche:'Haferflocken'});assert.ok(s.content[0].text.includes('C133000'));
const bad=await call('eintrag_loeschen',{eintrag_id:'6a4ba583-6c12-4d28-b748-6dd26093e7e3'});assert.equal(bad.isError,true);

const up=await fetch(base+'/api/upload',{method:'POST',headers:{authorization:'Bearer '+own.token,'content-type':'image/jpeg'},body:readFileSync('public/bowl.jpg')});
assert.equal(up.status,200);assert.match((await up.json()).uploadId,/^[0-9a-f-]{36}$/);
const notImage=await fetch(base+'/api/upload',{method:'POST',headers:{authorization:'Bearer '+own.token,'content-type':'image/jpeg'},body:'kein bild'});assert.equal(notImage.status,400);
// GET/DELETE sind im zustandslosen Modus nicht erlaubt
assert.equal((await fetch(base+'/api/mcp',{headers:{authorization:'Bearer '+own.token}})).status,405);
// Eine Kennung, zwei Arten: beide gespeichert
await call('tageswerte_eintragen',{art:'schlaf_selbst',wert:6,datum:'2026-01-05',uhrzeit:'08:00',dauer_h:7.5,kennung:'tg-1'});
assert.equal(JSON.parse((await call('tag_anzeigen',{datum:'2026-01-05'})).content[0].text.split(String.fromCharCode(10,10))[1]).readings.length,2);
const rep=await call('tageswerte_eintragen',{art:'energie',wert:5,datum:'2026-01-05',uhrzeit:'08:00',kennung:'tg-1'});assert.ok(rep.content[0].text.startsWith('Schon eingetragen'));
console.log('mcp-http: ok');
