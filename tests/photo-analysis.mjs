import assert from 'node:assert/strict';
import {readFile,mkdir,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import ts from 'typescript';
import {recipeNutrients,mealSchema} from '../lib/nutrition.ts';

// Compile only the pure analysis modules for Node; no live API calls or private photos.
const root=resolve('.local-test-data');await mkdir(root,{recursive:true});
const dir=await mkdtemp(join(root,'photo-unit-'));
try{
 for(const name of ['env','photo-analysis','photo-provider','photo-analysis-server']){
  const source=(await readFile(new URL(`../lib/${name}.ts`,import.meta.url),'utf8')).replace('"./photo-analysis"','"./photo-analysis.mjs"').replace('"./photo-provider"','"./photo-provider.mjs"').replace('"./env"','"./env.mjs"');
  await writeFile(join(dir,name+'.mjs'),ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText);
 }
 const {photoAnalysisSchema,photoIngredients,hasAIEstimate}=await import(pathToFileURL(join(dir,'photo-analysis.mjs')));
 const {analyzePhoto,analyzeDescription,validPhoto,readPhotoForm}=await import(pathToFileURL(join(dir,'photo-analysis-server.mjs')));
 const {photoProviderConfig}=await import(pathToFileURL(join(dir,'photo-provider.mjs')));
 assert.equal(photoProviderConfig({OPENCODE_API_KEY:'zen-key'}).provider,'opencode');
 assert.equal(photoProviderConfig({OPENCODE_API_KEY:'zen-key'}).model,'gpt-5.4-mini');
 assert.equal(photoProviderConfig({PHOTO_AI_PROVIDER:'opencode',OPENAI_API_KEY:'must-not-fallback'}).key,'');
 assert.equal(photoProviderConfig({PHOTO_AI_PROVIDER:'openai',OPENAI_API_KEY:'direct-key',OPENCODE_API_KEY:'other-key'}).key,'direct-key');
 assert.throws(()=>photoProviderConfig({PHOTO_AI_PROVIDER:'unknown'}));
 const estimate={name:'Reis mit Gemüse',notes:'Öl und Portionsgröße geschätzt.',items:[{name:'Reis, gekocht',grams:200,kcalPer100g:130,proteinPer100g:2.7,fatPer100g:.3,carbsPer100g:28},{name:'Gemüse',grams:150,kcalPer100g:40,proteinPer100g:null,fatPer100g:1,carbsPer100g:6}]};
 const items=photoIngredients(photoAnalysisSchema.parse(estimate));
 assert.equal(items.reduce((s,i)=>s+i.grams*i.food.nutrients.kcal/100,0),320);
 assert.equal(recipeNutrients(items).kcal,320);assert.equal(recipeNutrients(items).protein,null);
 assert.equal(recipeNutrients(items.map(i=>({...i,grams:i.grams/2}))).kcal,160);
 const persisted=mealSchema.parse({id:'6a4ba583-6c12-4d28-b748-6dd26093e7e3',date:'2026-09-19',name:estimate.name,kind:'Mittagessen',portion:'',kcal:320,nutrients:recipeNutrients(items),ingredients:items});
 assert.equal(JSON.parse(JSON.stringify(persisted)).ingredients[0].food.source.id,'photo-estimate');
 assert.equal(items[1].food.nutrients.protein,null);assert.equal(items[0].food.nutrients.salt,null);
 assert.equal(items[0].food.source.id,'photo-estimate');assert.equal(items[0].food.source.url,'');
 const described=photoIngredients(estimate,'description');assert.equal(described[0].food.source.id,'description-estimate');assert.equal(hasAIEstimate(described),true);assert.equal(recipeNutrients(described).kcal,320);assert.equal(described[0].food.nutrients.salt,null);
 assert.equal(photoAnalysisSchema.safeParse({...estimate,items:[{...estimate.items[0],grams:-1}]}).success,false);
 assert.equal(photoAnalysisSchema.safeParse({...estimate,items:[{...estimate.items[0],kcalPer100g:1001}]}).success,false);
 assert.equal(photoAnalysisSchema.safeParse({...estimate,items:[{...estimate.items[0],grams:5000,kcalPer100g:900}]}).success,false);
 const bytes=Buffer.from([255,216,255,224]);assert.ok(validPhoto(bytes,'image/jpeg'));assert.equal(validPhoto(bytes,'image/png'),false);assert.equal(validPhoto(Buffer.from('not a photo'),'image/jpeg'),false);
 let sent;
 const completed=value=>({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(value)}]}]});
 const fetcher=async(url,opts)=>{assert.equal(url,'https://api.openai.com/v1/responses');sent=JSON.parse(opts.body);return Response.json(completed(estimate));};
 assert.deepEqual(await analyzePhoto(bytes,'image/jpeg','gekocht',{key:'test-only',model:'test-model'},fetcher),estimate);
 assert.equal(sent.store,false);assert.equal(sent.model,'test-model');assert.equal(sent.text.format.strict,true);
 assert.equal(sent.input[0].content[1].image_url,'data:image/jpeg;base64,'+bytes.toString('base64'));
 assert.ok(sent.input[0].content[0].text.includes('gekocht'));
 let gatewayCalls=0;
 assert.deepEqual(await analyzePhoto(bytes,'image/jpeg','',{provider:'opencode',key:'zen-test',model:'gpt-5.4-mini'},async(url,opts)=>{
  gatewayCalls++;assert.equal(url,'https://opencode.ai/zen/v1/responses');assert.equal(opts.headers.Authorization,'Bearer zen-test');assert.equal(opts.redirect,'error');return Response.json(completed(estimate));
 }),estimate);assert.equal(gatewayCalls,1);
 assert.deepEqual(await analyzeDescription('200 g gekochter Reis und 150 g Gemüse',{provider:'opencode',key:'zen-test',model:'gpt-5.4-mini'},async(url,opts)=>{
  const payload=JSON.parse(opts.body);assert.equal(url,'https://opencode.ai/zen/v1/responses');assert.equal(payload.input[0].content.length,1);assert.equal(payload.input[0].content[0].type,'input_text');assert.ok(payload.input[0].content[0].text.includes('200 g'));assert.ok(payload.instructions.includes('Explizite Grammangaben unverändert'));return Response.json(completed(estimate));
 }),estimate);
 const empty={name:'Keine Mahlzeit',notes:'Kein Essen sichtbar.',items:[]};
 assert.deepEqual(await analyzePhoto(bytes,'image/jpeg','',{key:'test',model:'test'},async()=>Response.json(completed(empty))),empty);
 for(const body of [{status:'incomplete',output:[]},{status:'completed',output:[{type:'message',content:[{type:'refusal',refusal:'No'}]}]},completed({...estimate,items:[{...estimate.items[0],grams:-1}]}),{status:'completed',output:[{type:'message',content:[{type:'output_text',text:'bad json'}]}]}]){
  await assert.rejects(()=>analyzePhoto(bytes,'image/jpeg','',{key:'test',model:'test'},async()=>Response.json(body)),e=>e.status===502);
 }
 for(const [upstream,status] of [[400,503],[401,503],[402,503],[403,503],[404,503],[429,429],[500,502]])await assert.rejects(()=>analyzePhoto(bytes,'image/jpeg','',{provider:'opencode',key:'test',model:'test'},async()=>new Response('SECRET UPSTREAM DETAILS',{status:upstream})),e=>e.status===status&&!e.message.includes('SECRET'));
 await assert.rejects(()=>analyzePhoto(bytes,'image/jpeg','',{provider:'opencode',key:'test',model:'test'},async()=>Response.json({error:{type:'CreditsError',message:'Insufficient balance. PRIVATE BILLING URL'}},{status:401})),e=>e.status===503&&e.message.includes('API-Guthaben')&&!e.message.includes('PRIVATE'));
 await assert.rejects(()=>analyzePhoto(bytes,'image/jpeg','',{key:'test',model:'test'},async()=>{throw new Error('offline');}),e=>e.status===504);
 const form=new FormData();form.set('photo',new File([bytes],'meal.jpg',{type:'image/jpeg'}));form.set('hint','200 g');
 const parsed=await readPhotoForm(new Request('http://localhost',{method:'POST',body:form}));assert.equal(parsed.get('hint'),'200 g');assert.equal(parsed.get('photo').size,4);
 await assert.rejects(()=>readPhotoForm(new Request('http://localhost',{method:'POST',headers:{'content-length':'6000000'},body:'x'})),e=>e.status===413);
 const stream=new ReadableStream({start(c){c.enqueue(new Uint8Array(5_100_001));c.close();}});
 await assert.rejects(()=>readPhotoForm(new Request('http://localhost',{method:'POST',body:stream,duplex:'half'})),e=>e.status===413);
 console.log('PASS: photo estimates, units, null nutrients, bounds, source, image payload, structured output, no food, invalid/refused/incomplete output, provider errors, timeout and bounded uploads.');
}finally{await rm(dir,{recursive:true,force:true});}
