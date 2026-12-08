import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {chromium,firefox,webkit} from "playwright";
const root="transactional-all-routines-rehearsal",base="https://vtrackstar.github.io/bfit/app-rehearsal/";
const paths=new Set(JSON.parse(readFileSync(root+"/app/package-inventory.json","utf8")).entries.map(e=>e.path));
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
  const read=()=>p.evaluate(async()=>{const m=await import("/bfit/app-rehearsal/runtime/common-transaction.fixture.mjs");const x=await m.inspectFixture(indexedDB);return JSON.parse(x.snapshot.rows.find(([k])=>k==="bfit-weekend-warrior-v1")[1]);});
  await p.goto(base+"guides/weekend-warrior/index.html");await ready();await p.locator("#card1 h2 button").click();await ready();
  await p.locator("#card1 .body select").selectOption("HIIT");await ready();
  await p.locator("#timerButton").click();await ready();
  const initial=await read();ck(initial.timerAttempt?.week==="1"&&initial.timerAttempt.seconds>=0,name+" durable attempt before elapsed time");
  await p.clock.runFor(4000);await ready();const checkpoint=await read();ck(checkpoint.timerAttempt.seconds>=1&&checkpoint.timerAttempt.seconds<=5,name+" confirmed elapsed checkpoint");
  await p.reload();await ready();const recovered=await read();
  ck(!recovered.timerAttempt&&recovered.logs["1-1"].interrupted===true&&!recovered.logs["1-1"].done,name+" recovery never counts completion");
  ck(recovered.logs["1-1"].interruptedSeconds>=checkpoint.timerAttempt.seconds&&recovered.logs["1-1"].interruptedSeconds<=checkpoint.timerAttempt.seconds+1,name+" confirmed time only");
  await p.reload();await ready();ck(JSON.stringify(await read())===JSON.stringify(recovered),name+" no duplicate interrupted entry");
  ck(await p.evaluate(()=>localStorage.length===0),name+" no second writer");
  await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"Weekend Warrior actual interrupted timer checkpoint and recovery",releaseAdmission:false}));assert.equal(checks,18);
