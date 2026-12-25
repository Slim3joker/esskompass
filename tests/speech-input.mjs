import assert from 'node:assert/strict';
import {readFile,mkdir,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import ts from 'typescript';
const root=resolve('.local-test-data');await mkdir(root,{recursive:true});const dir=await mkdtemp(join(root,'speech-'));
try{
 const source=await readFile(new URL('../lib/speech-input.ts',import.meta.url),'utf8');
 await writeFile(join(dir,'speech.mjs'),ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText);
 const {speechText,speechError,speechConstructor,createDictation}=await import(pathToFileURL(join(dir,'speech.mjs')));
 const results=(...texts)=>texts.map(t=>({isFinal:true,0:{transcript:t}}));
 assert.equal(speechText('Ein Kaffee.',results('Zwei Eier.','Ein Brötchen.')),'Ein Kaffee. Zwei Eier. Ein Brötchen.');
 assert.equal(speechText('',results('a'.repeat(2100))).length,2000);
 assert.equal(speechConstructor(),undefined);assert.ok(speechError('not-allowed').includes('nicht freigegeben'));assert.equal(speechError('aborted'),'');
 class FakeSpeech{
  start(){this.onstart?.();}stop(){this.stops=(this.stops||0)+1;}abort(){this.aborts=(this.aborts||0)+1;this.onend?.();}
  result(...texts){this.onresult?.({results:results(...texts)});}
 }
 const engine=new FakeSpeech(),texts=[],statuses=[],errors=[];
 const session=createDictation(engine,'Ein Kaffee.',{text:t=>texts.push(t),status:s=>statuses.push(s),error:e=>errors.push(e)});
 session.start();assert.equal(engine.lang,'de-DE');assert.equal(engine.continuous,true);assert.equal(statuses.at(-1),'listening');
 engine.result('zwei');engine.result('zwei Eier');engine.result('zwei Eier','und ein Brötchen');
 assert.equal(texts.at(-1),'Ein Kaffee. zwei Eier und ein Brötchen');assert.ok(!texts.at(-1).includes('zwei zwei'));
 session.stop();session.stop();assert.equal(engine.stops,1);assert.equal(statuses.at(-1),'stopping');
 engine.result('zwei Eier','und ein Brötchen mit Butter');engine.onend();assert.equal(statuses.at(-1),'idle');
 const stale=engine.onresult;session.dispose();stale({results:results('late result')});assert.equal(texts.at(-1),'Ein Kaffee. zwei Eier und ein Brötchen mit Butter');assert.equal(engine.onresult,null);assert.ok(engine.aborts>0);
 const denied=new FakeSpeech(),deniedSession=createDictation(denied,'',{text:()=>{},status:s=>statuses.push(s),error:e=>errors.push(e)});deniedSession.start();denied.onerror({error:'not-allowed'});assert.equal(statuses.at(-1),'idle');assert.ok(errors.at(-1).includes('nicht freigegeben'));deniedSession.dispose();
 const silent=new FakeSpeech(),silentSession=createDictation(silent,'',{text:()=>{},status:s=>statuses.push(s),error:()=>{}});silentSession.start();silentSession.stop();await new Promise(r=>setTimeout(r,2100));assert.equal(statuses.at(-1),'idle');assert.ok(silent.aborts>0);silentSession.dispose();
 console.log('PASS: German dictation, revised interim results, appending, text limit, stop, denied permission, timeout cleanup and ignored callbacks after disposal.');
}finally{await rm(dir,{recursive:true,force:true});}
