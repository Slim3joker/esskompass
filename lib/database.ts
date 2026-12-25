import {DatabaseSync} from "node:sqlite";
import {mkdirSync,readdirSync,readFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {createHash} from "node:crypto";
type DbGlobal=typeof globalThis&{esskompassDb?:DatabaseSync};
export function dataDir(){const dir=resolve(process.env.APP_DATA_DIR||".local-data");mkdirSync(dir,{recursive:true,mode:0o700});return dir;}
export function nativeDb():DatabaseSync{
 const g=globalThis as DbGlobal;if(g.esskompassDb)return g.esskompassDb;
 const db=new DatabaseSync(join(dataDir(),"esskompass.sqlite"));
 db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;");
 db.exec("CREATE TABLE IF NOT EXISTS _esskompass_migrations(name TEXT PRIMARY KEY,hash TEXT NOT NULL,applied_at TEXT NOT NULL)");
 const dir=resolve(process.env.APP_MIGRATIONS_DIR||"drizzle");
 for(const name of readdirSync(dir).filter(n=>/^\d{4}_.+\.sql$/.test(n)).sort()){
 const sql=readFileSync(join(dir,name),"utf8").replace(/^\uFEFF/,"").replace(/\r\n/g,"\n"),hash=createHash("sha256").update(sql).digest("hex");
 db.exec("BEGIN IMMEDIATE");
 try{const old=db.prepare("SELECT hash FROM _esskompass_migrations WHERE name=?").get(name) as {hash:string}|undefined;
 if(old&&old.hash!==hash)throw new Error("Bereits angewendete Migration wurde verändert: "+name);
 if(!old){db.exec(sql);db.prepare("INSERT INTO _esskompass_migrations(name,hash,applied_at) VALUES(?,?,?)").run(name,hash,new Date().toISOString());}
 db.exec("COMMIT");}catch(e){db.exec("ROLLBACK");db.close();throw e;}
 }
 g.esskompassDb=db;return db;
}
class Query{
 constructor(private sql:string,private values:(string|number|null)[]=[]){}
 bind(...values:(string|number|null)[]){return new Query(this.sql,values);}
 async first<T=Record<string,unknown>>():Promise<T|null>{return (nativeDb().prepare(this.sql).get(...this.values) as T|undefined)??null;}
 async all<T=Record<string,unknown>>():Promise<{results:T[]}>{return {results:nativeDb().prepare(this.sql).all(...this.values) as T[]};}
 async run(){const result=nativeDb().prepare(this.sql).run(...this.values);return{success:true,meta:{changes:Number(result.changes)}};}
}
export const database={prepare:(sql:string)=>new Query(sql)};
