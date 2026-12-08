import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {chromium,firefox,webkit} from "playwright";
const root="transactional-all-routines-rehearsal",base="https://vtrackstar.github.io/bfit/app-rehearsal/";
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
  const ready=()=>p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved"}).waitFor();
  const read=()=>p.evaluate(async()=>{const m=await import("/bfit/app-rehearsal/runtime/common-transaction.fixture.mjs");return m.inspectFixture(indexedDB);});
  await p.goto(base+"guides/weekend-warrior/index.html");await ready();
  await p.locator("#card0 h2 button").click();await ready();
  await p.locator("#card0 textarea").fill("Fictional practice: eight reps.");await ready();
  const week=(await read()).snapshot.rows.find(([k])=>k==="bfit-weekend-warrior-v1");ck(!!week&&JSON.parse(week[1]).logs["1-0"].note==="Fictional practice: eight reps.",name+" Weekend Warrior record");
  await p.goto(base+"guides/50-plus/activities/index.html");await ready();
  await p.locator("#confidence").selectOption("review");await ready();
  const held=await read();
  ck(held.snapshot.rows.some(([k,v])=>k==="bfit-50plus-v1"&&JSON.parse(v).reviewRequired===true),name+" older-adult routine review preserved");
  ck(held.snapshot.rows.some(([k,v])=>k.startsWith("bfit-safety-v1:hold:")&&JSON.parse(v).source==="keep-moving"),name+" shared safety concern");
  ck(held.snapshot.rows.find(([k])=>k==="bfit-weekend-warrior-v1")[1]===week[1],name+" prior routine history untouched");
  await p.goto(base+"guides/50-plus/plan/index.html");await ready();ck(await p.locator("#restore").count()===0||await p.locator("#restore").isDisabled(),name+" no unreviewed import");
  await p.goto(base+"app/index.html");await p.getByText("Training paused — review the originating safety concern.",{exact:true}).first().waitFor();ck(await p.getByText("Training paused — review the originating safety concern.",{exact:true}).count()===4,name+" all native guides see concern");
  ck(await p.evaluate(()=>localStorage.length===0),name+" no independent writes");
  await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"actual remaining routine setup and safety",timerQualification:false,releaseAdmission:false}));assert.equal(checks,21);
