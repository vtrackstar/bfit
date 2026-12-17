import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const load=f=>JSON.parse(readFileSync(new URL(f,import.meta.url),"utf8"));
const review=load("./historical-restaurant-review.draft.json"),catalog=load("./source-reviewed-foods.draft.json");
assert.equal(review.releaseAdmission,false);assert.equal(catalog.releaseAdmission,false);
assert.equal(review.rows.length,126);assert.deepEqual(review.rows.map(r=>r.row),Array.from({length:126},(_,i)=>i+6));
const statuses=["direct-compared","count-scaled-compared","composite-compared","pending"],ids=new Map(catalog.records.map(r=>[r.food.id,r]));
assert.equal(ids.size,catalog.records.length);
for(const s of statuses)assert.equal(review.counts[s],review.rows.filter(r=>r.status===s).length);
assert.deepEqual(statuses.map(s=>review.counts[s]),[72,3,1,50]);
const linked=new Set();
for(const row of review.rows){
 assert.ok(statuses.includes(row.status));assert.ok(row.brand);
 if(row.status==="pending"){assert.equal(row.candidate,null);assert.ok(row.reason);}
 else if(row.status==="composite-compared"){assert.equal(row.row,11);assert.equal(row.candidate,null);}
 else{
  assert.ok(ids.has(row.candidate));assert.ok(!linked.has(row.candidate));linked.add(row.candidate);
  const candidate=ids.get(row.candidate);assert.equal(candidate.releaseAdmission,false);assert.equal(candidate.reviewStatus,"hold");
  if(candidate.historicalFastFoodRow!==undefined)assert.equal(candidate.historicalFastFoodRow,row.row);
  assert.equal(row.status==="count-scaled-compared",(candidate.historicalComparisonMultiplier??1)>1);
 }
}
assert.equal(linked.size,75);assert.equal(catalog.records.length,211);
assert.ok(review.rows.filter(r=>r.brand==="Subway").every(r=>r.status==="pending"));
assert.ok(review.rows.filter(r=>r.brand==="Publix").every(r=>r.status==="pending"));
console.log("Historical restaurant review: all 126 rows accounted for; 76 assessed, 50 pending, 211 held food candidates; no public admission");

for(const r of review.rows.filter(r=>r.brand==="Subway")){
 assert.equal(r.status,"pending");assert.equal(r.candidate,null);
 const current=ids.get(r.relatedCurrentCandidate);assert.ok(current);
 assert.equal(current.relatedHistoricalFastFoodRow,r.row);assert.equal(current.releaseAdmission,false);
 assert.ok(!Object.hasOwn(current,"historicalFastFoodRow"));
}

const checked=review.latestSourceChecks;assert.equal(checked.length,4);
const checkedRows=new Set();
for(const source of checked){
 assert.equal(source.releaseAdmission,false);assert.ok(source.sourceUrl.startsWith("https://"));assert.deepEqual(source.pendingRows,review.rows.filter(r=>r.brand===source.brand&&r.status==="pending").map(r=>r.row));
 for(const n of source.pendingRows){assert.ok(!checkedRows.has(n));checkedRows.add(n);assert.equal(review.rows.find(r=>r.row===n).candidate,null);}
}
assert.equal(checkedRows.size,27);
const cane=checked.find(s=>s.brand==="Raising Cane's");
assert.equal(cane.status,"extracted-text-pending-render-and-conflict-review");assert.equal(cane.extractionRun,48849553488);
assert.equal(cane.observedCalorieComparisons.filter(r=>r.pdfKcal!==r.menuKcal).length,3);
assert.equal(cane.observedCalorieComparisons.find(r=>r.item==="Crinkle-Cut Fries").pdfKcal,420);
assert.equal(cane.observedCalorieComparisons.find(r=>r.item==="Crinkle-Cut Fries").menuKcal,400);
console.log("27 pending restaurant rows have current source-access evidence; unresolved chart and menu conflicts remain held");
