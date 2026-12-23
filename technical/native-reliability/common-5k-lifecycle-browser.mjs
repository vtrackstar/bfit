// Exact native helper source + actual native 5K engine on common fictional transaction authority.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {chromium,firefox,webkit} from "playwright";
const root="5k-source",path="milestones/first-5k/workout.js",base="http://127.0.0.1:8765",day=Math.floor(Date.UTC(2026,11,7)/86400000);
const git=(...a)=>execFileSync("git",a,{cwd:root,encoding:"utf8"}).trim();
assert.equal(git("rev-parse","HEAD"),"04660120a742fec25543dc5a8e0d53f3d0926110");assert.equal(git("hash-object",path),"daf6b3b6d2384020c418ef046276575fc399b500");
const native=readFileSync(root+"/"+path,"utf8");
const slice=(a,b)=>{const i=native.indexOf(a),j=native.indexOf(b,i+1);assert(i>=0&&j>i,a);return native.slice(i,j);};
const loop=native.split("\n").find(l=>l.trim().startsWith("while(delta>0&&a.index<a.phases.length)"));assert(loop);
const helpers=slice("function validateSnapshot(","function trainingHistory(")+slice("function trainingHistory(","function segmentDetails(")+slice("function phases(","const phaseText=")+slice("function commitRecord(","function friendlyError(")+"function advance(a,delta){"+loop+"}\nreturn {validate:validateSnapshot,phases,totals,commitRecord,advance};";
let checks=0;const check=(v,n)=>{assert(v,n);checks++};
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext();
  await ctx.route("**/native-5k-fictional.html",r=>r.fulfill({contentType:"text/html",body:"<!doctype html><title>Fictional native transaction test</title>"}));
  const a=await ctx.newPage(),b=await ctx.newPage();
  for(const p of [a,b]){
   await p.goto(base+"/native-5k-fictional.html");
   await p.evaluate(async({helpers,day})=>{
    const load=async url=>{const script=document.createElement("script");script.src=url;await new Promise((resolve,reject)=>{script.onload=resolve;script.onerror=reject;document.head.append(script);});};
    await load("/5k-source/shared/running-calculator.js");await load("/5k-source/milestones/first-5k/browser-engine.js");await load("/paid-source/shared/safety-ledger.js");
    const {createNative5KFixture}=await import("/technical/native-reliability/common-5k-lifecycle.fixture.mjs");
    const E=BFit5K,L=BFitSafetyLedger;
    const native=new Function("E","F","C",helpers)(E,BFit5KCore,BFitRunningCalculator);
    window.day=day;window.f=createNative5KFixture({idb:indexedDB,E,L,...native,day:()=>window.day,confirmed:true});
    window.call=async(m,args)=>{try{return await f[m](...args)}catch(e){return {ok:false,error:String(e)}}};
   },{helpers,day});
  }
  const call=(p,m,...args)=>p.evaluate(({m,args})=>window.call(m,args),{m,args});
  const act=(p,m,args,rev,receipt=null)=>call(p,"act",m,args,rev,receipt);
  const inspect=p=>call(p,"inspect");
  check(await call(a,"initialize")===true,engine+" explicit authority");
  const intake=await act(a,"intake",{goal:"runwalk",days:2,walkMin:5,healthHold:false},0);check(intake.ok&&intake.data.state.history.length===0,engine+" actual native intake");
  const planned=await act(a,"plan",{symptoms:"none",recovery:"normal"},intake.revision);check(planned.ok&&planned.data.active.phases.length>0,engine+" actual native plan");
  const starts=await Promise.all([act(a,"start",{owner:"synthetic-a"},planned.revision),act(b,"start",{owner:"synthetic-b"},planned.revision)]);
  check(starts.filter(x=>x.ok).length===1,engine+" one timer owner");
  const winner=starts[0].ok?a:b,loser=starts[0].ok?b:a,started=starts.find(x=>x.ok),o=started.attempt.owner,other=o==="synthetic-a"?"synthetic-b":"synthetic-a";
  check(!(await act(loser,"checkpoint",{owner:other,sequence:0,delta:1,visible:true},started.revision)).ok,engine+" nonowner refused");
  const checkpoint=await act(winner,"checkpoint",{owner:o,sequence:0,delta:2,visible:true},started.revision);
  check(checkpoint.ok&&checkpoint.data.active.actual.reduce((x,y)=>x+y,0)===2,engine+" native observed phase time");
  check(!(await act(winner,"checkpoint",{owner:o,sequence:0,delta:2,visible:true},checkpoint.revision)).ok,engine+" repeated sequence refused");
  check(!(await act(winner,"finish",{owner:o,sequence:1},checkpoint.revision)).ok,engine+" running finish requires pause");
  const gap=await act(winner,"checkpoint",{owner:o,sequence:1,delta:8,visible:true},checkpoint.revision);
  check(gap.ok&&!gap.attempt.running&&JSON.stringify(gap.data.active.actual)===JSON.stringify(checkpoint.data.active.actual),engine+" no unobserved gap credited");
  check(!(await act(loser,"start",{owner:other},gap.revision)).ok,engine+" no silent ownership transfer");
  const resumed=await act(winner,"start",{owner:o},gap.revision);check(resumed.ok,engine+" explicit owner resume");
  const hidden=await act(winner,"checkpoint",{owner:o,sequence:2,delta:2,visible:false},resumed.revision);check(hidden.ok&&!hidden.attempt.running&&hidden.data.active.actual[0]===2,engine+" hidden gap ignored");
  const prior=await call(a,"exportEvidence",true);
  await winner.evaluate(()=>{const put=IDBObjectStore.prototype.put;window.restorePut=()=>IDBObjectStore.prototype.put=put;IDBObjectStore.prototype.put=function(...args){const r=put.apply(this,args);if(this.name==="authority")this.transaction.abort();return r;};});
  const failed=await act(winner,"finish",{owner:o,sequence:3},hidden.revision);check(!failed.ok,engine+" injected finish abort");
  await winner.evaluate(()=>restorePut());
  check(JSON.stringify(prior)===JSON.stringify(await call(b,"exportEvidence",true)),engine+" committed timer retained after abort");
  const receipt=await winner.evaluate(()=>crypto.randomUUID());
  const finished=await act(winner,"finish",{owner:o,sequence:3},hidden.revision,receipt);check(finished.ok&&finished.data.active.finished,engine+" native manual finish receipt");
  check(!(await act(winner,"finish",{owner:o,sequence:4},finished.revision,receipt)).ok,engine+" duplicate receipt denied");
  const logged=await act(winner,"log",{owner:o,effort:"incomplete",symptoms:"none"},finished.revision);check(logged.ok&&!logged.data.active&&logged.data.pending&&!logged.data.pending.record.completed&&logged.data.state.history.length===0,engine+" native partial pending");
  check(!(await act(loser,"recover",{recovery:"normal",symptoms:"none"},logged.revision)).ok,engine+" same day not finalized");
  for(const p of [a,b])await p.evaluate(d=>window.day=d,day+1);
  const recoveries=await Promise.all([act(a,"recover",{recovery:"normal",symptoms:"none"},logged.revision),act(b,"recover",{recovery:"normal",symptoms:"none"},logged.revision)]);
  check(recoveries.filter(x=>x.ok).length===1,engine+" one recovery finalization");
  const done=await inspect(a);check(done.ok&&!done.data.pending&&done.data.state.history.length===1&&!done.data.state.history[0].completed&&!done.data.state.completed,engine+" native partial record no false achievement");
  for(const p of [a,b])await p.evaluate(d=>window.day=d,day+2);
  const next=await act(a,"plan",{symptoms:"none",recovery:"normal"},done.revision);check(next.ok,engine+" next eligible native practice");
  const began=await act(a,"start",{owner:"synthetic-a"},next.revision);check(began.ok,engine+" next active timer");
  const observed=await act(a,"checkpoint",{owner:"synthetic-a",sequence:0,delta:1,visible:true},began.revision);check(observed.ok,engine+" observed partial");
  const report=await call(b,"report","unsure");check(report.ok&&report.safety.blocked,engine+" canonical safety independent of timer owner");
  const held=await inspect(a);check(held.ok&&held.data.state.paused&&held.data.state.symptomUnfinished.active.actual[0]===1&&!held.data.active&&!held.attempt.running&&held.data.state.history.length===1,engine+" preserved exact interrupted native work without credit");
  check(!(await act(a,"checkpoint",{owner:"synthetic-a",sequence:1,delta:2,visible:true},held.revision)).ok,engine+" hold blocks further checkpoints");
  check(await a.evaluate(()=>Object.keys(localStorage).length===0),engine+" no legacy writes");
  await ctx.close();console.log("COMMON-5K "+engine+" PASS");
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,expected:81,releaseAdmission:false}));assert.equal(checks,81);
