import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
const root=resolve('.local-test-data');mkdirSync(root,{recursive:true});
const dir=mkdtempSync(join(root,'tokens-'));
process.env.APP_DATA_DIR=dir;process.env.APP_MIGRATIONS_DIR=resolve('drizzle');
const {createToken,tokenUser,listTokens,revokeToken}=await import('../lib/tokens.ts');
const {nativeDb}=await import('../lib/database.ts');
const req=h=>new Request('http://x/api/mcp',{headers:h===undefined?{}:{authorization:h}});
try{
 // Ein Schlüssel ohne vorhandenes Konto öffnet nichts.
 const early=createToken('owner','Vorab');assert.equal(tokenUser(req('Bearer '+early.token)),null);assert.equal(revokeToken('owner',early.id),true);
 nativeDb().prepare("INSERT INTO auth_accounts(id,salt,hash) VALUES('owner','test','test')").run();
 const a=createToken('owner','Hermes');
 assert.match(a.token,/^[A-Za-z0-9_-]{43}$/);
 assert.equal(tokenUser(req('Bearer '+a.token)),'owner');
 assert.equal(tokenUser(req('bearer '+a.token)),'owner');
 assert.equal(tokenUser(req('Bearer '+a.token.slice(0,-1)+(a.token.endsWith('A')?'B':'A'))),null);
 assert.equal(tokenUser(req()),null);
 assert.equal(tokenUser(req('Bearer ')),null);
 assert.equal(tokenUser(req('Basic '+a.token)),null);
 // Nur der Hash liegt in der Datenbank.
 const row=nativeDb().prepare('SELECT * FROM api_tokens WHERE id=?').get(a.id);
 assert.notEqual(row.hash,a.token);assert.ok(!JSON.stringify(row).includes(a.token));
 assert.ok(row.last_used>0);
 const list=listTokens('owner');
 assert.equal(list.length,1);assert.deepEqual(Object.keys(list[0]).sort(),['created','id','lastUsed','name']);
 assert.ok(!JSON.stringify(list).includes(a.token));
 // Fremde Nutzer sehen und widerrufen nichts.
 assert.equal(listTokens('anna').length,0);
 assert.equal(revokeToken('anna',a.id),false);
 assert.equal(tokenUser(req('Bearer '+a.token)),'owner');
 assert.equal(revokeToken('owner',a.id),true);
 assert.equal(tokenUser(req('Bearer '+a.token)),null);
 // Wird das Konto entfernt, gilt auch ein nicht widerrufener Schlüssel nicht mehr.
 const late=createToken('owner','Rest');assert.equal(tokenUser(req('Bearer '+late.token)),'owner');
 nativeDb().exec('DELETE FROM auth_accounts');assert.equal(tokenUser(req('Bearer '+late.token)),null);
 assert.throws(()=>createToken('owner',''),/Name/);
 // Neue Tabellen sind da.
 for(const t of ['api_tokens','write_keys','uploads','drafts','readings'])assert.ok(nativeDb().prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(t),t);
 // Alte Profile ohne Schalter gelten als 'nur wenn unklar'.
 const {profileSchema}=await import('../lib/nutrition.ts');
 assert.equal(profileSchema.parse({name:'T',age:35,weight:85,height:180,sex:'male',activity:'1.4',goal:'maintain',appetite:'medium',tendency:'average',diet:'all',special:'no',notes:''}).askMode,'unclear');
 console.log('tokens: ok');
}finally{nativeDb().close();rmSync(dir,{recursive:true,force:true});}
