import {createProviderAdminErasure} from "./provider-admin-erasure.mjs";
import assert from "node:assert/strict";
import {prepareDeletionExecutionReview,DELETION_CATEGORIES,reviewRetentionSchedule,RETENTION_CATEGORIES} from "./deletion-execution-review.mjs";
// All job, evidence and retention values below are synthetic; these fixtures do not approve a real retention policy.
const jobId="11111111-1111-4111-8111-111111111111",identityRevision=4,h="a".repeat(64),bound={jobId,identityRevision},flags={releaseAdmission:false};
const c={status:"deletion-review-checkpoint",...bound,sessionClearAtObservation:true,counts:{activeCredentials:0,authSessions:0,refreshableTokens:0,browserBindings:0,confirmations:0},providerInventoryComplete:false,deletionAuthorized:false,...flags};
const i={status:"inventory-reviewed",...bound,categories:Object.fromEntries(DELETION_CATEGORIES.map(k=>[k,{count:1,evidenceDigest:h}])),inventoryDigest:h,...flags};
const r={status:"retention-reviewed",...bound,inventoryDigest:h,dispositions:Object.fromEntries(DELETION_CATEGORIES.map(k=>[k,{action:k==="localDevice"?"separate":k==="billing"?"retain":k==="backups"?"unknown":"erase",evidenceDigest:h}])),policyDigest:h,...flags};
const g={status:"review-gate-verified",...bound,approvalDigest:h,...flags};
const run=(x={})=>prepareDeletionExecutionReview({enabled:true,readCheckpoint:async()=>c,readInventory:async()=>i,readRetention:async()=>r,readGate:async()=>g,...x});
let n=0;const test=async(name,fn)=>{await fn();n++;console.log("PASS "+name);},held=v=>assert.equal(v.status,"review-required");
await test("deletion execution defaults off",async()=>held(await run({enabled:false,readCheckpoint:()=>{throw Error("read");}})));
// Unknown backup disposition blocks complete review while local data remains a separate operation.
await test("unknown retention holds execution and local device stays separate",async()=>{const v=await run();assert.equal(v.status,"deletion-review-incomplete");assert.deepEqual(v.pending,["backups"]);assert(!v.plannedCategories.includes("localDevice"));assert(!v.plannedCategories.includes("billing"));assert.equal(v.deletionAuthorized,false);});
// Even a complete review must not grant destructive execution.
await test("complete synthetic review still does not authorize deletion",async()=>{const v=await run({readRetention:async()=>({...r,dispositions:{...r.dispositions,backups:{action:"retain",evidenceDigest:h}}})});assert.equal(v.status,"deletion-execution-reviewed");assert.equal(v.deletionAuthorized,false);assert.equal(v.releaseAdmission,false);});
await test("active sessions and stale review held",async()=>{held(await run({readCheckpoint:async()=>({...c,counts:{...c.counts,authSessions:1}})}));held(await run({readGate:async()=>({...g,identityRevision:3})}));});
await test("missing category and local deletion rule rejected",async()=>{const categories={...i.categories};delete categories.billing;held(await run({readInventory:async()=>({...i,categories})}));held(await run({readRetention:async()=>({...r,dispositions:{...r.dispositions,localDevice:{action:"erase",evidenceDigest:h}}})}));});
await test("changed inventory on reread held",async()=>{let n=0;held(await run({readInventory:async()=>++n===1?i:{...i,inventoryDigest:"b".repeat(64)}}));});
console.log("PASS "+n+" deletion execution review contract cases; no data mutation");

