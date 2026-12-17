import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {findFoods,describeFood,searchPage,recentFoods} from "./food-search.mjs";
import {scaleFood,scaleServing} from "./nutrition-core.mjs";
const data=JSON.parse(readFileSync(new URL("./source-reviewed-foods.draft.json",import.meta.url),"utf8"));
assert.equal(data.releaseAdmission,false);assert.equal(data.records.length,211);
const foods=data.records.map(r=>{assert.equal(r.releaseAdmission,false);assert.equal(r.reviewStatus,"hold");return r.food;});
assert.equal(findFoods(foods,"cilantro lime white rice")[0].food.id,"chipotle-white-rice");
assert.ok(findFoods(foods,"banana raw").some(x=>x.food.id==="usda-173944"));
assert.equal(findFoods(foods,"CHIPOTLE chicken")[0].food.id,"chipotle-chicken");
assert.equal(findFoods(foods,"zz-no-such-food-zz").length,0);
assert.equal(findFoods(foods,"",3).length,3);
assert.throws(()=>findFoods([...foods,foods[0]],""));
assert.ok(describeFood(foods[0]).detail.includes("Raw"));
assert.equal(scaleFood(foods[0],100,"g").nutrients.kcal,89);
const chicken=foods.find(f=>f.id==="chipotle-chicken");
assert.equal(scaleServing(chicken,0.5,"serving").nutrients.protein_g,16);
assert.throws(()=>scaleServing(chicken,4,"oz"));
console.log("Held food candidate and search validation passed; no public food admission");

const recents=[foods[5],foods[0],foods[2]];
assert.deepEqual(searchPage(recents,"",{order:"input"}).rows.map(x=>x.food.id),recents.map(x=>x.id));
const page=searchPage(foods,"",{limit:3,offset:3});assert.equal(page.total,211);assert.equal(page.rows.length,3);assert.equal(page.hasMore,true);assert.equal(page.rows[0].food.id,findFoods(foods,"",6)[3].food.id);
assert.equal(searchPage(foods,"",{limit:3,offset:208}).hasMore,false);assert.throws(()=>searchPage(foods,"",{offset:-1}));

assert.equal(findFoods(foods,"burrito tortilla")[0].food.nutrients.kcal,320);
assert.equal(findFoods(foods,"chips regular")[0].food.nutrients.kcal,540);

const cfa=data.records.filter(r=>r.food.id.startsWith("cfa-"));
assert.equal(cfa.length,15);assert.equal(new Set(cfa.map(r=>r.historicalFastFoodRow)).size,15);
assert.equal(cfa.filter(r=>Object.keys(r.historicalMacros).every(k=>r.historicalMacros[k]===r.food.nutrients[k])).length,12);
const grilled=cfa.find(r=>r.food.id==="cfa-grilled-nuggets-12").food;
assert.equal(scaleServing(grilled,1,"serving").nutrients.protein_g,38);
assert.throws(()=>scaleServing(grilled,12,"piece"));
assert.equal(findFoods(foods,"waffle fries medium")[0].food.nutrients.kcal,420);
assert.equal(cfa.find(r=>r.food.id==="cfa-spicy-deluxe-pepper-jack").reviewStatus,"hold");

const panda=data.records.filter(r=>r.food.id.startsWith("panda-"));
assert.equal(panda.length,13);
assert.deepEqual(panda.map(r=>r.historicalFastFoodRow),Array.from({length:13},(_,i)=>73+i));
assert.equal(panda.filter(r=>Object.keys(r.historicalMacros).every(k=>r.historicalMacros[k]===r.food.nutrients[k])).length,13);
const greens=panda.find(r=>r.food.id==="panda-super-greens-base").food;
assert.equal(greens.nutrients.kcal,180);assert.ok(greens.basis.label.includes("10 oz"));
const rangoon=panda.find(r=>r.food.id==="panda-cream-cheese-rangoon-3").food;
assert.equal(scaleServing(rangoon,1,"serving").nutrients.kcal,190);
assert.throws(()=>scaleServing(rangoon,3,"piece"));
assert.ok(findFoods(foods,"panda orange chicken")[0].food.basis.label.includes("6.2 oz"));

