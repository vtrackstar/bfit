import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {reviewQuarantineActivation as review} from "./quarantine-activation-preflight.fixture.mjs";
import {nativeKeys,connectedMilestoneKeys,additionalNativeKeys} from "./connected-family-coverage.mjs";
const subject="fixture-activation-owner",tenant="fixture-activation-tenant",device="fixture-device-b";
const hash=v=>createHash("sha256").update(JSON.stringify(v)).digest("hex"),guides=["first-push-up","first-pull-up","first-pistol-squat","first-5k"],sources=[...guides,"build-glutes","build-mobility","build-conditioning","keep-moving","weekend-warrior"];
const rows=nativeKeys.map(k=>[k,k==="bfit-first-5k-dev-v1"?'{"version":1,"state":{"paused":false},"active":null,"pending":null}':"{}"]).sort(([a],[b])=>a<b?-1:a>b?1:0);
const fixture=()=>{
 const record={revision:1,digest:hash(rows),payload:structuredClone(rows)},binding={subject,tenant,epoch:2,device,scope:"restore-initial-self-training-records",sourceRevision:1,sourceDigest:hash({subject,revision:1,quarantined:false,rows}),exportDigest:record.digest,destinationDigest:hash({empty:true}),recordCount:9};
 const confirmed={status:"restore-evidence-reviewed",binding,restoreAuthorized:false,trainingAuthorized:false,applyAuthorized:false,uploadAuthorized:false,releaseAdmission:false};
 const snapshot={schema:1,revision:0,quarantined:true,rows:[...structuredClone(rows),["bfit-fixture-cutover-baseline-v1",JSON.stringify({version:1,sha256:hash([])})]]};
 const admission={version:1,kind:"restore-quarantined-fixture",releaseAdmission:false,destinationObservation:hash([]),stageDigest:hash({version:1,quarantined:true,binding,record}),sourceDigest:binding.sourceDigest,recordCount:9,sourceRevision:1};
 const account={subject,tenant,epoch:2,verified:true,fresh:true,sessionActive:true,controlState:"not-paused",controlRevision:0,exportDigest:record.digest,exportRevision:1};
 return {observation:{snapshot,admission,conflict:null},confirmed,record,account,device,local:{legacyObservation:hash([]),draftState:"observed-none",conflictState:"observed-none"},fictional:true};
};
const native=s=>({disposition:"review-only",native:{guides:guides.map((guide,i)=>({guide,status:s.rows.some(([k])=>k===connectedMilestoneKeys[i])?"native-valid":"absent",safety:"no-recorded-hold",interrupted:false})),attempt:"absent"},routines:{records:additionalNativeKeys.map(key=>({key,semanticStatus:s.rows.some(([k])=>k===key)?"semantic-checks-passed":"absent",recoveryRequired:false,interrupted:false}))},safety:sources.map(source=>({source,ok:true,blocked:false}))});
let checks=0;const ck=(v,m)=>{assert(v,m);checks++;};
const good=fixture(),before=JSON.stringify(good),out=await review({...good,reviewNative:native});
ck(out.status==="activation-evidence-reviewed","exact quarantine evidence");ck(!out.restoreAuthorized&&!out.trainingAuthorized&&!out.applyAuthorized,"no activation");ck(JSON.stringify(good)===before,"source unchanged");ck(out.binding.quarantineDigest===hash(good.observation),"atomic compare binding");
for(const edit of [q=>q.account.sessionActive=false,q=>q.account.epoch++,q=>q.account.controlState="paused",q=>q.account.exportRevision++,q=>q.device="fixture-other",q=>q.observation.conflict={},q=>q.local.draftState="unknown",q=>q.local.conflictState="unknown",q=>q.local.legacyObservation="0".repeat(64),q=>q.observation.snapshot.quarantined=false,q=>q.observation.snapshot.revision++,q=>q.observation.snapshot.rows[0][1]='{"changed":true}',q=>q.observation.admission.stageDigest="0".repeat(64),q=>q.record.payload.pop(),q=>q.fictional=false]){
 const q=fixture();edit(q);ck((await review({...q,reviewNative:native})).status==="review-required","changed evidence denied");
}
for(const edit of [p=>p.native.guides[0].safety="held",p=>p.native.guides[3].interrupted=true,p=>p.routines.records[0].recoveryRequired=true,p=>p.safety[0].blocked=true,p=>p.safety.pop()]){
 ck((await review({...fixture(),reviewNative:s=>{const p=native(s);edit(p);return p;}})).status==="review-required","native safety denied");
}
console.log(JSON.stringify({checks,scope:"fictional quarantine activation preflight; no writer"}));
