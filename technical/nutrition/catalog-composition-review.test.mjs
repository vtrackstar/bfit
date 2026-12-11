import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {gzipSync} from "node:zlib";
import {describeFood} from "./food-search.mjs";
import {composeHeldReview} from "./catalog-composition-review.mjs";
import {fingerprint} from "./catalog-review-plan.mjs";
import {scaleFood} from "./nutrition-core.mjs";
const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),"utf8"));
const catalog=read("./source-reviewed-foods.draft.json"),portions=read("./usda-portion-evidence.draft.json"),before=fingerprint(catalog);
const r=composeHeldReview(catalog,portions);assert.equal(r.releaseAdmission,false);assert.equal(r.plan.counts.records,185);assert.equal(r.plan.counts.changed,83);assert.equal(r.plan.counts.unchanged,102);assert.equal(r.plan.counts.eligible,0);
assert.equal(r.counts.selectedPortionCandidates,197);assert.equal(fingerprint(catalog),before);
assert.ok(r.records.every(x=>x.releaseAdmission===false&&x.reviewStatus==="hold"));assert.equal(r.records.filter(x=>x.food.portions?.length).length,83);
const strawberry=r.records.find(x=>x.food.id==="usda-167762");
const sliced=strawberry.food.portions.find(p=>p.label==="1 cup, sliced");
assert.equal(scaleFood(strawberry.food,0.5,sliced.id).grams,83);
assert.equal(composeHeldReview(catalog,portions,r.plan).plan.counts.unchanged,185);
for(const mutate of [p=>p.releaseAdmission=true,p=>p.groups.pop(),p=>p.groups[0].foodVersion="wrong",p=>p.groups[0].selectedIds.pop(),p=>p.counts.selectedPortionCandidates++,p=>p.groups[0].options[0].source.fdc_id="1",p=>p.groups[0].options[0].source.id=p.groups[1].options[0].source.id]){
 const copy=structuredClone(portions);mutate(copy);assert.throws(()=>composeHeldReview(catalog,copy));
}
const changed=structuredClone(portions),g=changed.groups.find(g=>g.selectedIds.length>0),row=g.options.find(o=>o.source.id===g.selectedIds[0]);row.source.gram_weight=String(Number(row.source.gram_weight)+1);
const next=composeHeldReview(catalog,changed,r.plan);assert.equal(next.plan.counts.changed,1);assert.equal(next.plan.counts.eligible,0);assert.notEqual(next.portionEvidenceFingerprint,r.portionEvidenceFingerprint);
console.log("Held combined catalog review: 185 records, 83 with 197 portion candidates, zero eligible; exact version and evidence changes detected");

assert.equal(r.plan.rows.filter(x=>x.distributionEvidence.status==="documented-source-license").length,101);
// Measure candidate-only data in memory. No artifact is written or made available to the app.
const compact=JSON.stringify(r.records.map(x=>describeFood(x.food).food));
const full=JSON.stringify({catalog,portions});
const bytes=x=>Buffer.byteLength(x,"utf8");
const rawBytes=bytes(compact),gzipBytes=gzipSync(compact).length,reviewBytes=bytes(full);
assert.ok(rawBytes<reviewBytes);
assert.ok(!compact.includes("sourceAcquisitionRun")&&!compact.includes("sourceEvidence")&&!compact.includes("historicalMacros"));
console.log("CATALOG_RESOURCE_CANDIDATE "+JSON.stringify({records:r.records.length,rawBytes,gzipBytes,reviewBytes,releaseAdmission:false}));
