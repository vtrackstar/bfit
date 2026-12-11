import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildReviewPlan,fingerprint} from "./catalog-review-plan.mjs";
const data=JSON.parse(readFileSync(new URL("./source-reviewed-foods.draft.json",import.meta.url),"utf8"));
const plan=buildReviewPlan(data);assert.equal(plan.counts.records,179);assert.equal(plan.counts.eligible,0);assert.equal(plan.counts.new,179);assert.ok(plan.rows.every(r=>r.releaseAdmission===false&&Object.values(r.checks).every(v=>v==="pending")));
assert.equal(buildReviewPlan(data,plan).counts.unchanged,179);
const edited=structuredClone(data);edited.records[0].food.nutrients.kcal+=1;
const next=buildReviewPlan(edited,plan);assert.equal(next.counts.changed,1);assert.equal(next.counts.unchanged,178);assert.notEqual(next.catalogFingerprint,plan.catalogFingerprint);
const provenance=structuredClone(data);provenance.records[0].reviewedOn="2026-12-10";assert.equal(buildReviewPlan(provenance,plan).counts.changed,1);
const removed=structuredClone(data);removed.records.pop();assert.equal(buildReviewPlan(removed,plan).counts.removed,1);
assert.equal(fingerprint({b:2,a:1}),fingerprint({a:1,b:2}));assert.notEqual(fingerprint([1,2]),fingerprint([2,1]));
for(const mutate of [d=>d.releaseAdmission=true,d=>d.records[0].reviewStatus="approved",d=>d.records[0].food.source.kind="fixture",d=>d.records[0].food.source.kind="user-estimate",d=>d.records[0].sourceUrl="http://example.com",d=>d.records[0].reviewedOn="2026-02-30",d=>d.records.push({...d.records[0],food:{...d.records[0].food,version:"new"}})]){
 const copy=structuredClone(data);mutate(copy);assert.throws(()=>buildReviewPlan(copy));
}
const fabricated=structuredClone(plan);fabricated.rows[0].checks["distribution-rights"]="approved";assert.equal(buildReviewPlan(data,fabricated).rows[0].checks["distribution-rights"],"pending");
console.log("Held catalog review plan: 179 records, zero eligible; changed values/provenance invalidate exact record fingerprint");
