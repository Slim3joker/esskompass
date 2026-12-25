import fs from 'node:fs';
import foods from '../data/foods-data.ts';
const groups=[],used=new Set();
const sources={
 veg:{sourceName:'FDA: Portionsgewichte, gerundet',sourceUrl:'https://www.fda.gov/food/nutrition-food-labeling-and-critical-foods/nutrition-information-raw-vegetables'},
 egg:{sourceName:'Health Canada: essbares Eigewicht',sourceUrl:'https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/nutrient-data/table-7-eggs-egg-dishes-nutrient-value-some-common-foods-2008.html'},
 fish:{sourceName:'iglo-Beispiel: 450 g / 15 Stück',sourceUrl:'https://www.iglo.at/iglo-produkte/fisch/fischstaebchen/msc-15-fischstabchen'},
 app:{sourceName:'Esskompass: grober Alltags-Schätzwert',sourceUrl:''}
};
function add(id,label,amount,ids,source='app',aliases=''){
 if(typeof ids==='function')ids=foods.filter(ids).map(f=>f.id);
 if(!ids.length)throw new Error('Empty group: '+id);
 for(const key of ids){if(!foods.some(f=>f.id===key))throw new Error('Unknown food: '+key);if(used.has(key))throw new Error('Duplicate: '+key);used.add(key);}
 groups.push({ids,aliases,portion:{id,label,amount,basis:'100g',estimated:true,...sources[source]}});
}
add('tomato','Tomate',150,['G561100'],'veg');
add('cucumber','Gurke',300,['G520100'],'veg','Salatgurke');
add('pepper','Paprika',150,['G541100','G542100','G543100'],'veg');
add('carrot','Möhre',80,['G620100'],'veg','Karotte');
add('onion','Zwiebel',150,['G480100'],'veg');
add('zucchini','Zucchini',200,['G582100'],'veg');
add('mushroom','Champignon',17,['K701100'],'veg');
add('radish','Radieschen',12,['G691100'],'veg');
add('cauliflower','Blumenkohl (Kopf)',600,['G311100'],'veg');
add('cabbage','Weißkohl (Kopf)',1000,['G342100'],'veg');
add('celery','Selleriestange',55,['G220100'],'veg');
add('asparagus','Spargelstange',19,['G450100'],'veg');
add('sweet-potato','Süßkartoffel',130,['K420100'],'veg');
add('potato-raw','Kartoffel',150,['K110100'],'veg');
add('potato-cooked','Kartoffel',150,['K110132','K110143','K110162','K110142','K110182']);
add('egg-raw','Ei',50,['E111100'],'app','Eier rohes Ei');
add('egg-boiled','gekochtes Ei',50,['E111132','E107122'],'egg','Ei Eier gekochtes Ei gekochte Eier');
add('egg-fried','Spiegelei',46,['Y710142','Y710162','E111182'],'egg','Spiegeleier gebratenes Ei Eier');
add('egg-baked','Ei',50,['E111162'],'app','Eier');
add('yolk','Eigelb',17,['E112100','E112132'],'egg');
add('white','Eiweiß',33,['E113100','E113132','E108122'],'egg','Eiklar');
add('fish-finger','Fischstäbchen',30,['T930100','T930182','T930162','Y695112'],'fish');
add('apple','Apfel',150,['F110100','F120100']);
add('banana','Banane (ohne Schale)',120,['F503100']);
add('pear','Birne',160,['F130100']);
add('orange','Orange (ohne Schale)',150,['F603100']);
add('mandarin','Mandarine (ohne Schale)',70,['F606100','F607100','F608100','F609100']);
add('kiwi','Kiwi (ohne Schale)',75,['F514100']);
add('peach','Pfirsich (ohne Stein)',150,['F203100']);
add('nectarine','Nektarine (ohne Stein)',140,['F202100']);
add('apricot','Aprikose (ohne Stein)',40,['F201100']);
add('plum','Pflaume (ohne Stein)',40,['F220100','F223100']);
add('strawberry','Erdbeere',15,['F301100']);
add('cherry','Kirsche (ohne Stein)',5,['F211100','F212100']);
add('grape','Weintraube',5,['F310100','F311100','F312100']);
add('berries','Handvoll',50,['F302100','F303100','F304100','F321100','F322100','F323100']);
add('avocado','Avocado (Fruchtfleisch)',150,['F502100']);
add('mango','Mango (Fruchtfleisch)',250,['F516100']);
add('lemon','Zitrone (ohne Schale)',60,['F601100']);
add('lime','Limette (ohne Schale)',45,['F602100']);
add('eggplant','Aubergine',300,['G510100']);
add('garlic','Knoblauchzehe',3,['G490100']);
add('spring-onion','Lauchzwiebel',20,['G482100','G486100']);
add('shallot','Schalotte',30,['G485100']);
add('kohlrabi','Kohlrabi (geschält)',200,['G331100']);
add('roll','Brötchen',60,f=>f.id.startsWith('B')&&/brötchen/i.test(f.name));
add('crispbread','Scheibe Knäckebrot',12,f=>f.id.startsWith('B')&&/knäckebrot/i.test(f.name));
add('toast','Scheibe Toast',25,f=>f.id.startsWith('B')&&/toastbrot/i.test(f.name));
add('baguette','Scheibe Baguette',25,f=>f.id.startsWith('B')&&/baguette/i.test(f.name)&&!used.has(f.id));
add('bread','Scheibe Brot',50,f=>f.id.startsWith('B')&&/brot/i.test(f.name)&&!/fladen|knusper/.test(f.name.toLowerCase())&&!used.has(f.id));
add('croissant','Croissant',60,['D771600']);
add('frikadelle','Frikadelle',100,['Y036122','Y036410','Y036610','Y396512','Y240222']);
add('wiener','Würstchen',60,['W211200','W211300','W211332']);
add('bratwurst','Bratwurst',100,['W222100','W222172','W222182','W222700','W222772','W222782']);
add('potato-dumpling','Kartoffelkloß',100,['X677042','X673612','X673042']);
add('bread-dumpling','Semmelknödel',100,['E606032','E606022','E606232','X980112']);
add('pancake','Pfannkuchen',80,['Y891062']);
fs.writeFileSync(new URL('../data/portions-data.json',import.meta.url),JSON.stringify({version:1,reviewed:'2026-09-13',note:'Separate approximate portion weights; BLS nutrient values are unchanged. Only explicitly matched food IDs receive suggestions. Weights refer to the edible part. FDA weights rounded, cucumber/cabbage/cauliflower scaled to a whole piece; other app values are explicit rough estimates. Generic prepared fish fingers use the 30 g product example approximately.',groups},null,2)+'\n');
console.log(groups.length+' portion groups for '+used.size+' food entries.');
