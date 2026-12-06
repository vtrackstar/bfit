import test from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {createPaidSessionGuard,paidSafetySource} from "./paid-session-guard.mjs";
import {backupJSON,emptyLog,editEntry,storageKey,loadLog} from "./workout-tracker.mjs";
const require=createRequire(import.meta.url);
const {createStore}=require("../../../shared/safety-ledger.js");
function fixture(){
 const m=new Map(); const storage={get length(){return m.size},key:i=>[...m.keys()][i]??null,getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};
 let day="2026-12-06",n=0;
 const ledger=createStore(storage,{today:()=>day,makeId:()=>("synthetic-event-"+(++n).toString().padStart(8,"0"))});
 const plan=(kind="hypertrophy",split=3)=>({plan_id:"bfit-premade-"+kind+"-"+split+"d",plan_version:"v1",plan_instance_id:"fixture",sessions:[{session_id:"w01-d01",planned_week:1,planned_day:1,required:true,label:"One"},{session_id:"w01-d02",planned_week:1,planned_day:2,required:true,label:"Two"}]});
 const g=p=>createPaidSessionGuard({plan:p,storage,ledger,clock:()=>new Date(day+"T12:00:00")});
 return {storage,ledger,plan,g,next:()=>{day="2026-12-07"}};
}
test("stable source across frequencies, overlapping local hold and broad hold",()=>{
 const f=fixture(),a=f.g(f.plan()),b=f.g(f.plan("body-recomposition",4));
 assert.equal(paidSafetySource(f.plan("hypertrophy",4).plan_id),a.source);
 a.report("pain");
 assert.equal(a.inspect().blocked,true);assert.equal(b.inspect().blocked,true);
 assert.equal(f.ledger.inspect("foundation").blocked,false);
 assert.equal(f.ledger.resolveOwn(b.source,{advice:true,safeNow:true}).ok,false);
 assert.equal(f.ledger.resolveOwn(a.source,{advice:true,safeNow:true}).ok,false);
 f.next();assert.equal(f.ledger.resolveOwn(a.source,{advice:true,safeNow:true}).ok,true);
 assert.equal(b.inspect().blocked,false);
 b.report("unsure");assert.equal(f.ledger.inspect("foundation").blocked,true);
});
test("normal completion and active attempt cannot move across splits",()=>{
 const f=fixture(),p=f.plan(),a=f.g(p),b=f.g(f.plan("hypertrophy",4));
 a.begin("w01-d01");assert.equal(b.inspect().blocked,true);
 assert.throws(()=>b.begin("w01-d02"));assert.throws(()=>b.finish("w01-d01"));
 assert.equal(a.finish("w01-d01").progress.completed,1);
 assert.equal(b.inspect().blocked,false);
 assert.throws(()=>a.begin("w01-d01"));
});
test("interrupted attempt preserved without credit; old backup cannot grant credit",()=>{
 const f=fixture(),p=f.plan(),a=f.g(p);
 a.begin("w01-d01");a.finish("w01-d01");
 a.begin("w01-d02");a.report("pain");
 assert.throws(()=>a.finish("w01-d02"));
 assert.throws(()=>a.restore(backupJSON(p,emptyLog(p))));
 a.abandon("Actual partial work retained");
 assert.equal(loadLog(p,f.storage).entries[1].notes,"Actual partial work retained");
 assert.equal(a.inspect().progress.completed,1);
 f.next();f.ledger.resolveOwn(a.source,{advice:true,safeNow:true});
 assert.throws(()=>a.begin("w01-d02"));
 const improper=editEntry(p,emptyLog(p),"w01-d02",{status:"completed"},new Date(2026,11,7,12));
 const before=f.storage.getItem(storageKey(p));
 assert.throws(()=>a.restore(backupJSON(p,improper)),/interrupted workout/);
 assert.equal(f.storage.getItem(storageKey(p)),before);
 assert.equal(f.g(p).inspect().progress.completed,1);
});
test("foreign safety hold interrupts active attempt on inspection",()=>{
 const f=fixture(),p=f.plan(),a=f.g(p);
 a.begin("w01-d01");f.ledger.report("foundation","broad");
 assert.equal(a.inspect().blocked,true);assert.throws(()=>a.finish("w01-d01"));
 a.abandon("Stopped");f.next();f.ledger.resolveOwn("foundation",{advice:true,safeNow:true});
 assert.throws(()=>f.g(p).begin("w01-d01"));
});
test("malformed storage and unrecognized programs fail closed",()=>{
 const f=fixture(),a=f.g(f.plan());
 f.storage.setItem("bfit-paid-attempt-v1:active:paid-hypertrophy","bad json");
 assert.equal(a.inspect().blocked,true);assert.throws(()=>a.begin("w01-d01"));
 assert.throws(()=>paidSafetySource("foundation"));
});

