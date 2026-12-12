import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import {emptyBundle,encodeBundle} from "./nutrition-local-adapter.mjs";
import {scaleFood,note,recipe} from "./nutrition-core.mjs";
import {compactHistory,expandHistory,compareHistory} from "./compact-history-candidate.mjs";
const owner="compact-fixture",food={id:"reference-food",version:"1",name:"Fictional food",state:"cooked",source:{kind:"fixture",record:"sample",revision:"1"},basisGrams:100,nutrients:{kcal:100,protein_g:5,carbs_g:10,fat_g:4},portions:[]};
const old=scaleFood(food,100,"g"),updated=scaleFood({...food,version:"2",nutrients:{...food.nutrients,kcal:110}},100,"g"),meal=recipe([old,updated,note("Unknown ingredient")],2,1,"Mixed meal");
for(const size of [0,10,100,1000,2000]){
 for(const variety of ["repeated","mixed","unique"]){
  const bundle=emptyBundle(owner);
  bundle.nutrition.diary.entries=Array.from({length:size},(_,i)=>({id:"entry-"+i,date:new Date(Date.UTC(2025,0,1+Math.floor(i/5))).toISOString().slice(0,10),meal:"Lunch",item:variety==="repeated"?old:variety==="unique"?note("Unique note "+i):[old,updated,meal,note("Unknown meal")][i%4]}));
  const original=encodeBundle(bundle,owner),start=performance.now(),compact=compactHistory(bundle,owner),encoded=performance.now(),restored=expandHistory(compact,owner),ended=performance.now();
  assert.equal(encodeBundle(restored,owner),original);
  const result=compareHistory(bundle,owner);
  if(size===2000&&variety!=="unique")assert(result.compactBytes<result.originalBytes/2);
  console.log("COMPACT HISTORY "+JSON.stringify({variety,...result,savingsPercent:Math.round(100*(1-result.compactBytes/result.originalBytes)),encodeMs:encoded-start,expandMs:ended-encoded}));
 }
}
const b=emptyBundle(owner);b.nutrition.diary.entries=[old,updated,meal,old].map((item,i)=>({id:"test-"+i,date:"2026-12-11",meal:"Lunch",item}));
const c=compactHistory(b,owner);
assert.equal(c.dictionary.length,3);assert.equal(c.bundle.nutrition.diary.entries[0].ref,c.bundle.nutrition.diary.entries[3].ref);
assert.equal(expandHistory(c,owner).nutrition.diary.entries[1].item.nutrients.kcal,110);
assert.throws(()=>expandHistory(c,"other-owner"));
for(const corrupt of [
 x=>x.bundle.nutrition.diary.entries[0].ref=-1,
 x=>x.bundle.nutrition.diary.entries[0].ref=99,
 x=>x.bundle.nutrition.diary.entries[0].ref=0.5,
 x=>x.dictionary.push(old),
 x=>x.bundle.nutrition.diary.entries[0].id="test-1",
 x=>x.dictionary[0].nutrients.kcal=999,
 x=>x.schema="unknown"
]){const clone=structuredClone(c);corrupt(clone);assert.throws(()=>expandHistory(clone,owner));}
console.log("PASS compact candidate lossless reconstruction, historical versions, unknown values, owner isolation and malformed references; no persistent migration");

import {encodeAdaptiveHistory,decodeAdaptiveHistory} from "./compact-history-candidate.mjs";
for(const kind of ["empty","repeated","unique"]){
 const bundle=emptyBundle(owner);
 if(kind!=="empty")bundle.nutrition.diary.entries=Array.from({length:1000},(_,i)=>({id:"adaptive-"+i,date:new Date(Date.UTC(2025,0,1+Math.floor(i/5))).toISOString().slice(0,10),meal:"Lunch",item:kind==="repeated"?old:note("Unique "+i)}));
 const legacy=encodeBundle(bundle,owner),value=encodeAdaptiveHistory(bundle,owner);
 assert(new TextEncoder().encode(value).length<=new TextEncoder().encode(legacy).length);
 assert.equal(encodeBundle(decodeAdaptiveHistory(value,owner),owner),legacy);
 assert.equal(encodeBundle(decodeAdaptiveHistory(legacy,owner),owner),legacy);
 assert.throws(()=>decodeAdaptiveHistory(value,"wrong-owner"));
 if(kind!=="repeated")assert.equal(value,legacy);
 else assert.equal(JSON.parse(value).schema,"nutrition-history-candidate-1");
}
console.log("PASS adaptive archive never larger than legacy and canonical legacy compatibility");
