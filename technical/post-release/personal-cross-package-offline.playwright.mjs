// Exact v22 -> Personal candidate -> v22 reference cache rehearsal, disposable localhost only.
// Uses a localhost-only origin relaxation in the test server; never changes production code.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { readFileSync, statSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import { chromium, webkit } from "playwright";
const engine=process.env.BFIT_PROGRESS_BROWSER??"chromium";assert(["chromium","webkit"].includes(engine));

const reviewRoot=resolve(process.argv[2]??"artifacts/personal-combined-review");
const nextRoot=resolve(reviewRoot,"normal"),oldRoot=resolve(reviewRoot,"reference-v22");
const review=JSON.parse(readFileSync(resolve(reviewRoot,"review.json")));
const pin=JSON.parse(readFileSync(new URL("./verified-reference-v22.json",import.meta.url)));
assert.equal(review.parentSeal,pin.seal);assert.equal(review.releaseAdmission,false);assert.equal(review.deploy,false);
function verifyPackage(dir,seal,count,offlineCount,cohortId){
 const raw=readFileSync(resolve(dir,"app/package-inventory.json")),manifest=JSON.parse(raw);
 const hash=b=>createHash("sha256").update(b).digest("hex");
 assert.equal(hash(raw),seal);assert.equal(manifest.entries.length,count);assert.equal(manifest.releaseAdmission,false);
 const rows=new Map();
 for(const e of manifest.entries){const path=resolve(dir,e.path);assert(path.startsWith(dir+sep)&&!rows.has(e.path));const bytes=readFileSync(path);assert.equal(bytes.length,e.bytes);assert.equal(hash(bytes),e.sha256,e.path);rows.set(e.path,e);}
 const line=readFileSync(resolve(dir,"install-worker.js"),"utf8").split("\n")[0];
 assert(line.startsWith("const COHORT=")&&line.endsWith(";"));
 const cohort=JSON.parse(line.slice("const COHORT=".length,-1));
 assert.equal(cohort.id,cohortId);assert.equal(hash(JSON.stringify(cohort.entries)),cohort.id);assert.equal(cohort.entries.length,offlineCount);
 assert.equal(new Set(cohort.entries.map(e=>e.path)).size,offlineCount);
 for(const e of cohort.entries)assert.deepEqual(e,rows.get(e.path));
}
verifyPackage(oldRoot,pin.seal,pin.files,pin.offlineFiles,pin.cohort);
verifyPackage(nextRoot,review.candidateSeal,review.files,review.offlineFiles,review.cohort);
let root=oldRoot,interrupt=false,interruptedRequests=0;
const basePath="/bfit/app/";
const evidenceDir=resolve(reviewRoot,"cache-migration-"+engine);
mkdirSync(evidenceDir,{recursive:true});
const contentType=path=>{
 const ext=path.toLowerCase().split(".").pop();
 return ({html:"text/html; charset=utf-8",mjs:"text/javascript; charset=utf-8",js:"text/javascript; charset=utf-8",json:"application/json",css:"text/css",svg:"image/svg+xml",png:"image/png",webp:"image/webp",webmanifest:"application/manifest+json"})[ext]??"application/octet-stream";
};
const sha256=bytes=>createHash("sha256").update(bytes).digest("hex");
function testProductionAuthorityBytes(bytes){
 const source=bytes.toString();
 const guard=/if \(globalThis\.isSecureContext !== true \|\| !ALLOWED_ORIGINS\.has\(globalThis\.location\?\.origin\) \|\|[\s\S]*?fail\("Unsupported guest authority origin"\);/;
 const matches=source.match(new RegExp(guard.source,"g"))??[];
 assert.equal(matches.length,1,"Expected exact production authority origin guard");
 const replacement='if (globalThis.isSecureContext !== true || typeof path !== "string" || !path.startsWith("/bfit/app/") || /[%\\\\]/.test(path) || path.split("/").some(part => part === "." || part === "..")) fail("Unsupported guest authority origin");';
 return Buffer.from(source.replace(guard,replacement));
}
function testCommonSafetyActionsBytes(bytes){
 const source=bytes.toString();
 const guard='function scope(){if(globalThis.isSecureContext!==true||location.origin!=="https://bfit-app.trainwithbfit.workers.dev"||!location.pathname.startsWith(base))throw Error("Private safety rehearsal only");}';
 assert.equal(source.split(guard).length,2,"Expected exact private safety rehearsal origin guard");
 return Buffer.from(source.replace(guard,'function scope(){if(globalThis.isSecureContext!==true||!location.pathname.startsWith(base))throw Error("Private safety rehearsal only");}'));
}
function testNativeReviewBytes(bytes){
 const source=bytes.toString();
 const guard=/if\(!\(globalThis\.isSecureContext===true&&\(location\.origin==="https:\/\/bfit-app\.trainwithbfit\.workers\.dev"\|\|location\.origin==="https:\/\/bfit-host-rehearsal\.trainwithbfit\.workers\.dev"\)&&location\.pathname\.startsWith\("\/bfit\/app\/"\)&&![\s\S]*?throw Error\("Local diagnostic only"\);/;
 const matches=source.match(new RegExp(guard.source,"g"))??[];
 assert.equal(matches.length,1,"Expected exact native review origin guard");
 const replacement='if(!(globalThis.isSecureContext===true&&location.pathname.startsWith("/bfit/app/")&&!/[\\\\%]/.test(location.pathname)))throw Error("Local diagnostic only");';
 return Buffer.from(source.replace(guard,replacement));
}
function testNutritionShellBytes(bytes){
 const source=bytes.toString();
 const guard='if(location.origin!=="https://bfit-app.trainwithbfit.workers.dev"||location.pathname!=="/bfit/app/nutrition/full-session-preview.html")$("unavailable").hidden=false;';
 assert.equal(source.split(guard).length,2,"Expected exact Nutrition workspace origin guard");
 return Buffer.from(source.replace(guard,'if(location.pathname!=="/bfit/app/nutrition/full-session-preview.html")$("unavailable").hidden=false;'));
}
function testNutritionBridgeBytes(bytes){
 const source=bytes.toString();
 const guard='location.origin!=="https://bfit-app.trainwithbfit.workers.dev"||';
 assert.equal(source.split(guard).length,2,"Expected exact Nutrition iframe bridge origin guard");
 return Buffer.from(source.replace(guard,""));
}
function testTrainingDownloadManagerBytes(bytes){
 const source=bytes.toString();
 const guard='if(location.origin!=="https://bfit-app.trainwithbfit.workers.dev"||!isSecureContext||!navigator.serviceWorker||!globalThis.caches)throw Error("Unsupported diagnostic environment");';
 assert.equal(source.split(guard).length,2,"Expected exact training download manager origin guard");
 return Buffer.from(source.replace(guard,'if(!isSecureContext||!navigator.serviceWorker||!globalThis.caches)throw Error("Unsupported diagnostic environment");'));
}
function testAuthorityBytes(bytes){
 const source=bytes.toString();
 const guard='if(globalThis.isSecureContext!==true||location.origin!=="https://bfit-app.trainwithbfit.workers.dev"||!location.pathname.startsWith("/bfit/app/"))fail("Unsupported guest app origin");';
 assert.equal(source.split(guard).length,2,"Expected exact guest app origin guard");
 let patched=source.replace(guard,'if(globalThis.isSecureContext!==true||!location.pathname.startsWith("/bfit/app/"))fail("Unsupported guest app origin");');
 const authorityGuard='if(globalThis.isSecureContext!==true||globalThis.location?.origin!=="https://bfit-app.trainwithbfit.workers.dev"||typeof p!=="string"||!p.startsWith("/bfit/app/")||/[\\\\%]/.test(p)||p.split("/").some(x=>x==="."||x===".."))fail("Unsupported authority origin");';
 assert.equal(patched.split(authorityGuard).length,2,"Expected exact authority-origin guard");
 patched=patched.replace(authorityGuard,'if(globalThis.isSecureContext!==true||typeof p!=="string"||!p.startsWith("/bfit/app/")||/[\\\\%]/.test(p)||p.split("/").some(x=>x==="."||x===".."))fail("Unsupported authority origin");');
 return Buffer.from(patched);
}

let disconnected=false;
const disconnectedServerRequests=[];
const served=[];
const server=createServer((req,res)=>{
 if(disconnected){disconnectedServerRequests.push(req.url);req.socket.destroy();return;}
 const pathname=new URL(req.url,"http://127.0.0.1").pathname;
 if(!pathname.startsWith(basePath)){res.writeHead(404);res.end();return;}
 const rel=decodeURIComponent(pathname.slice(basePath.length));
 if(interrupt&&rel==="exercise-library/catalog.json"){interruptedRequests++;res.writeHead(503);res.end("Synthetic interrupted update");return;}
 const file=resolve(root,rel);
 if(file!==root&&!file.startsWith(root+sep)){res.writeHead(403);res.end();return;}
 try{
  const stat=statSync(file);if(!stat.isFile()){res.writeHead(404);res.end();return;}
  let bytes=readFileSync(file);
  if(rel==="runtime/common-transaction.fixture.mjs")bytes=testAuthorityBytes(bytes);
  if(rel==="runtime/common-safety-actions.mjs")bytes=testCommonSafetyActionsBytes(bytes);
  if(rel==="runtime/guest-record-authority.mjs")bytes=testProductionAuthorityBytes(bytes);
  if(rel==="app/native-recovery-review.mjs")bytes=testNativeReviewBytes(bytes);
  if(rel==="nutrition/full-session-preview.mjs")bytes=testNutritionShellBytes(bytes);
  if(rel==="nutrition/full-preview-bridge.mjs")bytes=testNutritionBridgeBytes(bytes);
  if(rel==="install/download.mjs")bytes=testTrainingDownloadManagerBytes(bytes);
  if(rel==="install-worker.js"){
   const source=bytes.toString();
   const guard='if(prefix.href!=="https://bfit-app.trainwithbfit.workers.dev/bfit/app/")throw Error("Unreviewed worker scope");';
   assert.equal(source.split(guard).length,2,"Expected exact worker-scope guard");
   let patched=source.replace(guard,'if(!prefix.pathname.endsWith("/bfit/app/"))throw Error("Unreviewed worker scope");');
   const lines=patched.split("\n");
   assert(lines[0].startsWith("const COHORT=")&&lines[0].endsWith(";"),"Expected static cohort manifest");
   const cohort=JSON.parse(lines[0].slice("const COHORT=".length,-1));
   for(const [path,bytesForPath,patch] of [
    ["runtime/common-transaction.fixture.mjs",readFileSync(resolve(root,"runtime/common-transaction.fixture.mjs")),testAuthorityBytes],
    ["runtime/common-safety-actions.mjs",readFileSync(resolve(root,"runtime/common-safety-actions.mjs")),testCommonSafetyActionsBytes],
    ["runtime/guest-record-authority.mjs",readFileSync(resolve(root,"runtime/guest-record-authority.mjs")),testProductionAuthorityBytes],
    ["app/native-recovery-review.mjs",readFileSync(resolve(root,"app/native-recovery-review.mjs")),testNativeReviewBytes],
    ["nutrition/full-session-preview.mjs",readFileSync(resolve(root,"nutrition/full-session-preview.mjs")),testNutritionShellBytes],
    ["nutrition/full-preview-bridge.mjs",readFileSync(resolve(root,"nutrition/full-preview-bridge.mjs")),testNutritionBridgeBytes]
   ]){
    const entry=cohort.entries.find(item=>item.path===path);
    assert(entry,"Worker cohort must include "+path);
    const servedBytes=patch(bytesForPath);
    entry.bytes=servedBytes.length;entry.sha256=sha256(servedBytes);
   }
   cohort.id=sha256(Buffer.from(JSON.stringify(cohort.entries)));
   lines[0]="const COHORT="+JSON.stringify(cohort)+";";
   bytes=Buffer.from(lines.join("\n"));
  }
  served.push(rel);
  res.writeHead(200,{"Content-Type":contentType(file),"Cache-Control":"no-store","Access-Control-Allow-Origin":"*"});
  res.end(bytes);
 }catch(error){console.error("CORE_OFFLINE_SERVER_FILE_ERROR "+rel+" "+String(error?.stack??error));res.writeHead(404);res.end();}
});
await new Promise(resolveListen=>server.listen(0,"127.0.0.1",resolveListen));
const browser=await ({chromium,webkit}[engine]).launch({headless:true,timeout:30000});

const origin="http://127.0.0.1:"+server.address().port,url=path=>origin+basePath+path;
const context=await browser.newContext({serviceWorkers:"allow",viewport:{width:390,height:844},timezoneId:"UTC",acceptDownloads:true});
const pageErrors=[];
const open=async path=>{const p=await context.newPage();p.setDefaultTimeout(25000);p.on("pageerror",e=>pageErrors.push(String(e)));await p.goto(url(path),{waitUntil:"domcontentloaded"});return p;};
const snapshot=page=>page.evaluate(async()=>{const a=await import("/bfit/app/runtime/guest-record-authority.mjs");const v=await a.inspectAuthority(indexedDB);if(v.status!=="ready")throw Error("Authority not ready: "+v.status);return JSON.stringify(v.snapshot);});
const cacheNames=page=>page.evaluate(async()=> (await caches.keys()).filter(n=>n.startsWith("bfit-mobile-training-v1-")).sort());
async function exercise(page,action,args={}){
 return page.evaluate(async({action,args})=>{
  const base="/bfit/app/shared/workout-import/";
  const a=await import("/bfit/app/runtime/guest-record-authority.mjs");
  const {createPersonalLocalStore}=await import(base+"personal-store-adapter-candidate.mjs");
  const r=await import(base+"personal-engine-runner-candidate.mjs");
  const store=createPersonalLocalStore({inspectAuthority:a.inspectGuestAuthority,mutateAuthority:a.mutateGuestAuthority});
  const idFactory=()=>crypto.randomUUID();
  const stamp=()=>new Date().toISOString();
  const snapshot=async()=>{const s=await store.read(indexedDB);if(s.status!=="ready")throw Error("Store not ready: "+s.status);return s;};
  let s=await snapshot();
  if(action==="create"){
   const {createManualGroupingCandidate}=await import(base+"manual-grouping-candidate.mjs");
   const {createPersonalProgramRecord}=await import(base+"personal-records-candidate.mjs");
   const reviewed=createManualGroupingCandidate(args.input,args.groups,args.custom);
   if(reviewed.status!=="REVIEW_REQUIRED")throw Error(reviewed.reason);
   const program=createPersonalProgramRecord(reviewed,{name:args.input.name,createdAt:stamp(),idFactory,executionMetricBySourceRow:reviewed.executionMetricBySourceRow});
   const saved=await store.saveProgram(indexedDB,program,{expectedRevision:s.revision});if(!saved.ok)throw Error(saved.error);
   s=await snapshot();
   const run=await r.startPersonalEngineSession({store,idb:indexedDB,programId:program.id,sessionId:program.sessions[0].id,idFactory,startedAt:stamp()});
   return {programId:program.id,sessionId:program.sessions[0].id,queue:run.queue,attemptId:run.attemptId};
  }
  const run=await r.restorePersonalEngineSession({store,idb:indexedDB,programId:args.programId,sessionId:args.sessionId});
  const before=run.state.activeIndex;
  const actual=item=>{
   if(item.measure==="distance-and-time")return {distance:{value:19,unit:item.target.distance.unit},time:{value:4.2,unit:item.target.time.unit}};
   const t=item.target,v={value:Array.isArray(t)?t[0]:typeof t==="number"?t:t.value};
   if(t?.unit)v.unit=t.unit;if(item.prescribedLoad)v.load=item.prescribedLoad;return v;
  };
  if(action==="skip")await r.skipPersonalEngineWorkItem(run,"Synthetic equipment unavailable",{recordedAt:stamp()});
  else if(action==="record")for(let i=0;i<args.count;i++)await r.recordPersonalEngineResult(run,actual(run.queue.items[run.state.activeIndex]),{recordedAt:stamp()});
  return {before,after:run.state.activeIndex,queue:run.queue,status:run.state.status,attemptId:run.attemptId};
 },{action,args});
}
const input={name:"Synthetic mixed browser recovery",workoutType:"mixed",movements:[
 {name:"Goblet Squat",metric:"loaded-repetitions",sets:3,reps:5,load:30,unit:"lb",restSeconds:60},
 {name:"Row",metric:"repetitions",sets:2,reps:8,restSeconds:90},
 {name:"Push-up",metric:"repetitions",sets:2,reps:8,restSeconds:90},
 {name:"Jump",metric:"contacts",sets:2,contacts:4,restSeconds:60},
 {name:"Plank",metric:"hold",sets:2,seconds:30,restSeconds:40},
 {name:"Sprint",metric:"sprint-distance-time",sets:2,distance:20,distanceUnit:"m",seconds:4,restSeconds:120},
 {name:"Easy run",metric:"run-time",sets:1,seconds:300}
]};
const groups=[{type:"superset",members:[1,2],rounds:2,transitionSeconds:10,roundRestSeconds:90,finalRestSeconds:30},{type:"circuit",members:[3,4,5],rounds:2,transitionSeconds:15,roundRestSeconds:120,finalRestSeconds:0}];
const custom=[{movementIndex:0,sets:[{type:"warm-up",reps:10,load:10,unit:"lb",restSeconds:30},{type:"working",repsRange:[5,8],load:30,unit:"lb",restSeconds:120,rpe:8},{type:"drop",reps:8,load:20,unit:"lb",restSeconds:0}]}];

const waitIdle=page=>page.waitForFunction(async()=>{const r=await navigator.serviceWorker.getRegistration("/bfit/app/");return !!r?.active&&r.active.state==="activated"&&!r.installing&&!r.waiting;},{},{timeout:60000});
const currentSeal=page=>page.evaluate(async()=>{
 const res=await fetch("/bfit/app/app/package-inventory.json",{cache:"no-store"});
 if(!res.ok)throw Error("Inventory unavailable");
 const bytes=await res.arrayBuffer();
 return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
});
// Inventory itself may be served from the network. Verify the actual
// controller's cached program code instead of treating a host seal as activation.
const programsHash=page=>page.evaluate(async()=>{
 const res=await fetch("/bfit/app/app/programs.mjs");if(!res.ok)throw Error("Program module unavailable");
 return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await res.arrayBuffer())),x=>x.toString(16).padStart(2,"0")).join("");
});
const oldHash=sha256(readFileSync(resolve(oldRoot,"app/programs.mjs"))),nextHash=sha256(readFileSync(resolve(nextRoot,"app/programs.mjs")));
assert.notEqual(oldHash,nextHash);
const unchanged=async(page,before)=>assert.equal(await snapshot(page),before);
const updateTransitions=[];
async function installUpdate(page,observer,before,targetRoot){
 assert.notEqual(root,targetRoot,"Keep the current package served until the manager is ready");
 // Navigating with the new worker already served can start an automatic
 // browser update before the explicit user action. Open the manager against
 // the current package, then change the simulated server only after it is idle.
 const transition={from:root===oldRoot?"reference":"candidate",to:targetRoot===oldRoot?"reference":"candidate",stage:"opening-current-manager"};updateTransitions.push(transition);
 try{
  await page.waitForFunction(()=>navigator.onLine);
  await page.goto(url("install/download.html"),{waitUntil:"domcontentloaded"});
  await waitIdle(page);
  await page.waitForFunction(()=>{const button=document.querySelector("#update");return navigator.onLine&&button&&!button.disabled;},null,{timeout:60000});
  await unchanged(page,before);
  assert.equal(await programsHash(page),root===oldRoot?oldHash:nextHash);
  transition.stage="explicit-update";
  root=targetRoot;
  await page.locator("#update").click();
 }catch(error){
  transition.diagnostic=await page.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration("/bfit/app/");return {online:navigator.onLine,status:document.querySelector("#status")?.textContent??null,disabled:document.querySelector("#update")?.disabled??null,active:r?.active?.state??null,waiting:r?.waiting?.state??null,installing:r?.installing?.state??null};}).catch(()=>null);
  throw error;
 }
 await page.getByText("Update downloaded. Finish and save any workout, then close all open BFit windows, including this page, before reopening.",{exact:true}).waitFor({timeout:60000});
 await unchanged(page,before);
 transition.stage="downloaded";
 const retained=await cacheNames(page);assert.equal(retained.length,2);
 // This worker deliberately retains earlier verified cohorts on activation.
 // Require the exact same two caches, not a forced deletion or a third copy.
 await page.close();await waitIdle(observer);
 const next=await open("app/programs.html");await next.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await unchanged(next,before);
 assert.deepEqual(await cacheNames(next),retained);
 transition.stage="activated";
 return next;
}
let report={engine,candidateSeal:review.candidateSeal,referenceSeal:pin.seal,passed:false,releaseAdmission:false,deploy:false};
try{
 let page=await open("app/programs.html");
 const admitted=await page.evaluate(async()=> (await import("/bfit/app/runtime/guest-record-authority.mjs")).admitFreshFixture(indexedDB));
 assert.equal(admitted.status,"fresh-guest-ready");
 await page.reload({waitUntil:"domcontentloaded"});
 await page.waitForFunction(()=>document.querySelector("#status")?.textContent.includes("0 saved workout(s) available on this device."));
 await page.locator("#manual-workout-name").fill("Previous version workout");
 const inputs=page.locator("#manual-movements .manual-movement input");
 await inputs.nth(0).fill("Goblet squat");await inputs.nth(1).fill("1");await inputs.nth(2).fill("5");await inputs.nth(4).fill("5");
 await page.locator("#save-manual-workout").click();await page.getByText("One workout saved to your Personal library on this device.").waitFor();
 const original=await snapshot(page);
 await page.goto(url("install/download.html"),{waitUntil:"domcontentloaded"});
 await page.getByText("Training is not downloaded on this device.",{exact:true}).waitFor();
 await page.locator("#download").click();await page.getByText("Saved download verified.",{exact:true}).waitFor({timeout:60000});
 const oldCaches=await cacheNames(page);assert.equal(oldCaches.length,1);
 await page.reload({waitUntil:"domcontentloaded"});await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 assert.equal(await programsHash(page),oldHash);await unchanged(page,original);
 const observer=await context.newPage();await observer.goto(origin+"/",{waitUntil:"domcontentloaded"});
 root=nextRoot;interrupt=true;
 await page.locator("#update").click();
 await page.getByText("Download could not be confirmed. Keep your saved records and try again when connected.",{exact:true}).waitFor({timeout:60000});
 assert(interruptedRequests>0);await waitIdle(page);
 assert.deepEqual(await cacheNames(page),oldCaches);await unchanged(page,original);assert.equal(await programsHash(page),oldHash);
 await page.locator("#check").click();await page.getByText("Saved download verified.",{exact:true}).waitFor();
 report.interruptedUpdatePreserved=true;
 interrupt=false;root=oldRoot;
 page=await installUpdate(page,observer,original,nextRoot);
 assert.equal(await currentSeal(page),review.candidateSeal);assert.equal(await programsHash(page),nextHash);
 await page.locator("#quick-timer").waitFor();report.candidateCacheActivated=true;
 const started=await exercise(page,"create",{input,groups,custom});assert.equal(started.queue.items.length,14);
 const ids={programId:started.programId,sessionId:started.sessionId};
 assert.equal((await exercise(page,"record",{...ids,count:4})).after,4);
 const partial=await snapshot(page);
 // Real offline reload using the active candidate cache.
 await context.setOffline(true);disconnected=true;
 await page.reload({waitUntil:"domcontentloaded"});assert.equal(await programsHash(page),nextHash);await unchanged(page,partial);
 assert.equal((await exercise(page,"inspect",ids)).before,4);
 assert.deepEqual(disconnectedServerRequests,[]);disconnected=false;await context.setOffline(false);
 report.candidateOfflineResume=true;
 page=await installUpdate(page,observer,partial,oldRoot);
 assert.equal(await currentSeal(page),pin.seal);assert.equal(await programsHash(page),oldHash);
 await context.setOffline(true);disconnected=true;await page.reload({waitUntil:"domcontentloaded"});
 assert.equal(await programsHash(page),oldHash);await unchanged(page,partial);
 const resumed=await exercise(page,"inspect",ids);assert.equal(resumed.before,4);assert.deepEqual(resumed.queue,started.queue);assert.equal(resumed.attemptId,started.attemptId);
 assert.equal((await exercise(page,"skip",ids)).after,5);const referenceSaved=await snapshot(page);
 assert.deepEqual(disconnectedServerRequests,[]);disconnected=false;await context.setOffline(false);report.referenceOfflineResume=true;
 page=await installUpdate(page,observer,referenceSaved,nextRoot);assert.equal(await programsHash(page),nextHash);
 const back=await exercise(page,"inspect",ids);assert.equal(back.before,5);assert.deepEqual(back.queue,started.queue);
 const finished=await exercise(page,"record",{...ids,count:9});assert.equal(finished.status,"completed");
 const final=JSON.parse(await snapshot(page)),rows=new Map(final.rows),history=JSON.parse(rows.get("bfit-personal-session-history-v1")),attempt=history.attempts.find(x=>x.id===started.attemptId);
 assert.equal(attempt.status,"completed-with-skips");assert.equal(attempt.engineEntries.length,14);assert.equal(attempt.engineEntries.filter(e=>e.status==="skipped").length,1);
 assert.equal(rows.get("bfit-personal-programs-v1"),new Map(JSON.parse(partial).rows).get("bfit-personal-programs-v1"));
 assert.deepEqual(disconnectedServerRequests,[]);assert.deepEqual(pageErrors,[]);
 report={...report,passed:true,interruptedRequests,workItems:14,completed:13,skipped:1,finalCacheReactivated:true,offlineRequests:0,pageErrors:0,physicalDeviceAcceptance:false};
 console.log("BFIT_PERSONAL_CROSS_PACKAGE_CACHE_PASS "+JSON.stringify(report));
}finally{
 writeFileSync(resolve(evidenceDir,"report.json"),JSON.stringify({...report,updateTransitions,disconnectedServerRequests,pageErrors},null,2)+"\n");
 disconnected=false;await context.setOffline(false).catch(()=>{});await context.close();await browser.close();server.closeAllConnections();await new Promise(done=>server.close(done));
}