const firstwatch=data.records.filter(r=>r.food.id.startsWith("firstwatch-"));
assert.equal(firstwatch.length,8);assert.deepEqual(firstwatch.map(r=>r.historicalFastFoodRow),Array.from({length:8},(_,i)=>52+i));
assert.equal(firstwatch.filter(r=>Object.keys(r.historicalMacros).every(k=>r.historicalMacros[k]===r.food.nutrients[k])).length,8);
assert.equal(findFoods(foods,"first watch power wrap")[0].food.nutrients.protein_g,37);
assert.equal(scaleServing(firstwatch[0].food,0.5,"serving").nutrients.kcal,625);

const wh=data.records.filter(r=>r.food.id.startsWith("wafflehouse-"));assert.equal(wh.length,7);
assert.deepEqual(wh.map(r=>r.historicalFastFoodRow),Array.from({length:7},(_,i)=>110+i));
assert.equal(wh.filter(r=>Object.keys(r.historicalMacros).every(k=>r.historicalMacros[k]===r.food.nutrients[k])).length,7);
const ids=["scrambled-eggs-2","classic-waffle","white-toast-2","hashbrowns-regular","bacon-3"];
const components=ids.map(id=>wh.find(r=>r.food.id==="wafflehouse-"+id).food.nutrients);
assert.deepEqual(["kcal","fat_g","carbs_g","protein_g","fiber_g","sodium_mg"].map(k=>components.reduce((n,r)=>n+r[k],0)),[1045,53,111,36,6,1921]);

const popeyes=data.records.filter(r=>r.food.id.startsWith("popeyes-"));
assert.equal(popeyes.length,8);assert.deepEqual(popeyes.map(r=>r.historicalFastFoodRow),Array.from({length:8},(_,i)=>86+i));
assert.equal(popeyes.filter(r=>Object.keys(r.historicalMacros).every(k=>r.historicalMacros[k]===r.food.nutrients[k])).length,2);
assert.equal(findFoods(foods,"popeyes tenders 3 pieces")[0].food.nutrients.kcal,390);
const wingstop=data.records.filter(r=>r.food.id.startsWith("wingstop-"));
assert.equal(wingstop.length,8);assert.equal(wingstop.filter(r=>r.historicalComparisonMultiplier>1).length,3);
for(const r of wingstop){
 const actual=scaleServing(r.food,r.historicalComparisonMultiplier,r.food.basis.unit).nutrients;
 assert.ok(Object.keys(r.historicalMacros).every(k=>actual[k]===r.historicalMacros[k]),r.food.id);
}
assert.throws(()=>scaleServing(wingstop[0].food,5,"serving"));
assert.equal(findFoods(foods,"wingstop ranch dip")[0].food.nutrients.sodium_mg,870);

const fl=data.records.filter(r=>r.food.id.startsWith("fairlife-nutrition-plan-"));
assert.equal(fl.length,2);assert.ok(fl.every(r=>r.relatedHistoricalFastFoodRow===94&&r.releaseAdmission===false&&!Object.hasOwn(r,"historicalFastFoodRow")));
assert.equal(findFoods(foods,"fairlife chocolate")[0].food.nutrients.carbs_g,4);
assert.equal(findFoods(foods,"fairlife vanilla")[0].food.nutrients.carbs_g,3);
assert.throws(()=>scaleServing(fl[0].food,340,"mL"));

const official=data.records.filter(r=>r.archiveSha256==="b80817294b8850530aaedf2e515c02593b1824f763a0ff356e5c2081643e6fd0");
assert.equal(official.length,101);assert.ok(official.every(r=>["raw","cooked","as-sold"].includes(r.food.state)&&r.food.basisGrams===100&&r.sourceEvidence.length>0&&[48837760383,48838277754,48838819826].includes(r.sourceAcquisitionRun)));
const fields={1003:"protein_g",1004:"fat_g",1005:"carbs_g",1008:"kcal",1079:"fiber_g",1093:"sodium_mg"};
for(const r of official){
 for(const e of r.sourceEvidence){
  assert.equal(e.fdcId,Number(r.food.id.slice(5)));assert.ok(Object.hasOwn(fields,e.nutrientId));
  const expected=Object.hasOwn(e.qualifiers,"loq")||Object.hasOwn(e.qualifiers,"footnote")||e.rawAmount===""?null:Number(e.rawAmount);
  assert.equal(r.food.nutrients[fields[e.nutrientId]],expected,r.food.id);
 }
 assert.equal(r.releaseAdmission,false);assert.ok(!Object.hasOwn(r,"historicalFastFoodRow"));
}
assert.equal(findFoods(foods,"sapodilla raw")[0].food.nutrients.kcal,83);
assert.equal(findFoods(foods,"soursop raw")[0].food.nutrients.fiber_g,3.3);
assert.equal(data.records[0].priorArchivedReference.food.nutrients.kcal,89);
console.log("101 actual SR Legacy archive records retain source-row evidence; no public admission");

