import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {chromium,firefox,webkit} from "playwright";
const root="transactional-glutes-rehearsal",base="https://vtrackstar.github.io/bfit/app-rehearsal/";
const paths=new Set(JSON.parse(readFileSync(root+"/app/package-inventory.json","utf8")).entries.map(x=>x.path).concat(["runtime/routine-transaction-runtime.mjs","guides/build-your-glutes/index.html","guides/build-your-glutes/transactional-routine.mjs"]));
const main=new Set(execFileSync("git",["ls-files","-z"],{cwd:"main-source",encoding:"utf8"}).split("\0"));
let checks=0;const ck=(x,m)=>{assert(x,m);checks++};
for(const [name,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/New_York"});
  await ctx.route("**/*",r=>{const u=r.request().url();if(!u.startsWith(base))return r.abort();const p=new URL(u).pathname.slice(new URL(base).pathname.length),dir=paths.has(p)?root:main.has(p)?"main-source":null;if(!dir)return r.abort();return r.fulfill({contentType:p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":"application/octet-stream",body:readFileSync(join(dir,p))});});
  const p=await ctx.newPage();await p.clock.install({time:new Date("2026-12-07T23:00:00Z")});await p.goto(base+"app/index.html");await p.getByRole("button",{name:"Initialize fictional app records",exact:true}).click();await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  await p.goto(base+"guides/build-your-glutes/index.html");
  const ready=()=>p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved"}).waitFor();
  const read=()=>p.evaluate(async()=>{const m=await import("../../runtime/common-transaction.fixture.mjs");return m.inspectFixture(indexedDB);});
  await ready();const weight=p.getByLabel("Hip-thrust machine: Weight",{exact:true});
  await weight.fill("20");await ready();await p.getByLabel("Hip-thrust machine: Set 1 reps",{exact:true}).fill("8");await ready();
  const saved=await read(),raw=saved.snapshot.rows.find(([k])=>k==="bfit-glutes-v1")?.[1];
  ck(typeof raw==="string"&&JSON.parse(raw).records["1A"].moves.thrust.reps[0]==="8",name+" actual routine practice stored");
  // The native full-workout path must preserve the separate unfinished Day A.
  const glutes=async()=>JSON.parse((await read()).snapshot.rows.find(([k])=>k==="bfit-glutes-v1")[1]);
  await p.locator("#day").selectOption("B");await ready();
  for(const card of [p.locator("#cards article").nth(0),p.locator("#cards article").nth(1)]){
   await card.getByLabel(/: Weight$/).fill("20");await ready();
   await card.getByLabel(/: Set 1 reps$/).fill("8");await ready();
   await card.getByLabel(/: Set 2 reps$/).fill("8");await ready();
   await card.getByLabel(/: My reps felt controlled$/).check();await ready();
  }
  await p.locator("#sessionOutcome").selectOption("normal");await ready();
  await p.locator("#finish").click();await ready();
  const complete=await glutes();
  ck(complete.records["1B"].done===true&&!complete.records["1B"].shortened&&!complete.records["1B"].interrupted,name+" full native workout saved");
  ck(complete.records["1A"].moves.thrust.reps[0]==="8"&&!complete.records["1A"].done,name+" separate unfinished practice retained");
  await p.reload();await ready();
  ck((await glutes()).records["1B"].done===true&&await p.locator("#day").inputValue()==="A",name+" completion survives reload and native pending Day A takes priority");
  await p.locator("#day").selectOption("B");await ready();
  ck(await p.locator("#finish").textContent()==="Reopen workout",name+" completed visit can be reopened explicitly");
  await p.locator("#finish").click();await ready();
  ck((await glutes()).records["1B"].done===false,name+" explicit reopen changes same visit");
  await p.locator("#finish").click();await ready();
  const finished=await glutes();
  ck(Object.values(finished.records).filter(r=>r.done).length===1&&finished.records["1B"].done===true,name+" refinish does not create duplicate visit");
  await p.locator("#day").selectOption("A");await ready();
  const beforeHold=await read();
  await p.locator("#sessionOutcome").selectOption("unsure");await ready();
  const held=await read(),record=JSON.parse(held.snapshot.rows.find(([k])=>k==="bfit-glutes-v1")[1]);
  ck(record.records["1A"].interrupted===true&&record.records["1A"].moves.thrust.reps[0]==="8",name+" incomplete practice retained");
  ck(held.snapshot.rows.some(([k,v])=>k.startsWith("bfit-safety-v1:hold:")&&JSON.parse(v).source==="build-glutes"&&JSON.parse(v).scope==="broad"),name+" shared hold persisted with routine");
  ck(held.snapshot.revision===beforeHold.snapshot.revision+1,name+" one transaction for concern and workout");
  ck(JSON.stringify(record.records["1B"])===JSON.stringify(finished.records["1B"]),name+" safety interruption retains prior completed visit");
  ck(await p.evaluate(()=>localStorage.length===0),name+" no competing storage");
  await p.goto(base+"app/index.html");await p.getByText("Training paused — review the originating safety concern.",{exact:true}).first().waitFor();ck(await p.getByText("Training paused — review the originating safety concern.",{exact:true}).count()===4,name+" four native controllers see Glutes hold");
  await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"actual Glutes controller in private common transaction",releaseAdmission:false}));assert.equal(checks,39);
