// Exact native helper source + actual native 5K engine on common fictional transaction authority.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {chromium,firefox,webkit} from "playwright";
import {nativeMeasurementHelper} from "./native-5k-measurement-helper.mjs";
const root="5k-source",path="milestones/first-5k/workout.js",base="http://127.0.0.1:8765",day=Math.floor(Date.UTC(2026,11,7)/86400000);
const git=(...a)=>execFileSync("git",a,{cwd:root,encoding:"utf8"}).trim();
assert.equal(git("rev-parse","HEAD"),"04660120a742fec25543dc5a8e0d53f3d0926110");assert.equal(git("hash-object",path),"daf6b3b6d2384020c418ef046276575fc399b500");
const native=readFileSync(root+"/"+path,"utf8");
const slice=(a,b)=>{const i=native.indexOf(a),j=native.indexOf(b,i+1);assert(i>=0&&j>i,a);return native.slice(i,j);};
const loop=native.split("\n").find(l=>l.trim().startsWith("while(delta>0&&a.index<a.phases.length)"));assert(loop);
const helpers=slice("function validateSnapshot(","function trainingHistory(")+slice("function trainingHistory(","function segmentDetails(")+slice("function phases(","const phaseText=")+slice("function commitRecord(","function friendlyError(")+"function advance(a,delta){"+loop+"}\n"+nativeMeasurementHelper(native)+"\nreturn {validate:validateSnapshot,phases,totals,commitRecord,advance,measurementRecord};";
let checks=0;const check=(v,label)=>{assert(v,label);checks++};
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{for(const scenario of ["valid","moving","wrong-scope","unchecked","implausible","partial"]){
  const label=engine+"/"+scenario,ctx=await browser.newContext();
  await ctx.route("**/native-5k-fictional.html",r=>r.fulfill({contentType:"text/html",body:"<!doctype html><title>Fictional measured run evidence</title>"}));
  const p=await ctx.newPage();await p.goto(base+"/native-5k-fictional.html");
  const seed=await p.evaluate(async({helpers,day,scenario})=>{
   const load=async url=>{const s=document.createElement("script");s.src=url;await new Promise((resolve,reject)=>{s.onload=resolve;s.onerror=reject;document.head.append(s);});};
   await load("/5k-source/shared/running-calculator.js");await load("/5k-source/milestones/first-5k/browser-engine.js");await load("/paid-source/shared/safety-ledger.js");
   const {createNative5KFixture}=await import("/technical/native-reliability/common-5k-lifecycle.fixture.mjs");
   const {initializeFixture,mutateFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");
   const E=BFit5K,F=BFit5KCore,C=BFitRunningCalculator, native=new Function("E","F","C",helpers)(E,F,C);
   // Fictional recent training used solely to exercise native measurement/achievement semantics.
   const history=[-13,-9,-6,-3].map((offset,i)=>({day:day+offset,lane:i%2?"long":"practice",prescriptionId:"synthetic-intake-"+i,runSec:2400,mainSec:2400,totalSec:2880,longestBout:2400,fasterSec:0,mainDistanceM:4800,runningDistanceM:4800,continuousDistanceM:4800,strategy:"continuous",completed:true,check:{effort:"comfortable",recovery:"normal",symptoms:"none"},comparable:true}));
   const state=E.start({goal:"continuous",days:2,walkMin:30,goalTimeSec:null,healthHold:false},history,day);
   // Reuse the native selected reference prescription from the history-supported level.
   // This is a completed fictional timer fixture, not evidence of a real session or eligibility on a particular day.
   const workout=E.plan(state.goal,state.days)[state.level][0],decision={action:"train",workout},phases=native.phases(decision);
   const active={decision,day,phases,index:0,actual:[],finished:false};
   native.advance(active,scenario==="partial"?300+Math.min(100,workout.mainSec/2):workout.totalSec);
   active.finished=true;
   const data={version:1,state,active,pending:null};native.validate(data,day);
   const t=native.totals(active);if(scenario!=="partial"&&!(t.strategy==="continuous"&&t.mainSec>450))throw Error("Fixture did not select a plausible continuous run");
   await initializeFixture(indexedDB,true);
   const s=await mutateFixture(indexedDB,{expectedRevision:0,decide:store=>{store.setItem("bfit-first-5k-dev-v1",JSON.stringify(data));store.setItem("bfit-fixture-5k-attempt",JSON.stringify({owner:"synthetic-measure",running:false,sequence:3}));return {ok:true};}});
   window.day=day;window.f=createNative5KFixture({idb:indexedDB,E,L:BFitSafetyLedger,...native,day:()=>window.day,confirmed:true});window.call=async(m,args)=>{try{return await f[m](...args)}catch(e){return {ok:false,error:String(e)}}};
   return {revision:s.revision,t,history:state.history,level:state.level};
  },{helpers,day,scenario});
  check(seed.history.length===4&&seed.level>0,label+" history-supported fictional native prescription");
  const call=(m,...args)=>p.evaluate(({m,args})=>window.call(m,args),{m,args});
  const evidence=await call("exportEvidence",true);
  const args={owner:"synthetic-measure",effort:scenario==="partial"?"incomplete":"comfortable",symptoms:"none",done:scenario!=="unchecked"&&scenario!=="partial",representative:true,measurement:{distance:{value:scenario==="partial"?0.1:5,unit:"km"},timeSec:scenario==="implausible"?1:Math.max(1,seed.t.mainSec),scope:scenario==="wrong-scope"?"whole-workout":"running-only",timeBasis:scenario==="moving"?"moving":"elapsed",surface:"outdoor"}};
  const logged=await call("act","log",args,seed.revision);
  if(scenario==="implausible"){
   check(!logged.ok,label+" implausible native measurement refused");
   check(JSON.stringify(evidence)===JSON.stringify(await call("exportEvidence",true)),label+" invalid measurement no mutation");
   check((await call("inspect")).data.active.finished,label+" native attempt retained");
   check(!(await call("inspect")).data.state.completed,label+" no award");
   check(await p.evaluate(()=>Object.keys(localStorage).length===0),label+" no legacy writes");
  }else{
   check(logged.ok&&logged.data.pending&&!logged.data.active,label+" native measured pending "+JSON.stringify(logged));
   check(logged.data.state.history.length===4&&!logged.data.state.completed,label+" no early award");
   check(!(await call("act","recover",{recovery:"normal",symptoms:"none"},logged.revision)).ok,label+" same-day recovery refused");
   await p.evaluate(d=>window.day=d,day+1);
   const done=await call("act","recover",{recovery:"normal",symptoms:"none"},logged.revision);
   check(done.ok&&done.data.state.history.length===5&&!done.data.pending,label+" native recovery finalized "+JSON.stringify(done));
   const r=done.data.state.history.at(-1);
   check((done.data.state.completed===true)===(scenario==="valid")&&(scenario==="valid"?r.mainDistanceM===5000&&r.continuousDistanceM===5000:true),label+" exact native achievement gate");
   check(seed.history.every((h,i)=>JSON.stringify(h)===JSON.stringify(done.data.state.history[i])),label+" prior history unchanged");
  }
  await ctx.close();console.log("NATIVE-5K-MEASUREMENT "+label+" PASS");
 }}finally{await browser.close();}
}
console.log(JSON.stringify({checks,expected:123,releaseAdmission:false}));assert.equal(checks,123);
