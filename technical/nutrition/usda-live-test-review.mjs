// Technical source consistency gate for owner device-test candidates, not publication authority.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {buildReviewPlan,fingerprint} from "./catalog-review-plan.mjs";
import {searchPage} from "./food-search.mjs";
import {scaleFood} from "./nutrition-core.mjs";
import {composeHeldReview} from "./catalog-composition-review.mjs";
const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),"utf8"));
const catalog=read("./source-reviewed-foods.draft.json"),portions=read("./usda-portion-evidence.draft.json");
const plan=buildReviewPlan(catalog),licensed=new Set(plan.rows.filter(r=>r.distributionEvidence.status==="documented-source-license").map(r=>r.id));
let fields=0,unknown=0;
for(const r of catalog.records.filter(r=>licensed.has(r.food.id))){
 const f=r.food,foundation=r.energyMethod==="Atwater general factor (2047)";
 assert.equal(f.basisGrams,100);assert.equal(f.source.kind,"reference");assert.equal(r.releaseAdmission,false);
 assert.ok(f.name.trim()&&f.state);
 const ids={kcal:foundation?2047:1008,protein_g:1003,carbs_g:1005,fat_g:1004,fiber_g:1079,sodium_mg:1093};
 const seen=new Set();
 for(const e of r.sourceEvidence){assert.equal(e.fdcId,Number(f.id.slice(5)));assert.ok(!seen.has(e.nutrientId));seen.add(e.nutrientId);}
 for(const [key,id] of Object.entries(ids)){
  const e=r.sourceEvidence.find(e=>e.nutrientId===id);
  const expected=!e||e.rawAmount===""||Object.hasOwn(e.qualifiers,"loq")||Object.hasOwn(e.qualifiers,"footnote")?null:Number(e.rawAmount);
  assert.ok(expected===null||Number.isFinite(expected)&&expected>=0);
  assert.equal(f.nutrients[key],expected,f.id+" "+key);
  fields++;if(expected===null)unknown++;
 }
}
const composed=composeHeldReview(catalog,portions);
assert.equal(composed.plan.counts.eligible,0);
const candidates=composed.records.filter(r=>licensed.has(r.food.id)).map(r=>r.food);
const holdIds=new Set(["usda-169985","usda-169308"]); // raw cassava and taro: keep out of initial device-test selections.
const initial=candidates.filter(f=>!holdIds.has(f.id));
assert.equal(initial.length,125);
let selectedPortions=0;
for(const f of initial){
 assert.equal(f.basisGrams,100);
 assert.ok(["raw","cooked","as-sold","prepared"].includes(f.state));
 const scaled=scaleFood(f,100,"g");
 for(const [k,v] of Object.entries(f.nutrients))assert.equal(scaled.nutrients[k],v,f.id+" "+k);
 for(const p of f.portions){assert.ok(p.grams>0&&p.evidence.includes("USDA SR Legacy"));scaleFood(f,1,p.id);selectedPortions++;}
}
for(const q of ["rice cooked","chicken breast","plantain","banana","black beans","oats","yogurt"])assert.ok(searchPage(initial,q).total>0,q);
assert.equal(searchPage(initial,"cassava").total,0);
assert.equal(searchPage(initial,"chipotle").total,0);
console.log("INITIAL DEVICE TEST CANDIDATES "+JSON.stringify({foods:initial.length,selectedPortions,heldRawSafety:[...holdIds],releaseAdmission:false}));
assert.equal(licensed.size,127);assert.equal(fields,762);
console.log("USDA DEVICE TEST SOURCE REVIEW "+JSON.stringify({records:licensed.size,fields,unknown,otherHeld:catalog.records.length-licensed.size,portionCandidates:composed.counts.selectedPortionCandidates,releaseAdmission:false}));

 // Generate only a minimized, test-only artifact when explicitly requested by CI.
 if(process.argv.includes("--fixture")){
  const payload={schema:1,status:"diagnostic-reference-candidates",releaseAdmission:false,attribution:"USDA Agricultural Research Service, FoodData Central; reference estimates, not product guarantees.",sourceFingerprint:composed.originalFingerprint,portionEvidenceFingerprint:composed.portionEvidenceFingerprint,foods:initial};
  assert.equal(new Set(payload.foods.map(f=>f.id)).size,125);
  assert(payload.foods.every(f=>f.source.kind==="reference"&&f.id.startsWith("usda-")));
  writeFileSync(new URL("./.usda-device-test-only.json",import.meta.url),JSON.stringify({...payload,fingerprint:fingerprint(payload)}),{flag:"wx"});
 }
