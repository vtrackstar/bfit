// Actual fictional UI-origin requests in a single JS runtime. No global
// clock mutation, provider API, signing key, database or training authority.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
assert(process.env.CI==="true"&&process.env.BFIT_SERVER_NATIVE_REVIEW==="1"&&process.env.BFIT_NATIVE_ORIGIN_TRANSPORT==="1");
const raw=readFileSync(0);assert(raw.length<=8000000);
const cases=JSON.parse(raw);assert(Array.isArray(cases)&&cases.length===10);
const RealDate=Date,zone=process.env.TZ,originalNow=Date.now;
const load=(dir,path)=>import(pathToFileURL(join(process.env.RUNNER_TEMP,dir,path)).href);
const {createRequestSnapshotReview}=await load("bfit-request-clock-native-review-candidate","review.mjs");
const {compareMilestoneReplay}=await load("bfit-request-clock-milestone-replay-candidate","replay.mjs");
const engines=Object.freeze({pistol:globalThis.BFitPistolJournal,running:globalThis.BFit5K});
const milestone=new Set(["bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1"]);
const before=JSON.stringify(cases);let denials=0;
for(let i=0;i<cases.length;i++){
 const c=cases[i];assert.equal(c.base.revision,i+1);assert.equal(c.next.revision,i+2);
 assert(Number.isSafeInteger(c.fixtureNow)&&Math.abs(c.fixtureNow-Date.now())<=90*86400000);
 if(i)assert.deepEqual(c.base,cases[i-1].next);
}
// Promise interleaving at asynchronous milestone review boundaries; this
// is not parallel CPU execution, an Edge deployment or a load test.
const reviews=cases.map(c=>({c,review:createRequestSnapshotReview(c.fixtureNow)}));
async function verify({c,review}){
 await Promise.resolve();
 assert.equal(review.reviewRows(c.base.rows,c.base.revision),true,"explicit-clock base review");
 await Promise.resolve();
 assert.equal(review.reviewRows(c.next.rows,c.next.revision),true,"explicit-clock candidate review");
 if(milestone.has(c.key)){
  assert.deepEqual(await compareMilestoneReplay(c,{engines,reviewNative:review.reviewNative}),{status:"fixture-portable-milestone-replayed",key:c.key,releaseAdmission:false,uploadAuthorized:false});
  assert.equal((await compareMilestoneReplay({...c,next:{...c.next,subject:"fixture-rival"}},{engines,reviewNative:review.reviewNative})).status,"review-required");denials++;
 }
 const wrong=structuredClone(c.next.rows);wrong[0][1]="null";
 assert.equal(review.reviewRows(wrong,c.next.revision),false);denials++;
 return c.key;
}
const result=await Promise.all(reviews.map(verify));
assert.equal(new Set(result).size,9);assert.equal(result.filter(k=>milestone.has(k)).length,4);assert.equal(denials,14);
assert(new Set(cases.map(c=>c.fixtureNow)).size>=2,"distinct observed clocks required");
assert.equal(JSON.stringify(cases),before);assert.equal(Date,RealDate);assert.equal(Date.now,originalNow);assert.equal(process.env.TZ,zone);
assert.equal(globalThis.BFitPistolJournal,engines.pistol);assert.equal(globalThis.BFit5K,engines.running);
console.log(JSON.stringify({status:"shared-request-clock-native-origin-parity",transitions:10,scopes:9,milestones:4,denials,sharedClockUnchanged:true,distinctClocks:true,hostedRuntimeQualified:false,releaseAdmission:false}));