test("a concern reported and resolved while inactive still interrupts the attempt",()=>{
 const f=fixture(),p=f.plan(),a=f.g(p);
 a.begin("w01-d01");f.ledger.report("foundation","broad");f.next();f.ledger.resolveOwn("foundation",{advice:true,safeNow:true});
 assert.throws(()=>a.finish("w01-d01"));
 a.abandon("Stopped while away");assert.equal(loadLog(p,f.storage).entries[0].status,"interrupted");
 assert.throws(()=>a.clear());
});
test("half credit through guarded finish; interrupted attempt cannot earn it",()=>{
 const f=fixture(),p=f.plan(),a=f.g(p),work=[{id:"e",planned:4,done:3}];
 a.begin("w01-d01");assert.equal(a.finish("w01-d01",{status:"partial",work}).progress.completed,0.5);
 a.begin("w01-d02");a.report("pain");assert.throws(()=>a.finish("w01-d02",{status:"partial",work}));
 a.abandon("Work retained",work);assert.equal(a.inspect().progress.completed,0.5);
});

test("bound prescription evidence survives save and rejects fabricated smaller or missing work",()=>{
 const f=fixture(),p={...f.plan(),plan_version:"private-test",plan_instance_id:"owner-test",private_manifest_bound:true};
 p.sessions=p.sessions.map(s=>({...s,working_sets:[{id:"e",standard:4,entry:2,recovery:2}]}));
 const a=f.g(p);a.begin("w01-d01");
 assert.throws(()=>a.finish("w01-d01",{work:[{id:"e",planned:2,done:2}]}));
 const r=a.finish("w01-d01",{work:[{id:"e",planned:4,done:3}]});
 assert.equal(r.progress.completed,0.5);assert.equal(r.log.entries[0].work[0].mode,"standard");
 const bad=JSON.parse(JSON.stringify(r.log));bad.entries[0].work=[{id:"e",planned:8,done:6,mode:"standard"}];
 assert.throws(()=>a.restore(JSON.stringify(bad)),/selected prescription/);
 a.begin("w01-d02",{"e":"entry"});
 assert.equal(a.finish("w01-d02",{work:[{id:"e",planned:2,done:2}]}).progress.completed,1.5);
});


test("pending historical corrections and later attempts preserve original evidence and credits",()=>{
 const f=fixture(),p={...f.plan(),plan_version:"private-test",plan_instance_id:"owner-test",private_manifest_bound:true};
 p.sessions=p.sessions.map(s=>({...s,working_sets:[{id:"e",standard:4,entry:2,recovery:2}]}));
 const a=f.g(p),id="w01-d01";a.begin(id);
 a.finish(id,{work:[{id:"e",planned:4,done:2}]});const before=loadLog(p,f.storage);
 f.next();
 const review={review_id:"SYN-review-1",kind:"later_attempt",training_date:"2026-12-07",note:"Report later completed work for coach review",work:[{id:"e",mode:"standard",planned:4,done:4}]};
 assert.throws(()=>a.requestReview(id,{...review,training_date:"2026-12-08"}),/future date/);
 assert.throws(()=>a.requestReview(id,{...review,training_date:"2026-12-06"}),/later training date/);
 assert.throws(()=>a.requestReview(id,{...review,work:[{id:"e",mode:"standard",planned:2,done:2}]}),/selected prescription/);
 const result=a.requestReview(id,review);
 assert.equal(result.progress.completed,0);assert.deepEqual(result.log.entries,before.entries);
 assert.equal(result.log.review_history[0].state,"pending_owner_review");
 assert.throws(()=>a.requestReview(id,review),/Invalid workout review record/);
 assert.throws(()=>a.restore(backupJSON(p,before)),/pending workout review history/);
 assert.throws(()=>a.clear());assert.throws(()=>a.begin(id));
 const raw=backupJSON(p,result.log);assert.equal(a.restore(raw).log.review_history.length,1);
 const corrupted=JSON.parse(raw);corrupted.review_history[0].original.notes="changed";
 assert.throws(()=>a.restore(JSON.stringify(corrupted)),/original workout was changed/);
});
test("historical entry during safety hold is review-only; it cannot release a hold",()=>{
 const f=fixture(),p={...f.plan(),plan_version:"private-test",plan_instance_id:"owner-test",private_manifest_bound:true};
 p.sessions=p.sessions.map(s=>({...s,working_sets:[{id:"e",standard:4,entry:2,recovery:2}]}));
 const a=f.g(p);a.report("pain");
 const r=a.requestReview("w01-d01",{review_id:"SYN-historical",kind:"historical_entry",training_date:"2026-12-05",source:"paper",note:"Previously reported work; date to be reviewed",work:[{id:"e",mode:"entry",planned:2,done:2}]});
 assert.equal(r.blocked,true);assert.equal(r.progress.completed,0);assert.equal(r.log.entries[0].status,"not_started");
 f.next();f.ledger.resolveOwn(a.source,{advice:true,safeNow:true});assert.throws(()=>a.begin("w01-d01"));
});
