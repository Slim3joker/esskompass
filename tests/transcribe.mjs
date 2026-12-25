import assert from 'node:assert/strict';
const {transcribe,whisperConfig,FOOD_PROMPT}=await import('../lib/transcribe.ts');

assert.equal(whisperConfig({}).available,false);
assert.equal(whisperConfig({WHISPER_URL:'http://192.0.2.10:8000/'}).url,'http://192.0.2.10:8000');
assert.equal(whisperConfig({WHISPER_URL:'http://192.0.2.10:8000'}).available,true);
assert.equal(whisperConfig({WHISPER_URL:'http://x/y'}).available,false);
assert.equal(whisperConfig({WHISPER_URL:'ftp://x'}).available,false);
assert.equal(whisperConfig({}).model,'deepdml/faster-whisper-large-v3-turbo-ct2');

const cfg=whisperConfig({WHISPER_URL:'http://192.0.2.10:8000'});
const audio=new Uint8Array([1,2,3,4]);
let seen;
const ok=async(url,opts)=>{seen={url,form:opts.body};return Response.json({text:'  Zwei Brötchen mit Käse  '});};
assert.equal(await transcribe(audio,'audio/webm;codecs=opus',cfg,ok),'Zwei Brötchen mit Käse');
assert.equal(seen.url,'http://192.0.2.10:8000/v1/audio/transcriptions');
assert.equal(seen.form.get('language'),'de');assert.equal(seen.form.get('model'),'deepdml/faster-whisper-large-v3-turbo-ct2');
assert.equal(seen.form.get('prompt'),FOOD_PROMPT);assert.equal(seen.form.get('file').name,'aufnahme.webm');
await transcribe(audio,'audio/mp4',cfg,ok);assert.equal(seen.form.get('file').name,'aufnahme.m4a');

await assert.rejects(()=>transcribe(audio,'audio/webm',whisperConfig({}),ok),e=>e.status===503);
await assert.rejects(()=>transcribe(audio,'video/mp4',cfg,ok),e=>e.status===415);
await assert.rejects(()=>transcribe(new Uint8Array(),'audio/webm',cfg,ok),e=>e.status===400);
await assert.rejects(()=>transcribe(new Uint8Array(10_000_001),'audio/webm',cfg,ok),e=>e.status===413);
await assert.rejects(()=>transcribe(audio,'audio/webm',cfg,async()=>{throw new Error('down');}),e=>e.status===504);
await assert.rejects(()=>transcribe(audio,'audio/webm',cfg,async()=>new Response('x',{status:500})),e=>e.status===502);
await assert.rejects(()=>transcribe(audio,'audio/webm',cfg,async()=>Response.json({text:'  '})),e=>e.status===422);
console.log('transcribe: ok');
