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
const source=transform5KTransactionUI(readFileSync(root+"/"+path,"utf8"),{enableOwnerReview:true,enableReturn:true}),url=base+"/"+root+"/milestones/first-5k/index.html",fixed=new Date("2026-12-07T12:00:00Z");
let checks=0;const check=(v,label)=>{assert(v,label);checks++};
const read=p=>p.evaluate(async k=>{const {exportFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");const e=await exportFixture(indexedDB,true);return {data:JSON.parse(e.snapshot.rows.find(([x])=>x===k)?.[1]??"null"),rows:e.snapshot.rows};},key);
const draft=p=>p.evaluate(async()=>{const {createRecoveryFixture}=await import("/technical/native-reliability/pistol-action-recovery.fixture.mjs");return createRecoveryFixture(indexedDB,"first-5k").read();});
const abort=p=>p.evaluate(()=>{const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){const r=put.apply(this,args);if(this.name==="authority")this.transaction.abort();return r;};});
const saved=p=>p.getByText("Saved on this device.",{exact:true}).waitFor();
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{for(const scenario of ["return","abort","foreign"]){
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
  await p.clock.runFor(1200);
  let observed;for(let i=0;i<50;i++){observed=await read(p);if(observed.data.active.actual.reduce((a,b)=>a+b,0)>0)break;await p.waitForTimeout(20);}
  check(observed.data.active.actual.reduce((a,b)=>a+b,0)>0,label+" actual confirmed partial time");
  await p.locator("#pause").click();await p.getByText("Timer paused. Confirmed elapsed time is kept.",{exact:true}).waitFor();
  await p.locator("#finish").click();await p.locator("#logging").waitFor();await saved(p);
  await p.locator("#postSymptoms").selectOption("unsure");await p.locator("#painConfirm").waitFor();
  const held=await read(p);check(held.data.state.paused&&held.data.state.symptomUnfinished.active&&held.data.state.history.length===0,label+" native interruption no workout credit");
  await p.locator("#ackPain").click();await p.locator("#returnPanel").waitFor();
  const ack=await read(p);check(ack.data.state.paused&&ack.data.state.safetyAcknowledged,label+" acknowledgement does not return");
  await p.locator("#cleared").check();await p.locator("#symptomFree").check();await p.locator("#returnWalk").selectOption("5");
  await p.getByRole("button",{name:"Find my new starting point",exact:true}).click();
  await p.getByText("Keep training stopped today. Confirm return on a later day, consistent with professional advice.",{exact:true}).waitFor();
  check(JSON.stringify(await read(p))===JSON.stringify(ack),label+" same-day no mutation");
  check(await draft(p)===null,label+" refused return no unfinished action");
  await p.clock.setSystemTime(new Date(fixed.getTime()+86400000));
  if(scenario==="foreign"){
   await p.evaluate(async()=>{const {mutateFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");return mutateFixture(indexedDB,{allowStaleSafety:true,decide:s=>BFitSafetyLedger.createStore(s).report("foundation","broad")});});
   const before=await read(p);await p.reload();await p.locator("#backupReview").waitFor();
   check(await p.locator("#returnPanel").isHidden(),label+" foreign concern blocks return controls");
   check(JSON.stringify(await read(p))===JSON.stringify(before),label+" foreign hold not changed");
   check(await draft(p)===null,label+" no automatic return");
   check(await p.locator("#dashboard").isHidden(),label+" no training controls");
  }else{
   await p.reload();await p.locator("#returnPanel").waitFor();
   await p.locator("#cleared").check();await p.locator("#symptomFree").check();await p.locator("#returnWalk").selectOption("5");
   const before=await read(p);if(scenario==="abort")await abort(p);
   await p.getByRole("button",{name:"Find my new starting point",exact:true}).click();
   if(scenario==="abort"){
    await p.getByText("Save outcome needs review. Stop practice and do not repeat this action.",{exact:true}).waitFor();
    check(JSON.stringify(await read(p))===JSON.stringify(before),label+" native and canonical return abort together");
    check((await draft(p)).action.method==="returnAfterConcern",label+" unfinished return receipt retained");
    await p.reload();await p.getByRole("button",{name:"Review saved receipt",exact:true}).click();await p.getByText("No verified matching receipt. Keep the draft and do not replay it.",{exact:true}).waitFor();
    check(await p.locator("#dashboard").isHidden(),label+" unresolved return held");
    check((await read(p)).data.state.paused,label+" no automatic return");
   }else{
    await p.getByText("Your starting plan has been reassessed. Follow your healthcare professional’s advice.",{exact:true}).waitFor();
    const done=await read(p);check(!done.data.state.paused&&done.data.state.clearanceSelfReported,label+" confirmed explicit native return");
    check(JSON.stringify(done.data.state.history)===JSON.stringify(held.data.state.history)&&JSON.stringify(done.data.state.symptomUnfinished)===JSON.stringify(held.data.state.symptomUnfinished),label+" exact interrupted work preserved");
    check(done.rows.some(([k])=>k.startsWith("bfit-safety-v1:return:"))&&await draft(p)===null,label+" atomic canonical return and receipt");
    await p.reload();await p.locator("#pre").waitFor();check((await read(p)).data.active===null,label+" no automatic workout");
   }
  }
  check(await p.evaluate(()=>Object.keys(localStorage).length===0),label+" no legacy writes");
  check(errors.length===0,label+" no page errors "+errors.join(";"));
  await ctx.close();console.log("NATIVE-5K-RETURN-UI "+label+" PASS");
 }}finally{await browser.close();}
}
// Original 42 groups + two 9-group in-flight stop scenarios = 60 per browser.
console.log(JSON.stringify({checks,expected:117,releaseAdmission:false}));assert.equal(checks,117);
