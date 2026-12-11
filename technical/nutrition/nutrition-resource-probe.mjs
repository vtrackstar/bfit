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
