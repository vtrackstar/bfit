import assert from "node:assert/strict";
import {reviewPortions} from "./usda-portion-review.mjs";
import {readFileSync} from "node:fs";
import {scaleFood} from "./nutrition-core.mjs";
const hash="b80817294b8850530aaedf2e515c02593b1824f763a0ff356e5c2081643e6fd0";
const record={reviewStatus:"hold",releaseAdmission:false,archiveSha256:hash,food:{id:"usda-1",version:"fixture",name:"Fictional food",state:"cooked",source:{kind:"reference",record:"Synthetic source",revision:"Synthetic"},basisGrams:100,nutrients:{kcal:100,protein_g:5},portions:[]}};
const row={id:"10",fdc_id:"1",measure_unit_id:"9999",amount:"0.5",modifier:"cup, chopped",gram_weight:"70",footnote:"",portion_description:""};
const r=reviewPortions(record,[row],["10"]);assert.equal(r.releaseAdmission,false);assert.match(r.food.version,/^fixture-p-[a-f0-9]{24}$/);assert.equal(r.food.portions[0].label,"0.5 cup, chopped");
assert.equal(scaleFood(r.food,1,"srp-10").grams,70);assert.equal(scaleFood(r.food,2,"srp-10").nutrients.kcal,140);assert.equal(record.food.portions.length,0);
assert.throws(()=>scaleFood(r.food,1,"cup"));
for(const patch of [{fdc_id:"2"},{measure_unit_id:"1000"},{amount:""},{amount:"0"},{gram_weight:"0"},{gram_weight:"NaN"},{modifier:""},{footnote:"needs interpretation"},{portion_description:"additional details"}])assert.throws(()=>reviewPortions(record,[{...row,...patch}],["10"]));
assert.throws(()=>reviewPortions(record,[row,row],["10"]));assert.throws(()=>reviewPortions(record,[row],["11"]));assert.throws(()=>reviewPortions(record,[row],["10","10"]));
assert.throws(()=>reviewPortions({...record,releaseAdmission:true},[row],["10"]));
console.log("SR Legacy portion review: exact measured amounts, no inferred cup/volume conversion, unknown qualifiers held");

const load=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),"utf8"));
const data=load("./usda-portion-evidence.draft.json"),catalog=load("./source-reviewed-foods.draft.json");
const foods=new Map(catalog.records.map(r=>[r.food.id,r])),seen=new Set();
assert.equal(data.releaseAdmission,false);assert.equal(data.groups.length,101);
assert.deepEqual(data.counts,{foods:101,sourceRows:312,selectedPortionCandidates:197,foodsWithCandidates:83,heldOtherRows:115});
let total=0,selected=0,covered=0;
const candidates=new Map();
for(const group of data.groups){
 const record=foods.get("usda-"+group.fdcId);assert.ok(record);
 assert.equal(record.food.version,group.foodVersion);assert.equal(record.food.portions.length,0);
 assert.equal(record.archiveSha256,data.archiveSha256);
 const rows=group.options.map(o=>o.source);total+=rows.length;
 for(const row of rows){assert.ok(!seen.has(row.id));seen.add(row.id);}
 assert.deepEqual(group.selectedIds,group.options.filter(o=>o.review==="candidate").map(o=>o.source.id));
 if(group.selectedIds.length){
  covered++;selected+=group.selectedIds.length;
  const reviewed=reviewPortions(record,rows,group.selectedIds);assert.equal(reviewed.releaseAdmission,false);
  for(const p of reviewed.food.portions){const original=rows.find(r=>"srp-"+r.id===p.id);assert.equal(p.label,original.amount+" "+original.modifier.trim());assert.equal(scaleFood(reviewed.food,1,p.id).grams,Number(original.gram_weight));}
  candidates.set(group.fdcId,reviewed.food);
 }
}
assert.equal(total,312);assert.equal(selected,197);assert.equal(covered,83);
const get=(fid,label)=>candidates.get(fid).portions.find(p=>p.label===label);
assert.equal(get(167761,"1 cup, pulp").grams,225);
assert.equal(get(167762,"1 cup, halves").grams,152);
assert.equal(get(167762,"1 cup, sliced").grams,166);
assert.equal(get(167762,"1 cup, whole").grams,144);
assert.equal(get(168199,'10 slices (1/4" thick)').grams,53);
assert.equal(get(172470,"2 tbsp").grams,32);
assert.equal(scaleFood(candidates.get(172470),0.5,get(172470,"2 tbsp").id).grams,16);
console.log("312 official USDA portion rows retained; 197 provisional options across 83 foods; no public admission");

assert.equal(reviewPortions(record,[row],["10"]).food.version,r.food.version);
assert.notEqual(reviewPortions(record,[{...row,gram_weight:"71"}],["10"]).food.version,r.food.version);
assert.notEqual(reviewPortions(record,[{...row,modifier:"cup, sliced"}],["10"]).food.version,r.food.version);
assert.notEqual(reviewPortions(record,[row],[]).food.version,r.food.version);