const now=1800000000;
const inventory={status:"retention-inventory-reviewed",...bound,inventoryDigest:h,categories:Object.fromEntries(RETENTION_CATEGORIES.map(k=>[k,{count:k==="retiredCredentials"?3:1,evidenceDigest:h,linkage:k==="accountIdentity"?"provider":k==="deletionJobs"?"account":"none"}])),releaseAdmission:false};
const rule=(action="erase")=>({action,authorityDigest:h,evidenceDigest:h,minimizationDigest:h,reviewDue:action==="retain"?now+100:null,retainUntil:action==="retain"?now+200:null});
const policy={status:"retention-policy-approved",...bound,inventoryDigest:h,policyDigest:h,approvalDigest:h,reviewedAt:now-10,validUntil:now+1000,rules:Object.fromEntries(RETENTION_CATEGORIES.map(k=>[k,rule(k==="localDevice"?"separate":k==="billing"?"retain":"erase")])),releaseAdmission:false};
const schedule=(x={})=>reviewRetentionSchedule({enabled:true,readInventory:async()=>inventory,readPolicy:async()=>policy,clock:()=>now,...x});
await test("retention schedule defaults off and cannot authorize erasure",async()=>{held(await schedule({enabled:false,readInventory:()=>{throw Error("read");}}));const v=await schedule();assert.equal(v.status,"retention-schedule-reviewed");assert.equal(v.deletionAuthorized,false);assert.equal(v.releaseAdmission,false);assert(v.erase.includes("retiredCredentials")&&v.erase.includes("providerRefreshTokens"));assert.deepEqual(v.separate,["localDevice"]);assert.deepEqual(v.retained.map(x=>x.category),["billing"]);});
await test("retention must account for residual credentials and durable jobs",async()=>{const categories={...inventory.categories};delete categories.retiredCredentials;held(await schedule({readInventory:async()=>({...inventory,categories})}));const rules={...policy.rules};delete rules.deletionJobs;held(await schedule({readPolicy:async()=>({...policy,rules})}));});
await test("expired retention deadlines or unapproved evidence hold",async()=>{for(const x of [{reviewDue:now},{retainUntil:null},{reviewDue:now+300},{authorityDigest:"unknown"},{evidenceDigest:"b".repeat(64)}])held(await schedule({readPolicy:async()=>({...policy,rules:{...policy.rules,billing:{...policy.rules.billing,...x}}})}));held(await schedule({readPolicy:async()=>({...policy,validUntil:now})}));});
// Retained linked records can prevent identity removal until detachment is independently established.
await test("retained account-linked job blocks identity erasure until verified detachment",async()=>{const v=await schedule({readPolicy:async()=>({...policy,rules:{...policy.rules,deletionJobs:rule("retain")}})});assert.equal(v.status,"retention-review-incomplete");assert.deepEqual(v.dependencyHolds,[{category:"deletionJobs",blocks:"accountIdentity"}]);assert.equal(v.deletionAuthorized,false);});
await test("retaining BFIT identity blocks provider removal and unknown linkage holds",async()=>{const v=await schedule({readPolicy:async()=>({...policy,rules:{...policy.rules,accountIdentity:rule("retain")}})});assert.equal(v.status,"retention-review-incomplete");assert(v.dependencyHolds.some(x=>x.blocks==="providerIdentity"));const w=await schedule({readInventory:async()=>({...inventory,categories:{...inventory.categories,backups:{...inventory.categories.backups,linkage:"unknown"}}})});assert.equal(w.status,"retention-review-incomplete");assert(w.pending.includes("backups"));});
await test("changed policy, local deletion or elapsed review window held",async()=>{let reads=0;held(await schedule({readPolicy:async()=>++reads===1?policy:{...policy,approvalDigest:"c".repeat(64)}}));held(await schedule({readPolicy:async()=>({...policy,rules:{...policy.rules,localDevice:rule("erase")}})}));let ticks=0;held(await schedule({clock:()=>++ticks===1?now:now+100}));});
console.log("PASS "+n+" deletion and retention review contract cases; no data mutation");

