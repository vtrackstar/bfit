import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {chromium,firefox,webkit} from "playwright";
const root="transactional-conditioning-rehearsal",base="https://vtrackstar.github.io/bfit/app-rehearsal/";
const paths=new Set(JSON.parse(readFileSync(root+"/app/package-inventory.json","utf8")).entries.map(x=>x.path));
const main=new Set(execFileSync("git",["ls-files","-z"],{cwd:"main-source",encoding:"utf8"}).split("\0"));
let checks=0;const ck=(v,m)=>{assert(v,m);checks++};
for(const [name,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/New_York"});
  await ctx.route("**/*",r=>{const u=r.request().url();if(!u.startsWith(base))return r.abort();const p=new URL(u).pathname.slice(new URL(base).pathname.length),dir=paths.has(p)?root:main.has(p)?"main-source":null;if(!dir)return r.abort();return r.fulfill({contentType:p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":"application/octet-stream",body:readFileSync(join(dir,p))});});
  const p=await ctx.newPage();await p.clock.install({time:new Date("2026-12-07T23:00:00Z")});await p.goto(base+"app/index.html");
  await p.getByRole("button",{name:"Initialize fictional app records",exact:true}).click();await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  await p.goto(base+"guides/build-your-conditioning/index.html");
  const ready=()=>p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved"}).waitFor();
  const read=()=>p.evaluate(async()=>{const m=await import("../../runtime/common-transaction.fixture.mjs");return m.inspectFixture(indexedDB);});
  await ready();ck(await p.locator("#import").isDisabled(),name+" no overwrite import");
  await p.locator("#setup-next").click();await p.locator('[data-step="1"]').waitFor();
  await p.locator('[name="setup"]').fill("Fictional neighborhood walk");await p.locator('[name="comfortableMinutes"]').fill("10");
  await p.locator("#setup-next").click();await p.locator('[data-step="2"]').waitFor();
  await p.locator('[name="restricted"]').selectOption("false");await p.locator('[name="vigorousSuitable"]').selectOption("true");
  await p.locator("#setup-next").click();await p.locator('[data-step="3"]').waitFor();await p.locator("#setup-next").click();await p.locator('[data-step="4"]').waitFor();
  await p.locator("#setup-save").click();await ready();
  const saved=await read(),row=saved.snapshot.rows.find(([k])=>k==="bfit.conditioning.public.v1");
  ck(!!row&&JSON.parse(row[1]).kind==="bfit-conditioning-public",name+" real setup persisted");
  ck(await p.evaluate(()=>localStorage.length===0),name+" no secondary writer");
  // A real shared safety action from another guide must block the native plan on reload.
  await p.goto(base+"app/safety-center.html");await p.getByRole("status").filter({hasText:"No active concern"}).waitFor();await p.locator("#source").selectOption("build-glutes");await p.getByRole("status").filter({hasText:"No active concern"}).waitFor();await p.locator("#scope").selectOption("broad");await p.getByRole("button",{name:"Record a concern"}).click();await p.getByRole("status").filter({hasText:"Training paused"}).waitFor();
  await p.goto(base+"guides/build-your-conditioning/index.html");await ready();
  ck(await p.locator("#next-title").textContent()==="Training paused for safety",name+" Conditioning sees common safety");
  ck((await read()).snapshot.rows.find(([k])=>k==="bfit.conditioning.public.v1")[1]===row[1],name+" no loss of plan");
  await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"native Conditioning plan setup and common safety hold",timerQualification:false,releaseAdmission:false}));assert.equal(checks,15);
