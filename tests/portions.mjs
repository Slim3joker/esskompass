import assert from 'node:assert/strict';
import raw from '../data/foods-data.ts';
import definitions from '../data/portions-data.json' with {type:'json'};
import {foodPortions,initialQuantity,quantityFor,quantityLabel} from '../lib/portions.ts';
import {foodSchema,ingredientSchema,recipeSchema,recipeNutrients} from '../lib/nutrition.ts';
const food=id=>foodSchema.parse(raw.find(x=>x.id===id));
for(const group of definitions.groups){assert.ok(group.ids.length,'Empty portion group '+group.portion.id);for(const id of group.ids){assert.ok(raw.some(f=>f.id===id));assert.equal(ingredientSchema.safeParse({food:food(id),...initialQuantity(food(id))}).success,true);}}
const tomato=food('G561100'),p=foodPortions(tomato)[0];
assert.equal(p.amount,150);
const ingredient={food:tomato,grams:300,portion:p};
assert.equal(quantityFor(ingredient.grams,p),2);
assert.equal(recipeNutrients([ingredient]).kcal,tomato.nutrients.kcal*3);
assert.equal(quantityFor(150,foodPortions(food('G520100'))[0]),.5);
assert.equal(foodPortions(food('E111132'))[0].amount,50);
assert.equal(foodPortions(food('Y710142'))[0].amount,46);
assert.equal(foodPortions(food('T930162'))[0].amount,30);
assert.equal(foodPortions(food('X446643')).length,0); // tomato soup is not one tomato
assert.equal(foodPortions(food('D132100')).length,0); // cake is not one fried egg
assert.equal(foodPortions(food('E111500')).length,0); // powdered eggs have no egg count
assert.equal(foodPortions({...tomato,id:'off:12345678'}).length,0);
assert.equal(foodPortions({...tomato,basis:'100ml'}).length,0);
assert.equal(ingredientSchema.safeParse({food:tomato,grams:100}).success,true);
assert.equal(ingredientSchema.safeParse({...ingredient,portion:{...p,amount:0}}).success,false);
assert.equal(ingredientSchema.safeParse({...ingredient,portion:{...p,basis:'100ml'}}).success,false);
const recipe=recipeSchema.parse({id:'0c79ed6b-bc79-4f46-a186-0fe3619a5901',name:'Two tomatoes',servings:2,ingredients:[ingredient]});
const scaled={...recipe.ingredients[0],grams:recipe.ingredients[0].grams/recipe.servings};
assert.equal(quantityFor(scaled.grams,scaled.portion),1);
assert.ok(quantityLabel(scaled).includes('150 g'));
assert.equal(recipeSchema.parse(JSON.parse(JSON.stringify(recipe))).ingredients[0].portion.amount,150);
console.log('PASS: portion mappings, exclusions, fractional counts, macros, legacy entries, validation, persistence and recipe scaling.');
