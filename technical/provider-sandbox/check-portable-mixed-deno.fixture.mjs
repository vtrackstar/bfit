// Runs in Deno without filesystem, network, subprocess, or environment permissions.
import {encodeCandidate,sha,parse,render} from "./portable-mixed-codec-candidate.mjs";
import {verifyInventory} from "./portable-mixed-head-candidate.mjs";
import {replayWorkspace} from "../advanced-tracking/durable-workspace-replay.fixture.mjs";
const check=x=>{if(!x)throw Error("portable runtime check");};
const PIN="35793e5feb085106e4875ae6acee93d96a650d5e",json=JSON.stringify;
const account="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",subject="11111111-1111-4111-8111-111111111111";
const scope={tenant:"fixture-bfit-personal",subject:"fixture-"+(await sha(json(["bfit-workspace-scope-v1",account,0]))).slice(0,48),epoch:1};
const native=[["bfit-first-pushup-v1",'{"note":"Café 🏋️"}']],d=await sha(json(native));
const anchor={revision:1,digest:d,body:{revision:1,digest:d,rows:native}};
const state={format:1,scope,generation:0,revision:2,native,advanced:[]},baseDigest=await sha(json(state));
const command={id:"fixture-setup",epoch:1,expectedVersion:0,type:"setup",plan:{id:"fixture-plan",label:"Synthetic",mode:"season",start:"2027-09-01",end:"2027-09-07",cycles:[{id:"fixture-cycle",label:"Week",kind:"week",start:"2027-09-01",end:"2027-09-07"}]}};
const recovery={id:"fixture-recovery",epoch:1,expectedVersion:1,type:"recovery",date:"2027-09-01",values:{sleep:0.0000001,fatigue:2,soreness:3}};
let currentRaw=json(state),currentDigest=baseDigest,events=[],digests=[];
async function wrap(v,revision,intent,bd,nd){
 const raw=json(v);return {revision,intent,baseDigest:bd,nextDigest:nd,fingerprint:await sha(raw),body:{format:"mixed-history-v1",raw}};
}
events.push(await wrap({domain:"mixed-format-transition",revision:2,baseDigest:d,nextDigest:baseDigest,state},2,"fixture-format-transition",d,baseDigest));
for(const [i,c] of [command,recovery].entries()){
 const next=await encodeCandidate({stateRaw:currentRaw,commandsRaw:json([c])});
 const cmdRaw=render(parse(json(c),{stored:false}));
 const evRaw=json({format:1,domain:"advanced-command",build:PIN,scope,generation:0,revision:3+i,baseDigest:currentDigest,nextDigest:next.digest}).slice(0,-1)+',"command":'+cmdRaw+"}";
 const evDigest=await sha(evRaw);digests.push(evDigest);
 const receipt=i===1?{batchId:"fixture-provider-deno",firstRevision:3,finalRevision:4,eventDigests:digests,baseDigest}:null;
 const raw='{"event":'+evRaw+',"receipt":'+json(receipt)+"}";
 events.push({revision:3+i,intent:"fixture-mixed-advanced-command:"+c.id,baseDigest:currentDigest,nextDigest:next.digest,fingerprint:await sha(raw),body:{format:"mixed-history-v1",raw}});
 currentRaw=next.stateRaw;currentDigest=next.digest;
}
check(currentRaw.includes('"sleep":1e-07'));
const inventory={account,subject,scope,head:{revision:4,generation:0,digest:currentDigest},anchors:[anchor],events};
const loaded=await verifyInventory(inventory);
check(loaded.snapshot.stateRaw===currentRaw&&loaded.snapshot.digest===currentDigest&&loaded.receipts["fixture-provider-deno"].eventDigests.length===2);
check(replayWorkspace({scope,history:JSON.parse(currentRaw).advanced}).version===2);
let denied=false;try{await verifyInventory({...inventory,events:events.slice(0,-1)});}catch{denied=true;}check(denied);
for(const invalid of ['{"a":1,"a":2}','{"a":-0.0}','{"a":1.123456789012345}','{"a":1e-40}']){
 denied=false;try{parse(invalid);}catch{denied=true;}check(denied);
}
const {prepareAppend,signAppend}=await import("./portable-mixed-append-candidate.mjs");
const extra={...recovery,id:"fixture-extra",expectedVersion:2,values:{sleep:7.25,fatigue:2,soreness:3}};
const commandsRaw=json([extra]),candidate=await encodeCandidate({stateRaw:loaded.snapshot.stateRaw,commandsRaw});
const review={status:"qa-workout-reviewed",batchId:"fixture-provider-next",baseRevision:4,baseDigest:currentDigest,candidateDigest:candidate.digest,commandDigest:candidate.commandDigest,build:PIN,writeAuthorized:false,releaseAdmission:false};
const prepared=await prepareAppend({snapshot:loaded.snapshot,review,commandsRaw});
check(prepared.finalRevision===5&&prepared.finalDigest===candidate.digest&&prepared.receipt.eventDigests.length===1);
const context={account,subject,session:"44444444-4444-4444-8444-444444444444",identityRevision:1,consentRevision:1,consentEpoch:1,issuedAt:1000,expiresAt:31000,qaSessionVerified:true,writeAuthorized:false,releaseAdmission:false};
const material=new Uint8Array(32).fill(7);
const key=await crypto.subtle.importKey("raw",material,{name:"HMAC",hash:"SHA-256"},false,["sign"]);
const verify=await crypto.subtle.importKey("raw",material,{name:"HMAC",hash:"SHA-256"},false,["verify"]);
const input={snapshot:loaded.snapshot,review,commandsRaw,context,recheck:async()=>context,key,kid:"fixture-key",clock:()=>2000};
const signed=await signAppend(input);
const tag=Uint8Array.from(signed.tag.match(/../g),v=>parseInt(v,16));
check(await crypto.subtle.verify("HMAC",verify,tag,new TextEncoder().encode("bfit-qa-portable-advanced-append-v1\n"+signed.envelopeRaw)));
check(JSON.parse(signed.envelopeRaw).bundleDigest===await sha(signed.bundleRaw)&&JSON.parse(signed.envelopeRaw).expiresAt===31000);
for(const patch of [{recheck:async()=>({...context,consentEpoch:2})},{clock:()=>31000},{key:verify},{review:{...review,candidateDigest:"0".repeat(64)}}]){
 denied=false;try{await signAppend({...input,...patch});}catch{denied=true;}check(denied);
}
console.log("PORTABLE_DENO_QA_PASS; no_runtime_permissions=true; exact_bytes=true; actual_engine=true; purpose_bound_signing=true; release_admission=false");

