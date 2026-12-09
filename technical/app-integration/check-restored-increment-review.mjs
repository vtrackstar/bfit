import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {reviewRestoredIncrement as review} from "./restored-increment-review.fixture.mjs";
import {nineSnapshotDigest} from "./nine-family-bound-consent.fixture.mjs";
import {connectedMilestoneKeys,additionalNativeKeys} from "./connected-family-coverage.mjs";
const subject="fixture-increment-owner",key="bfit.conditioning.public.v1",guides=["first-push-up","first-pull-up","first-pistol-squat","first-5k"];
const h=v=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const data={app:{revision:5,history:{logs:[{id:"scheduled-one"}],external:[{id:"outside-one"}]}}};
const base={subject,revision:1,quarantined:false,rows:[[key,JSON.stringify(data)]]};
const fixture=async()=>{
 const n=structuredClone(data);n.app.history.external.push({id:"outside-two"});n.app.revision++;
 return {base:structuredClone(base),remote:structuredClone(base),subject,fictional:true,admission:{version:1,kind:"restore-active-fixture",releaseAdmission:false,destinationObservation:h([]),stageDigest:"a".repeat(64),sourceDigest:await nineSnapshotDigest(base),recordCount:1,sourceRevision:1,activationDigest:"b".repeat(64)},observation:{status:"ready",snapshot:{schema:1,revision:3,quarantined:false,rows:[[key,JSON.stringify(n)],["bfit-fixture-cutover-baseline-v1",JSON.stringify({version:1,sha256:h([])})]]}}};
};
const native=s=>({native:{guides:guides.map((guide,i)=>({guide,status:s.rows.some(([k])=>k===connectedMilestoneKeys[i])?"native-valid":"absent",safety:"no-recorded-hold",interrupted:false})),attempt:"absent"},routines:{records:additionalNativeKeys.map(key=>({key,semanticStatus:s.rows.some(([k])=>k===key)?"semantic-checks-passed":"absent",recoveryRequired:false,interrupted:false}))}});
let checks=0;const ck=(x,m)=>{assert(x,m);checks++};
const q=await fixture(),before=JSON.stringify(q),v=await review({...q,reviewNative:native});
ck(v.status==="restored-increment-reviewed","positive outside append");ck(v.binding.sourceRevision===3&&v.binding.baseRevision===1&&v.binding.remoteRevision===1,"separate revisions");ck(!v.uploadAuthorized&&!v.applyAuthorized,"review only");ck(JSON.stringify(q)===before,"no mutations");
const change=(q,fn)=>{const n=JSON.parse(q.observation.snapshot.rows[0][1]);fn(n);q.observation.snapshot.rows[0][1]=JSON.stringify(n);};
for(const edit of [q=>q.remote.revision++,q=>q.remote.rows[0][1]="{}",q=>q.admission.kind="fresh-explicit",q=>q.admission.sourceDigest="0".repeat(64),q=>q.observation.snapshot.revision=1,q=>q.observation.snapshot.quarantined=true,q=>q.observation.snapshot.rows.push(["bfit-safety-v1:hold:fixture","{}"]),q=>change(q,n=>n.app.history.external.pop()),q=>change(q,n=>n.app.history.external[0].id="changed"),q=>change(q,n=>n.app.history.logs.push({id:"scheduled-two"})),q=>change(q,n=>n.app.history.external.push({id:"outside-three"})),q=>change(q,n=>n.app.revision=5),q=>change(q,n=>n.app.revision=7),q=>change(q,n=>delete n.app.revision),q=>change(q,n=>n.app.revision="6"),q=>q.fictional=false]){
 const q=await fixture();edit(q);ck((await review({...q,reviewNative:native})).status==="review-required","invalid change denied");
}
for(const [family,scope] of [["bfit-50plus-v1","restored-50plus-review-append-v1"],["bfit-glutes-v1","restored-glutes-review-append-v1"]]){
 const make=async()=>{
  const q=await fixture(),prior={reviews:{one:{effort:2}},records:{},plan:"unchanged"},next=structuredClone(prior);
  next.reviews.two={effort:3};
  q.base.rows=[[family,JSON.stringify(prior)]];q.remote=structuredClone(q.base);
  q.admission.sourceDigest=await nineSnapshotDigest(q.base);
  q.observation.snapshot.rows[0]=[family,JSON.stringify(next)];
  return q;
 };
 const q=await make(),v=await review({...q,reviewNative:native});
 ck(v.status==="restored-increment-reviewed"&&v.binding.scope===scope,"scoped check-in append");
 ck(!v.uploadAuthorized&&!v.applyAuthorized&&!v.trainingAuthorized,"review only");
 for(const edit of [n=>n.reviews.one.effort=4,n=>delete n.reviews.one,n=>n.reviews.three={},n=>n.plan="changed",n=>n.records.extra={},n=>delete n.reviews.two]){
  const q=await make();change(q,edit);ck((await review({...q,reviewNative:native})).status==="review-required","unsafe check-in change denied");
 }
}
console.log(JSON.stringify({checks,scope:"fictional restored Conditioning, 50+ and Glutes append review; no upload"}));
