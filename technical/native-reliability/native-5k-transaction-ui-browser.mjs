// Actual pinned 5K UI, isolated transactional controller. No live migration or real exercise.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {chromium,firefox,webkit} from "playwright";
import {transform5KTransactionUI} from "./native-5k-transaction-ui-transform.mjs";
const root="5k-source",path="milestones/first-5k/workout.js",base="http://127.0.0.1:8765",key="bfit-first-5k-dev-v1";
const git=(...a)=>execFileSync("git",a,{cwd:root,encoding:"utf8"}).trim();
assert.equal(git("rev-parse","HEAD"),"04660120a742fec25543dc5a8e0d53f3d0926110");
assert.equal(git("hash-object",path),"daf6b3b6d2384020c418ef046276575fc399b500");
const source=transform5KTransactionUI(readFileSync(root+"/"+path,"utf8")),url=base+"/"+root+"/milestones/first-5k/index.html",fixed=new Date("2026-12-07T12:00:00Z");
let checks=0;const check=(v,label)=>{assert(v,label);checks++};
const read=p=>p.evaluate(async k=>{const {exportFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");const e=await exportFixture(indexedDB,true);return {data:JSON.parse(e.snapshot.rows.find(([x])=>x===k)?.[1]??"null"),rows:e.snapshot.rows};},key);
const draft=p=>p.evaluate(async()=>{const {createRecoveryFixture}=await import("/technical/native-reliability/pistol-action-recovery.fixture.mjs");return createRecoveryFixture(indexedDB,"first-5k").read();});
const abort=p=>p.evaluate(()=>{const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){const r=put.apply(this,args);if(this.name==="authority")this.transaction.abort();return r;};});
const saved=p=>p.getByText("Saved on this device.",{exact:true}).waitFor();
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{for(const scenario of ["normal","timer-abort","recovery-abort","safety","pause-in-flight","finish-in-flight"]){
  const label=engine+"/"+scenario,ctx=await browser.newContext({timezoneId:"UTC",acceptDownloads:true});
  await ctx.route("**/*",r=>r.request().url().startsWith(base+"/")?r.continue():r.abort());
  await ctx.route("**/"+path,r=>r.fulfill({contentType:"application/javascript",body:source}));
  await ctx.route("**/5k-source/shared/safety-ledger.js",r=>r.fulfill({contentType:"application/javascript",body:readFileSync("paid-source/shared/safety-ledger.js","utf8")}));
  await ctx.route("**/native-5k-seed.html",r=>r.fulfill({contentType:"text/html",body:"<!doctype html><title>Fictional seed</title>"}));
  const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(String(e)));
  await p.goto(base+"/native-5k-seed.html");await p.evaluate(async()=>{const {initializeFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");await initializeFixture(indexedDB,true);});
  await p.clock.install({time:fixed});await p.goto(url);
  await p.locator("#walk").selectOption("5");await p.locator("#days").selectOption("2");await p.locator("#ready").check();
  await p.locator("#intake button").click();await p.locator("#pre").waitFor();await saved(p);
  check((await read(p)).data.state.history.length===0,label+" native intake no workout");
  await p.locator("#recovery").selectOption("normal");await p.locator("#symptoms").selectOption("none");await p.getByRole("button",{name:"Show my workout",exact:true}).click();
  await p.locator("#workout").waitFor();await saved(p);check((await read(p)).data.active!==null,label+" confirmed native workout");
  await p.evaluate(()=>{document.getElementById("sound").checked=false;document.getElementById("awake").checked=false;});
  await p.locator("#start").click();await p.locator("#timerState").filter({hasText:"Timer running"}).waitFor();
  if(scenario==="pause-in-flight"||scenario==="finish-in-flight"){
   await p.evaluate(scenario=>{const put=IDBObjectStore.prototype.put;let dispatched=false;
    IDBObjectStore.prototype.put=function(...args){const r=put.apply(this,args);const marker=args[0]?.rows?.find?.(([k])=>k==="bfit-fixture-5k-attempt");
     if(!dispatched&&this.name==="authority"&&marker){const m=JSON.parse(marker[1]);if(m.running&&m.sequence>0){dispatched=true;document.getElementById(scenario==="pause-in-flight"?"pause":"finish").click();}}return r;};
   },scenario);
   await p.clock.runFor(1200);
   if(scenario==="pause-in-flight")await p.getByText("Timer paused. Confirmed elapsed time is kept.",{exact:true}).waitFor();else {await p.locator("#logging").waitFor();await saved(p);}
   const r=await read(p),marker=JSON.parse(r.rows.find(([k])=>k==="bfit-fixture-5k-attempt")[1]);
   check(!marker.running,label+" in-flight stop persisted");check(r.data.active.actual.reduce((a,b)=>a+b,0)>0,label+" in-flight observed checkpoint retained");
   check(r.data.active.finished===(scenario==="finish-in-flight"),label+" correct pause or finish outcome");
   const before=JSON.stringify(r);await p.clock.runFor(2500);check(JSON.stringify(await read(p))===before,label+" no further elapsed credit");
   check(await draft(p)===null,label+" no unresolved manual receipt");
   check(await p.evaluate(()=>Object.keys(localStorage).length===0),label+" no legacy writes");check(errors.length===0,label+" no page errors "+errors.join(";"));
   await ctx.close();console.log("NATIVE-5K-TX-UI "+label+" PASS");continue;
  }
  await p.clock.runFor(1200);await p.waitForFunction(()=>document.getElementById("clock").textContent!=="05:00",{},{timeout:3000}).catch(()=>{});
  // Wait for first committed observed checkpoint rather than assuming a simulated callback completes IDB synchronously.
  let observed;for(let i=0;i<50;i++){observed=await read(p);if(observed.data.active.actual.reduce((a,b)=>a+b,0)>0)break;await p.waitForTimeout(20);}
  check(observed.data.active.actual.reduce((a,b)=>a+b,0)>0,label+" actual confirmed timer checkpoint");
  if(scenario==="timer-abort"){
   await abort(p);await p.clock.runFor(1200);await p.locator("#backupReview").waitFor();
   check((await p.locator("#status").textContent()).includes("Timer save outcome needs review"),label+" timer failure held");
   check(JSON.stringify((await read(p)).data)===JSON.stringify(observed.data),label+" confirmed elapsed retained");
   check(await p.locator("#dashboard").isHidden(),label+" no further timer");
  }else{
   await p.locator("#pause").click();await p.getByText("Timer paused. Confirmed elapsed time is kept.",{exact:true}).waitFor();
   check((await read(p)).data.active.actual.reduce((a,b)=>a+b,0)>0,label+" pause preserves observed time");
   await p.locator("#finish").click();await p.locator("#logging").waitFor();await saved(p);
   check((await read(p)).data.active.finished,label+" native finish confirmed");
   if(scenario==="safety"){
    await p.locator("#postSymptoms").selectOption("unsure");await p.locator("#backupReview").waitFor();
    const held=await read(p);check(held.data.state.paused&&!held.data.active&&!!held.data.state.symptomUnfinished.active,label+" native interrupted evidence");
    check(held.rows.some(([k])=>k.startsWith("bfit-safety-v1:hold:"))&&held.data.state.history.length===0,label+" canonical hold without completion");
    check(await p.locator("#dashboard").isHidden(),label+" further training held");
   }else{
    await p.locator("#effort").selectOption("incomplete");await p.locator("#postSymptoms").selectOption("none");await p.getByRole("button",{name:"Save workout",exact:true}).click();await p.locator("#pending").waitFor();await saved(p);
    const pending=await read(p);check(!pending.data.active&&pending.data.pending&&!pending.data.pending.record.completed&&pending.data.state.history.length===0,label+" actual partial pending without credit");
    await p.locator("#nextRecovery").selectOption("normal");await p.locator("#nextSymptoms").selectOption("none");await p.getByRole("button",{name:"Confirm recovery",exact:true}).click();
    await p.getByText("Your workout is saved. Come back tomorrow to confirm recovery.",{exact:true}).waitFor();check(JSON.stringify(await read(p))===JSON.stringify(pending),label+" same day no finalization");
    await p.clock.setSystemTime(new Date(fixed.getTime()+86400000));await p.reload();await p.locator("#pending").waitFor();
    await p.locator("#nextRecovery").selectOption("normal");await p.locator("#nextSymptoms").selectOption("none");
    if(scenario==="recovery-abort")await abort(p);
    await p.getByRole("button",{name:"Confirm recovery",exact:true}).click();
    if(scenario==="normal"){
     await saved(p);const final=await read(p);check(!final.data.pending&&final.data.state.history.length===1&&!final.data.state.history[0].completed&&!final.data.state.completed,label+" next day partial record finalized once");
     check(await draft(p)===null,label+" manual receipt reconciled");
     await p.reload();await p.locator("#checkin").waitFor();check((await read(p)).data.state.history.length===1,label+" confirmed history survives reload");
    }else{
     await p.getByText("Save outcome needs review. Stop practice and do not repeat this action.",{exact:true}).waitFor();
     check(JSON.stringify(await read(p))===JSON.stringify(pending),label+" failed recovery preserves pending record");
     check((await draft(p)).action.method==="recover",label+" durable manual recovery draft");
     await p.reload();await p.getByRole("button",{name:"Review saved receipt",exact:true}).click();await p.getByText("No verified matching receipt. Keep the draft and do not replay it.",{exact:true}).waitFor();
     check((await read(p)).data.state.history.length===0,label+" no replay or false completion");
    }
   }
  }
  check(await p.evaluate(()=>Object.keys(localStorage).length===0),label+" no legacy writes");
  check(errors.length===0,label+" no page errors "+errors.join(";"));
  await ctx.close();console.log("NATIVE-5K-TX-UI "+label+" PASS");
 }}finally{await browser.close();}
}
// Original 42 groups + two 9-group in-flight stop scenarios = 60 per browser.
console.log(JSON.stringify({checks,expected:180,releaseAdmission:false}));assert.equal(checks,180);
