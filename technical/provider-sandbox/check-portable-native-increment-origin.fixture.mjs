// CI-only fresh process comparing generated milestone replay against actual
// native-origin rows. A fixture clock is installed ONLY inside this disposable
// process for legacy native validators; this is not hosted concurrency proof.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
assert(process.env.CI==="true"&&process.env.BFIT_SERVER_NATIVE_REVIEW==="1"&&process.env.BFIT_NATIVE_ORIGIN_TRANSPORT==="1");
const raw=readFileSync(0);assert(raw.length<=1048576);
const {base,next,key,fixtureNow,runningObservation}=JSON.parse(raw);
assert(Number.isSafeInteger(fixtureNow)&&Math.abs(fixtureNow-Date.now())<=90*86400000);
process.env.TZ="America/New_York";
const RealDate=Date;
globalThis.Date=new Proxy(RealDate,{construct(t,a){return Reflect.construct(t,a.length?a:[fixtureNow]);},apply(){return new RealDate(fixtureNow).toString();},get(t,k,r){return k==="now"?()=>fixtureNow:Reflect.get(t,k,r);}});
try{
 const root=process.env.RUNNER_TEMP;
 const load=(dir,path)=>import(pathToFileURL(join(root,dir,path)).href);
 const {reviewNativeSnapshot}=await load("bfit-portable-native-review","app/native-recovery-review.mjs");
 const {reviewRoutineSemantics}=await load("bfit-portable-native-review","app/routine-record-review.mjs");
 const {reviewNativeRows}=await load("bfit-portable-native-review","review.mjs");
 const {compareMilestoneReplay}=await load("bfit-portable-increment-replay-candidate","replay.mjs");
 const engines={pistol:globalThis.BFitPistolJournal,running:globalThis.BFit5K};
 const reviewNative=s=>{const v={schema:1,revision:s.revision,quarantined:s.quarantined,rows:s.rows};return {native:reviewNativeSnapshot(v),routines:reviewRoutineSemantics(v)};};
 assert.equal(reviewNativeRows(base.rows,base.revision),true);
 assert.equal(reviewNativeRows(next.rows,next.revision),true);
 const input={base,next,key,fixtureNow,...(runningObservation==null?{}:{runningObservation})},before=JSON.stringify(input),clock=Date,tz=process.env.TZ;
 const proof=await compareMilestoneReplay(input,{engines,reviewNative});
 assert.deepEqual(proof,{status:"fixture-portable-milestone-replayed",key,releaseAdmission:false,uploadAuthorized:false});
 assert.equal(JSON.stringify(input),before);assert.equal(Date,clock);assert.equal(process.env.TZ,tz);
 // Separate wrapper negatives; the generated replay also exercises the
 // original reviewed family-specific mutation cases.
 for(const bad of [{...input,next:{...next,subject:"fixture-rival"}},{...input,next:{...next,revision:base.revision}},{...input,next:base}]){
  assert.equal((await compareMilestoneReplay(bad,{engines,reviewNative})).status,"review-required");
 }
 assert.equal(Date,clock);assert.equal(globalThis.BFitPistolJournal,engines.pistol);assert.equal(globalThis.BFit5K,engines.running);
 console.log(JSON.stringify({status:"portable-native-origin-replayed",key,wrapperDenials:3,isolatedFixtureClock:true,concurrentRuntimeQualified:false,releaseAdmission:false}));
}finally{globalThis.Date=RealDate;}