// Independent worker instances with only fictional adapters. No filesystem,
// network, provider credentials, customer records, or erasure authority.
{
 const {createTransactionRevocationWorker}=await import("./customer-reviewed-deletion-provider-candidate.mjs");
 const jobId="22222222-2222-4222-8222-222222222222";
 const binding={jobId,account,subject,identityRevision:2,consentRevision:3,epoch:4,reviewDigest:await sha("fixture lifecycle review")};
 const bindingDigest=await sha(json(binding));
 const proof={status:"reviewed-database-deletion-complete",trainingDataPurged:true,credentialsRetired:true,identityRetained:true,providerRevoked:false,providerErasureComplete:false,releaseAdmission:false};
 const expected={status:"provider-session-revocation-verified",providerRevoked:true,providerErasureComplete:false,backupErasureComplete:false,identityRetained:true,releaseAdmission:false};
 const held={status:"review-required",releaseAdmission:false};
 let job={...binding,state:"database-complete"},attempts=0,effects=0,transitions=0;
 const observed=new Set();
 const transactions={
  deletionWorkerRead:async()=>structuredClone(job),
  deletionWorkerRecord:async(b,review)=>{
   check(review(json(binding))&&!review(json({...binding,epoch:5})));
   if(json(b)!==json(binding))return false;
   if(job.state==="database-complete"){job={...job,state:"revocation-verified"};transitions++;}
   return true;
  }
 };
 const adapters={enabled:true,transactions,
  readDatabaseProof:async()=>({bindingDigest,result:proof}),
  revokeProviderSessions:async b=>{
   check(json(b)===json(binding));attempts++;
   if(!observed.has(bindingDigest)){observed.add(bindingDigest);effects++;}
   return {bindingDigest,accepted:true};
  },
  verifyProviderRevocation:async()=>({bindingDigest,sessionsRevoked:observed.has(bindingDigest),credentialRefreshBlocked:observed.has(bindingDigest)})
 };
 const worker=()=>createTransactionRevocationWorker(adapters),a=worker(),b=worker();
 const results=await Promise.all([a(jobId),b(jobId)]);
 check(results.every(r=>json(r)===json(expected))&&effects===1&&transitions===1);
 const before=attempts;check(json(await worker()(jobId))===json(expected)&&attempts===before);
 // A changed binding after database proof cannot reach the provider adapter.
 job={...binding,state:"database-complete"};let unexpected=0;
 const changed=createTransactionRevocationWorker({...adapters,readDatabaseProof:async()=>{
  job={...job,epoch:5};return {bindingDigest,result:proof};
 },revokeProviderSessions:async()=>{unexpected++;return {bindingDigest,accepted:true};}});
 check(json(await changed(jobId))===json(held)&&unexpected===0);
 // If an independent worker finishes during proof, the stale worker
 // verifies the current job but does not repeat the provider request.
 job={...binding,state:"database-complete"};
 const finished=createTransactionRevocationWorker({...adapters,readDatabaseProof:async()=>{
  job={...job,state:"revocation-verified"};return {bindingDigest,result:proof};
 },revokeProviderSessions:async()=>{unexpected++;return {bindingDigest,accepted:true};}});
 check(json(await finished(jobId))===json(expected)&&unexpected===0);
 // A changed durable binding after provider verification cannot record success.
 job={...binding,state:"database-complete"};
 const late=createTransactionRevocationWorker({...adapters,verifyProviderRevocation:async()=>{
  job={...job,reviewDigest:"0".repeat(64)};return {bindingDigest,sessionsRevoked:true,credentialRefreshBlocked:true};
 }});
 check(json(await late(jobId))===json(held)&&transitions===1);
 console.log("BFIT_INDEPENDENT_WORKER_LIFECYCLE_PASS; simulated idempotent provider, one durable transition, changed job held, completed peer avoids duplicate request; no real provider or erasure");
}

