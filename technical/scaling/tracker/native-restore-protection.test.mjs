// Tests actual native candidate guard; fictional records only.
import assert from "node:assert/strict";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {createRequire} from "node:module";
const root=resolve(process.cwd()),dir="technical/scaling/tracker/";
 const {createPaidSessionGuard}=await import(pathToFileURL(resolve(root,dir+"paid-session-guard.mjs")).href);
 const {bindPrivatePlan}=await import(pathToFileURL(resolve(root,dir+"private-plan-adapter.mjs")).href);
 const {backupJSON,emptyLog,storageKey,loadLog}=await import(pathToFileURL(resolve(root,dir+"workout-tracker.mjs")).href);
 const {createStore}=createRequire(import.meta.url)(resolve(root,"shared/safety-ledger.js"));
 const storage=()=>{const m=new Map();let writes=0;return {get writes(){return writes},get length(){return m.size},key:i=>[...m.keys()][i]??null,getItem:k=>m.get(k)??null,setItem:(k,v)=>{writes++;m.set(k,v)},removeItem:k=>m.delete(k)}};
 let n=0;
 const makePlan=(family,days)=>{const id="bfit-premade-"+family+"-"+days+"d";const manifest={plans:[{plan_id:id,plan_version:"synthetic-v1",duration_weeks:12,days_per_week:days,required_sessions:12*days,sessions:Array.from({length:12*days},(_,i)=>({session_id:"synthetic-"+i,planned_week:Math.floor(i/days)+1,planned_day:i%days+1,required:true,title:"Fictional session",exercises:[{exercise_id:"example-a",sets_default:4,sets_entry_option:2,sets_min_recovery_option:1,sets_cap:4}]}))}]};return bindPrivatePlan(manifest,{planId:id,planVersion:"synthetic-v1",planInstanceId:"synthetic-pass7",coachVerified:true});};
 const g=(plan,s)=>createPaidSessionGuard({plan,storage:s,ledger:createStore(s,{today:()=>"2026-12-07",makeId:()=>"synthetic-event-"+(++n).toString().padStart(8,"0")}),clock:()=>new Date(2026,11,7,12)});
 const checks=[];const check=(name,fn)=>{fn();checks.push(name)};
 for(const family of ["hypertrophy","body-recomposition"])for(const days of [3,4]){
  const p=makePlan(family,days),label=family+"-"+days+"d",id=p.sessions[0].session_id,key=storageKey(p),older=backupJSON(p,emptyLog(p));
  for(const [status,planned,done,choices] of [["completed",4,4,{}],["adapted",2,2,{"example-a":"entry"}],["partial",4,3,{}],["incomplete",4,2,{}]]){
   const s=storage(),guard=g(p,s);guard.begin(id,choices);guard.finish(id,{work:[{id:"example-a",planned,done}]});
   const before=s.getItem(key),count=s.writes;
   check(label+" "+status+" native status",()=>assert.equal(loadLog(p,s).entries[0].status,status));
   check(label+" "+status+" older backup refused",()=>{assert.throws(()=>guard.restore(older));assert.equal(s.getItem(key),before);assert.equal(s.writes,count)});
   check(label+" "+status+" identical replay no write",()=>{guard.restore(backupJSON(p,loadLog(p,s)));assert.equal(s.getItem(key),before);assert.equal(s.writes,count)});
  }
  check(label+" fresh restore",()=>{const s=storage(),guard=g(p,s);guard.restore(older);assert.notEqual(s.getItem(key),null)});
  check(label+" safety hold blocks restore",()=>{const s=storage(),guard=g(p,s);guard.report("pain");assert.throws(()=>guard.restore(older));assert.equal(s.getItem(key),null)});
  check(label+" active workout blocks restore",()=>{const s=storage(),guard=g(p,s);guard.begin(id);assert.throws(()=>guard.restore(older));assert.equal(s.getItem(key),null)});
 }
 console.log(JSON.stringify({passed:checks.length,checks,releaseAdmission:false,scope:"actual isolated candidate guard; no cross-tab or multi-key atomicity claim"},null,2));
