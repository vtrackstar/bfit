// Exact-source integration diagnostic. Fictional data, no real delivery, no provider access.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {createRequire} from "node:module";
const root=resolve(process.argv[2]||".");
const pinned="13ee86288e9be7254a11c2cf7f6a439324d97516";
const tracker="technical/scaling/tracker/";
const blobs={
 [tracker+"private-plan-adapter.mjs"]:"764f195c0a8cebe50ecd3b98777a40b5fc7cffbd",
 [tracker+"workout-tracker.mjs"]:"588bd34bf2ab88ef27005599d12930b436ba00a3",
 [tracker+"paid-session-guard.mjs"]:"3c171e8ecae49fc83fe1b17efddb9a4013424c02",
 "shared/safety-ledger.js":"d057eff304eadd830d0c6828a9632b778447e73f"
};
const git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8"}).trim();
assert.equal(git("rev-parse","HEAD"),pinned);
for(const [path,sha] of Object.entries(blobs)){assert.equal(git("rev-parse","HEAD:"+path),sha);assert.equal(git("hash-object",path),sha);}
const load=path=>import(pathToFileURL(resolve(root,path)).href);
const {bindPrivatePlan,freezePrescription,evaluatePrescription}=await load(tracker+"private-plan-adapter.mjs");
const {createPaidSessionGuard}=await load(tracker+"paid-session-guard.mjs");
const {backupJSON,emptyLog,storageKey,loadLog}=await load(tracker+"workout-tracker.mjs");
const {createStore}=createRequire(import.meta.url)(resolve(root,"shared/safety-ledger.js"));
let n=0;
const makeStorage=()=>{const m=new Map();return {get length(){return m.size},key:i=>[...m.keys()][i]??null,getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};};
const makePlan=(family,days,revision)=>{const id="bfit-premade-"+family+"-"+days+"d";const manifest={plans:[{plan_id:id,plan_version:revision,duration_weeks:12,days_per_week:days,required_sessions:12*days,sessions:Array.from({length:12*days},(_,i)=>({session_id:"synthetic-"+i,planned_week:Math.floor(i/days)+1,planned_day:i%days+1,required:true,title:"Fictional session",exercises:[{exercise_id:"example-a",sets_default:2,sets_entry_option:1,sets_min_recovery_option:1,sets_cap:2}]}))}]};return bindPrivatePlan(manifest,{planId:id,planVersion:revision,planInstanceId:"synthetic-pass5",coachVerified:true});};
const makeGuard=(p,storage)=>createPaidSessionGuard({plan:p,storage,ledger:createStore(storage,{today:()=>"2026-12-07",makeId:()=>"synthetic-event-"+(++n).toString().padStart(8,"0")}),clock:()=>new Date(2026,11,7,12)});
const tests=[];
function check(name,fn){fn();tests.push(name);}
// Candidate policy only: refuse replacing ANY existing log, even identical content. No locking guarantee.
// Calling guard.restore for a fresh record preserves the native safety checks. Not production authorization.
function freshOnlyDiagnostic(plan,storage,guard,raw){
  if(storage.getItem(storageKey(plan))!==null)throw Error("Existing workout record; keep both for review");
  return guard.restore(raw);
}
const hazards=[];
for(const family of ["hypertrophy","body-recomposition"])for(const days of [3,4]){
 const label=family+"-"+days+"d";
 const p=makePlan(family,days,"synthetic-v1"),p2=makePlan(family,days,"synthetic-v2");
 const s=makeStorage(),g=makeGuard(p,s),g2=makeGuard(p2,s);
 const first=p.sessions[0].session_id,second=p.sessions[1].session_id;
 const older=backupJSON(p,emptyLog(p));
 check(label+" revision-separated native keys",()=>assert.notEqual(storageKey(p),storageKey(p2)));
 check(label+" native prescription rejects invented denominator",()=>assert.throws(()=>evaluatePrescription(freezePrescription(p.sessions[0]),[{id:"example-a",planned:1,done:1}])));
 check(label+" active attempt blocks revision switch",()=>{g.begin(first);assert.equal(g2.inspect().blocked,true);assert.throws(()=>g2.begin(first));});
 check(label+" native completion and original record retained",()=>{assert.equal(g.finish(first,{work:[{id:"example-a",planned:2,done:2}]}).progress.completed,1);assert.equal(loadLog(p,s).entries[0].status,"completed");});
 check(label+" fresh-only candidate refuses older record",()=>{const before=s.getItem(storageKey(p));assert.throws(()=>freshOnlyDiagnostic(p,s,g,older));assert.equal(s.getItem(storageKey(p)),before);});
 check(label+" existing backup cannot cross version",()=>{assert.throws(()=>g2.restore(backupJSON(p,loadLog(p,s))));assert.equal(s.getItem(storageKey(p2)),null);});
 // Baseline reproduction, deliberately isolated from the candidate, and explicitly reported as release-blocking.
 const historical=makeStorage(),baseline=makeGuard(p,historical);baseline.begin(first);baseline.finish(first,{work:[{id:"example-a",planned:2,done:2}]});
 const restored=baseline.restore(older);
 if(restored.progress.completed===0&&loadLog(p,historical).entries[0].status==="not_started")hazards.push(label+": older backup replaced completed work");
 check(label+" fresh-only candidate accepts valid empty fixture",()=>{const fresh=makeStorage();const out=freshOnlyDiagnostic(p,fresh,makeGuard(p,fresh),older);assert.equal(out.progress.completed,0);assert.notEqual(fresh.getItem(storageKey(p)),null);});
 check(label+" safety hold blocks restoration and completion",()=>{g.begin(second);g.report("pain");assert.throws(()=>g.finish(second,{work:[{id:"example-a",planned:2,done:2}]}));assert.throws(()=>freshOnlyDiagnostic(p2,s,g2,backupJSON(p2,emptyLog(p2))));assert.equal(loadLog(p,s).entries[0].status,"completed");});
}
console.log(JSON.stringify({pinned,assertionGroups:tests.length,tests,baselineHazards:hazards,releaseAdmission:false,scope:"fictional native-source diagnostic; fresh-only candidate not a transactional production fix"},null,2));
// A green diagnostic proves assertions, NOT release readiness. Keep the known baseline hazard visible.
assert.equal(hazards.length,4,"Pinned baseline behavior changed; investigate rather than assume resolution");
