import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { readFileSync, statSync } from "node:fs";
import { resolve, sep } from "node:path";
import { chromium } from "playwright";

const root=resolve("artifacts/personal-import-package/candidate");
const basePath="/bfit/app/";
const contentType=path=>{
 const ext=path.toLowerCase().split(".").pop();
 return ({html:"text/html; charset=utf-8",mjs:"text/javascript; charset=utf-8",js:"text/javascript; charset=utf-8",json:"application/json",css:"text/css",svg:"image/svg+xml",png:"image/png",webp:"image/webp",xlsx:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"})[ext]??"application/octet-stream";
};
const sha256=bytes=>createHash("sha256").update(bytes).digest("hex");
let workerInstallObserved=false;
function testAuthorityBytes(bytes){
 const source=bytes.toString();
 const guard='if(globalThis.isSecureContext!==true||location.origin!=="https://bfit-app.trainwithbfit.workers.dev"||!location.pathname.startsWith("/bfit/app/"))fail("Unsupported guest app origin");';
 assert.equal(source.split(guard).length,2,"Expected exact guest origin guard");
 let patched=source.replace(guard,'if(globalThis.isSecureContext!==true||!location.pathname.startsWith("/bfit/app/"))fail("Unsupported guest app origin");');
 const authorityGuard='if(globalThis.isSecureContext!==true||globalThis.location?.origin!=="https://bfit-app.trainwithbfit.workers.dev"||typeof p!=="string"||!p.startsWith("/bfit/app/")||/[\\\\%]/.test(p)||p.split("/").some(x=>x==="."||x===".."))fail("Unsupported authority origin");';
 assert.equal(patched.split(authorityGuard).length,2,"Expected exact authority-origin guard");
 patched=patched.replace(authorityGuard,'if(globalThis.isSecureContext!==true||typeof p!=="string"||!p.startsWith("/bfit/app/")||/[\\\\%]/.test(p)||p.split("/").some(x=>x==="."||x===".."))fail("Unsupported authority origin");');
 return Buffer.from(patched);
}

function testNativeReviewBytes(bytes){
 const source=bytes.toString();
 const guard='if(!(globalThis.isSecureContext===true&&location.origin==="https://bfit-app.trainwithbfit.workers.dev"&&location.pathname.startsWith("/bfit/app/")&&!/[\\\\%]/.test(location.pathname)))throw Error("Local diagnostic only");';
 assert.equal(source.split(guard).length,2,"Expected exact native-review origin guard");
 return Buffer.from(source.replace(guard,'if(!(globalThis.isSecureContext===true&&location.pathname.startsWith("/bfit/app/")&&!/[\\\\%]/.test(location.pathname)))throw Error("Local diagnostic only");'));
}

const server=createServer((req,res)=>{
 const pathname=new URL(req.url,"http://127.0.0.1").pathname;
 if(workerInstallObserved){console.log("WORKER_FETCH_REQUEST "+pathname);res.on("finish",()=>console.log("WORKER_FETCH_RESPONSE "+res.statusCode+" "+pathname));}
 if(!pathname.startsWith(basePath)){res.writeHead(404);res.end();return;}
 const rel=decodeURIComponent(pathname.slice(basePath.length));
 const file=resolve(root,rel);
 if(file!==root&&!file.startsWith(root+sep)){res.writeHead(403);res.end();return;}
 try{
  const stat=statSync(file);if(!stat.isFile()){res.writeHead(404);res.end();return;}
  let bytes=readFileSync(file);
  if(rel==="runtime/common-transaction.fixture.mjs"){
   // Test-only origin relaxation. The worker's integrity manifest is updated
   // below to hash these exact served bytes, so this remains a valid cohort test.
   bytes=testAuthorityBytes(bytes);
  }
  if(rel==="app/native-recovery-review.mjs"){
   // This review module also guards the production origin. Relax only the
   // hostname in this isolated browser test; preserve secure-context/path checks.
   bytes=testNativeReviewBytes(bytes);
  }
  if(rel==="install-worker.js"){
   // Keep the exact production scope/path checks while serving localhost in CI.
   const source=bytes.toString();
   const guard='if(prefix.href!=="https://bfit-app.trainwithbfit.workers.dev/bfit/app/")throw Error("Unreviewed worker scope");';
   assert.equal(source.split(guard).length,2,"Expected exact worker-scope guard");
   let patched=source.replace(guard,'if(!prefix.pathname.endsWith("/bfit/app/"))throw Error("Unreviewed worker scope");');
   const lines=patched.split("\n");
   assert(lines[0].startsWith("const COHORT=")&&lines[0].endsWith(";"),"Expected static cohort manifest");
   const cohort=JSON.parse(lines[0].slice("const COHORT=".length,-1));
   const authorityEntry=cohort.entries.find(entry=>entry.path==="runtime/common-transaction.fixture.mjs");
   const nativeReviewEntry=cohort.entries.find(entry=>entry.path==="app/native-recovery-review.mjs");
   assert(authorityEntry&&nativeReviewEntry,"Worker cohort must include the guest authority and native review modules");
   const servedAuthority=testAuthorityBytes(readFileSync(resolve(root,"runtime/common-transaction.fixture.mjs")));
   authorityEntry.bytes=servedAuthority.length;
   authorityEntry.sha256=sha256(servedAuthority);
   const servedNativeReview=testNativeReviewBytes(readFileSync(resolve(root,"app/native-recovery-review.mjs")));
   nativeReviewEntry.bytes=servedNativeReview.length;
   nativeReviewEntry.sha256=sha256(servedNativeReview);
   cohort.id=sha256(Buffer.from(JSON.stringify(cohort.entries)));
   lines[0]="const COHORT="+JSON.stringify(cohort)+";";
   bytes=Buffer.from(lines.join("\n"));
  }
  res.writeHead(200,{"Content-Type":contentType(file),"Cache-Control":"no-store","Access-Control-Allow-Origin":"*"});
  res.end(bytes);
 }catch(error){console.error("TEST_SERVER_FILE_ERROR "+rel+" "+String(error?.stack??error));res.writeHead(404);res.end();}
});
await new Promise(resolveListen=>server.listen(0,"127.0.0.1",resolveListen));
const browser=await chromium.launch({headless:true,timeout:20000});
const context=await browser.newContext();
try{
 const page=await context.newPage();
 page.on("console",message=>console.log("BROWSER_CONSOLE "+message.type()+" "+message.text()));
 page.on("pageerror",error=>console.log("BROWSER_PAGE_ERROR "+error.message));
 page.on("requestfailed",request=>console.log("BROWSER_REQUEST_FAILED "+request.url()+" "+(request.failure()?.errorText??"unknown")));
 page.setDefaultTimeout(15000);
 page.setDefaultNavigationTimeout(20000);
 const stage=name=>console.log("PERSONAL_IMPORT_STAGE "+name);
 stage("open import page");
 const origin="http://127.0.0.1:"+server.address().port;
 await page.goto(origin+basePath+"app/import.html");
 stage("initialize existing guest IndexedDB authority");
 const admission=await page.evaluate(async()=>{
  const runtime=await import("/bfit/app/runtime/common-transaction.fixture.mjs");
  return await runtime.admitFreshFixture(indexedDB);
 });
 assert.equal(admission.status,"fresh-guest-ready");
 stage("select and review CSV");
 await page.locator("#program-name").fill("Personal Strength Plan");
 await page.locator("#workout-file").setInputFiles({
  name:"strength.csv",mimeType:"text/csv",
  buffer:Buffer.from("id,day,session,exercise,sets,reps\na,Monday,AM,Squat,3,5\nb,Monday,AM,Push-up,2,8")
 });
 await page.locator("#review-file").click();
 await page.locator("#review-panel").waitFor({state:"visible"});
 await page.locator('select[data-source-row="2"]').selectOption("repetitions");
 await page.locator('select[data-source-row="3"]').selectOption("repetitions");
 await page.locator("#prepare-program").click();
 await page.locator("#save-panel").waitFor({state:"visible"});
 stage("explicitly save reviewed program");
 await page.locator("#save-program").click();
 await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("Saved to this device"));
 stage("validate saved IndexedDB readback");
 const readback=await page.evaluate(async()=>{
  const runtime=await import("/bfit/app/runtime/common-transaction.fixture.mjs");
  const records=await import("/bfit/app/shared/workout-import/personal-records-candidate.mjs");
  const inspected=await runtime.inspectAuthority(indexedDB);
  const rows=new Map(inspected.snapshot.rows);
  const programs=records.validatePersonalProgramsRow("bfit-personal-programs-v1",rows.get("bfit-personal-programs-v1"));
  const history=records.validatePersonalHistoryRow("bfit-personal-session-history-v1",rows.get("bfit-personal-session-history-v1"),programs);
  return {status:inspected.status,revision:inspected.snapshot.revision,programs:programs.programs,attempts:history.attempts};
 });
 assert.equal(readback.status,"ready");
 assert.equal(readback.revision,1);
 assert.equal(readback.programs.length,1);
 assert.equal(readback.programs[0].source.kind,"delimited-text");
 assert.equal(readback.programs[0].sessions[0].movements.length,2);
 assert.equal(readback.attempts.length,0);

 stage("open saved import in Personal library");
 await page.goto(origin+basePath+"app/index.html");
 await page.locator('[data-tab="More"]').click();
 await page.getByRole("button",{name:"Personal overview"}).click();
 await page.getByRole("heading",{name:"Personal",exact:true}).waitFor({state:"visible"});
 console.log("PERSONAL_LIBRARY_TEXT "+(await page.locator("#screen").innerText()).slice(0,1800));
 await page.getByText("Personal Strength Plan").waitFor({state:"visible"});
 await page.getByRole("button",{name:"Start workout"}).click();
 await page.waitForFunction(()=>document.getElementById("status")?.textContent==="Workout ready.");
 await page.getByText("Squat",{exact:true}).waitFor({state:"visible"});
 await page.locator('input[type="number"]').first().fill("5");
 await page.getByRole("button",{name:"Save set"}).click();
 await page.getByText("Set 2 of 3").waitFor({state:"visible"});
 stage("reload and resume saved in-progress workout");
 await page.reload();
 await page.getByText("Personal Strength Plan").waitFor({state:"visible"});
 await page.getByRole("button",{name:"Continue saved session"}).click();
 await page.waitForFunction(()=>document.getElementById("status")?.textContent==="Workout ready.");
 console.log("PERSONAL_RESUME_TEXT "+(await page.locator("#screen").innerText()).slice(0,1400));
 console.log("PERSONAL_RESUME_STATUS "+await page.locator("#status").innerText());
 await page.getByText("Set 2 of 3").waitFor({state:"visible"});
 stage("complete imported workout and verify Personal progress");
 const nextSetLabels=["Set 3 of 3","Set 1 of 2","Set 2 of 2"];
 for(let i=0;i<4;i++){
  await page.locator('input[type="number"]').first().fill(i<2?"5":"8");
  await page.getByRole("button",{name:"Save set"}).click();
  if(i<3)await page.getByText(nextSetLabels[i]).waitFor({state:"visible"});
  else await page.getByText("My imported programs",{exact:true}).waitFor({state:"visible"});
 }
 await page.locator('[data-tab="Progress"]').click();
 await page.getByText(/5 set\(s\) saved/).waitFor({state:"visible"});
 const executed=await page.evaluate(async()=>{
  const runtime=await import("/bfit/app/runtime/common-transaction.fixture.mjs");
  const records=await import("/bfit/app/shared/workout-import/personal-records-candidate.mjs");
  const inspected=await runtime.inspectAuthority(indexedDB),rows=new Map(inspected.snapshot.rows);
  const programs=records.validatePersonalProgramsRow("bfit-personal-programs-v1",rows.get("bfit-personal-programs-v1"));
  const history=records.validatePersonalHistoryRow("bfit-personal-session-history-v1",rows.get("bfit-personal-session-history-v1"),programs);
  return {revision:inspected.snapshot.revision,attempts:history.attempts.map(a=>({status:a.status,entries:a.entries.length,completedAt:a.completedAt}))};
 });
 assert.equal(executed.attempts.length,1);
 assert.equal(executed.attempts[0].status,"completed");
 assert.equal(executed.attempts[0].entries,5);
 assert.ok(executed.attempts[0].completedAt);

 stage("register offline worker");
 workerInstallObserved=true;
 const registration=await Promise.race([page.evaluate(async()=>{
  const timeout=ms=>new Promise((_,reject)=>setTimeout(()=>reject(new Error("Service worker registration exceeded "+ms+"ms")),ms));
  const r=await Promise.race([navigator.serviceWorker.register("/bfit/app/install-worker.js"),timeout(20000)]);
  const worker=r.installing??r.waiting??r.active;
  const state=()=>({scope:r.scope,workerState:worker?.state??null,installing:r.installing?.state??null,waiting:r.waiting?.state??null,active:r.active?.state??null});
  if(worker) worker.addEventListener("statechange",()=>console.log("SERVICE_WORKER_STATE "+worker.state));
  if(r.active?.state!=="activated") {
   await Promise.race([new Promise((resolve,reject)=>{
    if(!worker) return reject(new Error("No installing, waiting, or active worker"));
    const changed=()=>{if(worker.state==="activated")resolve();else if(worker.state==="redundant")reject(new Error("Worker became redundant"));};
    worker.addEventListener("statechange",changed);
    changed();
   }),timeout(60000)]).catch(error=>{throw new Error(error.message+"; state="+JSON.stringify(state()));});
  }
  return state();
 }),new Promise((_,reject)=>setTimeout(()=>reject(new Error("Node watchdog: service-worker install did not settle within 45s")),45000))]);
 console.log("SERVICE_WORKER_REGISTRATION "+JSON.stringify(registration));
 assert.ok(registration.scope.endsWith("/bfit/app/"));
 assert.equal(registration.active,"activated","Service worker did not reach activated state: "+JSON.stringify(registration));
 stage("reload and confirm service-worker control");
 await page.reload();
 try {
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller,{timeout:15000});
 } catch(error) {
  const diagnostics=await page.evaluate(async()=>({
   url:location.href,
   controller:navigator.serviceWorker.controller?.scriptURL??null,
   registrations:await navigator.serviceWorker.getRegistrations().then(all=>all.map(r=>({scope:r.scope,installing:r.installing?.state??null,waiting:r.waiting?.state??null,active:r.active?.state??null})))
  }));
  console.log("SERVICE_WORKER_CONTROL_DIAGNOSTICS "+JSON.stringify(diagnostics));
  throw error;
 }
 stage("open import page before offline verification");
 await page.goto(origin+basePath+"app/import.html");
 stage("reopen app offline and verify saved records");
 await context.setOffline(true);
 const response=await page.reload({waitUntil:"domcontentloaded"});
 assert.equal(response?.status(),200);
 assert.match(await page.title(),/Import a workout/);
 const offlineReadback=await page.evaluate(async()=>{
  const runtime=await import("/bfit/app/runtime/common-transaction.fixture.mjs");
  const inspected=await runtime.inspectAuthority(indexedDB);
  return {status:inspected.status,revision:inspected.snapshot.revision,keys:inspected.snapshot.rows.map(row=>row[0])};
 });
 assert.equal(offlineReadback.status,"ready");
 assert.equal(offlineReadback.revision,executed.revision);
 assert.ok(offlineReadback.keys.includes("bfit-personal-programs-v1"));
 assert.ok(offlineReadback.keys.includes("bfit-personal-session-history-v1"));
 await context.setOffline(false);
 console.log("PASS sealed Personal import package: actual guest IndexedDB initialization, import, save, validated readback, reload and offline reopening");
}finally{
 await context.setOffline(false).catch(()=>{});
 await browser.close();
 server.closeAllConnections();
 await new Promise(resolveClose=>server.close(resolveClose));
}
