import assert from "node:assert/strict";
import {createNutritionRecoveryReview} from "./nutrition-recovery-review.mjs";
import {createBackup} from "./nutrition-backup-review.mjs";
import {emptyBundle,transition,encodeBundle} from "./nutrition-local-adapter.mjs";
import {note} from "./nutrition-core.mjs";
const owner="fixture-owner",key="bfit-nutrition-v1:"+owner;
const ctx={owner,actor:owner,tenant:"fixture-tenant",verified:true,fresh:true,fictional:true,recoveryReviewAdmitted:true,accountFenced:false,deletionPending:false,independentFenceInventoryVerified:true,fenceInventoryDigest:"a".repeat(64),destinationHistory:"verified-present",sessionEpoch:1,controlRevision:2,inventoryRevision:3,accessGeneration:4};
const base=emptyBundle(owner),added=transition(base,owner,0,{type:"diary",action:{type:"add",entry:{id:"entry",date:"2026-12-11",meal:"Lunch",item:note("Fictional private record")}}});
const newer=transition(added,owner,1,{type:"favorite",id:"sample-rice",version:"v1",value:true},{foodRefs:[{id:"sample-rice",version:"v1"}]});
const backup=await createBackup(added,owner),old=await createBackup(base,owner),v2=await createBackup(newer,owner);
const snap=b=>({status:"ready",snapshot:{schema:1,revision:7,quarantined:false,rows:b===null?[]:[[key,encodeBundle(b,owner)]]}});
let current=ctx,state=snap(added);
const make=()=>createNutritionRecoveryReview({readContext:async()=>current,inspectAuthority:async()=>state});
const denied=async(raw=backup)=>{const r=await make().review(raw);assert.equal(r.status,"review-required");assert.equal(r.restoreAuthorized,false);assert.equal(r.sessionAuthorized,false);};
const flow=make(),p=await flow.review(backup);assert.equal(p.status,"recovery-preview");assert.equal(p.preview.comparison,"identical");assert.ok(!JSON.stringify(p).includes("Fictional private record"));
const c=await flow.confirm(backup,{...p.preview,explicit:true});assert.equal(c.status,"identical-no-change");assert.equal(c.restoreAuthorized,false);assert.equal((await flow.confirm(backup,{...p.preview,explicit:true})).status,"review-required");
await denied(old);await denied(v2);
for(const patch of [{accountFenced:true},{deletionPending:true},{independentFenceInventoryVerified:false},{fresh:false},{recoveryReviewAdmitted:false},{destinationHistory:"unknown"},{actor:"fixture-other"}]){current={...ctx,...patch};await denied();}
current=ctx;state=snap(null);await denied();
current={...ctx,destinationHistory:"verified-empty-destination"};const absent=make(),q=await absent.review(backup);assert.equal(q.status,"recovery-preview");assert.equal(q.preview.comparison,"no-current-bundle");
assert.deepEqual(await absent.confirm(backup,{...q.preview,explicit:true}),{status:"metadata-ready-for-quarantine-review",recordCount:1,restoreAuthorized:false,applyAuthorized:false,sessionAuthorized:false,releaseAdmission:false});
await denied(v2);current={...current,favoriteSchemaAdmitted:true};assert.equal((await make().review(v2)).status,"recovery-preview");
current={...ctx,favoriteSchemaAdmitted:true};state=snap(newer);await denied(backup);assert.equal((await make().review(v2)).status,"recovery-preview");
current=ctx;state=snap(added);
for(const patch of [{fenceInventoryDigest:"b".repeat(64)},{sessionEpoch:2},{inventoryRevision:4},{controlRevision:3},{accessGeneration:5},{accountFenced:true},{favoriteSchemaAdmitted:true}]){
 const r=make(),v=await r.review(backup);current={...ctx,...patch};assert.equal((await r.confirm(backup,{...v.preview,explicit:true})).status,"review-required");current=ctx;
}
const changed=make(),v=await changed.review(backup);state={...snap(added),snapshot:{...snap(added).snapshot,revision:8}};assert.equal((await changed.confirm(backup,{...v.preview,explicit:true})).status,"review-required");
state=snap(added);const cancel=make(),z=await cancel.review(backup);cancel.reset();assert.equal((await cancel.confirm(backup,{...z.preview,explicit:true})).status,"review-required");
const bad=make(),t=await bad.review(backup);assert.equal((await bad.confirm(old,{...t.preview,explicit:true})).status,"review-required");
console.log("PASS read-only recovery review: independent fence inventory, known history, schema, exact consent, revoked access and conflicts; no restore");

 // Interrupted asynchronous reviews must not resurrect a cancelled or superseded preview.
current=ctx;state=snap(added);
let releaseRead,enteredRead;
const entered=new Promise(resolve=>{enteredRead=resolve});
const gate=new Promise(resolve=>{releaseRead=resolve});
let first=true;
const interrupted=createNutritionRecoveryReview({readContext:async()=>{if(first){first=false;enteredRead();await gate;}return current;},inspectAuthority:async()=>state});
const pending=interrupted.review(backup);await entered;interrupted.reset();releaseRead();
assert.equal((await pending).status,"review-required");
assert.equal((await interrupted.confirm(backup,{explicit:true})).status,"review-required");
let releaseInspect,enteredInspect;
const inspectEntered=new Promise(resolve=>{enteredInspect=resolve});
const inspectGate=new Promise(resolve=>{releaseInspect=resolve});
let hold=false;
const duringConfirm=createNutritionRecoveryReview({readContext:async()=>current,inspectAuthority:async()=>{if(hold){enteredInspect();await inspectGate;}return state;}});
const prior=await duringConfirm.review(backup);assert.equal(prior.status,"recovery-preview");
hold=true;const confirming=duringConfirm.confirm(backup,{...prior.preview,explicit:true});
await inspectEntered;duringConfirm.reset();releaseInspect();
assert.equal((await confirming).status,"review-required");
assert.equal((await duringConfirm.confirm(backup,{...prior.preview,explicit:true})).status,"review-required");
const rejected=createNutritionRecoveryReview({readContext:async()=>{throw Error("fictional sensitive context");},inspectAuthority:async()=>state});
const denial=await rejected.review(backup);assert.equal(denial.status,"review-required");assert.ok(!JSON.stringify(denial).includes("sensitive context"));
console.log("PASS asynchronous cancellation, confirmation replay denial and error redaction");
