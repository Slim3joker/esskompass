// npm start: nimmt den Port aus ESSKOMPASS_PORT (.env) und sagt verständlich, wenn er schon belegt ist.
import {existsSync,readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {connect} from "node:net";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {parseEnv} from "node:util";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");process.chdir(root);
const file=existsSync(".env")?parseEnv(readFileSync(".env","utf8")):{};
const port=process.env.PORT||process.env.ESSKOMPASS_PORT||file.ESSKOMPASS_PORT||"3000";
if(!/^\d{1,5}$/.test(port)||+port<1||+port>65535){console.error(`ESSKOMPASS_PORT=${port} ist kein gültiger Port.`);process.exit(1);}
if(!existsSync(".next/BUILD_ID")){console.error("Die App ist noch nicht gebaut. Bitte zuerst „npm ci“ und „npm run build“ ausführen.");process.exit(1);}
const busy=await new Promise(done=>{const s=connect({port:+port,host:"127.0.0.1",timeout:1000});s.once("connect",()=>{s.destroy();done(true);});for(const e of ["error","timeout"])s.once(e,()=>{s.destroy();done(false);});});
if(busy){
 const own=await fetch(`http://127.0.0.1:${port}/api/health`,{signal:AbortSignal.timeout(3000)}).then(r=>r.json()).then(b=>b?.status==="ok").catch(()=>false);
 console.error(own?`Der Esskompass läuft vermutlich schon. Öffne http://localhost:${port}`:`Port ${port} ist von einem anderen Programm belegt. Trage in der .env einen freien ein, zum Beispiel ESSKOMPASS_PORT=3001, und starte neu.`);
 process.exitCode=1; // kein process.exit: Node bricht unter Windows sonst mit offener Verbindung unsauber ab
}else{
 console.log(`Adresse: http://localhost:${port}   Dieses Fenster offen lassen, solange du die App nutzt.`);
 const require=createRequire(import.meta.url),next=require.resolve("next/dist/bin/next");
 process.argv=[process.execPath,next,"start","--port",port,...process.argv.slice(2)];
 require(next);
}