const byId=id=>foods.find(f=>f.id===id);
assert.equal(scaleFood(byId("usda-171477"),100,"g").nutrients.protein_g,31.02);
assert.equal(scaleFood(byId("usda-168878"),100,"g").nutrients.kcal,130);
assert.equal(byId("usda-175167").state,"raw");assert.equal(byId("usda-175168").state,"cooked");
assert.equal(byId("usda-174030").nutrients.kcal,176);assert.equal(byId("usda-174031").nutrients.kcal,217);
assert.equal(byId("usda-169308").nutrients.kcal,112);assert.equal(byId("usda-168486").nutrients.kcal,142);
assert.throws(()=>scaleFood(byId("usda-171265"),240,"mL"));
console.log("Cooked/raw source identities and unsupported volume conversion checked");

assert.equal(byId("usda-168215").state,"raw");assert.equal(byId("usda-168216").state,"cooked");
assert.equal(byId("usda-168199").nutrients.kcal,309);assert.equal(byId("usda-169131").nutrients.kcal,155);
assert.equal(byId("usda-173904").nutrients.kcal,379);assert.equal(byId("usda-173905").nutrients.kcal,71);
assert.equal(byId("usda-170894").nutrients.fat_g,0.39);assert.equal(byId("usda-171304").nutrients.fat_g,5);
assert.equal(byId("usda-172470").nutrients.sodium_mg,17);assert.equal(byId("usda-174266").nutrients.sodium_mg,426);
assert.equal(byId("usda-171971").nutrients.sodium_mg,null);
assert.equal(byId("usda-175180").nutrients.fiber_g,null);

assert.equal(findFoods(foods,"not a food").length,0);
assert.equal(findFoods(foods,"food distribution program").length,0);
assert.equal(findFoods(foods,"reference food").length,0);
assert.equal(findFoods(foods,"yuca raw")[0].food.id,"usda-169985");
assert.equal(findFoods(foods,"yuca cooked").length,0);
assert.equal(findFoods(foods,"guanábana")[0].food.id,"usda-167761");
assert.equal(findFoods(foods,"chikoo")[0].food.id,"usda-167759");
assert.equal(findFoods(foods,"dasheen cooked")[0].food.id,"usda-168486");
assert.equal(findFoods(foods,"chickfila chicken sandwich")[0].food.id,"cfa-chicken-sandwich");
assert.ok(findFoods(foods,"oat not fortified").some(x=>x.food.id==="usda-173904"));
assert.equal(findFoods(foods,"nugget 2").length,0);
assert.ok(findFoods(foods,"banana raw").some(x=>x.food.name==="Bananas, raw"));
assert.ok(findFoods(foods,"apple raw").some(x=>x.food.id==="usda-171688"));
console.log("Word-prefix search and exact-reference alias regression passed; source identities retained");

const counts=["12","120"].map(n=>({...byId("usda-173944"),id:"sample-"+n,name:"Sample nuggets "+n}));
assert.deepEqual(findFoods(counts,"nugget 12").map(r=>r.food.id),["sample-12"]);
assert.deepEqual(findFoods(foods,"chickfila nuggets 12").map(r=>r.food.id).sort(),["cfa-grilled-nuggets-12","cfa-nuggets-12"].sort());

