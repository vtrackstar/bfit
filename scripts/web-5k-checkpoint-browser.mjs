// Actual 5K native controller, baseline and separate served checkpoint candidate.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {chromium,firefox,webkit} from "playwright";
const root="5k-source",path="milestones/first-5k/workout.js",base="http://127.0.0.1:8765",key="bfit-first-5k-dev-v1";
const git=(...a)=>execFileSync("git",a,{cwd:root,encoding:"utf8"}).trim();
assert.equal(git("rev-parse","HEAD"),"a4b30303442bc12fdb6ec136cc63811466d9248a");assert.equal(git("hash-object",path),"05ac360fda5b02578879c5090623eb2eb16d3658");
const original=readFileSync(root+"/"+path,"utf8"),candidate=readFileSync(path,"utf8");
// Current main 7352f962 controller is byte-identical in this website PR.
// Retain the exact pin and all behavioral save/restore assertions.
assert.equal(execFileSync("git",["hash-object",path],{encoding:"utf8"}).trim(),"3c14d8c32dad6adcf973954e617ec3fbc52bc66a");
const url=base+"/"+root+"/milestones/first-5k/index.html",fixed=new Date("2026-12-07T12:00:00Z");
const read=p=>p.evaluate(k=>localStorage.getItem(k),key);
const actual=s=>s.active?.actual.reduce((a,b)=>a+b,0)??0;
const failWrite=p=>p.evaluate(k=>{const put=Storage.prototype.setItem;Storage.prototype.setItem=function(name,value){if(name===k)throw new DOMException("Synthetic quota failure","QuotaExceededError");return put.call(this,name,value);};},key);
// Current controller deliberately exports a labeled text working copy, not an
// importable recovery JSON file. Validate that boundary and parse its evidence.
async function readWorkingCopy(download){
 const raw=readFileSync(await download.path(),"utf8");
 assert.ok(raw.startsWith("UNCONFIRMED WORKING COPY — not a verified restore file.\n"));
 assert.ok(download.suggestedFilename().endsWith(".txt"));
 const separator=raw.indexOf("\n\n");assert.ok(separator>0);
 return JSON.parse(raw.slice(separator+2));
}
let checks=0,baselineFailures=0;const check=(v,label)=>{assert(v,label);checks++};
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{for(const variant of ["baseline","candidate"])for(const scenario of ["timer-failure","recovery","recovery-failure"]){
  const label=engine+"/"+variant+"/"+scenario,ctx=await browser.newContext({timezoneId:"UTC",acceptDownloads:true});
  await ctx.route("**/*",r=>r.request().url().startsWith(base+"/")?r.continue():r.abort());

  const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(String(e)));
  await p.clock.install({time:fixed});await p.goto(variant==="candidate"?base+"/"+path.replace("workout.js","index.html"):url);
  await p.locator("#walk").selectOption("5");await p.locator("#days").selectOption("2");await p.locator("#ready").check();
  await p.locator("#intake button").click();await p.locator("#pre").waitFor();
  await p.locator("#recovery").selectOption("normal");await p.locator("#symptoms").selectOption("none");await p.getByRole("button",{name:"Show my workout",exact:true}).click();
  await p.locator("#workout").waitFor();
  check(JSON.parse(await read(p)).active!==null,label+" native planned session");
  await p.evaluate(()=>{document.getElementById("sound").checked=false;document.getElementById("awake").checked=false;});
  await p.locator("#start").click();await p.clock.runFor(1200);
  const checkpoint=await read(p);check(actual(JSON.parse(checkpoint))>0,label+" recorded native elapsed time");
  if(scenario==="timer-failure"){
   await failWrite(p);await p.clock.runFor(800);
   check(await read(p)===checkpoint,label+" failed checkpoint does not replace persisted record");
   if(variant==="baseline"){
    check((await p.locator("#timerState").textContent()).includes("Timer running"),label+" baseline timer continues after failed save");baselineFailures++;
    check(await p.locator("#backupReview").isHidden(),label+" baseline no mandatory review");
   }else{
    await p.locator("#backupReview").waitFor();check(await p.locator("#dashboard").isHidden(),label+" candidate stops and holds training");
    check((await p.locator("#status").textContent()).includes("Save outcome needs review"),label+" accurate uncertainty");
    const [d]=await Promise.all([p.waitForEvent("download"),p.locator("#exportUnconfirmed").click()]);
    const u=await readWorkingCopy(d);check(actual(u)>actual(JSON.parse(checkpoint)),label+" unconfirmed elapsed evidence separated");
   }
  }else{
   // Simulated suspension does not count an unobserved gap.
   await p.clock.fastForward(6500);check(actual(JSON.parse(await read(p)))===actual(JSON.parse(checkpoint)),label+" inactive gap not credited");
   check((await p.locator("#timerState").textContent()).includes("paused"),label+" timer paused");
   await p.locator("#start").click();await p.clock.runFor(1200);await p.locator("#finish").click();await p.locator("#logging").waitFor();
   await p.locator("#effort").selectOption("incomplete");await p.locator("#postSymptoms").selectOption("none");await p.getByRole("button",{name:"Save workout",exact:true}).click();await p.locator("#pending").waitFor();
   const pending=await read(p);const s=JSON.parse(pending);check(!s.active&&s.pending&&s.state.history.length===0&&!s.pending.record.completed,label+" pending actual partial workout without credit");
   await p.locator("#nextRecovery").selectOption("normal");await p.locator("#nextSymptoms").selectOption("none");await p.getByRole("button",{name:"Confirm recovery",exact:true}).click();
   check(await read(p)===pending,label+" same-day recovery cannot finalize");
   await p.clock.setSystemTime(new Date(fixed.getTime()+86400000));await p.reload();await p.locator("#pending").waitFor();
   await p.locator("#nextRecovery").selectOption("normal");await p.locator("#nextSymptoms").selectOption("none");
   if(scenario==="recovery-failure")await failWrite(p);
   await p.getByRole("button",{name:"Confirm recovery",exact:true}).click();
   if(scenario==="recovery"){
    const final=JSON.parse(await read(p));check(final.pending===null&&final.state.history.length===1&&final.state.history[0].completed===false&&!final.state.completed,label+" next-day partial record finalized once");
    await p.reload();check(JSON.parse(await read(p)).state.history.length===1,label+" recovery survives reload");
   }else{
    check(await read(p)===pending,label+" failed recovery retains persisted pending record");
    if(variant==="baseline"){
     check(await p.locator("#pending").isHidden()&&await p.locator("#backupReview").isHidden(),label+" baseline displays advanced state without confirmed save");baselineFailures++;
    }else{
     await p.locator("#backupReview").waitFor();check(await p.locator("#dashboard").isHidden(),label+" candidate blocks unconfirmed recovery");
     const [d]=await Promise.all([p.waitForEvent("download"),p.locator("#exportUnconfirmed").click()]);
     const u=await readWorkingCopy(d);check(u.pending===null&&u.state.history.length===1,label+" unconfirmed recovery evidence separate");
    }
   }
  }
  check(errors.length===0,label+" no page errors "+errors.join(";"));await ctx.close();console.log("5K-CHECKPOINT "+label+" PASS");
 }}finally{await browser.close();}
}
console.log(JSON.stringify({checks,baselineFailures,releaseAdmission:false,scope:"exact checked-out native candidate, simulated clock and storage failure; no actual exercise or production transaction"}));assert.equal(checks,150);assert.equal(baselineFailures,6);
