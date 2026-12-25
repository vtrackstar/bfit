import assert from "node:assert/strict";
import {qualifyScopedUpdate} from "./real-scoped-update.test.mjs";
import {randomUUID,createHash} from "node:crypto";
import {createScopedInitialTransactions} from "./scoped-initial-transactions.mjs";
import {createConnectedInitialRoute} from "./connected-initial-route.mjs";
import {createConnectedPersonalRuntime} from "./connected-personal-runtime.mjs";
import {createGuestAuthoritySnapshotValidator} from "../workout-import/guest-authority-snapshot-validator.mjs";
import {validateNutritionRow} from "../nutrition/nutrition-authority-bridge.mjs";
import {emptyBundle,encodeBundle,transition} from "../nutrition/nutrition-local-adapter.mjs";
import {note} from "../nutrition/nutrition-core.mjs";
import {connectRealFixtureLane} from "./fixtures/state-psql-driver.mjs";
import {installSameTransactionBilling} from "./fixtures/same-transaction-billing.mjs";
const sha=v=>createHash("sha256").update(v).digest("hex"),date="2026-12-23T12:00:00.000Z";
const program={schema:1,id:"program_0001",name:"Fixture training plan",createdAt:date,updatedAt:date,source:{kind:"manual",sourceRowCount:1},sessions:[{id:"session_01",order:0,sourceContext:{phase:null,week:null,day:null,date:null},sourceSessionLabel:"Monday",dayType:"training",sourceRows:[{sourceRow:2,sourceId:null,cells:[],dayType:"training"}],movements:[{id:"movement_01",sourceRow:2,order:0,name:"Squat",sourceMetric:null,executionMetric:"repetitions",target:{sets:{min:1,max:1},reps:{min:5,max:5},metric:"repetitions",rest:null,tempo:null,load:null,loadBasis:null,sideBasis:null}}]}]};
const attempt={id:"attempt_01",programId:program.id,sessionId:"session_01",startedAt:date,completedAt:date,status:"completed",entries:[{movementId:"movement_01",setIndex:0,reps:5,recordedAt:date,belowTarget:false,aboveTarget:false,load:null,loadUnit:null,loadBasis:null,sideBasis:null}],skipped:[],remainingMovementIds:[]};

const native=[["first-push-up","bfit-first-pushup-v1"],["first-pull-up","bfit-first-pullup-v1"],["first-pistol-squat","bfit-first-pistol-squat-v1"],["first-5k","bfit-first-5k-dev-v1"]];
const routines=["bfit-glutes-v1","bfit-mobility-draft-v1","bfit.conditioning.public.v1","bfit-50plus-v1","bfit-weekend-warrior-v1"];
const validator=createGuestAuthoritySnapshotValidator({validateNutritionRow,reviewNativeSnapshot:s=>({guides:native.map(([guide,key])=>({guide,status:s.rows.some(r=>r[0]===key)?"native-valid":"absent"})),attempt:"absent"}),reviewRoutineSemantics:s=>({records:routines.map(key=>({key,semanticStatus:s.rows.some(r=>r[0]===key)?"semantic-checks-passed":"absent"}))}),validateSafetyRows:()=>true});