// Pure reconciliation conflict freshness. Fictional structural rows only;
// no native semantic acceptance, storage, account connection or mutation.
{
 const {reviewMixedReconciliation}=await import("./customer-mixed-reconciliation-review.mjs");
 const key="bfit-nutrition-v1:"+subject;
 const food=JSON.stringify({schema:1,owner:subject,revision:0,nutrition:{schema:1,owner:subject},habits:{}});
 const snap=async (value,revision)=>{
  const raw=json([["bfit-first-pushup-v1",json({fixture:value})],[key,food]]);
  return {subject,revision,raw,digest:await sha(raw)};
 };
 const [base,local,remote]=await Promise.all([snap("baseline",1),snap("first",2),snap("second",2)]);
 const binding={subject,account,controlRevision:1,sessionEpoch:1,consentGeneration:1};
 const context={...binding,fictional:true,accountFenced:false,deletionPending:false,syncState:"not-paused"};
 const receipt={subject,account,baseRevision:1,baseDigest:base.digest};
 const consent={...binding,baseDigest:base.digest,localDigest:local.digest,remoteDigest:remote.digest,explicitTraining:true,explicitNutrition:true};
 let semanticCalls=0;
 const denySemantic=async()=>{semanticCalls++;return false;};
 const args={context,base,local,remote,receipt,consent,reviewBranch:denySemantic,reviewCandidate:denySemantic,readCurrentContext:async()=>context,readCurrentLocal:async()=>local,readCurrentRemote:async()=>remote};
 const hold={status:"review-required",uploadAuthorized:false,applyAuthorized:false,restoreAuthorized:false,releaseAdmission:false};
 const stable=await reviewMixedReconciliation(args);
 check(json(stable)===json({...hold,conflictCount:1}));
 for(const bad of [{readCurrentLocal:async()=>base},{readCurrentRemote:async()=>base},{readCurrentContext:async()=>({...context,sessionEpoch:2})},{readCurrentRemote:async()=>({...remote,digest:"0".repeat(64)})}]){
  check(json(await reviewMixedReconciliation({...args,...bad}))===json(hold));
 }
 let reads=0;
 check(json(await reviewMixedReconciliation({...args,readCurrentContext:async()=>++reads===1?context:{...context,deletionPending:true}}))===json(hold));
 // A stale local observation may not turn into an exact one while the
 // independently observed remote branch is still being read.
 const captured=structuredClone(base);
 const stale=await reviewMixedReconciliation({...args,readCurrentLocal:async()=>captured,readCurrentRemote:async()=>{await new Promise(resolve=>setTimeout(resolve,0));Object.assign(captured,local);return remote;}});
 check(json(stale)===json(hold));check(semanticCalls===0);
 console.log("BFIT_MIXED_CONFLICT_FRESHNESS_PASS; stable conflict count; stale context or branch held; no apply or semantic claim");
}
