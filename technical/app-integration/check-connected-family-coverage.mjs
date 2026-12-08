// Cross-contract regression for scope gaps; all rows fictional and no writes.
import assert from "node:assert/strict";
import {connectedMilestoneKeys,additionalNativeKeys,nativeKeys} from "./connected-family-coverage.mjs";
import {reviewSync} from "./training-sync-contract.mjs";
import {createLegacyExportReview} from "../native-reliability/legacy-export-review.mjs";
const subject="fixture-coverage",raw='{"history":[1]}',snapshot=(rows,revision=1)=>({subject,revision,rows,quarantined:false});
const base=snapshot([]),consent={subject,explicit:true,scope:"self-training-records"};
const storage=entries=>({length:entries.length,key:i=>entries[i]?.[0]??null,getItem:k=>entries.find(e=>e[0]===k)?.[1]??null});
assert.equal(new Set(nativeKeys).size,9);
for(const key of nativeKeys){
 const rows=[[key,raw]],s=storage(rows),before=JSON.stringify(rows),e=createLegacyExportReview(s),p=await e.review();
 assert.equal(p.trainingRows,1,key+" export coverage");
 const exported=JSON.parse(await e.exportReviewed({confirmed:true,review:p}));
 assert.deepEqual(exported.payload.snapshot.rows,rows);
 assert.equal(exported.payload.snapshot.quarantined,true);
 assert.equal(JSON.stringify(rows),before);
 const proposed=reviewSync({base,local:snapshot(rows,2),remote:base,consent,expectedSubject:subject});
 assert.equal(proposed.status,connectedMilestoneKeys.includes(key)?"candidate-for-native-review":"review-required",key);
 for(const field of ["uploadAuthorized","applyAuthorized","trainingAuthorized"])assert.equal(proposed[field],false);
}
const rows=nativeKeys.map(key=>[key,raw]),e=createLegacyExportReview(storage(rows)),p=await e.review();
assert.equal(p.trainingRows,9);const exported=JSON.parse(await e.exportReviewed({confirmed:true,review:p}));
assert.equal(exported.payload.snapshot.rows.length,9);
assert.equal(reviewSync({base,local:snapshot(rows,2),remote:base,consent,expectedSubject:subject}).status,"review-required");
console.log(JSON.stringify({nativeFamilies:9,milestoneSyncCandidates:4,additionalFamiliesBlocked:5,activeRestoration:false,cloudWrite:false,releaseAdmission:false}));