export async function qualifyScopedSemanticWriter({issuer,claims,account,input,ref,browserFence,confirmations,sql,trialApprovalDigest,connectedRequest}){
 const owner="fixture-guest",food=transition(emptyBundle(owner),owner,0,{type:"diary",action:{type:"add",entry:{id:"fixture-food",date:"2026-12-23",meal:"Lunch",item:note("Fixture meal")}}},{today:"2026-12-23"});
 let source={schema:1,revision:7,quarantined:false,rows:[["bfit-personal-programs-v1",JSON.stringify({schema:1,programs:[program]})],["bfit-personal-session-history-v1",JSON.stringify({schema:1,attempts:[attempt]})],["bfit-nutrition-v1:"+owner,encodeBundle(food,owner)]]};
 const review={accountId:account,identityRevision:1,sourceRevision:7,sourceDigest:sha(JSON.stringify([1,7,false,source.rows])),reviewDigest:sha("review"),checkpointDigest:sha("fixture-checkpoint"),selection:{training:true,nutrition:true}};
 const sourceReaders={readSource:async()=>({status:"ready",snapshot:source}),validateSource:validator,readVerifiedReview:async()=>review,readScope:async()=>({status:"scope-verified",subject:claims.sub,accountId:account,identityRevision:1,releaseAdmission:false}),readInventory:async()=>({status:"candidate-history-empty",accountId:account,identityRevision:1,consentRevision:0,epoch:1,legacyInventoryVerified:true,legacySnapshotPresent:false,uploadAuthorized:false,releaseAdmission:false}),guestNutritionOwner:owner};
 const config={enabled:true,issuer,trialApprovalDigest,connectLane:connectRealFixtureLane,sourceReaders},tx=createScopedInitialTransactions(config);
 const snap=await browserFence.snapshot(input.browserToken,ref);assert(snap);
 const context=async p=>{const token=await confirmations.issue({sessionRef:ref,subject:claims.sub,session:claims.session_id,account,operation:"scoped-initial-link",requestDigest:p.confirmationDigest},{explicit:true,browserToken:input.browserToken});assert(token);return {...input,browserEpoch:snap.epoch,generation:snap.binding.generation,confirmationToken:token};};
 const t=await tx.prepare("training",randomUUID()),n=await tx.prepare("nutrition",randomUUID());
 assert.equal(t.status,"scoped-intent-reviewed");assert.equal(n.status,"scoped-intent-reviewed");assert(!JSON.stringify(n).includes("Fixture meal"));
 const a=await context(t),b=await context(n),before=JSON.stringify(source);
 const count=()=>sql("SELECT count(*) FROM bfit_training_candidate.scoped_initial");
 const billing=installSameTransactionBilling({sql,account,claims});
 let checks=0;const pass=x=>{checks++;console.log("PASS "+x);},held=v=>assert.equal(v.status,"review-required");
 try{
  assert.equal(count(),"0");const old=source;source={...source,revision:8};held(await tx.write(a,claims,t.intent));source=old;assert.equal(count(),"0");pass("changed validated source cannot consume original scoped confirmation");
  held(await tx.write(a,claims,{...t.intent,packetDigest:sha("wrong")}));held(await tx.write(a,claims,{...t.intent,domain:"nutrition"}));assert.equal(count(),"0");pass("rederived packet and selected domain reject substituted intent");
  let leaseChecks=0;
  const expired=createScopedInitialTransactions({...config,writeAllowed:()=>++leaseChecks===1});
  held(await expired.write(a,claims,t.intent));
  assert.equal(leaseChecks,2);assert.equal(count(),"0");
  pass("expiry immediately before commit rolls back the initial transfer and its confirmation");
  assert.equal((await tx.write(a,claims,t.intent)).status,"commit-acknowledged");assert.equal((await tx.receipt(claims,t.intent)).status,"receipt-verified");
  const stored=JSON.parse(sql("SELECT raw FROM bfit_training_candidate.scoped_initial WHERE domain='training'"));assert.deepEqual(JSON.parse(stored.find(r=>r[0]==="bfit-personal-programs-v1")[1]).programs,[program]);assert.deepEqual(JSON.parse(stored.find(r=>r[0]==="bfit-personal-session-history-v1")[1]).attempts,[attempt]);pass("actual validated populated Personal workout stored with exact verified receipt");
  const {origin,cookie,resolveSession,auth}=connectedRequest,initial=createConnectedInitialRoute({enabled:true,origin,issuer,trialApprovalDigest,connectLane:connectRealFixtureLane,confirmations,validateSelectedSnapshot:validator});
  let fenceCalls=0,denyFenceAt=2;
  const deviceTransactionFence=async(one,g)=>{
   assert.equal(g.ownerId,account);assert.equal(g.subject,claims.sub);assert.equal(g.sessionBinding,claims.session_id);
   assert.equal(g.identityRevision,1);assert.equal(g.feature,"cloud-backup");assert.equal(g.entitlementRevision,1);assert.equal(g.synthetic,true);
   assert.equal((await one("SELECT current_user::text AS role")).role,"bfit_customer_native_write_gateway");
   const call=++fenceCalls;
   const allowed=await billing.fence(one,call===denyFenceAt?{...g,entitlementRevision:g.entitlementRevision+1}:g);
   if(call===1&&allowed)await billing.proveContention();
   return allowed;
  };
  const runtime=createConnectedPersonalRuntime({enabled:true,origin,catalog:{},auth,resolveSession,openHistory:async()=>null,deviceTransactionFence,
   fixtureMode:true,readDeviceGrant:(s,feature)=>({status:"authorized",feature,synthetic:true,
    ownerId:s.identity.accountId,sessionBinding:s.claims.session_id,entitlementRevision:1,checkedAtMs:Date.now(),validUntilMs:Date.now()+60000}),
   openInitial:initial});
  const call=(action,args,headers={})=>runtime(new Request(origin+"/bfit/api/connected-initial",{method:"POST",headers:{origin,cookie,"content-type":"application/json",...headers},body:JSON.stringify({action,args})}));
  const iv=await (await call("inventory",{})).json();assert.equal(iv.status,"initial-inventory-ready");assert.equal(iv.scope.accountId,account);
  assert.equal((await call("inventory",{},{cookie:""})).status,401);
  const mapped=structuredClone(food);mapped.owner=claims.sub;mapped.nutrition.owner=claims.sub;
  const proposal={domain:"nutrition",sourceRevision:review.sourceRevision,sourceDigest:review.sourceDigest,reviewDigest:review.reviewDigest,checkpointDigest:review.checkpointDigest,rows:[["bfit-nutrition-v1:"+claims.sub,encodeBundle(mapped,claims.sub)]]};
  const args={domain:"nutrition",request:randomUUID(),proposal};
  const prepared=await (await call("prepare",args)).json();assert.equal(prepared.status,"scoped-intent-reviewed");
  assert.equal((await call("commit",{...args,intent:prepared.intent,confirmed:false})).status,409);
  assert.equal((await call("prepare",{...args,proposal:{...proposal,rows:source.rows}})).status,409);
  const denied=await (await call("commit",{...args,intent:prepared.intent,confirmed:true})).json();
  assert.equal(denied.status,"review-required");assert.equal(fenceCalls,2,billing.lastFailure??"writer did not reach second membership check");assert.equal(count(),"1");
  pass("connected initial transfer rolls back selected rows when the same-transaction fence denies precommit");
  const committed=await (await call("commit",{...args,intent:prepared.intent,confirmed:true})).json();
  assert.equal(fenceCalls,4);assert.equal(committed.status,"commit-acknowledged");
  const receipt=await (await call("receipt",{domain:"nutrition",intent:prepared.intent})).json();assert.equal(receipt.status,"receipt-verified");assert.equal(receipt.digest,prepared.intent.nextDigest);
  pass("actual authenticated initial transfer stores only selected nutrition projection and verifies independent receipt");
  const [key,raw]=JSON.parse(sql("SELECT raw FROM bfit_training_candidate.scoped_initial WHERE domain='nutrition'"))[0];
  assert.deepEqual(validateNutritionRow(key,raw).nutrition.diary,food.nutrition.diary);assert.equal(key,"bfit-nutrition-v1:"+claims.sub);assert.equal(count(),"2");pass("validated nutrition survives uncertain commit and receipt-only recovery");
  held(await tx.write(b,claims,n.intent));assert.equal(count(),"2");assert.equal(JSON.stringify(source),before);pass("duplicate write denied and original local records remain unchanged");
  await qualifyScopedUpdate({claims,account,input,ref,browserFence,confirmations,sql,trialApprovalDigest,connectedRequest,billing});
 }finally{try{sql("DELETE FROM bfit_training_candidate.scoped_initial; DELETE FROM bfit_training_candidate.scoped_consent");}finally{billing.close();}}
 console.log("PASS "+checks+" real scoped semantic writer adapter cases; actual Personal/nutrition validators, injected checkpoint/scope/inventory and native/safety reviewers");
}
