// Real loopback server + browser service worker, never a deployment.
// Rebind eight private origin guards exactly as in independent-origin probe.
// The transformed bytes get their own manifest/digest; do not call this exact
// deployed artifact qualification. No backup activation, no real user records.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {createServer} from "node:http";
import {chromium,firefox,webkit} from "playwright";
const stateAudit=process.env.BFIT_PASS4_STATE_AUDIT==="1",stateResults=[];
if(stateAudit)mkdirSync("pass4-workout-state-evidence",{recursive:true});
async function scanState(p,engine,label){
 if(!stateAudit)return;
 const data=await p.evaluate(()=>{
  const visible=e=>{const b=e.getBoundingClientRect(),s=getComputedStyle(e);return b.width>0&&b.height>0&&s.visibility!=="hidden"&&s.display!=="none"&&!e.closest("[hidden],[inert]");};
  const controls=[...document.querySelectorAll("button,a[href],input:not([type=hidden]),select,textarea,summary")].filter(e=>visible(e)&&!e.disabled);
  const names=controls.map(e=>{const b=e.getBoundingClientRect();return {tag:e.tagName,id:e.id||null,name:(e.getAttribute("aria-label")||e.innerText||e.labels?.[0]?.innerText||"").trim().slice(0,120),width:Math.round(b.width),height:Math.round(b.height),inline:e.tagName==="A"&&getComputedStyle(e).display==="inline",labels:[...(e.labels||[])].map(l=>{const r=l.getBoundingClientRect();return [Math.round(r.width),Math.round(r.height)];})};});
  return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,overflow:document.documentElement.scrollWidth>innerWidth+1,headings:[...document.querySelectorAll("h1,h2,h3")].filter(visible).map(e=>e.innerText.trim().slice(0,150)),status:[...document.querySelectorAll("[role=status],[aria-live=polite],[role=alert]")].filter(visible).map(e=>e.innerText.trim().slice(0,300)),controls:names,visibleWords:document.body.innerText.trim().split(/\s+/).length};
 });
 const entry={engine,label,url:p.url(),...data};stateResults.push(entry);
 // No injected axe, timer changes, scrolling or focus perturbation during live
 // workout/recovery qualification. Layout and text capture only.
 console.log("PASS4-STATE "+JSON.stringify({engine,label,overflow:data.overflow,controls:data.controls.length,small:data.controls.filter(c=>c.width<24||c.height<24),headings:data.headings,status:data.status,visibleWords:data.visibleWords}));
 writeFileSync("pass4-workout-state-evidence/report.json",JSON.stringify({scope:"read-only layout and control observations during actual offline workout journeys",results:stateResults,releaseAdmission:false},null,2));
}
const root="consolidated-app-audit",prefix="/bfit/app-rehearsal/",site="https://vtrackstar.github.io";
const raw=readFileSync(join(root,"app/package-inventory.json")),hash=b=>createHash("sha256").update(b).digest("hex"),inventory=JSON.parse(raw),review=JSON.parse(readFileSync("offline-training-closure-review.json"));
assert.equal(review.inventorySha256,hash(raw));assert.equal(review.releaseAdmission,false);assert.equal(review.workoutTraceComplete,false);
const original=new Map(inventory.entries.map(e=>[e.path,e])),bytes=new Map(),changes=[];
const required=["app/index.html","app/empty-records.json","app/shell.mjs","runtime/common-transaction.fixture.mjs","runtime/routine-transaction-runtime.mjs","guides/build-your-glutes/index.html","guides/weekend-warrior/index.html"];
for(const e of review.candidateFiles){assert.equal(e.sha256,original.get(e.path)?.sha256);assert(!e.path.startsWith("offline/")&&!/(^|\/)(private|paid|technical|secrets|credentials)(\/|$)/i.test(e.path));}
for(const p of required)assert(review.candidateFiles.some(e=>e.path===p),p+" missing from closure");
let cohort,worker,quotaWorker=null,faultWorker=null,corrupt=false,interruptPath=null,serve=true,requests=[];
const server=createServer((req,res)=>{
 const u=new URL(req.url,"http://127.0.0.1");
 requests.push({method:req.method,path:u.pathname,query:u.search});
 res.setHeader("Cache-Control","no-store");
 if(!serve){res.writeHead(503);res.end("network unavailable");return;}
 if(req.method==="GET"&&!u.search&&u.pathname==="/diagnostic-downloads.html"){res.setHeader("Content-Type","text/html; charset=utf-8");res.end(readFileSync(new URL("./offline-training-downloads-diagnostic.html",import.meta.url)));return;}
 if(req.method==="GET"&&!u.search&&u.pathname==="/diagnostic-downloads.mjs"){res.setHeader("Content-Type","text/javascript");res.end(readFileSync(new URL("./offline-training-downloads-diagnostic.mjs",import.meta.url)));return;}
 if(req.method==="GET"&&!u.search&&u.pathname==="/diagnostic-download-info.json"){res.setHeader("Content-Type","application/json");res.end(JSON.stringify({files:cohort.entries.length,bytes:cohort.entries.reduce((n,e)=>n+e.bytes,0),releaseAdmission:false}));return;}
 if(req.method==="GET"&&u.pathname==="/diagnostic-observer.html"&&!u.search){res.setHeader("Content-Type","text/html; charset=utf-8");res.end("<!doctype html><title>Worker activation observer</title>");return;}
 if(req.method!=="GET"||u.search||!u.pathname.startsWith(prefix)){res.writeHead(404);res.end();return;}
 const path=u.pathname.slice(prefix.length);
 if(path==="training-worker-diagnostic.js"||(path==="quota-worker-diagnostic.js"&&quotaWorker)||(path==="fault-worker-diagnostic.js"&&faultWorker)){const code=path==="quota-worker-diagnostic.js"?quotaWorker:path==="fault-worker-diagnostic.js"?faultWorker:worker;requests.at(-1).workerSha256=hash(code);res.setHeader("Content-Type","text/javascript");res.end(code);return;}
 if(path==="quota-fault-executed"&&quotaWorker){res.writeHead(204);res.end();return;}
 if(path===interruptPath){res.writeHead(503);res.end("Interrupted diagnostic download");return;}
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
 const cacheName="bfit-training-diagnostic-"+cohort.id,firstWorker=worker,firstShell=bytes.get("app/index.html");
 let checks=0;const ck=(v,m)=>{assert(v,m);checks++;console.log("OFFLINE-CHECK "+checks+" "+m);},results=[];
 for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
  const browser=await type.launch();
  try{
   // Actual management UI: no auto-install, explicit download, failed
   // integrity and retry, explicit verification, and no record initialization.
   const managerContext=await browser.newContext({viewport:{width:320,height:740}}),manager=await managerContext.newPage();
   await manager.goto(origin+"/diagnostic-downloads.html");
   const dl=manager.getByRole("button",{name:"Download training",exact:true});
   await manager.getByRole("status").filter({hasText:"Training is not downloaded on this device."}).waitFor();
   ck(await dl.isEnabled()&&await manager.evaluate(async()=>!(await navigator.serviceWorker.getRegistration("/bfit/app-rehearsal/"))),engine+" manager never installs automatically");
   ck((await manager.locator("#size").textContent()).includes(entries.length+" files")&&await manager.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),engine+" exact size and narrow layout");
   corrupt=true;await dl.click();
   await manager.getByRole("status").filter({hasText:"Download could not be confirmed."}).waitFor();
   ck(await manager.evaluate(async n=>!(await caches.has(n)),cacheName),engine+" actual UI failure leaves no partial download");
   corrupt=false;await dl.click();
   await manager.getByRole("status").filter({hasText:"Saved download verified."}).waitFor();
   ck(await manager.getByRole("link",{name:"Open BFit training",exact:true}).isVisible(),engine+" actual download UI verifies completion");
   await manager.getByRole("button",{name:"Check saved download",exact:true}).click();
   await manager.getByRole("status").filter({hasText:"Saved download verified."}).waitFor();
   ck(await manager.locator("#details").textContent().then(x=>x.includes(entries.length+" saved files")),engine+" explicit cache verification");
   await manager.getByRole("link",{name:"Open BFit training",exact:true}).click();await manager.getByRole("button",{name:"Start saving workouts on this device",exact:true}).waitFor();
   ck(await manager.evaluate(async()=>{const a=await import("/bfit/app-rehearsal/runtime/common-transaction.fixture.mjs");return (await a.inspectFixture(indexedDB)).status==="missing";}),engine+" manager never starts training authority");
   await managerContext.close();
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
   const activity=[];
   await ctx.exposeBinding("diagnosticResourceSample",(_,sample)=>{if(activity.length<10000)activity.push(sample);});
   await ctx.addInitScript(()=>{
    // Test-only instrumentation: count calls, not physical flash writes.
    const nativePut=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(value,...args){const started=performance.now();let bytes=null;try{bytes=new TextEncoder().encode(JSON.stringify(value)).length;}catch{}const result=nativePut.call(this,value,...args);const sample={path:location.pathname,kind:"idb-put",logicalBytes:bytes,callMs:performance.now()-started};void window.diagnosticResourceSample(sample).catch(()=>{});return result;};
   });
   const errors=[],responseFailures=[];p.on("pageerror",e=>errors.push(e.message));p.on("response",res=>{if(res.status()>=400)responseFailures.push({url:res.url(),status:res.status()});});await p.clock.install({time:new Date("2026-12-07T12:00:00Z")});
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
   await p.reload();await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).waitFor();
   const seedDiagnostic=await p.evaluate(async ({name,url})=>{
    const controller=navigator.serviceWorker.controller?.scriptURL??null,secure=isSecureContext,online=navigator.onLine;
    const cache=await caches.open(name),stored=await cache.match(url);const storedStatus=stored?.status??null;
    async function probe(mode){try{const q=await fetch(url,{cache:mode});return {status:q.status,bytes:(await q.arrayBuffer()).byteLength};}catch(e){return {error:String(e)};}}
    return {controller,secure,online,storedStatus,defaultFetch:await probe("default"),noStoreFetch:await probe("no-store")};
   },{name:cacheName,url:base+"app/empty-records.json"});
   console.log("OFFLINE-SEED-DIAGNOSTIC "+JSON.stringify({engine,...seedDiagnostic}));
   assert(seedDiagnostic.controller&&seedDiagnostic.storedStatus===200&&seedDiagnostic.defaultFetch.status===200&&seedDiagnostic.defaultFetch.bytes===bytes.get("app/empty-records.json").length,engine+" disconnected seed transport failed "+JSON.stringify(seedDiagnostic));
   await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).click();
   try{await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor({timeout:10000});}catch(e){throw Error(engine+" offline initialization failed: "+JSON.stringify({seedDiagnostic,screen:(await p.locator("body").innerText()).slice(0,2000),authority:await read().catch(e=>({error:String(e)})),errors,responseFailures,serverRequests:requests.slice(-12)}),{cause:e});}
   ck((await read()).status==="ready",engine+" real offline initial local record setup");
   const fragmentNav=await p.goto(base+"app/index.html#train");
   ck(fragmentNav?.status()===200||fragmentNav===null,engine+" offline fragment navigation retains document");
   await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
   ck(await p.evaluate(()=>location.hash==="#train"),engine+" offline client-side route fragment preserved");
   await p.goto(base+"guides/build-your-glutes/index.html");
   const ready=()=>p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved"}).waitFor();
   await ready();await p.getByLabel("Hip-thrust machine: Weight",{exact:true}).fill("20");await ready();
   await p.getByLabel("Hip-thrust machine: Set 1 reps",{exact:true}).fill("8");await ready();
   const g=await read();
   await scanState(p,engine,"Glutes entered weight and repetitions");
   const glutesSamples=activity.filter(x=>x.path.endsWith("/build-your-glutes/index.html"));
   ck(JSON.parse(g.snapshot.rows.find(([k])=>k==="bfit-glutes-v1")[1]).records["1A"].moves.thrust.reps[0]==="8",engine+" actual offline Glutes record");
   await p.goto(base+"guides/weekend-warrior/index.html");await ready();
   await p.locator("#card0 h2 button").click();await ready();
   await p.locator("#card0 textarea").fill("Fictional offline session");await ready();
   await scanState(p,engine,"Weekend Warrior session before completion");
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
   await scanState(p,engine,"Mobility saved practice");
   if(stateAudit){
    const forms=p.locator("#cards article form");assert(await forms.count()>0,engine+" remaining practice controls");
    const before=await read(),first=forms.first();
    assert(await first.getByLabel("I felt ready for this practice, without lingering discomfort or unusual fatigue",{exact:true}).isVisible());
    assert(await first.getByLabel("I can already move the way I need to and want to keep that ability",{exact:true}).isVisible());
    assert(await first.getByLabel("How did this movement feel?",{exact:true}).isVisible());
    assert(await first.getByRole("button",{name:"Save how this felt",exact:true}).isVisible());
    assert(JSON.stringify(before)===JSON.stringify(await read()),engine+" viewing next practice changed authority");
    console.log("PASS4-MOBILITY "+engine+" required feedback, optional maintenance and explicit save retained");
   }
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
   await scanState(p,engine,"Keep Moving saved weekly review");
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
   await scanState(p,engine,"Conditioning timer ready");
   await p.clock.pauseAt(new Date("2026-12-07T12:02:00Z"));
   await p.locator('[data-timer="start"]').click();await ready();
   const beforeTick=(await conditioning()).app.active.timer.elapsedMs;
   const timerWriteStart=activity.length;
   await p.clock.runFor(1000);
   let measured=false;for(let i=0;i<100;i++){if((await conditioning()).app.active.timer.elapsedMs>beforeTick){measured=true;break;}await new Promise(r=>setTimeout(r,25));}
   await ready();ck(measured,engine+" offline actual confirmed timer checkpoint");
   const elapsed=(await conditioning()).app.active.timer.elapsedMs;
   const checkpointSamples=activity.slice(timerWriteStart).filter(x=>x.kind==="idb-put"&&x.path.endsWith("/build-your-conditioning/index.html"));
   await p.reload();await ready();
   const resumed=(await conditioning()).app;
   ck(resumed.active.ticket.id===ticket&&resumed.active.timer.state==="interrupted"&&resumed.active.timer.elapsedMs===elapsed,engine+" offline reload interrupts without inferred credit");
   await scanState(p,engine,"Conditioning interrupted timer");
   await p.locator("#end-reason").selectOption("time");await p.locator('[data-timer="end"]').click();await ready();
   const feedback=p.locator("#feedback");await feedback.locator('[name="effort"]').fill("3");await feedback.locator('[name="quality"]').selectOption("true");await feedback.locator('[name="confirmed"]').check();await feedback.locator('button[type="submit"]').click();await ready();
   const completed=(await conditioning()).app;
   ck(completed.active===null&&completed.history.logs.length===1&&completed.history.logs[0].id===ticket&&completed.history.logs[0].status==="shortened",engine+" offline partial workout recorded exactly once");
   // Four milestone journeys reuse the qualified native controls. All run
   // with the same worker cache and canonical authority, before the broad hold.
   // Restore real clock ticking for draft autosave and native set controls.
   await p.clock.resume();
   const row=(e,k)=>JSON.parse(e.snapshot.rows.find(([id])=>id===k)?.[1]??"null");
   const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
   for(const guide of ["first-push-up","first-pull-up"]){
    const push=guide==="first-push-up",key=push?"bfit-first-pushup-v1":"bfit-first-pullup-v1";
    await p.goto(base+"milestones/"+guide+"/index.html");
    const radio=(form,name,value)=>p.locator(form+' input[name="'+name+'"][value="'+value+'"]').check();
  const saved=()=>p.getByText("Starting check saved. No workout completion counted.",{exact:true}).waitFor();
  if(push){await p.locator("#pain").selectOption("no");await p.locator("#height").selectOption("Wall");}
  else{await radio("#setup","method","machine");await p.locator("#setting").fill("70 lb assistance");await radio("#setup","mode","solo");await radio("#setup","days","2");await radio("#setup","pain","no");}
  await p.getByRole("button",{name:"Continue to movement check",exact:true}).click();await saved();
  await p.locator("#checkReps").fill(push?"2":"3");if(push)await p.locator("#checkResult").selectOption("manageable");else{await radio("#check","effort","steady");await radio("#check","pain","no");}
  await p.getByRole("button",{name:push?"Record check":"Save my starting check",exact:true}).click();await saved();
  if(push){await p.getByRole("button",{name:"Use this surface",exact:true}).click();await saved();}
   await scanState(p,engine,guide+" workout ready");
  if(push){await p.locator("#rep1").fill("2");await p.locator("#recovery").selectOption("ready");await radio("#logForm","effortChoice","manageable");await radio("#logForm","logPainChoice","no");}
  else{await p.locator("#r2").fill("3");if(await p.locator('#workout input[type="radio"][name="lowerings"][value="0"]').count())await radio("#workout","lowerings","0");await radio("#workout","effort","steady");await radio("#workout","recovery","ready");await radio("#workout","pain","no");await radio("#workout","changed","no");}
  await p.getByRole("button",{name:"Save session",exact:true}).click();await p.getByText("Session saved. Saved on this device.",{exact:true}).waitFor();
   await scanState(p,engine,guide+" saved progress");
    const complete=await native(key);
    ck(complete.profile!==null&&complete.history.length===1,engine+" actual offline "+guide+" assessment and session");
    // Saving sends the guide to its progress screen. Check the native
    // reassessment control there, then reenter through the real app route.
    ck(await p.getByRole("button",{name:"Recheck my starting point",exact:true}).isDisabled(),engine+" offline "+guide+" same-day reassessment blocked");
    const directory=await p.goto(base+"app/index.html#train");
    assert.equal(directory?.status(),200,engine+" offline directory document status "+JSON.stringify(responseFailures));
    const route=p.getByRole("link",{name:push?"Open Your First Push-Up":"Open Your First Pull-Up",exact:true});
    try{await route.waitFor({timeout:10000});}catch(e){throw Error(engine+" directory failed: "+JSON.stringify({url:p.url(),body:(await p.locator("body").innerText()).slice(0,2000),errors,responseFailures}),{cause:e});}
    await route.click();
    await p.waitForLoadState("networkidle");
    // The next screen may be the native rest view, not the previous progress
    // control. Verify the persisted history after the controller has loaded.
    const restored=await native(key);
    ck(same(complete,restored),engine+" offline "+guide+" native history survives fresh navigation");
    const recheck=p.getByRole("button",{name:"Recheck my starting point",exact:true});
    if(await recheck.count())assert(await recheck.isDisabled(),engine+" "+guide+" recheck unexpectedly enabled after reopening");
    else assert(await p.getByRole("heading",{name:"Practice finished for today",exact:true}).isVisible(),engine+" "+guide+" expected native rest screen; actual: "+(await p.locator("main").innerText().catch(()=>p.locator("body").innerText())).slice(0,1200));
   }
   const pistolRead=()=>p.evaluate(async()=>{const {createPistolFixture}=await import("/bfit/app-rehearsal/runtime/common-pistol-adapter.fixture.mjs");return createPistolFixture({idb:indexedDB,J:BFitPistolJournal,L:BFitSafetyLedger,confirmed:true,calendar:true}).inspect();});
   {
    // Native Pistol defaults to its educational Learn screen with no hash.
    // The actual training directory links to #workout, where noPlan() appears.
    await p.goto(base+"app/index.html#train");
    await p.getByRole("link",{name:"Open Your First Pistol Squat",exact:true}).click();
    assert.equal(new URL(p.url()).hash,"#workout",engine+" real Pistol training entry");
    try{await p.getByText("You have no confirmed personal routine yet.",{exact:true}).waitFor({timeout:10000});}
    catch(e){throw Error(engine+" Pistol entry failed: "+JSON.stringify({url:p.url(),body:(await p.locator("body").innerText()).slice(0,2000),errors,responseFailures}),{cause:e});}
  const empty=await read();
  await p.locator("#screen").getByRole("link",{name:"Start My Training",exact:true}).click();
  await p.getByLabel("Days available for this guide",{exact:true}).selectOption("2");await p.getByLabel("Training approach",{exact:true}).selectOption("complementary");await p.getByLabel("Existing demanding leg training",{exact:true}).selectOption("none");
  const days=p.getByRole("group",{name:"Days you can train",exact:true});
  await days.getByLabel("Monday",{exact:true}).check();await days.getByLabel("Thursday",{exact:true}).check();
  for(const name of ["A sturdy fixed rail or counter","Stable chair or purpose-built seat","Secure nonslip wedge","Light weight you can safely hold","Wall for ankle practice"])await p.getByLabel(name,{exact:true}).check();
  for(const side of ["Left leg","Right leg"]){
   const group=p.getByRole("group",{name:side,exact:true});await group.getByLabel("Pain or uncertainty?",{exact:true}).selectOption("no");await group.getByLabel("Which best describes your current ability?",{exact:true}).selectOption("full");
   for(const name of ["I can control a shallow single-leg squat holding a fixed support.","I can control a comfortable squat on both feet.","I know how to enter and exit the movement safely.","This supported shallow practice feels easy.","Two-foot practice feels easy."])await group.getByLabel(name,{exact:true}).check();
  }
  await p.getByRole("button",{name:"Preview my routine",exact:true}).click();await p.getByRole("button",{name:"Use This Routine",exact:true}).waitFor();
  ck(same(empty,await read()),engine+" preview is read-only");
  await p.getByRole("button",{name:"Use This Routine",exact:true}).click();await p.getByRole("button",{name:"Start today's workout",exact:true}).waitFor();
  const created=await pistolRead();
  ck(created.state.profile.id==="synthetic-pistol"&&created.state.history.length===0&&!created.state.activeSession,engine+" actual intake confirmed once");
  async function status(){
   for(const l of await p.getByLabel("How does this side feel?",{exact:true}).all())await l.selectOption("normal");
   for(const l of await p.getByLabel("Recovery",{exact:true}).all())await l.selectOption("normal");
   for(const l of await p.getByLabel("Can you enter and leave the movement safely?",{exact:true}).all())await l.selectOption("yes");
   for(const l of await p.getByLabel("I can safely use a sturdy fixed hand support.",{exact:true}).all())await l.check();
  }
  await status();await p.getByLabel("If a reduced return check is required, I choose the reduced supported workout.",{exact:true}).check();await p.getByRole("button",{name:"Start today's workout",exact:true}).click();await p.getByRole("button",{name:"Record set",exact:true}).first().waitFor();
  const begun=await pistolRead();ck(!!begun.state.activeSession&&begun.state.history.length===0,engine+" actual session started");
   await scanState(p,engine,"Pistol Squat active sets");
   // Optional evidence remains user-entered, discoverable and blank by
   // default. Test opening and closing it without writing a training record.
   if(stateAudit){
    const first=p.getByRole("button",{name:"Record set",exact:true}).first().locator("xpath=ancestor::div[contains(concat(' ', normalize-space(@class), ' '), ' card ')][1]");
    const optional=first.locator("details").filter({has:p.getByText("Optional readiness observations",{exact:true})});
    if(await optional.count()){
     const before=await read(),choices=optional.locator('input[type="checkbox"]');
     assert.equal(await choices.count(),7);
     assert.equal(await optional.getAttribute("open"),null);
     assert.equal(await choices.first().isVisible(),false);
     await optional.locator("summary").click();assert(await choices.first().isVisible());
     assert(await choices.evaluateAll(xs=>xs.every(x=>!x.checked)));
     await optional.locator("summary").click();assert.equal(await optional.getAttribute("open"),null);
     assert(same(before,await read()),engine+" optional details changed training authority");
     console.log("PASS4-OPTIONAL "+engine+" optional readiness disclosure preserves empty evidence and canonical record");
    }else throw Error(engine+" expected assisted-full optional observations");
   }
  let n=0;
  for(;;){
   const a=(await pistolRead()).state.activeSession,row=a.sets.find(r=>!a.records.some(x=>x.setId===r.id));if(!row)break;
   if(++n>80)throw Error("Native row bound exceeded");
   const card=p.getByRole("button",{name:"Record set",exact:true}).first().locator("xpath=ancestor::div[contains(concat(' ', normalize-space(@class), ' '), ' card ')][1]");
   await card.getByLabel("Actual "+row.unit+" attempted",{exact:true}).fill(String(row.target));await card.getByLabel("Actual controlled "+row.unit,{exact:true}).fill(String(row.target));
   await card.getByLabel("How did the movement feel?",{exact:true}).selectOption("controlled");await card.getByLabel("Hand help",{exact:true}).selectOption("two-hands");await card.getByLabel("Repeatable depth marker or comfortable range",{exact:true}).fill("fictional range");await card.getByLabel("Free leg",{exact:true}).selectOption("near-straight");
   for(const [name,value] of [["Stable seat height (cm)","40"],["Wedge height (cm)","2"],["Weight (kg)","2"]])if(await card.getByLabel(name,{exact:true}).count())await card.getByLabel(name,{exact:true}).fill(value);
   await card.getByLabel("No pain or uncertainty during this set.",{exact:true}).check();await card.getByRole("button",{name:"Record set",exact:true}).click();await p.getByText(new RegExp(n+" of .* prescribed rows recorded")).waitFor();
   if(n===1){
    const partial=await read();await p.getByRole("link",{name:"Back to BFit app",exact:true}).click();await p.getByRole("link",{name:"Open Your First Pistol Squat",exact:true}).click();await p.getByText(new RegExp(n+" of .* prescribed rows recorded")).waitFor();
    ck(same(partial,await read()),engine+" confirmed set survives app exit and reopen");
   }
  }
  ck(n>0&&(await pistolRead()).state.activeSession.records.length===n,engine+" all prescribed rows confirmed");
  await status();await p.getByRole("button",{name:"Save Workout",exact:true}).click();await p.locator("#screen-title").filter({hasText:"5. Track Your Progress"}).waitFor();
  const final=await pistolRead();ck(final.state.activeSession===null&&final.state.history.length===1&&final.state.history[0].complete&&final.state.history[0].records.length===n,engine+" actual native session closed once");
   }
   {
    await p.goto(base+"app/index.html#train");
    await p.getByRole("link",{name:"Open Your First 5K",exact:true}).click();
    await p.locator("#walk").selectOption("5");await p.locator("#days").selectOption("2");await p.locator("#ready").check();await p.locator("#intake button").click();
  await p.locator("#pre").waitFor();await p.getByText("Saved on this device.",{exact:true}).waitFor();
  ck(row(await read(),"bfit-first-5k-dev-v1").state.history.length===0,engine+" native 5K intake on same authority");
  // Ordinary return from an actual recorded workout and a 28+ day break, no seeded history.
  const runKey="bfit-first-5k-dev-v1";
  await p.locator("#recovery").selectOption("normal");await p.locator("#symptoms").selectOption("none");
  await p.getByRole("button",{name:"Show my workout",exact:true}).click();await p.locator("#workout").waitFor();await p.getByText("Saved on this device.",{exact:true}).waitFor();
   await scanState(p,engine,"5K workout ready");
  await p.getByText("Sound and screen options",{exact:true}).click();
  await p.locator("#sound").uncheck();await p.locator("#awake").uncheck();
  await p.locator("#start").click();await p.locator("#timerState").filter({hasText:"Timer running"}).waitFor();
  await p.clock.runFor(1200);
  let observed;for(let i=0;i<50;i++){observed=row(await read(),runKey);if(observed.active.actual.reduce((a,b)=>a+b,0)>0)break;await p.waitForTimeout(20);}
  ck(observed.active.actual.reduce((a,b)=>a+b,0)>0,engine+" actual elapsed checkpoint");
  await p.locator("#pause").click();await p.getByText("Timer paused. Confirmed elapsed time is kept.",{exact:true}).waitFor();
   await scanState(p,engine,"5K paused timer");
  await p.locator("#finish").click();await p.locator("#logging").waitFor();await p.getByText("Saved on this device.",{exact:true}).waitFor();
  await p.locator("#effort").selectOption("incomplete");await p.locator("#postSymptoms").selectOption("none");
  await p.getByRole("button",{name:"Save workout",exact:true}).click();await p.locator("#pending").waitFor();await p.getByText("Saved on this device.",{exact:true}).waitFor();
  ck(row(await read(),runKey).state.history.length===0,engine+" pending partial workout not credited early");
   await scanState(p,engine,"5K recovery pending");
  await p.clock.setSystemTime(new Date("2026-12-08T12:00:00Z"));await p.reload();await p.locator("#pending").waitFor();
  await p.locator("#nextRecovery").selectOption("normal");await p.locator("#nextSymptoms").selectOption("none");
  await p.getByRole("button",{name:"Confirm recovery",exact:true}).click();await p.getByText("Saved on this device.",{exact:true}).waitFor();
    const confirmed=await native(runKey);
    ck(confirmed.state.history.length===1&&!confirmed.state.history[0].completed&&!confirmed.pending,engine+" offline 5K partial workout confirmed after recovery");
   }
   ck((await native("bfit-first-pushup-v1")).history.length===1&&(await native("bfit-first-pullup-v1")).history.length===1,engine+" offline milestones preserve earlier records");
   // Real safety action while disconnected must still propagate to native routes.
   await p.goto(base+"guides/50-plus/activities/index.html");await ready();await p.locator("#confidence").selectOption("review");await ready();
   const held=await read();
   ck(held.snapshot.rows.some(([k,v])=>k.startsWith("bfit-safety-v1:hold:")&&JSON.parse(v).source==="keep-moving"),engine+" offline concern retained in canonical ledger");
   await p.goto(base+"guides/build-your-conditioning/index.html");await ready();
   ck(await p.locator("#next-title").textContent()==="Training paused for safety",engine+" offline concern blocks Conditioning");
   await scanState(p,engine,"Conditioning shared safety hold");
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
   // Distinct verified cohort with an inert HTML change only; no schema
   // changes. A failed update must leave the original active and intact.
   const nextShell=Buffer.concat([firstShell,Buffer.from("\n<!-- diagnostic second cohort -->\n")]);
   bytes.set("app/index.html",nextShell);
   const nextEntries=entries.map(e=>e.path==="app/index.html"?{path:e.path,bytes:nextShell.length,sha256:hash(nextShell)}:e);
   const nextCohort={id:hash(JSON.stringify(nextEntries)),entries:nextEntries},nextName="bfit-training-diagnostic-"+nextCohort.id;
   worker="const COHORT="+JSON.stringify(nextCohort)+";\n"+readFileSync(new URL("./training-offline-worker-diagnostic.js",import.meta.url),"utf8");
   const update=(page=p)=>page.evaluate(async()=>{
    const reg=await navigator.serviceWorker.getRegistration();if(!reg?.active)throw Error("Active worker missing");
    const pending=new Promise((resolve,reject)=>{
     let timer;
     const track=()=>{
      const w=reg.installing||reg.waiting;
      if(!w)return;
      const state=()=>{if(["redundant","installed","activated"].includes(w.state)){clearTimeout(timer);resolve(w.state);}};
      w.addEventListener("statechange",state);state();
     };
     timer=setTimeout(()=>reject(Error("Update state timeout")),30000);reg.addEventListener("updatefound",track,{once:true});track();
    });
    // A failed install may reject update(); still inspect the worker state.
    await reg.update().catch(()=>{});return pending;
   });
   // Worker state and cache visibility are separate browser operations.
   // Keep the fault active until cleanup settles; never delete caches here.
   const failedCleanup=async(label,candidate=nextName)=>{
    try{await p.waitForFunction(async ([old,next])=>{
     const reg=await navigator.serviceWorker.getRegistration(),names=await caches.keys();
     return !!reg?.active&&reg.active.state==="activated"&&!reg.installing&&!reg.waiting&&names.includes(old)&&!names.includes(next);
    },[cacheName,candidate],{timeout:10000,polling:100});return true;}
    catch(e){
     const observed=await p.evaluate(async()=>{
      const reg=await navigator.serviceWorker.getRegistration(),names=await caches.keys(),counts=[];
      for(const name of names){if(!name.startsWith("bfit-training-diagnostic-"))continue;const cache=await caches.open(name);counts.push({name,count:(await cache.keys()).length});}
      return {names,counts,active:reg?.active?.state??null,installing:reg?.installing?.state??null,waiting:reg?.waiting?.state??null,controller:navigator.serviceWorker.controller?.state??null};
     });
     throw Error(engine+" "+label+" cleanup not confirmed "+JSON.stringify({observed,old:cacheName,next:candidate,requests:requests.slice(-20)}),{cause:e});
    }
   };
   // Keep normal update script and assets unchanged until deliberately
   // admitting the valid successor. Each failed candidate has unique bytes,
   // distinct cohort, and an identifiable worker URL.
   const intendedNextWorker=worker;
   worker=firstWorker;bytes.set("app/index.html",firstShell);
   const faultInstall=async(kind)=>{
    const path="app/index.html",shell=Buffer.concat([firstShell,Buffer.from("\n<!-- diagnostic "+kind+" cohort -->\n")]);
    const faultEntries=entries.map(e=>e.path===path?{path,bytes:shell.length,sha256:hash(shell)}:e);
    const f={id:hash(JSON.stringify(faultEntries)),entries:faultEntries},candidate="bfit-training-diagnostic-"+f.id;
    faultWorker="const COHORT="+JSON.stringify(f)+";\n"+readFileSync(new URL("./training-offline-worker-diagnostic.js",import.meta.url),"utf8");
    bytes.set(path,shell);corrupt=kind==="integrity";interruptPath=kind==="network"?faultEntries.at(-1).path:null;
    const script=base+"fault-worker-diagnostic.js",start=requests.length,expectedHash=hash(faultWorker);
    const state=await p.evaluate(async ({script,scope})=>{
     const reg=await navigator.serviceWorker.getRegistration();let w,timer;
     const pending=new Promise((resolve,reject)=>{
      const track=()=>{const next=[reg.installing,reg.waiting].find(x=>x?.scriptURL===script);if(!next||w===next)return;w=next;const check=()=>{if(["redundant","installed","activated"].includes(w.state))resolve(w.state);};w.addEventListener("statechange",check);check();};
      reg.addEventListener("updatefound",track);timer=setTimeout(()=>reject(Error("Fault worker timeout")),30000);navigator.serviceWorker.register(script,{scope,updateViaCache:"none"}).then(track,track);
     });try{return await pending;}finally{clearTimeout(timer);}
    },{script,scope:base});
    assert(requests.slice(start).some(q=>q.workerSha256===expectedHash),kind+" exact fault script not served");
    return {state,candidate};
   };
   const badUpdate=await faultInstall("integrity");
   ck(badUpdate.state==="redundant",engine+" damaged update rejected");
   ck(await failedCleanup("integrity failure",badUpdate.candidate),engine+" failed update retains old verified cache only");
   corrupt=false;faultWorker=null;bytes.set("app/index.html",firstShell);
   ck(JSON.stringify(await read())===JSON.stringify(saved),engine+" failed update preserves workout and safety authority");
   const interrupted=await faultInstall("network");
   ck(interrupted.state==="redundant",engine+" interrupted final resource refuses activation");
   ck(await failedCleanup("network interruption",interrupted.candidate),engine+" interrupted download discards only its partial cohort");
   interruptPath=null;faultWorker=null;bytes.set("app/index.html",firstShell);
   ck(JSON.stringify(await read())===JSON.stringify(saved),engine+" interrupted download leaves records unchanged");
   // Give the fault its own script URL and cohort. Normal worker stays on
   // the original bytes while testing; no automatic update can use the
   // intended valid successor or a previous fault's script.
   const validNextWorker=intendedNextWorker,putAnchor="const checked=await verified(response,e);notCancelled();await cache.put(url,checked);";
   const quotaShell=Buffer.concat([firstShell,Buffer.from("\n<!-- diagnostic quota-only cohort -->\n")]);
   const quotaEntries=entries.map(e=>e.path==="app/index.html"?{path:e.path,bytes:quotaShell.length,sha256:hash(quotaShell)}:e);
   const quotaCohort={id:hash(JSON.stringify(quotaEntries)),entries:quotaEntries},quotaName="bfit-training-diagnostic-"+quotaCohort.id;
   worker=firstWorker;bytes.set("app/index.html",quotaShell);
   const quotaSource="const COHORT="+JSON.stringify(quotaCohort)+";\n"+readFileSync(new URL("./training-offline-worker-diagnostic.js",import.meta.url),"utf8");
   assert.equal(quotaSource.split(putAnchor).length,2,"Exact quota injection anchor");
   quotaWorker=quotaSource.replace(putAnchor,"const checked=await verified(response,e); if(e.path==="+JSON.stringify(quotaEntries.at(-1).path)+"){await fetch(new URL('quota-fault-executed',prefix),{cache:'no-store'});throw new DOMException('Diagnostic storage limit','QuotaExceededError');} notCancelled();await cache.put(url,checked);");
   const quotaWorkerHash=hash(quotaWorker),requestStart=requests.length,quotaURL=base+"quota-worker-diagnostic.js";
   const quotaResult=await p.evaluate(async ({script,scope})=>{
    const reg=await navigator.serviceWorker.getRegistration();if(!reg?.active)throw Error("Active worker missing");
    let timer,w,listener;
    const terminal=new Promise((resolve,reject)=>{
     function track(){
      const candidate=[reg.installing,reg.waiting].find(x=>x?.scriptURL===script);
      if(!candidate||candidate===w)return;
      w=candidate;listener=()=>{if(["redundant","installed","activated"].includes(w.state))resolve({state:w.state,script:w.scriptURL});};w.addEventListener("statechange",listener);listener();
     }
     timer=setTimeout(()=>reject(Error("Unique quota worker state timeout")),30000);reg.addEventListener("updatefound",track);
     navigator.serviceWorker.register(script,{scope,updateViaCache:"none"}).then(track,track);
    });
    try{return await terminal;}finally{clearTimeout(timer);if(w&&listener)w.removeEventListener("statechange",listener);}
   },{script:quotaURL,scope:base});
   const quotaRequests=requests.slice(requestStart);
   assert(quotaRequests.some(q=>q.workerSha256===quotaWorkerHash),engine+" quota worker bytes not served");
   assert(quotaRequests.some(q=>q.path===prefix+"quota-fault-executed"),engine+" quota fault execution not evidenced "+JSON.stringify({quotaResult,requests:quotaRequests.slice(-10)}));
   ck(quotaResult.state==="redundant"&&quotaResult.script===quotaURL,engine+" injected cache quota failure rejects exact worker; observed "+JSON.stringify(quotaResult));
   ck(await failedCleanup("quota rejection",quotaName),engine+" quota rejection preserves only previous verified cohort");
   assert(await p.evaluate(async n=>!await caches.has(n),nextName),engine+" normal successor never installed during quota fault");
   quotaWorker=null;worker=validNextWorker;bytes.set("app/index.html",nextShell);
   ck(JSON.stringify(await read())===JSON.stringify(saved),engine+" injected quota error preserves canonical training history");
   // Re-registering an unchanged script URL can be a no-op in WebKit.
   // Observe the actual registration returned by the browser, and explicitly
   // check for updated bytes when registration alone did not start a worker.
   const successorStart=requests.length;
   const state=await p.evaluate(async ({script,scope})=>{
    let reg=await navigator.serviceWorker.getRegistration(scope),tracked=null,listener=null,timer,finished=false;
    const observed=[];
    let resolveTerminal,rejectTerminal;
    const pending=new Promise((resolve,reject)=>{resolveTerminal=resolve;rejectTerminal=reject;});
    const track=()=>{
     const w=[reg?.installing,reg?.waiting].find(x=>x?.scriptURL===script);
     if(!w||w===tracked)return;
     tracked?.removeEventListener("statechange",listener);tracked=w;
     listener=()=>{observed.push(w.state);if(["redundant","installed","activated"].includes(w.state)){finished=true;resolveTerminal(w.state);}};
     w.addEventListener("statechange",listener);listener();
    };
    const initial=reg;initial?.addEventListener("updatefound",track);
    timer=setTimeout(()=>rejectTerminal(Error("Successor timeout "+JSON.stringify({observed,active:reg?.active?.scriptURL,installing:reg?.installing?.scriptURL,waiting:reg?.waiting?.scriptURL}))),30000);
    try{
     reg=await navigator.serviceWorker.register(script,{scope,updateViaCache:"none"});reg.addEventListener("updatefound",track);track();
     if(!finished&&!tracked){await reg.update();track();}
     return await pending;
    }finally{clearTimeout(timer);initial?.removeEventListener("updatefound",track);reg?.removeEventListener("updatefound",track);tracked?.removeEventListener("statechange",listener);}
   },{script:base+"training-worker-diagnostic.js",scope:base}).catch(e=>{throw Error(engine+" successor check "+JSON.stringify(requests.slice(successorStart).slice(-15)),{cause:e});});
   assert(requests.slice(successorStart).some(q=>q.workerSha256===hash(validNextWorker)),engine+" valid successor script bytes not served");
   ck(state==="installed",engine+" verified second cohort waits for active client");
   await p.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration())?.waiting);
   const beforeActivation=await p.evaluate(async ([old,next])=>{
    const reg=await navigator.serviceWorker.getRegistration();
    const read=async n=>{const c=await caches.open(n),keys=await c.keys();let bytes=0;for(const k of keys)bytes+=(await (await c.match(k)).arrayBuffer()).byteLength;return {count:keys.length,bytes};};
    const storage=typeof navigator.storage?.estimate==="function"?await navigator.storage.estimate().catch(()=>null):null;
    return {old:await read(old),next:await read(next),waiting:!!reg.waiting,storage};
   },[cacheName,nextName]);
   ck(beforeActivation.waiting&&beforeActivation.old.count===entries.length&&beforeActivation.next.count===nextEntries.length,engine+" both complete cohorts retained while client active");
   ck(!(await p.evaluate(async url=>(await (await fetch(url)).text()).includes("diagnostic second cohort"),base+"app/index.html")),engine+" active client receives old cohort until retirement");
   const observer=await ctx.newPage();await observer.goto(origin+"/diagnostic-observer.html");
   await p.close();
   await observer.waitForFunction(async scope=>{const reg=await navigator.serviceWorker.getRegistration(scope);return !!reg?.active&&reg.active.state==="activated"&&!reg.waiting&&!reg.installing;},base,{timeout:30000});
   const updated=await ctx.newPage();await updated.goto(base+"app/index.html#progress");await updated.getByRole("heading",{name:"Your saved training"}).waitFor();
   ck(await updated.evaluate(async url=>(await (await fetch(url)).text()).includes("diagnostic second cohort"),base+"app/index.html"),engine+" new client uses new complete cohort");
   ck(JSON.stringify(await updated.evaluate(async()=>{const a=await import("/bfit/app-rehearsal/runtime/common-transaction.fixture.mjs");return a.inspectFixture(indexedDB);}))===JSON.stringify(saved),engine+" compatible update retains canonical history and holds");
   await ctx.setOffline(true);serve=false;
   await updated.reload();await updated.getByRole("heading",{name:"Your saved training"}).waitFor();
   ck(await updated.evaluate(async url=>(await (await fetch(url)).text()).includes("diagnostic second cohort"),base+"app/index.html"),engine+" updated cohort works disconnected");
   ck(await updated.evaluate(async ([old,next])=>(await caches.has(old))&&(await caches.has(next)),[cacheName,nextName]),engine+" old cohort retained for reviewed rollback, not automatically reactivated");
   await ctx.setOffline(false);serve=true;
   // Explicit diagnostic rollback of compatible asset bytes only. The
   // previous worker must validate its retained cache before activation.
   // No DB downgrade, reset, force activation or legacy writer is allowed.
   const readPage=page=>page.evaluate(async()=>{const a=await import("/bfit/app-rehearsal/runtime/common-transaction.fixture.mjs");return a.inspectFixture(indexedDB);});
   const settle=async()=>observer.waitForFunction(async scope=>{const reg=await navigator.serviceWorker.getRegistration(scope);return !!reg?.active&&reg.active.state==="activated"&&!reg.waiting&&!reg.installing;},base,{timeout:30000});
   const openProgress=async()=>{const page=await ctx.newPage();await page.goto(base+"app/index.html#progress");await page.getByRole("heading",{name:"Your saved training"}).waitFor();return page;};
   const marker=page=>page.evaluate(async url=>(await(await fetch(url)).text()).includes("diagnostic second cohort"),base+"app/index.html");
   const secondWorker=worker;
   worker=firstWorker;bytes.set("app/index.html",firstShell);
   ck(await update(updated)==="installed",engine+" explicit compatible rollback validates retained first cache and waits");
   ck(await marker(updated),engine+" old version not forced over active updated client");
   await updated.close();await settle();
   const rolled=await openProgress();
   ck(!await marker(rolled),engine+" new client sees original compatible cohort");
   ck(JSON.stringify(await readPage(rolled))===JSON.stringify(saved),engine+" rollback retains all native history and safety holds");
   await ctx.setOffline(true);serve=false;
   await rolled.reload();await rolled.getByRole("heading",{name:"Your saved training"}).waitFor();
   ck(!await marker(rolled),engine+" compatible rollback works disconnected");
   // Simulate cache-only eviction and altered bytes separately; these are
   // intentional diagnostic faults, not physical device quota evidence.
   const target=base+"guides/build-your-glutes/index.html",asset=base+"app/empty-records.json";
   ck(await rolled.evaluate(async ([n,url])=>(await caches.open(n)).delete(url),[cacheName,target]),engine+" injected missing cached navigation");
   const missingPage=await ctx.newPage(),missingResponse=await missingPage.goto(target);
   await missingPage.getByRole("heading",{name:"This resource is not available offline",exact:true}).waitFor();
   ck(missingResponse.status()===503,engine+" evicted navigation has honest offline fallback");
   await missingPage.close();
   await rolled.evaluate(async ([n,url])=>{await(await caches.open(n)).put(url,new Response("{}",{headers:{"Content-Type":"application/json"}}));},[cacheName,asset]);
   ck(await rolled.evaluate(async url=>(await fetch(url)).status,asset)===503,engine+" altered cached data is rejected, not interpreted as empty seed");
   ck(JSON.stringify(await readPage(rolled))===JSON.stringify(saved),engine+" cache loss or corruption does not clear canonical IDB");
   // Reconnect and select the independently verified second cohort. It is
   // intact; no automatic rewriting or deletion of the damaged active one.
   serve=true;await ctx.setOffline(false);worker=secondWorker;bytes.set("app/index.html",nextShell);
   ck(await update(rolled)==="installed",engine+" intact second cohort admitted for explicit recovery");
   await rolled.close();await settle();
   const recoveredPage=await openProgress();
   ck(await marker(recoveredPage)&&JSON.stringify(await readPage(recoveredPage))===JSON.stringify(saved),engine+" cache recovery retains same authority and current hold");
   await ctx.setOffline(true);serve=false;
   await recoveredPage.goto(base+"guides/build-your-glutes/index.html");
   await recoveredPage.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved"}).waitFor();
   ck(await recoveredPage.locator("#gluteSharedStatus").isVisible(),engine+" recovered offline route still respects shared hold");
   await ctx.setOffline(false);serve=true;
   results.push({engine,cacheFiles:entries.length,logicalCacheBytes:entries.reduce((n,e)=>n+e.bytes,0),logicalSnapshotBytes:Buffer.byteLength(JSON.stringify(saved.snapshot)),networkRequestsObserved:requests.length,updatePeakLogicalCacheBytes:beforeActivation.old.bytes+beforeActivation.next.bytes,storageEstimate:beforeActivation.storage??null,activity:{scope:"test instrumentation; IDB put calls/logical serialization estimates, not committed writes, CPU or battery measurements",totalPutCalls:activity.length,totalLogicalPutBytes:activity.reduce((n,x)=>n+(x.logicalBytes??0),0),glutesPutCalls:glutesSamples.length,conditioningCheckpointPutCalls:checkpointSamples.length,conditioningCheckpointLogicalBytes:checkpointSamples.reduce((n,x)=>n+(x.logicalBytes??0),0),sampleLimitReached:activity.length>=10000}});
   console.log("OFFLINE-ENGINE-RESULT "+JSON.stringify(results.at(-1)));
   requests=[];await ctx.close();
  }finally{serve=true;corrupt=false;interruptPath=null;quotaWorker=null;faultWorker=null;worker=firstWorker;bytes.set("app/index.html",firstShell);await browser.close();}
 }
 assert.equal(checks,252);
 if(stateAudit){assert.equal(stateResults.length,45);console.log("PASS4-STATE-BASELINE "+JSON.stringify({screens:stateResults.length,overflow:stateResults.filter(x=>x.overflow).map(x=>({engine:x.engine,label:x.label})),releaseAdmission:false}));}
 writeFileSync("offline-training-install-rehearsal.json",JSON.stringify({scope:"real loopback worker; transformed diagnostic cohort, all nine native training journeys, compatible update/rollback, injected quota failure and simulated cache-loss recovery",sourceInventory:review.inventorySha256,cohort,changedModules:changes,results,checks,workoutTraceComplete:false,offlineTrainingQualified:false,releaseAdmission:false},null,2));
 console.log(JSON.stringify({scope:"real service worker install/corruption/nine native offline journeys/shared hold/reconnect/compatible update/rollback/cache loss",checks,files:entries.length,bytes:entries.reduce((n,e)=>n+e.bytes,0),results,releaseAdmission:false}));
}finally{await new Promise(r=>server.close(r));}
