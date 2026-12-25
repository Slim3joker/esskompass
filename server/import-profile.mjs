import {DatabaseSync} from 'node:sqlite';
import {join} from 'node:path';
let input='';for await(const chunk of process.stdin)input+=chunk;
const rows=JSON.parse(input);
if(!Array.isArray(rows)||rows.length!==1||typeof rows[0].data!=='string')throw new Error('Expected one exported profile.');
JSON.parse(rows[0].data);
const db=new DatabaseSync(join(process.env.APP_DATA_DIR||'/data','esskompass.sqlite'));
db.exec('BEGIN IMMEDIATE');
try{
 if(db.prepare('SELECT count(*) AS n FROM profiles').get().n!==0)throw new Error('A profile already exists. Import stopped.');
 db.prepare("INSERT INTO profiles(user,data) VALUES('owner',?)").run(rows[0].data);
 db.exec('COMMIT');console.log('One existing profile imported.');
}catch(e){db.exec('ROLLBACK');throw e;}finally{db.close();}
