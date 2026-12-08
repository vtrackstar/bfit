// Exact-source integration diagnostic. Fictional data, no real delivery, no provider access.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {createRequire} from "node:module";
const root=resolve(process.argv[2]||".");
const pinned="d7a55643a0b75eaac5685b8ae6ece1a5fbcaed63";
const tracker="technical/scaling/tracker/";
const blobs={
 [tracker+"private-plan-adapter.mjs"]:"764f195c0a8cebe50ecd3b98777a40b5fc7cffbd",
 [tracker+"workout-tracker.mjs"]:"588bd34bf2ab88ef27005599d12930b436ba00a3",
 [tracker+"paid-session-guard.mjs"]:"57b0dcf09c2f48ecbf5ed1f14dea4c161b37f715",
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
const makeStorage=()=>{const m=new Map();let writes=0;return {get writes(){return writes},get length(){return m.size},key:i=>[...m.keys()][i]??null,getItem:k=>m.get(k)??null,setItem:(k,v)=>{writes++;m.set(k,v)},removeItem:k=>{writes++;m.delete(k)}};};
const makePlan=(family,days,revision)=>{const id="bfit-premade-"+family+"-"+days+"d";const manifest={plans:[{plan_id:id,plan_version:revision,duration_weeks:12,days_per_week:days,required_sessions:12*days,sessions:Array.from({length:12*days},(_,i)=>({session_id:"synthetic-"+i,planned_week:Math.floor(i/days)+1,planned_day:i%days+1,required:true,title:"Fictional session",exercises:[{exercise_id:"example-a",sets_default:4,sets_entry_option:2,sets_min_recovery_option:1,sets_cap:4}]}))}]};return bindPrivatePlan(manifest,{planId:id,planVersion:revision,planInstanceId:"synthetic-pass5",coachVerified:true});};
const makeGuard=(p,storage)=>createPaidSessionGuard({plan:p,storage,ledger:createStore(storage,{today:()=>"2026-12-07",makeId:()=>"synthetic-event-"+(++n).toString().padStart(8,"0")}),clock:()=>new Date(2026,11,7,12)});
const tests=[];
function check(name,fn){fn();tests.push(name);}
for(const family of ["hypertrophy","body-recomposition"])for(const days of [3,4]){
 const label=family+"-"+days+"d";
 const p=makePlan(family,days,"synthetic-v1"),p2=makePlan(family,days,"synthetic-v2");
 const s=makeStorage(),g=makeGuard(p,s),g2=makeGuard(p2,s);
 const first=p.sessions[0].session_id,second=p.sessions[1].session_id;
 const older=backupJSON(p,emptyLog(p));
 check(label+" revision-separated native keys",()=>assert.notEqual(storageKey(p),storageKey(p2)));
 check(label+" native prescription rejects invented denominator",()=>assert.throws(()=>evaluatePrescription(freezePrescription(p.sessions[0]),[{id:"example-a",planned:1,done:1}])));
 check(label+" active attempt blocks revision switch",()=>{g.begin(first);assert.equal(g2.inspect().blocked,true);assert.throws(()=>g2.begin(first));});
 check(label+" native completion and original record retained",()=>{assert.equal(g.finish(first,{work:[{id:"example-a",planned:4,done:4}]}).progress.completed,1);assert.equal(loadLog(p,s).entries[0].status,"completed");});
 const key=storageKey(p),current=s.getItem(key),saved=backupJSON(p,loadLog(p,s));
 const unchanged=(storage,fn)=>{const before=storage.writes,entries=Array.from({length:storage.length},(_,i)=>[storage.key(i),storage.getItem(storage.key(i))]);fn();assert.equal(storage.writes,before);assert.deepEqual(Array.from({length:storage.length},(_,i)=>[storage.key(i),storage.getItem(storage.key(i))]),entries);};
 check(label+" native stale restore blocked byte-for-byte",()=>unchanged(s,()=>assert.throws(()=>g.restore(older))));
 check(label+" native identical restore is zero-write no-op",()=>unchanged(s,()=>assert.equal(g.restore(saved).progress.completed,1)));
 check(label+" existing backup cannot cross version",()=>unchanged(s,()=>assert.throws(()=>g2.restore(saved))));
 check(label+" malformed backup cannot replace existing",()=>unchanged(s,()=>assert.throws(()=>g.restore("{"))));
 check(label+" valid fresh restore and identical replay",()=>{const fresh=makeStorage(),fg=makeGuard(p,fresh);assert.equal(fg.restore(saved).progress.completed,1);assert.equal(fresh.getItem(key),current);unchanged(fresh,()=>fg.restore(saved));});
 check(label+" corrupt existing record fails closed",()=>{const corrupt=makeStorage();corrupt.setItem(key,"{");unchanged(corrupt,()=>assert.throws(()=>makeGuard(p,corrupt).restore(saved)));});
 check(label+" existing active attempt refuses even identical backup",()=>{g.begin(second);unchanged(s,()=>assert.throws(()=>g.restore(saved)));g.abandon();});
 for(const [status,choices,planned,done] of [["adapted",{"example-a":"entry"},2,2],["partial",{},4,3],["incomplete",{},4,1]]){
  check(label+" "+status+" history protected from stale replacement",()=>{const x=makeStorage(),gx=makeGuard(p,x);gx.begin(first,choices);gx.finish(first,{work:[{id:"example-a",planned,done}]});assert.equal(loadLog(p,x).entries[0].status,status);unchanged(x,()=>assert.throws(()=>gx.restore(older)));const copy=backupJSON(p,loadLog(p,x));unchanged(x,()=>gx.restore(copy));});
 }
 check(label+" safety hold blocks restoration and completion",()=>{g.begin(second);g.report("pain");assert.throws(()=>g.finish(second,{work:[{id:"example-a",planned:4,done:4}]}));assert.throws(()=>g2.restore(backupJSON(p2,emptyLog(p2))));assert.equal(loadLog(p,s).entries[0].status,"completed");});
}
console.log(JSON.stringify({pinned,assertionGroups:tests.length,tests,releaseAdmission:false,scope:"exact current native guard; fictional sequential storage, no cross-tab atomicity or production admission"},null,2));
assert.equal(tests.length,60);
