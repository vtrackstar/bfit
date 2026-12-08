import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {chromium,firefox,webkit} from "playwright";
const root="transactional-routine-rehearsal",base="https://vtrackstar.github.io/bfit/app-rehearsal/";
const paths=new Set(JSON.parse(readFileSync(root+"/app/package-inventory.json","utf8")).entries.map(x=>x.path));
const main=new Set(execFileSync("git",["ls-files","-z"],{cwd:"main-source",encoding:"utf8"}).split("\0"));
let checks=0;const ck=(x,m)=>{assert(x,m);checks++};
for(const [name,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/New_York"});
  await ctx.route("**/*",r=>{const u=r.request().url();if(!u.startsWith(base))return r.abort();const p=new URL(u).pathname.slice(new URL(base).pathname.length),dir=paths.has(p)?root:main.has(p)?"main-source":null;if(!dir)return r.abort();return r.fulfill({contentType:p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":"application/octet-stream",body:readFileSync(join(dir,p))});});
  const p=await ctx.newPage();await p.clock.install({time:new Date("2026-12-07T23:00:00Z")});await p.goto(base+"app/index.html");await p.getByRole("button",{name:"Initialize fictional app records",exact:true}).click();await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  await p.goto(base+"guides/build-your-mobility/index.html");
  const ready=()=>p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved"}).waitFor();
  const read=()=>p.evaluate(async()=>{const m=await import("../../runtime/common-transaction.fixture.mjs");return m.inspectFixture(indexedDB);});
  await ready();await p.getByRole("button",{name:"See my workout",exact:true}).click();await ready();
  const first=await read(),raw=first.snapshot.rows.find(([k])=>k==="bfit-mobility-draft-v1")?.[1];ck(typeof raw==="string"&&JSON.parse(raw).plan.length>0,name+" actual Mobility routine built");
  const field=p.getByLabel("How did this movement feel?",{exact:true}).first();
  await field.selectOption("comfortable");await ready();
  await p.getByRole("button",{name:"Save how this felt",exact:true}).first().click();await ready();
  const practiced=await read(),record=JSON.parse(practiced.snapshot.rows.find(([k])=>k==="bfit-mobility-draft-v1")[1]);ck(record.plan.some(x=>x.history.length>0),name+" confirmed practice saved");
  await p.getByLabel("How did this movement feel?",{exact:true}).first().selectOption("unsure");await ready();
  const stopped=await read(),hold=JSON.parse(stopped.snapshot.rows.find(([k])=>k==="bfit-mobility-draft-v1")[1]);
  ck(!!hold.safetyHold&&hold.plan.some(x=>x.history.length>0),name+" interrupted routine preserves practice");
  ck(stopped.snapshot.rows.some(([k,v])=>k.startsWith("bfit-safety-v1:hold:")&&JSON.parse(v).source==="build-mobility"&&JSON.parse(v).scope==="broad"),name+" shared safety event");
  ck(stopped.snapshot.revision===practiced.snapshot.revision+1,name+" atomic routine interruption");
  ck(await p.evaluate(()=>localStorage.length===0),name+" no independent writer");
  await p.goto(base+"guides/build-your-glutes/index.html");await ready();ck(await p.locator("#gluteSharedStatus").isVisible(),name+" Glutes sees same common hold");
  await p.goto(base+"app/index.html");await p.getByText("Training paused — review the originating safety concern.",{exact:true}).first().waitFor();ck(await p.getByText("Training paused — review the originating safety concern.",{exact:true}).count()===4,name+" native app shares hold");
  await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"actual Mobility and Glutes routines sharing native safety authority",releaseAdmission:false}));assert.equal(checks,24);
