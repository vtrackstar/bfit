// Real loopback server + browser service worker, never a deployment.
// Rebind eight private origin guards exactly as in independent-origin probe.
// The transformed bytes get their own manifest/digest; do not call this exact
// deployed artifact qualification. No backup activation, no real user records.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {createServer} from "node:http";
import {chromium,firefox,webkit} from "playwright";
const root="consolidated-app-audit",prefix="/bfit/app-rehearsal/",site="https://vtrackstar.github.io";
const raw=readFileSync(join(root,"app/package-inventory.json")),hash=b=>createHash("sha256").update(b).digest("hex"),inventory=JSON.parse(raw),review=JSON.parse(readFileSync("offline-training-closure-review.json"));
assert.equal(review.inventorySha256,hash(raw));assert.equal(review.releaseAdmission,false);assert.equal(review.workoutTraceComplete,false);
const original=new Map(inventory.entries.map(e=>[e.path,e])),bytes=new Map(),changes=[];
const required=["app/index.html","app/empty-records.json","app/shell.mjs","runtime/common-transaction.fixture.mjs","runtime/routine-transaction-runtime.mjs","guides/build-your-glutes/index.html","guides/weekend-warrior/index.html"];
for(const e of review.candidateFiles){assert.equal(e.sha256,original.get(e.path)?.sha256);assert(!e.path.startsWith("offline/")&&!/(^|\/)(private|paid|technical|secrets|credentials)(\/|$)/i.test(e.path));}
for(const p of required)assert(review.candidateFiles.some(e=>e.path===p),p+" missing from closure");
let cohort,worker,corrupt=false,serve=true,requests=[];
const server=createServer((req,res)=>{
 const u=new URL(req.url,"http://127.0.0.1");
 requests.push({method:req.method,path:u.pathname,query:u.search});
 res.setHeader("Cache-Control","no-store");
 if(!serve){res.writeHead(503);res.end("network unavailable");return;}
 if(req.method!=="GET"||u.search||!u.pathname.startsWith(prefix)){res.writeHead(404);res.end();return;}
 const path=u.pathname.slice(prefix.length);
 if(path==="training-worker-diagnostic.js"){res.setHeader("Content-Type","text/javascript");res.end(worker);return;}
 const b=bytes.get(path);
 if(!b){res.writeHead(404);res.end("Not part of this diagnostic cohort");return;}
 res.setHeader("Content-Type",path.endsWith(".html")?"text/html; charset=utf-8":/\.m?js$/.test(path)?"text/javascript":path.endsWith(".css")?"text/css":path.endsWith(".json")?"application/json":"application/octet-stream");
 res.end(corrupt&&path==="app/shell.mjs"?Buffer.concat([b,Buffer.from("/* corrupted */")]):b);
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin="http://127.0.0.1:"+server.address().port,base=origin+prefix;
try{
 for(const e of review.candidateFiles){
  const b=readFileSync(join(root,e.path));assert.equal(hash(b),e.sha256,e.path);
  let next=b;
  if(/\.m?js$/.test(e.path)){
   const s=b.toString(),q=s.replaceAll('"'+site+'"','"'+origin+'"').replaceAll("'"+site+"'","'"+origin+"'");
   if(q!==s){next=Buffer.from(q);changes.push(e.path);}
  }
  bytes.set(e.path,next);
 }
 assert(changes.includes("runtime/common-transaction.fixture.mjs")&&changes.includes("runtime/routine-transaction-runtime.mjs"));
 const entries=[...bytes].map(([path,b])=>({path,bytes:b.length,sha256:hash(b)}));
 cohort={id:hash(JSON.stringify(entries)),entries};
 worker="const COHORT="+JSON.stringify(cohort)+";\n"+readFileSync(new URL("./training-offline-worker-diagnostic.js",import.meta.url),"utf8");
 const cacheName="bfit-training-diagnostic-"+cohort.id;
 let checks=0;const ck=(v,m)=>{assert(v,m);checks++},results=[];
 for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
  const browser=await type.launch();
  try{
   // First, deliberately corrupt a required download. Use a fresh empty
   // browser context and a minimal bootstrap page served from real HTTP.
   const bad=await browser.newContext(),bp=await bad.newPage();
   await bp.goto(base+"app/index.html");await bp.getByRole("button",{name:"Start saving workouts on this device",exact:true}).waitFor();
   corrupt=true;
   const failed=await bp.evaluate(async()=>{
    const reg=await navigator.serviceWorker.register("../training-worker-diagnostic.js",{scope:"../"});
    const w=reg.installing||reg.waiting||reg.active;if(!w)throw Error("No worker");
    if(w.state==="redundant"||w.state==="activated")return w.state;
    return new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error("Install state timeout")),20000);w.addEventListener("statechange",()=>{if(["redundant","activated"].includes(w.state)){clearTimeout(timer);resolve(w.state);}});});
   });
   ck(failed==="redundant",engine+" corrupt cohort cannot activate");
   ck(await bp.evaluate(async n=>!(await caches.has(n))&&!navigator.serviceWorker.controller,cacheName),engine+" failed initial install removes partial cache and leaves no controller");
   await bad.close();corrupt=false;
   const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/New_York"}),p=await ctx.newPage();
   const errors=[];p.on("pageerror",e=>errors.push(e.message));
   await p.goto(base+"app/index.html");await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).waitFor();
   const read=()=>p.evaluate(async()=>{const a=await import("/bfit/app-rehearsal/runtime/common-transaction.fixture.mjs");return a.inspectFixture(indexedDB);});
   const before=await read();
   ck(before.status==="missing",engine+" no training records before explicit initialization");
   // The install action is invoked by test harness only, not shipped UI.
   await p.evaluate(async()=>{await navigator.serviceWorker.register("../training-worker-diagnostic.js",{scope:"../"});await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error("Worker readiness timeout")),30000))]);});
   await p.reload();await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
   ck(await p.evaluate(async n=>{const c=await caches.open(n);return (await c.keys()).length;},cacheName)===entries.length,engine+" all and only admitted files installed");
   ck(JSON.stringify(await read())===JSON.stringify(before),engine+" installation never creates training authority");
   const cacheKeys=await p.evaluate(async n=>(await (await caches.open(n)).keys()).map(r=>r.url).sort(),cacheName);
   ck(JSON.stringify(cacheKeys)===JSON.stringify(entries.map(e=>base+e.path).sort()),engine+" exact cache URL set");
   // Disable real network and also make the server unavailable to detect
   // accidental reliance on HTTP cache or a Playwright route fallback.
   serve=false;await ctx.setOffline(true);
   await p.reload();await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).click();
   await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
   ck((await read()).status==="ready",engine+" real offline initial local record setup");
   await p.goto(base+"guides/build-your-glutes/index.html");
   const ready=()=>p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved"}).waitFor();
   await ready();await p.getByLabel("Hip-thrust machine: Weight",{exact:true}).fill("20");await ready();
   await p.getByLabel("Hip-thrust machine: Set 1 reps",{exact:true}).fill("8");await ready();
   const g=await read();
   ck(JSON.parse(g.snapshot.rows.find(([k])=>k==="bfit-glutes-v1")[1]).records["1A"].moves.thrust.reps[0]==="8",engine+" actual offline Glutes record");
   await p.goto(base+"guides/weekend-warrior/index.html");await ready();
   await p.locator("#card0 h2 button").click();await ready();
   await p.locator("#card0 textarea").fill("Fictional offline session");await ready();
   await p.locator("#card0 .panel").getByRole("checkbox",{name:"I finished this session"}).check();await ready();
   const weekendSaved=await read(),ww=JSON.parse(weekendSaved.snapshot.rows.find(([k])=>k==="bfit-weekend-warrior-v1")[1]);
   ck(ww.logs["1-0"].done&&ww.logs["1-0"].note==="Fictional offline session",engine+" actual offline Weekend Warrior completion");
   // Continue through actual native routines without reconnecting. These
   // selectors and record checks reuse the already qualified online journeys.
   const native=async key=>JSON.parse((await read()).snapshot.rows.find(([k])=>k===key)[1]);
   await p.goto(base+"guides/build-your-mobility/index.html");await ready();
   await p.getByRole("button",{name:"See my workout",exact:true}).click();await ready();
   ck((await native("bfit-mobility-draft-v1")).plan.length>0,engine+" offline Mobility plan generated");
   await p.getByLabel("How did this movement feel?",{exact:true}).first().selectOption("comfortable");await ready();
   await p.getByRole("button",{name:"Save how this felt",exact:true}).first().click();await ready();
   const mobility=await native("bfit-mobility-draft-v1"),practice=mobility.plan.find(x=>x.history.length);
   ck(!!practice,engine+" offline Mobility practice persisted");
   await p.reload();await ready();
   ck(JSON.stringify((await native("bfit-mobility-draft-v1")).plan.find(x=>x.key===practice.key&&x.side===practice.side).history)===JSON.stringify(practice.history),engine+" offline Mobility practice survives reload");
   ck(await p.getByText("Practice recorded today. Return another day to record again.",{exact:true}).count()>0,engine+" offline same-day duplicate prevention");
   await p.goto(base+"guides/50-plus/progress/index.html");await ready();
   await p.locator('#sessionChecks input[value="strength"]').check();await ready();
   await p.locator('#reviewChecks input[value="schedule"]').check();await ready();
   await p.locator("#confidenceRating").selectOption("4");await p.locator("#movementRating").selectOption("same");
   await p.locator("#saveReview").click();await ready();
   const older=(await native("bfit-50plus-v1")).reviews["1"];
   ck(older.sessions.includes("strength")&&older.checks.includes("schedule")&&older.rating==="4"&&older.movement==="same",engine+" offline weekly review saved");
   await p.goto(base+"guides/50-plus/plan/index.html");await ready();
   ck(JSON.stringify((await native("bfit-50plus-v1")).reviews["1"])===JSON.stringify(older),engine+" offline plan and progress same record");
   await p.goto(base+"guides/build-your-conditioning/index.html");await ready();
   await p.locator("#setup-next").click();await p.locator('[data-step="1"]').waitFor();
   await p.locator('[name="setup"]').fill("Fictional offline walk");await p.locator('[name="comfortableMinutes"]').fill("10");
   await p.locator("#setup-next").click();await p.locator('[data-step="2"]').waitFor();
   await p.locator('[name="restricted"]').selectOption("false");await p.locator('[name="vigorousSuitable"]').selectOption("true");
   await p.locator("#setup-next").click();await p.locator('[data-step="3"]').waitFor();
   await p.locator("#setup-next").click();await p.locator('[data-step="4"]').waitFor();await p.locator("#setup-save").click();await ready();
   const conditioning=()=>native("bfit.conditioning.public.v1");
   ck((await conditioning()).kind==="bfit-conditioning-public",engine+" offline Conditioning setup");
   await p.locator('#start-workout [name="recovery"]').selectOption("normal");await p.locator('#start-workout [name="method"]').selectOption("timer");
   await p.locator('#start-workout button[type="submit"]').click();await ready();
   const ticket=(await conditioning()).app.active.ticket.id;
   ck((await conditioning()).app.active.timer.state==="ready",engine+" offline timer ready");
   await p.clock.install({time:new Date()});await p.clock.pauseAt(new Date(Date.now()+60000));
   await p.locator('[data-timer="start"]').click();await ready();
   const beforeTick=(await conditioning()).app.active.timer.elapsedMs;
   await p.clock.runFor(1000);
   let measured=false;for(let i=0;i<100;i++){if((await conditioning()).app.active.timer.elapsedMs>beforeTick){measured=true;break;}await new Promise(r=>setTimeout(r,25));}
   await ready();ck(measured,engine+" offline actual confirmed timer checkpoint");
   const elapsed=(await conditioning()).app.active.timer.elapsedMs;
   await p.reload();await ready();
   const resumed=(await conditioning()).app;
   ck(resumed.active.ticket.id===ticket&&resumed.active.timer.state==="interrupted"&&resumed.active.timer.elapsedMs===elapsed,engine+" offline reload interrupts without inferred credit");
   await p.locator("#end-reason").selectOption("time");await p.locator('[data-timer="end"]').click();await ready();
   const feedback=p.locator("#feedback");await feedback.locator('[name="effort"]').fill("3");await feedback.locator('[name="quality"]').selectOption("true");await feedback.locator('[name="confirmed"]').check();await feedback.locator('button[type="submit"]').click();await ready();
   const completed=(await conditioning()).app;
   ck(completed.active===null&&completed.history.logs.length===1&&completed.history.logs[0].id===ticket&&completed.history.logs[0].status==="shortened",engine+" offline partial workout recorded exactly once");
   // Real safety action while disconnected must still propagate to native routes.
   await p.goto(base+"guides/50-plus/activities/index.html");await ready();await p.locator("#confidence").selectOption("review");await ready();
   const held=await read();
   ck(held.snapshot.rows.some(([k,v])=>k.startsWith("bfit-safety-v1:hold:")&&JSON.parse(v).source==="keep-moving"),engine+" offline concern retained in canonical ledger");
   await p.goto(base+"guides/build-your-conditioning/index.html");await ready();
   ck(await p.locator("#next-title").textContent()==="Training paused for safety",engine+" offline concern blocks Conditioning");
   const saved=await read();
   ck(saved.snapshot.rows.find(([k])=>k==="bfit-weekend-warrior-v1")[1]===weekendSaved.snapshot.rows.find(([k])=>k==="bfit-weekend-warrior-v1")[1]&&JSON.stringify((await conditioning()).app)===JSON.stringify(completed),engine+" offline cross-routine hold preserves earlier completed/partial records");
   await p.reload();await ready();
   ck(JSON.stringify(await read())===JSON.stringify(saved),engine+" offline reload does not duplicate training");
   const reopened=await ctx.newPage();await reopened.goto(base+"app/index.html#train");await reopened.getByRole("link",{name:"Open Build Your Glutes",exact:true}).waitFor();
   ck(await reopened.evaluate(()=>!!navigator.serviceWorker.controller),engine+" disconnected new tab is controlled");
   await reopened.close();
   const unknown=await p.evaluate(async url=>{const q=await fetch(url);return q.status;},base+"not-admitted.json");
   ck(unknown===503,engine+" unlisted offline resource not fabricated");
   const badQuery=await p.evaluate(async url=>{const q=await fetch(url);return q.status;},base+"app/empty-records.json?unknown=1");
   ck(badQuery===503,engine+" unreviewed query not served from cohort");
   ck(JSON.stringify(await p.evaluate(async n=>(await (await caches.open(n)).keys()).map(r=>r.url).sort(),cacheName))===JSON.stringify(cacheKeys),engine+" unknown requests and training never expand cache");
   ck(await p.evaluate(()=>localStorage.length===0),engine+" no legacy storage writer");
   await ctx.setOffline(false);serve=true;
   await p.goto(base+"app/index.html#progress");await p.getByRole("heading",{name:"Your saved training"}).waitFor();
   ck(JSON.stringify(await read())===JSON.stringify(saved),engine+" reconnect retains one authority");
   ck(errors.length===0,engine+" uncaught errors "+JSON.stringify(errors));
   results.push({engine,cacheFiles:entries.length,logicalCacheBytes:entries.reduce((n,e)=>n+e.bytes,0),logicalSnapshotBytes:Buffer.byteLength(JSON.stringify(saved.snapshot)),networkRequestsObserved:requests.length});
   requests=[];await ctx.close();
  }finally{serve=true;corrupt=false;await browser.close();}
 }
 assert.equal(checks,93);
 writeFileSync("offline-training-install-rehearsal.json",JSON.stringify({scope:"real loopback worker; transformed diagnostic cohort, five native routine journeys",sourceInventory:review.inventorySha256,cohort,changedModules:changes,results,checks,workoutTraceComplete:false,offlineTrainingQualified:false,releaseAdmission:false},null,2));
 console.log(JSON.stringify({scope:"real service worker install/corruption/five native offline routines/shared hold/reopen/reconnect",checks,files:entries.length,bytes:entries.reduce((n,e)=>n+e.bytes,0),results,releaseAdmission:false}));
}finally{await new Promise(r=>server.close(r));}
