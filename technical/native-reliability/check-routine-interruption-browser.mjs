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
  await p.clock.pauseAt(new Date("2026-12-07T23:01:00Z"));
  await p.locator("#timerButton").click();await ready();
  const initial=await read();ck(initial.timerAttempt?.week==="1"&&initial.timerAttempt.seconds>=0,name+" durable attempt before elapsed time");
  const tick=async()=>{const before=(await read()).timerAttempt.seconds;await p.clock.runFor(1000);for(let i=0;i<100;i++){const q=await read();if(q.timerAttempt?.seconds>before){await ready();return q;}await new Promise(r=>setTimeout(r,25));}throw Error(name+" no committed circuit tick");};
  await tick();await tick();const checkpoint=await tick();ck(checkpoint.timerAttempt.seconds>=1&&checkpoint.timerAttempt.seconds<=5,name+" confirmed elapsed checkpoint");
  await p.reload();await ready();const recovered=await read();
  ck(!recovered.timerAttempt&&recovered.logs["1-1"].interrupted===true&&!recovered.logs["1-1"].done,name+" recovery never counts completion");
  ck(recovered.logs["1-1"].interruptedSeconds>=checkpoint.timerAttempt.seconds&&recovered.logs["1-1"].interruptedSeconds<=checkpoint.timerAttempt.seconds+1,name+" confirmed time only");
  await p.reload();await ready();ck(JSON.stringify(await read())===JSON.stringify(recovered),name+" no duplicate interrupted entry");
  ck(await p.evaluate(()=>localStorage.length===0),name+" no second writer");
  // Start a new circuit in another week, with explicit time checkpoints.
  await p.locator("#w").selectOption("2");await ready();
  if(await p.locator("#card1 h2 button").getAttribute("aria-expanded")!=="true"){await p.locator("#card1 h2 button").click();await ready();}
  await p.locator("#card1 .body select").selectOption("HIIT");await ready();
  await p.clock.pauseAt(new Date("2026-12-07T23:02:00Z"));
  await p.locator("#timerButton").click();await ready();
  await tick();await tick();
  await p.locator("#timerButton").click();await ready();
  const paused=await read();
  ck(paused.timerAttempt.week==="2"&&paused.timerAttempt.seconds>=2&&await p.locator("#timerButton").textContent()==="Resume",name+" explicit pause preserves checkpoint");
  await p.clock.runFor(5000);await ready();
  ck(JSON.stringify(await read())===JSON.stringify(paused),name+" pause never credits idle time");
  await p.locator("#timerButton").click();await ready();await tick();
  const beforeGap=await read();
  ck(beforeGap.timerAttempt.seconds>paused.timerAttempt.seconds,name+" resume continues measured circuit");
  await p.clock.fastForward(60000);await ready();
  for(let i=0;i<100&&(await read()).timerAttempt;i++)await new Promise(r=>setTimeout(r,25));
  const gap=await read();
  ck(!gap.timerAttempt&&gap.logs["2-1"].interrupted===true&&!gap.logs["2-1"].done,name+" unobserved timer gap stops workout");
  ck(gap.logs["2-1"].interruptedSeconds===beforeGap.timerAttempt.seconds,name+" gap credits no unobserved time");
  ck(JSON.stringify(gap.logs["1-1"])===JSON.stringify(recovered.logs["1-1"]),name+" other week interruption unchanged");
  await p.reload();await ready();
  ck(JSON.stringify(await read())===JSON.stringify(gap),name+" gap recovery is durable and idempotent");
  // A third week exercises the actual entire nine-minute circuit. Each
  // synthetic 2s advance is within the native 3s interruption guard.
  await p.locator("#w").selectOption("3");await ready();
  if(await p.locator("#card1 h2 button").getAttribute("aria-expanded")!=="true"){await p.locator("#card1 h2 button").click();await ready();}
  await p.locator("#card1 .body select").selectOption("HIIT");await ready();
  await p.locator("#timerButton").click();await ready();
  ck((await read()).timerAttempt?.week==="3",name+" separate full circuit ticket");
  let last=0;
  for(let i=0;i<270;i++){
   await p.clock.fastForward(2000);
   let confirmed=false;
   for(let j=0;j<100;j++){
    const state=await read();
    if(i===269?!state.timerAttempt:state.timerAttempt?.seconds===last+2){await ready();confirmed=true;break;}
    if(!state.timerAttempt||state.timerAttempt.seconds>last+2)throw Error(name+" unexpected circuit checkpoint "+JSON.stringify(state.timerAttempt));
    await new Promise(r=>setTimeout(r,10));
   }
   if(!confirmed)throw Error(name+" missing circuit checkpoint "+(last+2));
   last+=2;
  }
  const lap=await read();
  ck(last===540&&!lap.timerAttempt&&!lap.logs["3-1"].interrupted,name+" normal full circuit reaches 540 seconds");
  ck(await p.locator("#phase").textContent()==="Lap complete. Walk slowly for two minutes.",name+" actual native cooldown shown");
  ck(lap.logs["3-1"].done===false,name+" timer finish alone never invents manual session completion");
  await p.locator("#card1 .panel").getByRole("checkbox",{name:"I finished this session"}).check();await ready();
  const done=await read();
  ck(done.logs["3-1"].done===true&&!done.logs["3-1"].interrupted,name+" explicit completed-session record");
  ck(JSON.stringify(done.logs["1-1"])===JSON.stringify(recovered.logs["1-1"])&&JSON.stringify(done.logs["2-1"])===JSON.stringify(gap.logs["2-1"]),name+" full workout preserves other weeks");
  await p.reload();await ready();
  ck(JSON.stringify(await read())===JSON.stringify(done),name+" full session record survives reload without duplicate");
  await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"Weekend Warrior checkpoint, pause/resume, gap interruption, entire native circuit and explicit completion",releaseAdmission:false}));assert.equal(checks,60);