const providerSubject="33333333-3333-4333-8333-333333333333",attemptId="44444444-4444-4444-8444-444444444444";
const permit={status:"provider-erasure-attempt-claimed",jobId,subject:providerSubject,attemptId,retentionDigest:h,dependencyDigest:h,signInFenceDigest:h,validUntil:now+100,releaseAdmission:false};
const makeProvider=(overrides={})=>{
 let claimed=false,deleted=false,invocations=0,lookups=0;
 const c={enabled:true,clock:()=>now,claimAttempt:async id=>{if(claimed||id!==jobId)return null;claimed=true;return permit;},readClaim:async()=>permit,readProviderCounts:async(subject,id)=>({subject,jobId:id,users:deleted?0:1,identities:deleted?0:1,sessions:0,refreshTokens:0}),admin:{getUserById:async subject=>{lookups++;return deleted?{data:{user:null},error:{status:404,code:"user_not_found"}}:{data:{user:{id:subject}},error:null};},deleteUser:async(subject,soft)=>{invocations++;assert.equal(subject,providerSubject);assert.equal(soft,false);deleted=true;return {data:{user:{id:subject}},error:null};}},...overrides};
 const run=createProviderAdminErasure(c);return {run,stats:()=>({claimed,deleted,invocations,lookups}),config:c};
};
const request={jobId,explicit:true};
await test("provider admin stage defaults off and requires explicit valid job",async()=>{const a=makeProvider({enabled:false});held(await a.run(request));assert.equal(a.stats().claimed,false);const b=makeProvider();held(await b.run({...request,explicit:false}));held(await b.run({...request,jobId:"invalid"}));assert.equal(b.stats().claimed,false);});
await test("exact one-use provider claim yields verified identity erasure only",async()=>{const a=makeProvider(),v=await a.run(request);assert.equal(v.status,"provider-identity-erasure-verified");assert.equal(v.accountDeletionComplete,false);assert.equal(v.releaseAdmission,false);assert.equal(a.stats().invocations,1);held(await a.run(request));assert.equal(a.stats().invocations,1);});
await test("missing claim or changed gate or active session never invokes provider deletion",async()=>{for(const changes of [{claimAttempt:async()=>null},{readClaim:async()=>({...permit,dependencyDigest:"b".repeat(64)})},{readProviderCounts:async(subject,jobId)=>({subject,jobId,users:1,identities:1,sessions:1,refreshTokens:0})},{clock:()=>now+101}]){const a=makeProvider(changes);assert.notEqual((await a.run(request)).status,"provider-identity-erasure-verified");assert.equal(a.stats().invocations,0);}});
// The injected claim fixture allows exactly one destructive call for competing requests; native durability needs separate qualification.
await test("two callers cannot use the same durable provider attempt",async()=>{const a=makeProvider();const v=await Promise.all([a.run(request),a.run(request)]);assert.equal(v.filter(x=>x.status==="provider-identity-erasure-verified").length,1);assert.equal(a.stats().invocations,1);});
// A lost destructive acknowledgement requires reconciliation, not another provider deletion call.
await test("lost provider acknowledgement requires reconciliation and never retries",async()=>{let calls=0;const a=makeProvider({admin:{getUserById:async id=>({data:{user:{id}},error:null}),deleteUser:async()=>{calls++;throw Error("lost acknowledgement");}}});assert.equal((await a.run(request)).status,"provider-erasure-review-required");held(await a.run(request));assert.equal(calls,1);});
// Require both specific provider absence and independent inventory evidence; successful deletion responses are not sufficient.
await test("provider success alone is insufficient without independent absence evidence",async()=>{let reads=0;const a=makeProvider({readProviderCounts:async(subject,jobId)=>({subject,jobId,users:++reads===1?1:0,identities:1,sessions:0,refreshTokens:0})});assert.equal((await a.run(request)).status,"provider-erasure-review-required");assert.equal(a.stats().invocations,1);let gets=0;const b=makeProvider({admin:{getUserById:async id=>++gets===1?{data:{user:{id}},error:null}:{data:{user:null},error:{status:404,code:"unexpected"}},deleteUser:async id=>({data:{user:{id}},error:null})}});assert.equal((await b.run(request)).status,"provider-erasure-review-required");});
console.log("PASS "+n+" deletion, retention and provider admin contract cases; injected provider and durable claim only");
for(const k of ["importedHistory","importedSources"]){
 await test("require explicit inventory, retention and identity dependency review for "+k,async()=>{
  const categories={...i.categories};delete categories[k];
  held(await run({readInventory:async()=>({...i,categories})}));
  const rules={...policy.rules};delete rules[k];
  held(await schedule({readPolicy:async()=>({...policy,rules})}));
  const linked=await schedule({
   readInventory:async()=>({...inventory,categories:{...inventory.categories,[k]:{...inventory.categories[k],linkage:"account"}}}),
   readPolicy:async()=>({...policy,rules:{...policy.rules,[k]:rule("retain")}})
  });
  assert.equal(linked.status,"retention-review-incomplete");
  assert.deepEqual(linked.dependencyHolds,[{category:k,blocks:"accountIdentity"}]);
  assert.equal(linked.deletionAuthorized,false);
 });
}
