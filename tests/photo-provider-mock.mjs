// Only an explicitly launched, isolated test server may load this fixture.
if(process.env.ESSKOMPASS_PHOTO_TEST!=='1'||(process.env.OPENAI_API_KEY!=='photo-test-key'&&process.env.OPENCODE_API_KEY!=='photo-test-key'))throw new Error('Photo mock requires an isolated test server.');
const originalFetch=globalThis.fetch;
globalThis.fetch=async(input,options)=>{
 const expected=process.env.PHOTO_AI_PROVIDER==='opencode'?'https://opencode.ai/zen/v1/responses':'https://api.openai.com/v1/responses';
 if(String(input)!==expected){if(String(input).startsWith('https://'))throw new Error('Unexpected provider request in isolated test');return originalFetch(input,options);}
 const request=JSON.parse(options.body),hint=request.input[0].content[0].text;
 if(hint.includes('slow-fixture'))await new Promise(resolve=>setTimeout(resolve,800));
 const value=hint.includes('no-food-fixture')?{name:'Kein Essen',notes:'Auf diesem Foto sind keine Speisen erkennbar.',items:[]}:{name:'Reis mit Gemüse',notes:'Portionsgröße und Zubereitung geschätzt. Bitte prüfen.',items:[{name:'Reis, gekocht',grams:200,kcalPer100g:130,proteinPer100g:2.7,fatPer100g:.3,carbsPer100g:28},{name:'Gemüse',grams:150,kcalPer100g:40,proteinPer100g:2,fatPer100g:1,carbsPer100g:6}]};
 return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(value)}]}]});
};
