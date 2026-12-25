// Entfernt das zweite Konto samt Sitzungen, Schlüsseln, allen Einträgen und Fotos.
// Ohne --wirklich ist es ein Probelauf: Es wird nur gezählt, nichts gelöscht.
//   docker exec esskompass node server/remove-account.mjs                    (Konten anzeigen)
//   docker exec esskompass node server/remove-account.mjs "Name"             (Probelauf)
//   docker exec esskompass node server/remove-account.mjs "Name" --wirklich  (löschen)
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {existsSync,unlinkSync} from 'node:fs';
import {join,resolve} from 'node:path';

const args=process.argv.slice(2),really=args.includes('--wirklich'),unknown=args.filter(a=>a.startsWith('--')&&a!=='--wirklich'&&a!=='--probelauf'),names=args.filter(a=>!a.startsWith('--'));
const stop=text=>{console.error(text);process.exit(1);};
if(unknown.length||names.length>1||(really&&args.includes('--probelauf')))stop('Aufruf: node server/remove-account.mjs ["Name"] [--probelauf | --wirklich]');
const dir=resolve(process.env.APP_DATA_DIR||'/data'),file=join(dir,'esskompass.sqlite');
if(!existsSync(file))stop('Keine Datenbank unter '+file+'.');
const db=new DatabaseSync(file);
db.exec('PRAGMA busy_timeout=5000;');
try{
 if(!db.prepare('PRAGMA table_info(auth_accounts)').all().some(c=>c.name==='name'))stop('Die Datenbank ist noch nicht auf dem Stand für zwei Konten. Bitte zuerst die App starten.');
 const accounts=db.prepare('SELECT id,name FROM auth_accounts ORDER BY rowid').all();
 const list=()=>accounts.map(a=>'  '+(a.name??'(ohne Namen)')+(a.id==='owner'?' · erstes Konto':'')+' · '+a.id).join('\n');
 if(!names.length){console.log('Konten:\n'+list());process.exit(0);}
 const wanted=names[0].normalize('NFC').trim().toLocaleLowerCase('de-DE');
 const account=accounts.find(a=>a.id===names[0]||a.name?.toLocaleLowerCase('de-DE')===wanted);
 if(!account)stop('Kein Konto mit diesem Namen. Vorhanden:\n'+list());
 if(account.id==='owner')stop('Das erste Konto lässt sich so nicht entfernen.');
 const id=account.id;

 // Jede Tabelle mit einer Spalte „user“ gehört dazu, auch später hinzugekommene.
 const tables=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map(t=>t.name)
  .filter(t=>db.prepare('SELECT 1 FROM pragma_table_info(?) WHERE name=?').get(t,'user'));
 const counts=tables.map(t=>[t,db.prepare(`SELECT COUNT(*) AS n FROM "${t}" WHERE user=?`).get(id).n]);
 const shared=db.prepare("SELECT COUNT(*) AS n FROM library WHERE user=? AND kind='recipe' AND shared=1").get(id).n;
 // Fotodateien heißen nach dem SHA-256 ihres Schlüssels (siehe lib/storage.ts und lib/uploads.ts).
 const photo=key=>join(dir,'photos',createHash('sha256').update(key).digest('hex')+'.photo');
 const photos=[
  ...db.prepare('SELECT id FROM meals WHERE user=?').all(id).map(m=>photo(encodeURIComponent(id)+'/'+m.id)),
  ...db.prepare('SELECT id FROM uploads WHERE user=?').all(id).map(u=>photo(encodeURIComponent(id)+'/upload/'+u.id)),
 ].filter(existsSync);

 console.log((really?'Entferne':'Probelauf für')+' Konto '+(account.name??id)+':');
 for(const [table,n] of counts)if(n)console.log('  '+table+': '+n);
 console.log('  Fotodateien: '+photos.length);
 if(shared)console.log('  davon geteilte Rezepte, die danach auch für das erste Konto verschwinden: '+shared);
 if(!really){console.log('Nichts gelöscht. Zum Löschen denselben Aufruf mit --wirklich wiederholen. Vorher sichern, es gibt kein Zurück.');process.exit(0);}

 db.exec('BEGIN IMMEDIATE');
 try{
  for(const [table] of counts)db.prepare(`DELETE FROM "${table}" WHERE user=?`).run(id);
  db.prepare("DELETE FROM auth_attempts WHERE substr(key,1,?)=?").run(id.length+1,id+'|');
  db.exec('DELETE FROM invites');
  db.prepare('DELETE FROM auth_accounts WHERE id=?').run(id);
  db.exec('COMMIT');
 }catch(e){db.exec('ROLLBACK');throw e;}
 // Fotos erst nach der Datenbank: bricht etwas ab, bleiben höchstens verwaiste Dateien, nie Einträge ohne Foto.
 let left=0;
 for(const path of photos){try{unlinkSync(path);}catch(e){if(e.code!=='ENOENT'){left++;console.error('Nicht gelöscht: '+path);}}}
 console.log(left?'Konto entfernt, '+left+' Fotodateien bitte von Hand prüfen.':'Konto entfernt.');
 if(left)process.exitCode=1;
}finally{db.close();}
