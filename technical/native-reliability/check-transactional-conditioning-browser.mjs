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
  const p=await ctx.newPage(),pageErrors=[];p.on("pageerror",e=>pageErrors.push(e.message));await p.clock.install({time:new Date("2026-12-07T23:00:00Z")});await p.goto(base+"app/index.html");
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
  // Exercise the actual native timer and durable workout state, not a replacement engine.
  const native=async()=>JSON.parse((await read()).snapshot.rows.find(([k])=>k==="bfit.conditioning.public.v1")[1]).app;
  const command=async cmd=>{await p.locator('[data-timer="'+cmd+'"]').click();await ready();};
  await p.locator('#start-workout [name="recovery"]').selectOption("normal");
  await p.locator('#start-workout [name="method"]').selectOption("timer");
  await p.locator('#start-workout button[type="submit"]').click();await ready();
  const planned=await native(),id=planned.active?.ticket.id;
  ck(!!id&&planned.active.method==="timer"&&planned.active.timer.state==="ready"&&planned.history.logs.length===0,name+" actual timer ticket ready without completion");
  // Drive one tick at a time and await its actual committed state. Advancing several fake seconds at once can starve asynchronous IndexedDB writes.
  await p.clock.pauseAt(new Date("2026-12-07T23:01:00Z"));
  await command("start");
  const started=await native();
  ck(started.active.ticket.id===id&&started.active.timer.state==="running"&&Number.isSafeInteger(started.active.timer.lastMs),name+" running timer checkpoint committed");
  const tick=async()=>{const before=await native();await p.clock.runFor(1000);for(let i=0;i<100;i++){const after=await native();if(after.active.timer.state!=="running"||after.active.timer.elapsedMs>before.active.timer.elapsedMs){await ready();return after;}await new Promise(r=>setTimeout(r,25));}throw Error(name+" no confirmed timer tick: "+JSON.stringify((await native()).active.timer));};
  await tick();await tick();await command("pause");
  const paused=await native();
  ck(paused.active.timer.state==="paused"&&paused.active.timer.elapsedMs>0&&paused.active.timer.elapsedMs<paused.active.timer.targetMs,name+" pause preserves measured partial time");
  await p.clock.runFor(4000);await ready();
  ck(JSON.stringify(await native())===JSON.stringify(paused),name+" pause does not credit waiting time");
  await command("start");
  const resumed=await native();
  ck(resumed.active.ticket.id===id&&resumed.active.timer.state==="running"&&resumed.active.timer.elapsedMs>=paused.active.timer.elapsedMs,name+" resume same native ticket");
  await tick();await tick();
  const beforeHide=await native();
  // Trigger a synthetic visibility interruption synchronously during the next
  // real IDB put. Restore the test-only hook immediately, before commit.
  await p.evaluate(()=>{const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){IDBObjectStore.prototype.put=put;const result=put.apply(this,args);Object.defineProperty(document,"hidden",{configurable:true,get:()=>true});try{document.dispatchEvent(new Event("visibilitychange"));}finally{delete document.hidden;}return result;};});
  await p.clock.runFor(1000);
  let hidden=null;for(let i=0;i<100;i++){hidden=await native();if(hidden.active.timer.state==="interrupted")break;await new Promise(r=>setTimeout(r,25));}
  await ready();
  ck(hidden?.active.timer.state==="interrupted"&&hidden.active.timer.lastMs===null,name+" hidden event during IDB commit is not discarded");
  ck(hidden.active.timer.elapsedMs>=beforeHide.active.timer.elapsedMs&&hidden.active.timer.elapsedMs<=beforeHide.active.timer.elapsedMs+1000,name+" queued interruption retains only confirmed elapsed time");
  await command("start");await tick();await tick();
  const checkpoint=await native();
  ck(checkpoint.active.timer.state==="running"&&checkpoint.active.timer.elapsedMs>=resumed.active.timer.elapsedMs,name+" confirmed running checkpoint");
  // Abort the next actual canonical checkpoint transaction. The controller
  // must stop and must not display success for uncommitted elapsed time.
  await p.evaluate(()=>{const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){IDBObjectStore.prototype.put=put;const request=put.apply(this,args);this.transaction.abort();return request;};});
  await p.clock.runFor(1000);
  await p.locator("#bfit-routine-transaction-status").filter({hasText:"Records could not be confirmed. Stop training and reload to review."}).waitFor();
  ck(await p.locator("main").evaluate(el=>el.inert),name+" failed durable checkpoint blocks training");
  ck(JSON.stringify(await native())===JSON.stringify(checkpoint),name+" aborted transaction credits no elapsed time or history");
  ck(await p.locator("#bfit-routine-transaction-status").textContent()!=="Records checked and saved on this device.",name+" failed transaction never advertises a successful save");
  await p.reload();await ready();
  const recovered=await native();
  ck(recovered.active.ticket.id===id&&recovered.active.timer.state==="interrupted"&&recovered.active.timer.lastMs===null,name+" reload persists interruption");
  ck(recovered.active.timer.elapsedMs===checkpoint.active.timer.elapsedMs,name+" no inferred suspended interval");
  ck(recovered.history.logs.length===0,name+" reload never counts a completed workout");
  await p.locator("#end-reason").selectOption("time");await command("end");
  const finished=await native();
  ck(finished.active.timer.state==="finished"&&finished.active.timer.actual.reduce((n,x)=>n+x.seconds,0)===Math.floor(recovered.active.timer.elapsedMs/1000),name+" early finish records actual confirmed seconds only");
  const feedback=p.locator("#feedback");
  await feedback.locator('[name="effort"]').fill("3");
  await feedback.locator('[name="quality"]').selectOption("true");
  await feedback.locator('[name="confirmed"]').check();
  await feedback.locator('button[type="submit"]').click();await ready();
  const recorded=await native();
  ck(recorded.active===null&&recorded.history.logs.length===1&&recorded.history.logs[0].id===id&&recorded.history.logs[0].status==="shortened"&&recorded.history.logs[0].timingInterrupted===true,name+" one native interrupted partial workout, not full completion");
  await p.reload();await ready();
  ck(JSON.stringify(await native())===JSON.stringify(recorded),name+" reopening does not duplicate history");
  const rowAfterWorkout=(await read()).snapshot.rows.find(([k])=>k==="bfit.conditioning.public.v1");
  // A real shared safety action from another guide must block the native plan on reload.
  await p.goto(base+"app/safety-center.html");await p.getByRole("status").filter({hasText:"No active concern"}).waitFor();await p.locator("#source").selectOption("build-glutes");await p.getByRole("status").filter({hasText:"No active concern"}).waitFor();await p.locator("#scope").selectOption("broad");await p.getByRole("button",{name:"Record a concern"}).click();await p.getByRole("status").filter({hasText:"Training paused"}).waitFor();
  await p.goto(base+"guides/build-your-conditioning/index.html");await ready();
  ck(await p.locator("#next-title").textContent()==="Training paused for safety",name+" Conditioning sees common safety");
  ck((await read()).snapshot.rows.find(([k])=>k==="bfit.conditioning.public.v1")[1]===rowAfterWorkout[1],name+" no loss of plan or completed partial record");
  ck(pageErrors.length===0,name+" no uncaught browser errors: "+JSON.stringify(pageErrors));
  await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"native Conditioning setup, pause, queued background interruption, actual checkpoint abort, reload and partial save; shared hold after save",timerQualification:false,releaseAdmission:false}));assert.equal(checks,69);
