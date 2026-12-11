import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {scaleFood} from "./nutrition-core.mjs";
const load=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),"utf8"));
const data=load("./historical-generic-review.draft.json"),catalog=load("./source-reviewed-foods.draft.json");
const foods=new Map(catalog.records.map(r=>[r.food.id,r]));
assert.equal(data.releaseAdmission,false);assert.equal(data.rows.length,59);
assert.equal(new Set(data.rows.map(r=>r.row)).size,59);
assert.equal(data.counts.completed,0);assert.equal(data.counts.unitUnresolved,59);
for(const row of data.rows){
 assert.equal(row.historicalUnit,null);assert.equal(row.status,"provisional-options-only");assert.equal(row.releaseAdmission,false);
 assert.ok(row.options.length>=1);assert.equal(new Set(row.options.map(o=>o.candidateId)).size,row.options.length);
 for(const option of row.options){
  const record=foods.get(option.candidateId);
  assert.ok(record);assert.equal(record.releaseAdmission,false);assert.equal(record.archiveSha256,data.archiveSha256);
  assert.equal(option.version,record.food.version);assert.equal(option.preparation,record.food.state);
  if(row.row===100){assert.equal(option.comparisonIfGrams,null);continue;}
  const values=scaleFood(record.food,row.quantity,"g").nutrients;
  for(const [k,v] of Object.entries(option.comparisonIfGrams))assert.equal(v,values[k]===null?null:Math.round(values[k]*10000)/10000);
 }
}
for(const [a,b] of [[112,113],[119,120],[148,149],[153,168]])assert.deepEqual(data.rows.find(r=>r.row===a).options,data.rows.find(r=>r.row===b).options);
assert.equal(data.rows.find(r=>r.row===156).options.length,2);
assert.ok(data.rows.find(r=>r.row===48).reason.includes("fat percentage"));
console.log("59 provisional historical options validated; all original units unresolved and no rows marked completed");

assert.equal(data.rows.find(r=>r.row===152).options.length,3);
assert.equal(data.rows.find(r=>r.row===153).options.length,3);
assert.equal(data.rows.find(r=>r.row===68).options.length,3);
assert.deepEqual(data.rows.find(r=>r.row===20).options,data.rows.find(r=>r.row===21).options);
