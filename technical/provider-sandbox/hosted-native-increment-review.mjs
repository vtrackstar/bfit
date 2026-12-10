// Separate CI process verifies exact native records and continuity using sealed
// program validators. Milestone replay is still independently derived in the
// trusted browser harness; this is not a deployed production verifier.
import assert from "node:assert/strict";
import {readFileSync,mkdtempSync,mkdirSync,writeFileSync,rmSync} from "node:fs";
import {join,dirname,resolve} from "node:path";
import {tmpdir} from "node:os";
import {pathToFileURL} from "node:url";
import {createHash} from "node:crypto";
import {reviewFreshLocalSource} from "../app-integration/fresh-local-source-review.fixture.mjs";
import {describeConnectedNativeEvidence} from "../app-integration/connected-native-family-report.mjs";
import {nineSnapshotDigest} from "../app-integration/nine-family-bound-consent.fixture.mjs";
import {reviewNineFamilySync} from "../app-integration/nine-family-sync-review.fixture.mjs";
import {connectedMilestoneKeys} from "../app-integration/connected-family-coverage.mjs";
import {reviewMilestoneTransition} from "../app-integration/milestone-transition-review.fixture.mjs";
import {buildStrengthReplayModule} from "./strength-replay-source.mjs";
const hash=x=>createHash("sha256").update(x).digest("hex");
assert(process.env.CI==="true"&&process.env.BFIT_SERVER_NATIVE_REVIEW==="1");
const raw=readFileSync(0);assert(raw.length<=8000000);
const {base,packet,fixtureNow}=JSON.parse(raw),b=packet.binding;
assert(Number.isSafeInteger(fixtureNow)&&Math.abs(fixtureNow-Date.now())<=90*86400000);
// Match the fixed browser fixture timezone, never a caller-supplied zone.
process.env.TZ="America/New_York";
const RealDate=Date;
globalThis.Date=new Proxy(RealDate,{construct(t,a){return Reflect.construct(t,a.length?a:[fixtureNow]);},apply(){return new RealDate(fixtureNow).toString();},get(t,k,r){return k==="now"?()=>fixtureNow:Reflect.get(t,k,r);}});
const root=resolve("combined-guest-release2-source"),temp=mkdtempSync(join(tmpdir(),"bfit-increment-review-"));
try{
 const inv=readFileSync(join(root,"app/package-inventory.json"));assert.equal(hash(inv),"b2a083d0b52b1794d534d1e40021d163b26bf464d6e8736e0f13c435d20fa564");
 const entries=JSON.parse(inv).entries;assert.equal(entries.length,95);const seen=new Set();
 for(const e of entries){assert(typeof e.path==="string"&&!seen.has(e.path)&&e.path.split("/").every(x=>x&&x!=="."&&x!=="..")&&!e.path.includes("\\")&&!e.path.includes(":")&&!e.path.endsWith("package.json"));seen.add(e.path);const bytes=readFileSync(join(root,e.path));assert.equal(bytes.length,e.bytes);assert.equal(hash(bytes),e.sha256);const dest=join(temp,e.path);mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,bytes,{flag:"wx"});}
 writeFileSync(join(temp,"package.json"),'{"type":"module"}',{flag:"wx"});
 Object.defineProperty(globalThis,"location",{value:Object.freeze(new URL("https://bfit-app.trainwithbfit.workers.dev/bfit/app/destination-record-review.html"))});
 Object.defineProperty(globalThis,"isSecureContext",{value:true});
 const {reviewNativeSnapshot}=await import(pathToFileURL(join(temp,"app/native-recovery-review.mjs")).href);
 const {reviewRoutineSemantics}=await import(pathToFileURL(join(temp,"app/routine-record-review.mjs")).href);
 const reviewNative=s=>{
  // Match the established browser diagnostic adapter; never pass account
  // authority fields into the native diagnostic validators.
  assert(s.quarantined===false&&Number.isSafeInteger(s.revision)&&Array.isArray(s.rows));
  const snapshot={schema:1,revision:s.revision,quarantined:s.quarantined,rows:s.rows};
  return {native:reviewNativeSnapshot(snapshot),routines:reviewRoutineSemantics(snapshot)};
 };
 assert.equal(await nineSnapshotDigest(base),b.baseDigest);
 const local=await reviewFreshLocalSource({observation:{status:"ready",snapshot:packet.snapshot},subject:b.subject,reviewNative});
 assert.equal(local.status,"local-candidate-reviewed");assert.equal(local.sourceDigest,b.sourceDigest);assert.deepEqual(local.candidate.rows,packet.rows);
 const next={...local.candidate,revision:base.revision+1};assert.equal(await nineSnapshotDigest(next),b.localDigest);assert.equal(hash(JSON.stringify({subject:b.subject,rows:next.rows})),b.candidateDigest);
 const changed=next.rows.filter(([k,v])=>new Map(base.rows).get(k)!==v);assert.equal(changed.length,1);const key=changed[0][0];
 for(const s of [base,next]){const p=reviewNative(s),r=describeConnectedNativeEvidence(s,p.native,p.routines);assert.equal(r.attempt,"absent");assert.equal(r.safetyRows,0);assert(r.families.every(f=>f.present&&!f.recoveryRequired&&["native-valid","semantic-checks-passed"].includes(f.status)));}
 if(!connectedMilestoneKeys.includes(key)){const q=await reviewNineFamilySync({base,local:next,remote:base,expectedSubject:b.subject,consent:{subject:b.subject,explicit:true,scope:"self-training-records"}},reviewNative);assert.equal(q.status,"nine-family-candidate-reviewed");assert.deepEqual(q.rows,next.rows);}
 if(["bfit-first-pushup-v1","bfit-first-pullup-v1"].includes(key)){
  // Generate pure functions from exact hash-checked shipped HTML, never
  // execute page boot, form handlers, storage, or browser receipt claims.
  const strengthPath=join(temp,"strength-replay.mjs");
  writeFileSync(strengthPath,buildStrengthReplayModule(p=>readFileSync(join(temp,p),"utf8")),{flag:"wx"});
  const {replayStrength}=await import(pathToFileURL(strengthPath).href);
  const prior=new Map(base.rows).get(key),candidate=changed[0][1];
  const replayNative=({prior,entry})=>replayStrength(key,prior,entry,fixtureNow);
  const review=next=>reviewMilestoneTransition({key,prior,next,replayNative,fictional:true});
  assert.equal((await review(candidate)).status,"milestone-transition-reviewed","independent native strength replay");
  const bad=JSON.parse(candidate);
  if(key==="bfit-first-pushup-v1")bad.plan.targets[0]++;else bad.targets[0]++;
  assert.equal((await review(JSON.stringify(bad))).status,"review-required");
  const badEntry=JSON.parse(candidate);badEntry.history.at(-1).targets[0]++;
  assert.equal((await review(JSON.stringify(badEntry))).status,"review-required");
  const wrongDay=JSON.parse(candidate);wrongDay.history.at(-1).date="2000-01-01T00:00:00.000Z";
  assert.equal((await review(JSON.stringify(wrongDay))).status,"review-required");
  console.error("INDEPENDENT_STRENGTH_REPLAY_PASS; key="+key+"; denials=3; release_admission=false");
 }
 if(key==="bfit-first-pistol-squat-v1"){
  // Derive the workout directly from the sealed native journal engine already
  // imported by the recovery validator. Do not use packet.milestoneReplay.
  const parts=Object.fromEntries(new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(fixtureNow)).map(x=>[x.type,x.value]));
  const day=parts.year+"-"+parts.month+"-"+parts.day;
  const journal=globalThis.BFitPistolJournal;
  assert(journal&&typeof journal.decode==="function"&&typeof journal.dispatch==="function"&&typeof journal.encode==="function");
  const prior=new Map(base.rows).get(key),candidate=changed[0][1];
  const replayNative=({prior,actions})=>{
   const old=journal.decode(prior,day);
   if(!old.ok||old.state.activeSession)return null;
   let state=old.journal;
   for(const action of actions){const q=journal.dispatch(state,action.method,action.args,day);if(!q.ok)return null;state=q.journal;}
   const encoded=journal.encode(state,day);
   if(!encoded.ok)return null;
   const final=journal.decode(encoded.text,day);
   if(!final.ok||final.state.activeSession||final.state.history.length!==old.state.history.length+1||final.state.history.at(-1)?.complete!==true)return null;
   return encoded.text;
  };
  const review=next=>reviewMilestoneTransition({key,prior,next,replayNative,fictional:true});
  assert.equal((await review(candidate)).status,"milestone-transition-reviewed","independent native pistol replay");
  // A changed prefix, missing finish, or unexpected method must fail even
  // if the submitted browser replay receipt asserts the candidate is valid.
  const bad=JSON.parse(candidate);bad.actions.pop();
  assert.equal((await review(JSON.stringify(bad))).status,"review-required");
  const changedMethod=JSON.parse(candidate);changedMethod.actions.at(-1).method="logSet";
  assert.equal((await review(JSON.stringify(changedMethod))).status,"review-required");
  const extra=JSON.parse(candidate);extra.actions.push(structuredClone(extra.actions.at(-1)));
  assert.equal((await review(JSON.stringify(extra))).status,"review-required");
  // stderr is reserved for sanitized audit metadata; stdout remains JSON.
  console.error("INDEPENDENT_PISTOL_JOURNAL_REPLAY_PASS; denials=3; release_admission=false");
 }
 // Python transaction additionally applies exact family continuity and the
 // existing milestone replay receipt. Other milestone replays still depend
 // on the trusted browser harness. This process never authorizes uploads.
 console.log(JSON.stringify({status:"server-increment-reviewed",baseDigest:b.baseDigest,candidateDigest:b.candidateDigest,sourceDigest:b.sourceDigest,scope:b.scope,key,releaseAdmission:false}));
}finally{globalThis.Date=RealDate;rmSync(temp,{recursive:true,force:true});}
