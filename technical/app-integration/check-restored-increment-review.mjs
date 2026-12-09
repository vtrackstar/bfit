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
// Second cloud revision: previously committed source checkpoint must be
// independently resolved and remain identical before and after native review.
const repeated=async()=>{
 const q=await fixture();
 const prior=await review({...q,reviewNative:native});
 assert.equal(prior.status,"restored-increment-reviewed");
 q.base={subject,revision:2,quarantined:false,rows:prior.rows};q.remote=structuredClone(q.base);
 q.observation.snapshot.revision=4;
 change(q,n=>{n.app.history.external.push({id:"outside-three"});n.app.revision++;});
 const checkpoint={subject,revision:2,snapshotDigest:await nineSnapshotDigest(q.base),activationDigest:q.admission.activationDigest,sourceRevision:prior.binding.sourceRevision,sourceDigest:prior.binding.sourceDigest,state:"committed"};
 return {q,checkpoint};
};
{
 const {q,checkpoint}=await repeated(),before=JSON.stringify(q);
 let calls=0;
 const v=await review({...q,reviewNative:native,resolveCheckpoint:()=>{calls++;return checkpoint;}});
 ck(v.status==="restored-increment-reviewed","repeat append reviewed");
 ck(v.binding.baseRevision===2&&v.binding.remoteRevision===2&&v.binding.sourceRevision===4,"independent revisions retained");
 ck(v.binding.baseDigest===checkpoint.snapshotDigest&&calls===2,"checkpoint revalidated");
 ck(!v.uploadAuthorized&&!v.applyAuthorized&&JSON.stringify(q)===before,"no mutations or authority");
 ck((await review({...q,reviewNative:native})).status==="review-required","missing trusted checkpoint denied");
}
for(const mutate of [p=>p.subject="fixture-other",p=>p.revision=1,p=>p.snapshotDigest="0".repeat(64),p=>p.activationDigest="0".repeat(64),p=>p.sourceRevision=4,p=>p.sourceDigest="bad",p=>p.state="open"]){
 const {q,checkpoint}=await repeated();mutate(checkpoint);
 ck((await review({...q,reviewNative:native,resolveCheckpoint:()=>checkpoint})).status==="review-required","invalid checkpoint denied");
}
{
 const {q,checkpoint}=await repeated();let calls=0;
 ck((await review({...q,reviewNative:native,resolveCheckpoint:()=>++calls===1?checkpoint:{...checkpoint,sourceDigest:"c".repeat(64)}})).status==="review-required","checkpoint race denied");
 q.remote.revision=3;
 ck((await review({...q,reviewNative:native,resolveCheckpoint:()=>checkpoint})).status==="review-required","newer remote denied");
}
// Weekend Warrior: existing logs remain byte-equivalent in meaning.
const weekend=async()=>{
 const q=await fixture(),key="bfit-weekend-warrior-v1",prior={logs:{"1-0":{done:true,note:"prior"}},w:"1"},next=structuredClone(prior);
 next.logs["1-1"]={done:true,note:"new"};
 q.base.rows=[[key,JSON.stringify(prior)]];q.remote=structuredClone(q.base);
 q.admission.sourceDigest=await nineSnapshotDigest(q.base);
 q.observation.snapshot.rows[0]=[key,JSON.stringify(next)];return q;
};
{
 const q=await weekend(),v=await review({...q,reviewNative:native});
 ck(v.status==="restored-increment-reviewed"&&v.binding.scope==="restored-weekend-completed-append-v1","new completed session reviewed");
 ck(!v.uploadAuthorized&&!v.applyAuthorized,"review only");
}
for(const edit of [n=>n.logs["1-1"].done=false,n=>n.logs["1-1"].done="true",n=>delete n.logs["1-0"],n=>n.logs["1-0"].note="edited",n=>n.logs["1-2"]={done:true},n=>n.w="2",n=>delete n.logs["1-1"]]){
 const q=await weekend();change(q,edit);ck((await review({...q,reviewNative:native})).status==="review-required","unsafe weekend change denied");
}
const mobility=async()=>{
 const q=await fixture(),key="bfit-mobility-draft-v1",item={key:"ankle",side:"both",level:0,reps:4,streak:0,recheck:false,paused:false,history:[{date:"2026-12-01",result:"comfortable",recovered:false,level:0,reps:4}]};
 const prior={version:2,plan:[structuredClone(item)],archive:[structuredClone(item)],settings:{minutes:10},safetyHold:null,safetyHistory:[]},next=structuredClone(prior);
 for(const field of ["plan","archive"])next[field][0].history.push({date:"2026-12-02",result:"comfortable",recovered:false,level:0,reps:4});
 q.base.rows=[[key,JSON.stringify(prior)]];q.remote=structuredClone(q.base);q.admission.sourceDigest=await nineSnapshotDigest(q.base);
 q.observation.snapshot.rows[0]=[key,JSON.stringify(next)];return q;
};
{
 const q=await mobility(),v=await review({...q,reviewNative:native});
 ck(v.status==="restored-increment-reviewed"&&v.binding.scope==="restored-mobility-stable-practice-v1","paired stable mobility practice");
 ck(!v.uploadAuthorized&&!v.applyAuthorized,"review only");
}
for(const edit of [n=>n.archive[0].history.pop(),n=>n.archive[0].history[1].date="2026-12-03",n=>n.plan[0].history[0].result="help",n=>n.plan[0].level++,n=>n.plan[0].history[1].recovered=true,n=>n.plan[0].history[1].interrupted=true,n=>n.plan[0].history[1].result="pain",n=>n.settings.minutes=20,n=>n.safetyHold={},n=>n.plan.push(structuredClone(n.plan[0])),n=>n.archive[0].paused=true]){
 const q=await mobility();change(q,edit);ck((await review({...q,reviewNative:native})).status==="review-required","unsafe mobility change denied");
}
{

 // Reuse the actual scoped review, not an invented transport proof.
 const {createRestoredIncrementConsent}=await import("./restored-increment-consent.fixture.mjs");
 const {q,checkpoint}=await repeated();
 const identity={subject,tenant:"fixture-tenant",epoch:2,intent:"fixture-increment-intent",verified:true,fresh:true,sessionActive:true};
 let observed={identity,observation:q.observation,admission:q.admission,base:q.base,remote:q.remote},clock=1000;
 const original=structuredClone(observed);
 const c=createRestoredIncrementConsent({observe:()=>observed,reviewNative:native,resolveCheckpoint:()=>checkpoint,now:()=>clock,maxAgeMs:5000});
 const preview=async()=>{const r=await c.review();ck(r.status==="increment-consent-preview"&&!r.uploadAuthorized,"explicit preview");ck(!Object.hasOwn(r.preview,"rows"),"no raw records in preview");return {...r.preview,explicit:true};};
 let p=await preview();const confirmed=await c.confirm(p);ck(confirmed.status==="increment-consent-reviewed"&&!confirmed.uploadAuthorized&&confirmed.binding.baseRevision===2,"exact reviewed consent");ck(JSON.stringify(observed)===JSON.stringify(original),"source unchanged");
 ck((await c.confirm(p)).status==="review-required","one-shot confirmation");
 for(const mutate of [o=>o.identity.epoch++,o=>o.identity.subject="fixture-other",o=>o.identity.intent="fixture-new",o=>o.identity.sessionActive=false,o=>o.identity.tenant="fixture-other-tenant",o=>o.observation.snapshot.revision++,o=>o.remote.revision++,o=>o.admission.activationDigest="0".repeat(64)]){
  observed=structuredClone(original);p=await preview();mutate(observed);ck((await c.confirm(p)).status==="review-required","changed evidence denied");
 }
 observed=structuredClone(original);p=await preview();ck((await c.confirm({...p,explicit:false})).status==="review-required","explicit consent required");
 p=await preview();clock+=5001;ck((await c.confirm(p)).status==="review-required","expired consent denied");clock=1000;
 p=await preview();c.reset();ck((await c.confirm(p)).status==="review-required","cancelled consent denied");
 p=await preview();const pair=await Promise.all([c.confirm(p),c.confirm(p)]);ck(pair.every(v=>v.status==="review-required"),"concurrent confirmation held");

}
console.log(JSON.stringify({checks,scope:"fictional scoped routine increment and consent review; no upload"}));
