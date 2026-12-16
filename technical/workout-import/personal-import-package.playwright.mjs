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

const server=createServer((req,res)=>{
 const pathname=new URL(req.url,"http://127.0.0.1").pathname;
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
   assert(authorityEntry,"Worker cohort must include the guest authority module");
   const servedAuthority=testAuthorityBytes(readFileSync(resolve(root,"runtime/common-transaction.fixture.mjs")));
   authorityEntry.bytes=servedAuthority.length;
   authorityEntry.sha256=sha256(servedAuthority);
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
 await page.locator('input[data-session-index="0"]').fill("Monday AM");
 await page.locator('select[data-source-row="2"]').selectOption("repetitions");
 await page.locator('select[data-source-row="3"]').selectOption("repetitions");
 await page.locator('button').filter({hasText:"Approve this movement"}).first().click();
 await page.locator('input[data-review-select="3"]').check();
 await page.locator("button").filter({hasText:"Approve selected eligible rows"}).click();
 await page.locator("#review-content button").filter({hasText:"Confirm reviewed selection"}).click();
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
 assert.equal(readback.programs[0].sessions[0].sourceSessionLabel,"Monday AM");
 assert.equal(readback.attempts.length,0);

 stage("open the saved-workout library from Personal");
 await page.goto(origin+basePath+"app/index.html#personal");
 await page.locator('a[href="./programs.html"]').waitFor({state:"visible"});
 await page.goto(origin+basePath+"app/programs.html");
 await page.locator("#library").getByText("Personal Strength Plan").waitFor();
 await page.locator("#library").getByText("Monday AM").waitFor();
 await page.setViewportSize({width:390,height:844});
 const mobileLibrary=await page.evaluate(()=>({width:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth}));
 assert.equal(mobileLibrary.scrollWidth,mobileLibrary.width,"Saved Personal library should not overflow a mobile viewport.");
 const importAnother=page.locator('#library a[href="./import.html"]');
 assert.equal(await importAnother.textContent(),"Import another workout");
 assert.equal(await importAnother.isVisible(),true);
 await page.locator("#library button").filter({hasText:"Start session"}).first().evaluate(button=>{
  button.dispatchEvent(new MouseEvent("click",{bubbles:true}));
  button.dispatchEvent(new MouseEvent("click",{bubbles:true}));
 });
 await page.locator("#actual-reps").fill("5");
 await page.locator("#runner button").filter({hasText:"Save set"}).click();
 await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("Set saved to this device"));
 await page.locator("#library button").filter({hasText:"Resume session"}).first().waitFor();

 stage("reload and resume the saved session");
 const activeReadback=await page.evaluate(async()=>{
  const runtime=await import("/bfit/app/runtime/common-transaction.fixture.mjs");
  const records=await import("/bfit/app/shared/workout-import/personal-records-candidate.mjs");
  const inspected=await runtime.inspectAuthority(indexedDB),rows=new Map(inspected.snapshot.rows);
  const programs=records.validatePersonalProgramsRow("bfit-personal-programs-v1",rows.get("bfit-personal-programs-v1"));
  const history=records.validatePersonalHistoryRow("bfit-personal-session-history-v1",rows.get("bfit-personal-session-history-v1"),programs);
  return {revision:inspected.snapshot.revision,attempts:history.attempts};
 });
 assert.equal(activeReadback.revision,3);
 assert.equal(activeReadback.attempts.length,1);
 assert.equal(activeReadback.attempts[0].status,"active");
 assert.equal(activeReadback.attempts[0].entries.length,1);
 await page.reload();
 await page.locator("#library button").filter({hasText:"Resume session"}).first().click();
 await page.locator("#runner").getByText("Set 2 of 3").waitFor();

 stage("complete remaining sets through the saved Personal runner");
 const expectedRunnerStates=["Set 3 of 3","Push-up","Set 2 of 2","Session completed and saved."];
 for(const [index,reps] of [5,5,8,8].entries()){
  await page.locator("#actual-reps").waitFor({state:"visible"});
  await page.locator("#actual-reps").fill(String(reps));
  await page.locator("#runner button").filter({hasText:"Save set"}).click();
  await page.waitForFunction(({expected})=>{
   const message=document.querySelector("#status").textContent;
   const runnerText=document.querySelector("#runner").textContent;
   return runnerText.includes(expected)&&message.includes("Set saved to this device");
  },{expected:expectedRunnerStates[index]},{timeout:15000});
  const runnerSaveStatus=await page.locator("#status").textContent();
  const runnerText=await page.locator("#runner").textContent();
  console.log("RUNNER SAVE RESULT",index,runnerSaveStatus,runnerText.slice(-500));
  assert.match(runnerSaveStatus,/Set saved to this device/);
  assert.ok(runnerText.includes(expectedRunnerStates[index]));
 }
 await page.locator("#runner").getByText("Session completed and saved.").waitFor();
 const completedReadback=await page.evaluate(async()=>{
  const runtime=await import("/bfit/app/runtime/common-transaction.fixture.mjs");
  const records=await import("/bfit/app/shared/workout-import/personal-records-candidate.mjs");
  const inspected=await runtime.inspectAuthority(indexedDB),rows=new Map(inspected.snapshot.rows);
  const programs=records.validatePersonalProgramsRow("bfit-personal-programs-v1",rows.get("bfit-personal-programs-v1"));
  const history=records.validatePersonalHistoryRow("bfit-personal-session-history-v1",rows.get("bfit-personal-session-history-v1"),programs);
  return {revision:inspected.snapshot.revision,programs:programs.programs,attempts:history.attempts};
 });
 assert.equal(completedReadback.revision,7);
 assert.equal(completedReadback.programs.length,1);
 assert.equal(completedReadback.attempts.length,1);
 assert.equal(completedReadback.attempts[0].status,"completed");
 assert.equal(completedReadback.attempts[0].entries.length,5);

 stage("import an explicitly mapped sprint prescription");
 await page.goto(origin+basePath+"app/import.html");
 await page.locator("#program-name").fill("Athletic Metrics Test Plan");
 await page.locator("#workout-file").setInputFiles({
  name:"athletic-metrics.csv",mimeType:"text/csv",
  buffer:Buffer.from([
   "day,session,exercise,sets,metric,target,target unit,distance,distance unit,hold,hold unit,kind,protocol,surface",
   "Monday,PM,Standing Long Jump,1,distance,2.4,m,,,,,jump,standing,track",
   "Monday,PM,300m Tempo,1,time,48,s,,,,,endurance,300m,track",
   "Monday,PM,Split Squat ISO,1,,,,,,30,s,isometric,split squat hold,track",
   "Monday,PM,Fly 30,2,time,4,s,30,m,,,sprint,fly 30,track"
  ].join("\n"))
 });
 await page.locator("#review-file").click();
 await page.locator("#review-panel").waitFor({state:"visible"});
 await page.locator('select[data-source-row="2"]').selectOption("distance");
 await page.locator('select[data-source-row="3"]').selectOption("elapsed-time");
 await page.locator('select[data-source-row="4"]').selectOption("hold-duration");
 await page.locator('select[data-source-row="5"]').selectOption("sprint-time");
 for(let i=0;i<4;i++)await page.locator("#review-content .movement").nth(i).locator("button").filter({hasText:"Approve this movement"}).click();
 await page.locator("#review-content button").filter({hasText:"Confirm reviewed selection"}).click();
 await page.locator("#prepare-program").click();
 await page.locator("#save-panel").waitFor({state:"visible"});
 await page.locator("#save-program").click();
 await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("Saved to this device"));
 stage("run all typed athletic modalities and save their actuals");
 await page.goto(origin+basePath+"app/programs.html");
 await page.locator("#library").getByText("Athletic Metrics Test Plan").waitFor();
 const athleticPreview=await page.locator("#library").textContent();
 assert.match(athleticPreview,/Standing Long Jump/);
 assert.match(athleticPreview,/300m Tempo/);
 assert.match(athleticPreview,/Split Squat ISO/);
 assert.match(athleticPreview,/Fly 30/);
 assert.match(athleticPreview,/30 m sprint/);
 await page.locator("#library button").filter({hasText:"Start session"}).last().click();
 await page.waitForFunction(()=>!document.querySelector("#runner").classList.contains("hidden")||
  document.querySelector("#status").textContent.includes("cannot be started safely")||
  document.querySelector("#status").textContent.includes("needs review"),{},{timeout:10000});
 const athleticStartState=await page.evaluate(()=>({status:document.querySelector("#status")?.textContent??null,runner:document.querySelector("#runner")?.textContent??null}));
 assert.ok(await page.locator("#runner").isVisible(),"Athletic session did not open: "+JSON.stringify(athleticStartState));
 const saveAthletic=async(selector,value)=>{
  await page.locator(selector).waitFor({state:"visible"});
  await page.locator(selector).fill(String(value));
  await page.locator("#runner button").filter({hasText:"Save result"}).click();
  await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("Set saved to this device"),{},{timeout:15000});
  assert.equal(await page.locator("#runner").getAttribute("aria-busy"),"false");
  assert.equal(await page.evaluate(()=>document.activeElement?.matches("#runner h2, #runner h3")??false),true,"Runner focus should remain on its heading after saving.");
 };
 await saveAthletic("#actual-distance",2.35);
 await saveAthletic("#actual-time",49.2);
 await saveAthletic("#actual-duration",28.5);
 await page.locator("#actual-distance").waitFor({state:"visible"});
 await page.locator("#actual-time").waitFor({state:"visible"});
 await page.locator("#actual-distance").fill("30");
 await page.locator("#actual-time").fill("4.01");
 await page.locator("#runner button").filter({hasText:"Save result"}).click();
 await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("Set saved to this device"),{},{timeout:15000});
 const athleticReadback=await page.evaluate(async()=>{
  const runtime=await import("/bfit/app/runtime/common-transaction.fixture.mjs");
  const records=await import("/bfit/app/shared/workout-import/personal-records-candidate.mjs");
  const inspected=await runtime.inspectAuthority(indexedDB),rows=new Map(inspected.snapshot.rows);
  const programs=records.validatePersonalProgramsRow("bfit-personal-programs-v1",rows.get("bfit-personal-programs-v1"));
  const history=records.validatePersonalHistoryRow("bfit-personal-session-history-v1",rows.get("bfit-personal-session-history-v1"),programs);
  const program=programs.programs.find(item=>item.name==="Athletic Metrics Test Plan");
  const attempt=history.attempts.find(item=>item.programId===program?.id);
  return {revision:inspected.snapshot.revision,program,attempt};
 });
 assert.deepEqual(athleticReadback.program.sessions[0].movements.map(m=>m.executionMetric),["distance","elapsed-time","hold-duration","sprint-time"]);
 assert.equal(athleticReadback.attempt.entries.length,4);
 assert.equal(athleticReadback.attempt.entries[0].athleticResult.actual.distance.value,2.35);
 assert.equal(athleticReadback.attempt.entries[1].athleticResult.actual.time.value,49.2);
 assert.equal(athleticReadback.attempt.entries[2].athleticResult.actual.duration.value,28.5);
 assert.equal(athleticReadback.attempt.entries[3].athleticResult.actual.distance.value,30);
 assert.equal(athleticReadback.attempt.entries[3].athleticResult.actual.time.value,4.01);
 await page.reload();
 await page.locator("#library button").filter({hasText:"Resume session"}).last().click();
 await page.locator("#runner").getByText("Set 2 of 2").waitFor();
 await page.locator("#actual-distance").fill("30");
 await page.locator("#actual-time").fill("4.03");
 await page.locator("#runner button").filter({hasText:"Save result"}).click();
 await page.waitForFunction(()=>document.querySelector("#runner").textContent.includes("Session completed and saved."));
 const athleticCompleted=await page.evaluate(async()=>{
  const runtime=await import("/bfit/app/runtime/common-transaction.fixture.mjs");
  const records=await import("/bfit/app/shared/workout-import/personal-records-candidate.mjs");
  const inspected=await runtime.inspectAuthority(indexedDB),rows=new Map(inspected.snapshot.rows);
  const programs=records.validatePersonalProgramsRow("bfit-personal-programs-v1",rows.get("bfit-personal-programs-v1"));
  const history=records.validatePersonalHistoryRow("bfit-personal-session-history-v1",rows.get("bfit-personal-session-history-v1"),programs);
  const program=programs.programs.find(item=>item.name==="Athletic Metrics Test Plan");
  const attempt=history.attempts.find(item=>item.programId===program?.id);
  return {revision:inspected.snapshot.revision,attempt};
 });
 assert.equal(athleticCompleted.attempt.status,"completed");
 assert.equal(athleticCompleted.attempt.entries.length,5);
 assert.match(await page.locator("#history-content").textContent(),/Fly 30 \(Set 2\): 30 m in 4.03 s/);
 assert.deepEqual(athleticCompleted.attempt.entries.map(entry=>entry.athleticResult.actual.time?.value??null),[null,49.2,null,4.01,4.03]);
 await page.goto(origin+basePath+"app/import.html");
 stage("register offline worker");
 const registration=await page.evaluate(async()=>{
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
 });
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
 assert.equal(offlineReadback.revision,14);
 assert.ok(offlineReadback.keys.includes("bfit-personal-programs-v1"));
 assert.ok(offlineReadback.keys.includes("bfit-personal-session-history-v1"));
 const offlineProgramPage=await page.goto(origin+basePath+"app/programs.html",{waitUntil:"domcontentloaded"});
 assert.equal(offlineProgramPage?.status(),200);
 assert.match(await page.title(),/My imported workouts/);
 assert.match(await page.locator("#library").textContent(),/Athletic Metrics Test Plan/);
 assert.match(await page.locator("#history-content").textContent(),/Completed/);
 await context.setOffline(false);
 console.log("PASS sealed Personal candidate: strength and distance/time/hold/sprint import, approval, save/readback, runner execution, reload/resume and offline reopening");
}finally{
 await context.setOffline(false).catch(()=>{});
 await browser.close();
 server.closeAllConnections();
 await new Promise(resolveClose=>server.close(resolveClose));
}
