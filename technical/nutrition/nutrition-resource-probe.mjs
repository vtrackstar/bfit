// Diagnostic only: no personal data, no write/network operations or production capacity claim.
import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import {emptyBundle,encodeBundle,decodeBundle} from "./nutrition-local-adapter.mjs";
import {scaleServing,note} from "./nutrition-core.mjs";
const owner="resource-fixture",food={id:"test-food",version:"1",name:"Sample food",state:"prepared",source:{kind:"fixture",record:"sample",revision:"1"},basis:{amount:1,unit:"serving",label:"1 serving"},nutrients:{kcal:100,protein_g:5,carbs_g:10,fat_g:4}};
for(const size of [10,100,500,1000]){
 const bundle=emptyBundle(owner);
 bundle.nutrition.diary.entries=Array.from({length:size},(_,i)=>({id:"sample-"+i,date:new Date(Date.UTC(2026,0,1+Math.floor(i/5))).toISOString().slice(0,10),meal:"Lunch",item:i%5===0?note("Sample food note"):scaleServing(food,1,"serving")}));
 const sample=[];
 let bytes=0;
 for(let k=0;k<5;k++){
  const t0=performance.now(),encoded=encodeBundle(bundle,owner),t1=performance.now(),restored=decodeBundle(encoded,owner),t2=performance.now();
  bytes=new TextEncoder().encode(encoded).length;assert.equal(restored.nutrition.diary.entries.length,size);
  sample.push({encodeMs:t1-t0,decodeMs:t2-t1});
 }
 const median=k=>Number(sample.map(v=>v[k]).sort((a,b)=>a-b)[2].toFixed(3));
 console.log("NUTRITION RESOURCE PROBE "+JSON.stringify({entries:size,bytes,medianEncodeMs:median("encodeMs"),medianDecodeMs:median("decodeMs"),samples:5}));
}
console.log("Synthetic Node timings only; no device battery, transaction, quota or production throughput measured.");

 // Simulate a heavier mixed history, then verify that a rejected capacity
 // mutation does not replace the previously committed record.
import {decision} from "./nutrition-local-adapter.mjs";
import {recipe} from "./nutrition-core.mjs";
const ingredient=scaleServing(food,1,"serving");
const rich=recipe(Array.from({length:8},()=>ingredient),4,1,"Synthetic mixed meal");
const makeHistory=size=>{
 const b=emptyBundle(owner);b.nutrition.diary.entries=Array.from({length:size},(_,i)=>({id:"history-"+i,date:new Date(Date.UTC(2026,0,1+Math.floor(i/5))).toISOString().slice(0,10),meal:"Lunch",item:i%10===0?rich:i%5===0?note("Synthetic note"):ingredient}));return b;
};
let lo=0,hi=5001;
while(hi-lo>1){const mid=Math.floor((lo+hi)/2);try{encodeBundle(makeHistory(mid),owner);lo=mid;}catch(e){assert.match(e.message,/capacity|invalid-diary/);hi=mid;}}
const atLimit=makeHistory(lo),value=encodeBundle(atLimit,owner);
const storage=new Map([["bfit-nutrition-v1:"+owner,value],["workout-sentinel","unchanged"]]);
const facade={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)};
const start=performance.now();
const result=decision({owner,expectedBundleRevision:0,command:{type:"diary",action:{type:"add",entry:{id:"over-limit",date:"2026-12-11",meal:"Lunch",item:rich}}}})(facade);
assert.equal(result.ok,false);assert.equal(storage.get("bfit-nutrition-v1:"+owner),value);assert.equal(storage.get("workout-sentinel"),"unchanged");
assert.equal(decodeBundle(value,owner).nutrition.diary.entries.length,lo);
console.log("MIXED HISTORY CAPACITY "+JSON.stringify({entries:lo,approxDaysAtFiveEntriesPerDay:lo/5,bytes:new TextEncoder().encode(value).length,rejectedSaveMs:performance.now()-start,existingRecordsPreserved:true,scope:"Synthetic adapter boundary only"}));

import {nutritionCapacity} from "./nutrition-local-adapter.mjs";
assert.equal(nutritionCapacity(emptyBundle(owner),owner).level,"normal");
assert.equal(nutritionCapacity(makeHistory(Math.floor(lo*0.8)),owner).level,"approaching");
assert.equal(nutritionCapacity(atLimit,owner).level,"near-limit");
console.log("PASS local capacity advisory thresholds");
