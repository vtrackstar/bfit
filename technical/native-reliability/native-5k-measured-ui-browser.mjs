// Exact native helper source + actual native 5K engine on common fictional transaction authority.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {chromium,firefox,webkit} from "playwright";
import {nativeMeasurementHelper} from "./native-5k-measurement-helper.mjs";
import {transform5KTransactionUI} from "./native-5k-transaction-ui-transform.mjs";
const root="5k-source",path="milestones/first-5k/workout.js",base="http://127.0.0.1:8765",day=Math.floor(Date.UTC(2026,11,7)/86400000);
const git=(...a)=>execFileSync("git",a,{cwd:root,encoding:"utf8"}).trim();
assert.equal(git("rev-parse","HEAD"),"04660120a742fec25543dc5a8e0d53f3d0926110");assert.equal(git("hash-object",path),"daf6b3b6d2384020c418ef046276575fc399b500");
const native=readFileSync(root+"/"+path,"utf8"),controller=transform5KTransactionUI(native,{enableMeasurement:true,enableOwnerReview:true});
const url=base+"/5k-source/milestones/first-5k/index.html";
const slice=(a,b)=>{const i=native.indexOf(a),j=native.indexOf(b,i+1);assert(i>=0&&j>i,a);return native.slice(i,j);};
const loop=native.split("\n").find(l=>l.trim().startsWith("while(delta>0&&a.index<a.phases.length)"));assert(loop);
const helpers=slice("function validateSnapshot(","function trainingHistory(")+slice("function trainingHistory(","function segmentDetails(")+slice("function phases(","const phaseText=")+slice("function commitRecord(","function friendlyError(")+"function advance(a,delta){"+loop+"}\n"+nativeMeasurementHelper(native)+"\nreturn {validate:validateSnapshot,phases,totals,commitRecord,advance,measurementRecord};";
let checks=0;const check=(v,label)=>{assert(v,label);checks++};
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{for(const scenario of ["valid","moving","wrong-scope","unchecked","implausible","partial"]){
  const label=engine+"/"+scenario,ctx=await browser.newContext({timezoneId:"UTC"});
  await ctx.route("**/*",r=>r.request().url().startsWith(base+"/")?r.continue():r.abort());
  await ctx.route("**/"+path,r=>r.fulfill({contentType:"application/javascript",body:controller}));
  await ctx.route("**/5k-source/shared/safety-ledger.js",r=>r.fulfill({contentType:"application/javascript",body:readFileSync("paid-source/shared/safety-ledger.js","utf8")}));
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
  const read=()=>p.evaluate(async()=>{const {exportFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");return exportFixture(indexedDB,true);});
  const state=e=>JSON.parse(e.snapshot.rows.find(([k])=>k==="bfit-first-5k-dev-v1")[1]);
  const marker=e=>JSON.parse(e.snapshot.rows.find(([k])=>k==="bfit-fixture-5k-attempt")?.[1]??"null");
  const draft=()=>p.evaluate(async()=>{const {createRecoveryFixture}=await import("/technical/native-reliability/pistol-action-recovery.fixture.mjs");return createRecoveryFixture(indexedDB,"first-5k").read();});
  const original=await read();
  await p.clock.install({time:new Date("2026-12-07T12:00:00Z")});await p.goto(url);
  await p.getByRole("button",{name:"Keep saved timer paused",exact:true}).waitFor();
  check(JSON.stringify(state(await read()))===JSON.stringify(state(original)),label+" opening does not change training");
  // A second page cannot review or take ownership while this page holds the exclusive lock.
  const other=await ctx.newPage();await other.clock.install({time:new Date("2026-12-07T12:00:00Z")});await other.goto(url);
  await other.getByText("Another page controls this timer, or exclusive access is unavailable. Close the other page and reopen to review.",{exact:true}).waitFor();
  check(await other.getByRole("button",{name:"Keep saved timer paused",exact:true}).count()===0,label+" concurrent page cannot take over");
  await other.close();
  await p.getByRole("button",{name:"Keep saved timer paused",exact:true}).click();await p.getByText("Saved timer reviewed. No time was added. Start only when ready.",{exact:true}).waitFor();
  const reviewed=await read();check(marker(reviewed).owner!==marker(original).owner&&!marker(reviewed).running&&marker(reviewed).sequence===marker(original).sequence+1,label+" old owner fenced");
  check(JSON.stringify(state(reviewed))===JSON.stringify(state(original)),label+" no unobserved time or altered history");
  check(await draft()===null,label+" review receipt acknowledged");
  await p.locator("#logging").waitFor();
  await p.locator("#effort").selectOption(scenario==="partial"?"incomplete":"comfortable");await p.locator("#postSymptoms").selectOption("none");
  if(!["partial","unchecked"].includes(scenario))await p.locator("#done").check();
  await p.locator("#watchNumbers > summary").click();
  await p.locator("#distance").fill(scenario==="partial"?"0.1":"5");
  const sec=scenario==="implausible"?1:Math.max(1,Math.round(seed.t.mainSec));
  await p.locator("#recordMinutes").fill(String(Math.floor(sec/60)));await p.locator("#recordSeconds").fill(String(sec%60));
  await p.locator("#scope").selectOption(scenario==="wrong-scope"?"whole-workout":"running-only");
  await p.locator("#basis").selectOption(scenario==="moving"?"moving":"elapsed");await p.locator("#surface").selectOption("outdoor");
  await p.locator("#representative").check();
  await p.getByRole("button",{name:"Save workout",exact:true}).click();
  if(scenario==="implausible"){
   await p.getByText("Check the distance, elapsed time and units.",{exact:true}).waitFor();
   check(JSON.stringify(await read())===JSON.stringify(reviewed),label+" invalid form no mutation");
   check(await draft()===null,label+" invalid input does not create recovery hold");
   check(await p.locator("#logging").isVisible(),label+" correction remains available");
   check(await p.locator("#celebration").isHidden(),label+" no award");
  }else{
   await p.locator("#pending").waitFor();await p.getByText("Saved on this device.",{exact:true}).waitFor();
   const pending=await read();check(state(pending).pending&&!state(pending).active&&state(pending).state.history.length===4,label+" measured native pending");
   check(await p.locator("#celebration").isHidden(),label+" no early award");
   await p.locator("#nextRecovery").selectOption("normal");await p.locator("#nextSymptoms").selectOption("none");await p.getByRole("button",{name:"Confirm recovery",exact:true}).click();
   await p.getByText("Your workout is saved. Come back tomorrow to confirm recovery.",{exact:true}).waitFor();
   check(JSON.stringify(await read())===JSON.stringify(pending),label+" same day no finalization");
   await p.clock.setSystemTime(new Date("2026-12-08T12:00:00Z"));await p.reload();await p.locator("#pending").waitFor();
   await p.locator("#nextRecovery").selectOption("normal");await p.locator("#nextSymptoms").selectOption("none");await p.getByRole("button",{name:"Confirm recovery",exact:true}).click();await p.getByText("Saved on this device.",{exact:true}).waitFor();
   const done=state(await read());check(done.state.history.length===5&&!done.pending,label+" next-day finalized once");
   check((done.state.completed===true)===(scenario==="valid"),label+" native completion gate");
   check((await p.locator("#celebration").isVisible())===(scenario==="valid"),label+" actual achievement presentation");
   check(seed.history.every((h,i)=>JSON.stringify(h)===JSON.stringify(done.state.history[i])),label+" previous history unchanged");
   check(await draft()===null,label+" manual receipt cleaned");
  }
  check(await p.evaluate(()=>Object.keys(localStorage).length===0),label+" no legacy writes");
  await ctx.close();console.log("NATIVE-5K-MEASURED-UI "+label+" PASS");
 }}finally{await browser.close();}
}
console.log(JSON.stringify({checks,expected:258,releaseAdmission:false}));assert.equal(checks,258);
