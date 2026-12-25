// Datenprüfungen ohne Server, ohne Netz und ohne KI: BLS, Purine, Kalorienformel, Nährwertrechnung, Zutatenwechsel.
// Aufruf: npx tsx tests/data.mjs
import assert from 'node:assert/strict';
import raw from '../data/foods-data.ts';
import purines from '../data/purines-data.ts';
import {calories,profileSchema,daySchema,foodSchema,recipeNutrients,dailyNutrients} from '../lib/nutrition.ts';
import {photoIngredients,shiftReplacements} from '../lib/photo-analysis.ts';
const profile={name:'Test',age:30,weight:80,height:180,sex:'male',activity:'1.4',goal:'maintain',appetite:'large',tendency:'hard',diet:'vegan',special:'no',notes:''};
assert.equal(calories(profile).target,2492);
assert.equal(calories({...profile,tendency:'easy'}).target,2492);
assert.equal(calories({...profile,special:'yes'}),null);
assert.equal(calories({...profile,sex:'none'}),null);
assert.equal(profileSchema.safeParse({...profile,age:12}).success,false);
assert.equal(daySchema.safeParse('2026-02-31').success,false);
const foods=raw;
assert.equal(foods.length,7140);
assert.equal(new Set(foods.map(f=>f.id)).size,7140);
for(const food of foods){const p=foodSchema.safeParse(food);assert.ok(p.success,food.id+': '+JSON.stringify(p.error?.issues));}
assert.equal(foods.filter(x=>['X','Y'].includes(x.categoryCode)).length,2050);
assert.equal(purines.records.length,477);
assert.equal(purines.records.filter(x=>x.unit==='mg/100ml').length,15);
assert.ok(purines.records.some(x=>x.purines===null&&x.purinesQualifier==='notDetected'));
const oats=foodSchema.parse(foods.find(f=>f.id==='C133000'));
assert.equal(oats.nutrients.kcal,348);
assert.equal(recipeNutrients([{food:oats,grams:150}],2).kcal,261);
assert.equal(recipeNutrients([{food:{...oats,nutrients:{...oats.nutrients,protein:null}},grams:150}],2).protein,null);
assert.equal(dailyNutrients([{kcal:100},{kcal:200,nutrients:{protein:20}}]).protein.missing,1);
assert.equal(dailyNutrients([{kcal:100},{kcal:200,nutrients:{protein:20}}]).protein.value,20);
// Zutatenwechsel: ein ersetzter KI-Vorschlag traegt die BLS-Werte und behaelt die Menge.
const analysis={name:'Frühstück',notes:'',items:[
 {name:'Mischweizenbrot',grams:60,kcalPer100g:245,proteinPer100g:8.5,fatPer100g:3.2,carbsPer100g:45.1},
 {name:'Butter',grams:10,kcalPer100g:741,proteinPer100g:0.7,fatPer100g:82,carbsPer100g:0.6}]};
const plain=photoIngredients(analysis,'description');
assert.equal(plain[0].food.source.id,'description-estimate');
const swapped=photoIngredients(analysis,'description',{0:oats});
assert.equal(swapped[0].food.id,'C133000');
assert.equal(swapped[0].food.source.id,oats.source.id);
assert.equal(swapped[0].grams,60);
assert.equal(swapped[0].food.nutrients.kcal,348);
assert.equal(swapped[1].food.source.id,'description-estimate');
assert.equal(swapped[1].grams,10);
assert.equal(recipeNutrients(swapped).kcal,348*0.6+741*0.1);
assert.deepEqual(shiftReplacements({0:oats,2:oats},0),{1:oats});
assert.deepEqual(shiftReplacements({0:oats,2:oats},3),{0:oats,2:oats});
console.log('PASS: calorie formula, 7140 validated foods, 2050 dishes, 477 purine entries, missing semantics, portion math, ingredient swap.');
