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
const source=transform5KTransactionUI(readFileSync(root+"/"+path,"utf8"),{enableOwnerReview:true}),url=base+"/"+root+"/milestones/first-5k/index.html",fixed=new Date("2026-12-07T12:00:00Z");
let checks=0;const check=(v,label)=>{assert(v,label);checks++};
const read=p=>p.evaluate(async k=>{const {exportFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");const e=await exportFixture(indexedDB,true);return {data:JSON.parse(e.snapshot.rows.find(([x])=>x===k)?.[1]??"null"),rows:e.snapshot.rows};},key);
const draft=p=>p.evaluate(async()=>{const {createRecoveryFixture}=await import("/technical/native-reliability/pistol-action-recovery.fixture.mjs");return createRecoveryFixture(indexedDB,"first-5k").read();});
const abort=p=>p.evaluate(()=>{const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){const r=put.apply(this,args);if(this.name==="authority")this.transaction.abort();return r;};});
const saved=p=>p.getByText("Saved on this device.",{exact:true}).waitFor();
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{for(const scenario of ["reopen","foreign-safety","prior-day"]){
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
  check(observed.data.active.actual.reduce((a,b)=>a+b,0)>0,label+" real native controller confirmed a checkpoint");
  const marker=r=>JSON.parse(r.rows.find(([k])=>k==="bfit-fixture-5k-attempt")[1]);
  const other=await ctx.newPage();other.on("pageerror",e=>errors.push(String(e)));
  await other.clock.install({time:fixed});await other.goto(url);
  await other.getByText("Another page controls this timer, or exclusive access is unavailable. Close the other page and reopen to review.",{exact:true}).waitFor();
  check(await other.getByRole("button",{name:"Keep saved timer paused",exact:true}).count()===0,label+" competing live page denied ownership");
  if(scenario==="foreign-safety"){
   await other.getByRole("button",{name:"Report safety uncertainty",exact:true}).click();
   await other.getByText("Safety concern and interrupted work recorded. Training remains stopped.",{exact:true}).waitFor();
   const held=await read(other);check(held.data.state.paused&&held.data.state.history.length===0&&!marker(held).running,label+" competing page may record safety without ownership");
   check(!!held.data.state.symptomUnfinished.active,label+" native active work preserved");
   await p.clock.runFor(1200);await p.locator("#backupReview").waitFor();
   check(await p.locator("#dashboard").isHidden(),label+" old timer cannot continue after safety hold");
   check(JSON.stringify(await read(other))===JSON.stringify(held),label+" no additional elapsed or history");
   check(await other.getByRole("button",{name:"Keep saved timer paused",exact:true}).count()===0,label+" safety not bypassed");
  }else{
   await p.close();const before=await read(other);
   if(scenario==="prior-day")await other.clock.setSystemTime(new Date(fixed.getTime()+86400000));
   await other.reload();await other.locator("#backupReview").waitFor();
   if(scenario==="prior-day"){
    await other.getByText("The recorded timer attempt needs owner review. No automatic takeover.",{exact:true}).waitFor();
    check(await other.getByRole("button",{name:"Keep saved timer paused",exact:true}).count()===0,label+" old unfinished day not resumed");
    check(await other.locator("#dashboard").isHidden(),label+" no automatic training");
    check(JSON.stringify(await read(other))===JSON.stringify(before),label+" no mutation on reopen");
    check(await draft(other)===null,label+" no automatic receipt");
    check(await other.getByRole("button",{name:"Export confirmed evidence",exact:true}).isVisible(),label+" evidence available");
   }else{
    await other.getByRole("button",{name:"Keep saved timer paused",exact:true}).waitFor();
    check(JSON.stringify(await read(other))===JSON.stringify(before),label+" reopen no mutation");
    await other.getByRole("button",{name:"Keep saved timer paused",exact:true}).click();
    await other.getByText("Saved timer reviewed. No time was added. Start only when ready.",{exact:true}).waitFor();
    const reviewed=await read(other);check(marker(reviewed).owner!==marker(before).owner&&!marker(reviewed).running,label+" explicit old owner fenced");
    check(JSON.stringify(reviewed.data)===JSON.stringify(before.data),label+" exact confirmed time retained");
    await other.clock.runFor(2500);check(JSON.stringify(await read(other))===JSON.stringify(reviewed),label+" no automatic elapsed credit");
    await other.locator("#start").click();await other.locator("#timerState").filter({hasText:"Timer running"}).waitFor();
    check(marker(await read(other)).running,label+" explicit resume only");
   }
  }
  check(await other.evaluate(()=>Object.keys(localStorage).length===0),label+" no legacy writes");
  check(errors.length===0,label+" no page errors "+errors.join(";"));
  await ctx.close();console.log("NATIVE-5K-OWNER "+label+" PASS");
 }}finally{await browser.close();}
}
// Original 42 groups + two 9-group in-flight stop scenarios = 60 per browser.
console.log(JSON.stringify({checks,expected:99,releaseAdmission:false}));assert.equal(checks,99);