const subway=data.records.filter(r=>r.food.id.startsWith("subway-standard-six-"));
assert.equal(subway.length,6);assert.deepEqual(subway.map(r=>r.relatedHistoricalFastFoodRow),[104,105,106,107,108,109]);
for(const r of subway){assert.equal(r.releaseAdmission,false);assert.ok(!Object.hasOwn(r,"historicalFastFoodRow"));assert.ok(Object.keys(r.historicalReferenceMacros).some(k=>r.historicalReferenceMacros[k]!==r.food.nutrients[k]));assert.throws(()=>scaleServing(r.food,100,"g"));}
const standardTurkey=subway.find(r=>r.food.id.endsWith("oven-roasted-turkey")).food;
assert.equal(scaleServing(standardTurkey,0.5,"serving").nutrients.kcal,235);
assert.equal(scaleServing(standardTurkey,2,"serving").nutrients.protein_g,50);
assert.equal(standardTurkey.basis.label,"1 listed 6-inch sandwich (229 g)");
assert.equal(findFoods(foods,"subway cold cut combo")[0].food.nutrients.kcal,520);
console.log("Six October 2026 standard Subway candidates retained separately from unresolved historical builds");

const rice=byId("usda-168878"),banana=byId("usda-173944"),turkey=foods.find(f=>f.id==="subway-standard-six-oven-roasted-turkey");
const entries=[
 {date:"2026-12-10",item:scaleFood(rice,100,"g")},
 {date:"2026-12-11",item:scaleFood(banana,100,"g")},
 {date:"2026-12-11",item:scaleServing(turkey,1,"serving")},
 {date:"2026-12-09",item:scaleFood(rice,50,"g")},
 {date:"2026-12-11",item:{kind:"note",text:"Fictional meal"}}
];
assert.deepEqual(recentFoods([rice,banana,turkey],entries).map(f=>f.id),[turkey.id,banana.id,rice.id]);
assert.deepEqual(recentFoods([rice,banana,turkey],entries,1).map(f=>f.id),[turkey.id]);
assert.deepEqual(recentFoods([rice,{...banana,version:"new-reference"},turkey],entries).map(f=>f.id),[turkey.id,rice.id]);
assert.deepEqual(recentFoods([rice,{...banana,nutrients:{...banana.nutrients,kcal:90}},turkey],entries).map(f=>f.id),[turkey.id,rice.id]);
assert.deepEqual(recentFoods([rice,banana],entries).map(f=>f.id),[banana.id,rice.id]);
assert.deepEqual(recentFoods([rice,banana,turkey],entries.filter(e=>e.item.food?.id!==banana.id)).map(f=>f.id),[turkey.id,rice.id]);
assert.throws(()=>recentFoods([rice,rice],entries));assert.throws(()=>recentFoods([rice],entries,0));
console.log("Recent food shortcuts derive from existing diary entries; deleted or changed references excluded");

const foundation=data.records.filter(r=>r.archiveSha256==="c3158a5d1b758f56ef20ec76d93603d2bf872e739d51f5f3079e3ef46181351a");
assert.equal(foundation.length,26);
for(const r of foundation){
 assert.equal(r.sourceAcquisitionRun,48862820481);assert.ok(r.food.version.endsWith("-e2047"));assert.equal(r.releaseAdmission,false);assert.equal(r.food.portions.length,0);assert.equal(r.food.basisGrams,100);
 const map={...fields,2047:"kcal"};delete map[1008];
 for(const e of r.sourceEvidence){
  assert.equal(e.fdcId,Number(r.food.id.slice(5)));
  if(!Object.hasOwn(map,e.nutrientId))continue;
  const expected=Object.hasOwn(e.qualifiers,"loq")||Object.hasOwn(e.qualifiers,"footnote")||e.rawAmount===""?null:Number(e.rawAmount);
  assert.equal(r.food.nutrients[map[e.nutrientId]],expected);
 }
}
assert.equal(byId("usda-2646170").nutrients.kcal,106.034);
assert.equal(byId("usda-2646170").state,"raw");
assert.equal(byId("usda-2512381").nutrients.kcal,358.705);
assert.equal(byId("usda-168878").nutrients.kcal,130);
assert.equal(findFoods(foods,"strawberries raw").filter(x=>["usda-167762","usda-2346409"].includes(x.food.id)).length,2);
console.log("26 actual Foundation foods retain explicit energy method and source evidence; no legacy overwrite or public admission");
