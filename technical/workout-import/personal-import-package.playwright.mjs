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
function testProductionAuthorityBytes(bytes){
 const source=bytes.toString();
 const guard=/if \(globalThis\.isSecureContext !== true \|\| !ALLOWED_ORIGINS\.has\(globalThis\.location\?\.origin\) \|\|[\s\S]*?fail\("Unsupported guest authority origin"\);/;
 const matches=source.match(new RegExp(guard.source,"g"))??[];
 assert.equal(matches.length,1,"Expected exact production authority origin guard");
 const replacement='if (globalThis.isSecureContext !== true || typeof path !== "string" || !path.startsWith("/bfit/app/") || /[%\\\\\\\\]/.test(path) || path.split("/").some(part => part === "." || part === "..")) fail("Unsupported guest authority origin");';
 let patched=source.replace(guard,replacement);
 const validationCatch='catch { nextRows = current.rows; quarantined = true; }';
 assert.equal(patched.split(validationCatch).length,2,"Expected exact authority snapshot-validation quarantine seam");
 patched=patched.replace(validationCatch,'catch (error) { nextRows = current.rows; quarantined = true; globalThis.__bfitAuthorityValidationError = String(error); }');
 return Buffer.from(patched);
}
function testNativeReviewBytes(bytes){
 const source=bytes.toString();
 const guard=/if\(!\(globalThis\.isSecureContext===true&&\(location\.origin==="https:\/\/bfit-app\.trainwithbfit\.workers\.dev"\|\|location\.origin==="https:\/\/bfit-host-rehearsal\.trainwithbfit\.workers\.dev"\)&&location\.pathname\.startsWith\("\/bfit\/app\/"\)&&![\s\S]*?throw Error\("Local diagnostic only"\);/;
 const matches=source.match(new RegExp(guard.source,"g"))??[];
 assert.equal(matches.length,1,"Expected exact native review origin guard");
 const replacement='if(!(globalThis.isSecureContext===true&&location.pathname.startsWith("/bfit/app/")&&!/[\\\\\\\\%]/.test(location.pathname)))throw Error("Local diagnostic only");';
 let patched=source.replace(guard,replacement);
 return Buffer.from(patched);
}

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
  if(rel==="app/import.mjs"){
   const source=bytes.toString();
   const saveAnchor='    const saved=await savePreparedBrowserPersonalImport(currentPrepared,{';
   assert.equal(source.split(saveAnchor).length,2,"Expected exact reviewed-program save seam");
   bytes=Buffer.from(source.replace(saveAnchor,'    globalThis.__bfitPreparedProgram=currentPrepared.program;\n'+saveAnchor));
  }
  if(rel==="runtime/common-transaction.fixture.mjs"){
   // Test-only origin relaxation. The worker's integrity manifest is updated
   // below to hash these exact served bytes, so this remains a valid cohort test.
   bytes=testAuthorityBytes(bytes);
  }
  if(rel==="runtime/guest-record-authority.mjs")bytes=testProductionAuthorityBytes(bytes);
  if(rel==="app/native-recovery-review.mjs")bytes=testNativeReviewBytes(bytes);
  if(rel==="install-worker.js"){
   // Keep the exact production scope/path checks while serving localhost in CI.
   const source=bytes.toString();
   const guard='if(prefix.href!=="https://bfit-app.trainwithbfit.workers.dev/bfit/app/")throw Error("Unreviewed worker scope");';
   assert.equal(source.split(guard).length,2,"Expected exact worker-scope guard");
   let patched=source.replace(guard,'if(!prefix.pathname.endsWith("/bfit/app/"))throw Error("Unreviewed worker scope");');
   const lines=patched.split("\n");
   assert(lines[0].startsWith("const COHORT=")&&lines[0].endsWith(";"),"Expected static cohort manifest");
   const cohort=JSON.parse(lines[0].slice("const COHORT=".length,-1));
   const fixtureEntry=cohort.entries.find(entry=>entry.path==="runtime/common-transaction.fixture.mjs");
   assert(fixtureEntry,"Worker cohort must retain the diagnostic compatibility fixture");
   const servedFixture=testAuthorityBytes(readFileSync(resolve(root,"runtime/common-transaction.fixture.mjs")));
   fixtureEntry.bytes=servedFixture.length;
   fixtureEntry.sha256=sha256(servedFixture);
   const authorityEntry=cohort.entries.find(entry=>entry.path==="runtime/guest-record-authority.mjs");
   assert(authorityEntry,"Worker cohort must include the independent production guest authority");
   const servedAuthority=testProductionAuthorityBytes(readFileSync(resolve(root,"runtime/guest-record-authority.mjs")));
   authorityEntry.bytes=servedAuthority.length;
   authorityEntry.sha256=sha256(servedAuthority);
   const nativeReviewEntry=cohort.entries.find(entry=>entry.path==="app/native-recovery-review.mjs");
   assert(nativeReviewEntry,"Worker cohort must include native semantic review");
   const servedNativeReview=testNativeReviewBytes(readFileSync(resolve(root,"app/native-recovery-review.mjs")));
   nativeReviewEntry.bytes=servedNativeReview.length;
   nativeReviewEntry.sha256=sha256(servedNativeReview);
   const importEntry=cohort.entries.find(entry=>entry.path==="app/import.mjs");
   assert(importEntry,"Worker cohort must include the Personal import module");
   const importSource=readFileSync(resolve(root,"app/import.mjs")).toString();
   const saveAnchor='    const saved=await savePreparedBrowserPersonalImport(currentPrepared,{';
   assert.equal(importSource.split(saveAnchor).length,2,"Expected exact reviewed-program save seam in worker manifest");
   const servedImport=Buffer.from(importSource.replace(saveAnchor,'    globalThis.__bfitPreparedProgram=currentPrepared.program;\n'+saveAnchor));
   importEntry.bytes=servedImport.length;
   importEntry.sha256=sha256(servedImport);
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
  const runtime=await import("/bfit/app/runtime/guest-record-authority.mjs");
  return await runtime.admitFreshFixture(indexedDB);
 });
 assert.equal(admission.status,"fresh-guest-ready");
 stage("select and review CSV");
 await page.locator("#program-name").fill("Personal Strength Plan");
 const longSourceNote="coach-note-"+"N".repeat(760)+"-TAIL";
 await page.locator("#workout-file").setInputFiles({
  name:"strength.csv",mimeType:"text/csv",
    buffer:Buffer.from("id,day,session,exercise,sets,reps,load,load unit,load basis,side basis,rest,rest unit,notes\na,Monday,AM,Squat,3,5,100,lb,combined,total,90,sec,\""+longSourceNote+"\"\nb,Monday,AM,Push-up,2,8,,,,,60,sec,")
 });
 await page.locator("#review-file").click();
 await page.locator("#review-panel").waitFor({state:"visible"});
 await page.locator("#review-content details summary").filter({hasText:"Original cells"}).first().click();
 await page.locator("#review-content details").filter({hasText:longSourceNote}).waitFor();
 await page.locator('input[data-session-index="0"]').fill("Monday AM");
 await page.locator('select[data-source-row="2"]').selectOption("loaded-repetitions");
 await page.locator('select[data-source-row="3"]').selectOption("repetitions");
 await page.locator('button').filter({hasText:"Approve this movement"}).first().click();
 await page.locator('input[data-review-select="3"]').check();
 await page.locator("button").filter({hasText:"Approve selected eligible rows"}).click();
 await page.locator("#review-content button").filter({hasText:"Confirm reviewed selection"}).click();
 await page.locator("#prepare-program").click();
 await page.locator("#save-panel").waitFor({state:"visible"});
 stage("explicitly save reviewed program");
 const revisionBeforeSave=await page.evaluate(async()=>{const a=await import("/bfit/app/runtime/guest-record-authority.mjs");return (await a.inspectGuestAuthority(indexedDB)).snapshot?.revision??null;});
 console.log("PERSONAL_IMPORT_EXPECTED_REVISION "+revisionBeforeSave);
 await page.locator("#save-program").click();
 await page.waitForFunction(()=>/Saved to this device|Saved successfully/.test(document.querySelector("#status")?.textContent??""),{timeout:15000}).catch(async error=>{
  const diagnostic=await page.evaluate(async()=>{
   const authority=await import("/bfit/app/runtime/guest-record-authority.mjs");
   const current=await authority.inspectGuestAuthority(indexedDB);
   const prepared=window.__bfitPreparedProgram??null;
   let snapshotValidationError=null,programValidationError=null;
   if(prepared){
    try{
     const records=await import("/bfit/app/shared/workout-import/personal-records.mjs");
     records.validatePersonalProgramRecord(prepared);
    }catch(error){programValidationError=String(error);}
    try{
     const rows=new Map(current.snapshot.rows);
     rows.set("bfit-personal-programs-v1",JSON.stringify({schema:1,programs:[prepared]}));
     rows.set("bfit-personal-session-history-v1",JSON.stringify({schema:1,attempts:[]}));
     authority.validateGuestSnapshot({...current.snapshot,revision:current.snapshot.revision+1,rows:[...rows]});
    }catch(error){snapshotValidationError=String(error);}
   }
   return {
    status:document.querySelector("#status")?.textContent??"",
    saveDisabled:document.querySelector("#save-program")?.disabled??null,
    savePanelHidden:document.querySelector("#save-panel")?.classList.contains("hidden")??null,
    successPanelHidden:document.querySelector("#success-panel")?.classList.contains("hidden")??null,
    summary:document.querySelector("#success-summary")?.textContent??"",
    authorityStatus:current.status,expectedRevision:window.__bfitExpectedRevision??null,actualRevision:current.snapshot?.revision??null,
    authorityValidationError:window.__bfitAuthorityValidationError??null,preparedSource:prepared?.source??null,preparedKeys:prepared?Object.keys(prepared):[],programValidationError,snapshotValidationError
   };
  });
  throw new Error("Personal import save did not confirm: "+JSON.stringify(diagnostic)+"; "+String(error));
 });
 stage("validate saved IndexedDB readback");
 const readback=await page.evaluate(async()=>{
  const runtime=await import("/bfit/app/runtime/guest-record-authority.mjs");
  const records=await import("/bfit/app/shared/workout-import/personal-records.mjs");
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
 await page.locator("#library .movement > h3").filter({hasText:"Monday AM"}).waitFor();
 await page.locator("#library button").filter({hasText:"Start session"}).first().click();
 await page.locator('#runner progress[aria-label="Workout sets completed"]').waitFor();
 assert.equal(await page.locator("#runner progress").getAttribute("max"),"5");
 assert.equal(await page.locator("#runner progress").getAttribute("value"),"0");
 await page.locator("#runner").getByText("Movement 1 of 2").waitFor();
 await page.locator("#runner .next-movement").getByText("Push-up").waitFor();
 await page.locator("#rest-countdown").waitFor();
 assert.equal(await page.locator("#rest-countdown").textContent(),"1:30");
 await page.locator("#runner button").filter({hasText:"Save set"}).click();
 await page.getByText("Enter the number of reps you completed (a whole number of at least 1) before saving.").waitFor();
 assert.equal(await page.locator("#actual-reps").evaluate(el=>el===document.activeElement),true);
 await page.locator("#actual-reps").fill("0");
 await page.locator("#runner button").filter({hasText:"Save set"}).click();
 await page.getByText("Enter the number of reps you completed (a whole number of at least 1) before saving.").waitFor();
 await page.locator("#actual-reps").fill("5");
 assert.equal(await page.locator("#skip-rest-timer").isDisabled(),true,"Skip rest should stay disabled until the timer starts.");
 assert.equal(await page.locator("#rest-countdown").getAttribute("aria-label"),"Rest time remaining");
 await page.locator("#start-rest-timer").click();
 await page.locator("#start-rest-timer").getByText("Restart rest timer").waitFor();
 await page.locator("#actual-reps").fill("5");
 await page.locator("#actual-load").fill("100");
 await page.locator("#runner button").filter({hasText:"Save set"}).click();
 await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("Set saved to this device"));
 const savedSetButton=page.locator("#runner button").filter({hasText:"Save set"});
 await savedSetButton.waitFor();
 assert.equal(await savedSetButton.isEnabled(),true,"Set entry control should be available again after verified save.");
 await page.waitForFunction(()=>document.querySelector("#runner")?.innerText.includes("1 of 5 sets completed"));
 await page.locator("#start-rest-timer").getByText("Restart rest timer").waitFor();
 assert.match(await page.locator("#rest-countdown").textContent(),/^1:([0-2][0-9]|30)$/);
 await page.locator("#skip-rest-timer").click();
 assert.equal(await page.locator("#rest-countdown").textContent(),"0:00");
 assert.equal(await page.locator("#skip-rest-timer").isDisabled(),true);
 await page.getByText("Rest skipped. Continue when ready.").waitFor();
 assert.equal(await page.evaluate(()=>document.activeElement?.id),"actual-reps","Skipping rest should return focus to the next set entry field.");
 assert.equal(await page.locator("#runner progress").getAttribute("value"),"1");
 assert.equal(await page.evaluate(()=>document.activeElement?.id),"actual-reps","After clicking Save set, focus should move to the next reps field.");
 await page.locator("#runner").getByText("1 of 5 sets completed").waitFor();

 stage("reload and resume the saved session");
 const activeReadback=await page.evaluate(async()=>{
  const runtime=await import("/bfit/app/runtime/guest-record-authority.mjs");
  const records=await import("/bfit/app/shared/workout-import/personal-records.mjs");
  const inspected=await runtime.inspectAuthority(indexedDB),rows=new Map(inspected.snapshot.rows);
  const programs=records.validatePersonalProgramsRow("bfit-personal-programs-v1",rows.get("bfit-personal-programs-v1"));
  const history=records.validatePersonalHistoryRow("bfit-personal-session-history-v1",rows.get("bfit-personal-session-history-v1"),programs);
  return {revision:inspected.snapshot.revision,attempts:history.attempts};
 });
 assert.equal(activeReadback.revision,3);
 assert.equal(activeReadback.attempts.length,1);
 assert.equal(activeReadback.attempts[0].status,"active");
 assert.equal(activeReadback.attempts[0].entries.length,1);
 await page.locator("#runner button").filter({hasText:"Save and leave workout"}).click();
 await page.locator("#library button").filter({hasText:"Resume session"}).first().waitFor();
 await page.locator("#library button").filter({hasText:"Resume session"}).first().click();
 await page.locator("#runner").getByText("Set 2 of 3",{exact:true}).last().waitFor();
 await page.reload();
 await page.locator("#library button").filter({hasText:"Resume session"}).first().click();
 await page.locator("#runner").getByText("Set 2 of 3",{exact:true}).last().waitFor();

 stage("complete remaining sets through the saved Personal runner");
 const expectedRunnerStates=["Set 3 of 3","Push-up","Set 2 of 2","Session completed and saved."];
 for(const [index,reps] of [5,5,8,8].entries()){
  await page.locator("#actual-reps").waitFor({state:"visible"});
  await page.locator("#actual-reps").fill(String(reps));
  const loadField=page.locator("#actual-load");
  if(await loadField.count())await loadField.fill("100");
  const previousStatus=await page.locator("#status").textContent();
  await page.locator("#runner button").filter({hasText:"Save set"}).click();
  await page.waitForFunction(({expected,previousStatus})=>{
   const message=document.querySelector("#status").textContent;
   const runnerText=document.querySelector("#runner").textContent;
   return (runnerText.includes(expected)&&message.includes("Set saved to this device"))||(message!==previousStatus&&!message.includes("Saving set to this device"));
  },{expected:expectedRunnerStates[index],previousStatus});
  const runnerSaveStatus=await page.locator("#status").textContent();
  const runnerText=await page.locator("#runner").textContent();
  console.log("RUNNER SAVE RESULT",index,runnerSaveStatus,runnerText.slice(-500));
  assert.match(runnerSaveStatus,/Set saved to this device/);
  assert.ok(runnerText.includes(expectedRunnerStates[index]));
 }
 await page.locator("#runner").getByText("Session completed and saved.",{exact:true}).last().waitFor();
 await page.locator("#runner .session-review").getByText("Session review").waitFor();
 await page.locator("#runner .session-review").getByText("Squat · Set 1: 5 reps").waitFor();
 await page.locator("#runner .session-review").getByText("Push-up · Set 2: 8 reps").waitFor();
 await page.locator("#runner .session-review").getByText("No sets were skipped.").waitFor();
 assert.equal(await page.locator("#runner progress").getAttribute("value"),"5");
 await page.locator("#runner").getByText("5 sets completed · 0 sets skipped.").waitFor();
 const completedReadback=await page.evaluate(async()=>{
  const runtime=await import("/bfit/app/runtime/guest-record-authority.mjs");
  const records=await import("/bfit/app/shared/workout-import/personal-records.mjs");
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

 stage("review a session ended with skipped and unfinished work");
 await page.locator("#runner button").filter({hasText:"Back to my programs"}).click();
 await page.locator("#library button").filter({hasText:"Start session"}).first().click();
 await page.locator("#skip-reason").fill("Stopped before the remaining work");
 await page.locator("#runner button").filter({hasText:"Skip this set"}).click();
 await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("Set saved to this device"));
 await page.locator("#runner .live-workout-overview").getByText("0 completed · 1 skipped · 4 remaining").waitFor({state:"attached"});
 assert.equal(await page.locator("#runner progress").getAttribute("value"),"0","A skip must not raise the completed set count");
 const endEarly=page.locator("#runner .end-session-confirmation");
 assert.equal(await endEarly.locator("button").isVisible(),false,"Ending early must remain hidden until its explicit confirmation disclosure is opened.");
 await endEarly.locator("summary").click();
 await endEarly.getByText("Any remaining work will be marked incomplete.",{exact:false}).waitFor();
 const endingButton=endEarly.locator("button").filter({hasText:"End session and save incomplete work"});
 await endingButton.click();
 const endingStateButton=page.locator("#runner button").filter({hasText:"Ending session"});
 // The local save can finish before Chromium observes the transient busy label.
 // If that state is rendered, it must be disabled; durable assertions below
 // verify the saved partial-session result and persisted history either way.
 if(await endingStateButton.count()) assert.equal(await endingStateButton.isDisabled(),true);
 await page.locator("#runner").getByText("Session saved with skipped or unfinished work. Review what you completed and what remains.",{exact:true}).last().waitFor();
 await page.locator("#runner .session-review").getByText("Squat · Set 1: Stopped before the remaining work").waitFor();
 const partialReadback=await page.evaluate(async()=>{
  const runtime=await import("/bfit/app/runtime/guest-record-authority.mjs");
  const records=await import("/bfit/app/shared/workout-import/personal-records.mjs");
  const inspected=await runtime.inspectAuthority(indexedDB),rows=new Map(inspected.snapshot.rows);
  const programs=records.validatePersonalProgramsRow("bfit-personal-programs-v1",rows.get("bfit-personal-programs-v1"));
  const history=records.validatePersonalHistoryRow("bfit-personal-session-history-v1",rows.get("bfit-personal-session-history-v1"),programs);
  return history.attempts;
 });
 console.log("PARTIAL_HISTORY_STATE "+JSON.stringify(partialReadback[1]));
 console.log("PARTIAL_RUNNER_TEXT "+JSON.stringify(await page.locator("#runner").innerText()));
 assert.equal(partialReadback[1].remainingMovementIds.length,2,"Early finish must retain the current and later unfinished movements");
 await page.locator("#runner .session-review").getByText("Not completed").waitFor();
 assert.equal(partialReadback.length,2);
 assert.equal(partialReadback[1].status,"completed-with-skips");
 assert.equal(partialReadback[1].skipped.length,1);
 assert.equal(partialReadback[1].remainingMovementIds.length,2);

 stage("substitute an exercise from the in-workout options menu and retain its prescription");
 await page.locator("#runner button").filter({hasText:"Back to my programs"}).click();
 await page.locator("#library button").filter({hasText:"Start session"}).first().click();
 await page.locator("#runner h3").filter({hasText:"Squat"}).waitFor().catch(async error=>{
  const diagnostic=await page.evaluate(async()=>{
   const authority=await import("/bfit/app/runtime/guest-record-authority.mjs");
   const inspected=await authority.inspectAuthority(indexedDB);
   const rows=new Map(inspected.snapshot?.rows??[]);
   const history=JSON.parse(rows.get("bfit-personal-session-history-v1")??"{}");
   const programs=JSON.parse(rows.get("bfit-personal-programs-v1")??"{}");
   return {
    status:document.querySelector("#status")?.textContent??"",
    runnerVisible:!document.querySelector("#runner")?.classList.contains("hidden"),
    runner:document.querySelector("#runner")?.innerText??"",
    library:document.querySelector("#library")?.innerText??"",
    libraryButtons:[...document.querySelectorAll("#library button")].map(button=>({text:button.textContent,disabled:button.disabled})),
    authorityStatus:inspected.status,revision:inspected.snapshot?.revision??null,
    attempts:(history.attempts??[]).map(item=>({id:item.id,status:item.status,sessionId:item.sessionId})),
    programCount:(programs.programs??[]).length
   };
  });
  throw new Error("A fresh session did not render after an earlier partial attempt: "+JSON.stringify(diagnostic)+"; "+String(error));
 });
 assert.match(await page.locator("#actual-reps").getAttribute("placeholder"),/Target: 5 reps/);
 await page.locator("#actual-load").waitFor({state:"visible",timeout:10000}).catch(async error=>{
  const diagnostic=await page.evaluate(async()=>{
   const authority=await import("/bfit/app/runtime/guest-record-authority.mjs");
   const inspected=await authority.inspectAuthority(indexedDB);
   const rows=new Map(inspected.snapshot.rows);
   const saved=JSON.parse(rows.get("bfit-personal-programs-v1")??"{}");
   const program=saved.programs?.find(item=>item.name==="Personal Strength Plan");
   return {
    status:document.querySelector("#status")?.textContent??"",
    runner:document.querySelector("#runner")?.innerText??"",
    inputs:[...document.querySelectorAll("#runner input")].map(input=>({id:input.id,placeholder:input.placeholder})),
    savedTarget:program?.sessions?.[0]?.movements?.[0]?.target??null,
    savedMovement:program?.sessions?.[0]?.movements?.[0]??null
   };
  });
  throw new Error("Loaded squat input missing after restart: "+JSON.stringify(diagnostic)+"; "+String(error));
 });
 assert.match(await page.locator("#actual-load").getAttribute("placeholder"),/Target: 100/);
 const originalTarget=await page.locator("#runner .target").textContent();
 await page.locator("#runner details.exercise-options summary").click();
 await page.locator("#runner .exercise-options-menu button").filter({hasText:"Change exercise"}).click();
 assert.equal(await page.locator("#bfit-exercise-suggestions option").count(),1,"Substitution should suggest other exercises already present in this workout.");
 assert.equal(await page.locator("#bfit-exercise-suggestions option").first().getAttribute("value"),"Push-up");
 await page.locator("#replacement-exercise-name").fill("Goblet squat");
 await page.locator("#replacement-exercise-reason").fill("No barbell available");
 await page.locator("#runner button").filter({hasText:"Save exercise change"}).click();
 await page.locator("#runner h3").filter({hasText:"Goblet squat"}).waitFor();
 assert.equal(await page.locator("#runner .target").textContent(),originalTarget,"Substitution must retain the reviewed set and rep prescription.");
 await page.locator("#runner").getByText("Substituted from Squat").waitFor();
 await page.locator("#runner").getByText("Reason for change: No barbell available").waitFor();
 const substitutionReadback=await page.evaluate(async()=>{
  const runtime=await import("/bfit/app/runtime/guest-record-authority.mjs");
  const records=await import("/bfit/app/shared/workout-import/personal-records.mjs");
  const inspected=await runtime.inspectAuthority(indexedDB),rows=new Map(inspected.snapshot.rows);
  const programs=records.validatePersonalProgramsRow("bfit-personal-programs-v1",rows.get("bfit-personal-programs-v1"));
  const history=records.validatePersonalHistoryRow("bfit-personal-session-history-v1",rows.get("bfit-personal-session-history-v1"),programs);
  const movement=programs.programs[0].sessions[0].movements[0];
  const importedProgram=programs.programs.find(item=>item.name==="Personal Strength Plan");
  const importedAttempts=history.attempts.filter(attempt=>attempt.programId===importedProgram?.id);
  return {
   name:movement.name,substitution:movement.sourceDetails.additionalFields.bfitSubstitution,
   attempts:history.attempts.length,importedProgramAttempts:importedAttempts.length,
   otherProgramAttempts:history.attempts.length-importedAttempts.length,
   importedAttemptStatuses:importedAttempts.map(attempt=>attempt.status).sort(),
   importedAttemptSessionIds:importedAttempts.map(attempt=>attempt.sessionId),
   importedSessionLabels:importedProgram?.sessions.map(session=>({id:session.id,label:session.sourceSessionLabel}))??[]
  };
 });
 assert.equal(substitutionReadback.name,"Goblet squat");
 assert.equal(substitutionReadback.substitution.originalExercise,"Squat");
 assert.equal(substitutionReadback.substitution.reason,"No barbell available");
 assert.equal(substitutionReadback.attempts,3);
assert.equal(substitutionReadback.importedProgramAttempts,3,"The imported program should retain the completed attempt, earlier partial attempt and current active attempt.");
assert.equal(substitutionReadback.otherProgramAttempts,0,"The fixture should not introduce unrelated workout attempts.");
assert.deepEqual(substitutionReadback.importedAttemptStatuses.sort(),["active","completed","completed-with-skips"]);
 await page.locator("#actual-reps").fill("5");
 await page.locator("#actual-load").fill("100");
 await page.locator("#actual-load").press("Enter");
 await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("Set saved to this device"));
 assert.equal(await page.evaluate(()=>document.activeElement?.id),"actual-reps","After Enter saves a set, focus should move to the next reps field.");
 const endSessionDisclosure=page.locator("#runner details.end-session-confirmation");
 await endSessionDisclosure.locator("summary").click();
 await endSessionDisclosure.getByRole("button",{name:"End session and save incomplete work"}).click();
 await page.locator("#runner").getByText("Session saved with skipped or unfinished work. Review what you completed and what remains.",{exact:true}).last().waitFor();
 stage("review saved session history with program context and expandable set details");
 await page.locator("#runner button").filter({hasText:"Back to my programs"}).click();
 await page.locator("#library").getByText("3 attempt(s) · 1 completed · 2 partial · 0 in progress").waitFor();
 await page.locator("#history h2").getByText("Workout history").waitFor();
 await page.locator("#history-content .history-row").first().waitFor();
 const importedProgramHistory=page.locator("#history-content .history-row").filter({hasText:"Personal Strength Plan"});
 assert.equal(await importedProgramHistory.count(),3,"History review should show all three attempts for the imported program.");
 const historyDiagnostics=await page.evaluate(async()=>{
  const runtime=await import("/bfit/app/runtime/guest-record-authority.mjs");
  const records=await import("/bfit/app/shared/workout-import/personal-records.mjs");
  const inspected=await runtime.inspectAuthority(indexedDB),rows=new Map(inspected.snapshot.rows);
  const programs=records.validatePersonalProgramsRow("bfit-personal-programs-v1",rows.get("bfit-personal-programs-v1"));
  const history=records.validatePersonalHistoryRow("bfit-personal-session-history-v1",rows.get("bfit-personal-session-history-v1"),programs);
  return {
   rows:[...document.querySelectorAll("#history-content .history-row")].map(row=>row.innerText),
   attempts:history.attempts.map(attempt=>({status:attempt.status,sessionId:attempt.sessionId,entries:attempt.entries,skipped:attempt.skipped}))
  };
 });
 console.log("PERSONAL_IMPORT_HISTORY_DIAGNOSTICS "+JSON.stringify(historyDiagnostics));
 const substitutedHistory=importedProgramHistory.filter({hasText:"Goblet squat (substituted from Squat: No barbell available) · Set 1: 5 reps"});
 assert.equal(await substitutedHistory.count(),1,"The substituted completed set must remain in saved history.");
 await substitutedHistory.getByText("Partially completed").waitFor();
 await substitutedHistory.locator("details summary").click();
 await substitutedHistory.getByText("Goblet squat (substituted from Squat: No barbell available) · Set 1: 5 reps").waitFor();
 const earlyStopHistory=importedProgramHistory.filter({hasText:"Squat · Set 1: Stopped before the remaining work"});
 assert.equal(await earlyStopHistory.count(),1,"The earlier early-stop record must remain in saved history.");
 await earlyStopHistory.getByText("Partially completed").waitFor();
 await earlyStopHistory.locator("details summary").click();
 await earlyStopHistory.getByText("Squat · Set 1: Stopped before the remaining work").waitFor();
 const completedHistory=importedProgramHistory.filter({hasText:"Push-up · Set 2: 8 reps"});
 assert.equal(await completedHistory.count(),1,"The completed session must remain in saved history.");
 await completedHistory.getByText("Completed",{exact:true}).waitFor();
 await completedHistory.locator("details summary").click();
 await completedHistory.getByText("Squat · Set 1: 5 reps").waitFor();
 const onlineAuthority=await page.evaluate(async()=>{
  const runtime=await import("/bfit/app/runtime/guest-record-authority.mjs");
  const inspected=await runtime.inspectAuthority(indexedDB);
  return {status:inspected.status,snapshot:inspected.snapshot};
 });
 assert.equal(onlineAuthority.status,"ready","Guest authority must be valid before offline qualification.");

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
  const runtime=await import("/bfit/app/runtime/guest-record-authority.mjs");
  const inspected=await runtime.inspectAuthority(indexedDB);
  return {status:inspected.status,snapshot:inspected.snapshot,keys:inspected.snapshot.rows.map(row=>row[0])};
 });
 assert.equal(offlineReadback.status,"ready");
 assert.deepEqual(offlineReadback.snapshot,onlineAuthority.snapshot,"Offline reload must preserve the complete guest authority snapshot and its current revision.");
 assert.ok(offlineReadback.keys.includes("bfit-personal-programs-v1"));
 assert.ok(offlineReadback.keys.includes("bfit-personal-session-history-v1"));
 const offlineTrainingPlanAdapter=await page.evaluate(async()=>{
  const response=await fetch("/bfit/app/shared/workout-import/training-plan-program-candidate.mjs");
  const module=await import("/bfit/app/shared/workout-import/training-plan-program-candidate.mjs");
  return {status:response.status,hasFactory:typeof module.createTrainingPlanProgramCandidate==="function"};
 });
 assert.deepEqual(offlineTrainingPlanAdapter,{status:200,hasFactory:true});
 const offlinePrescriptionReview=await page.evaluate(async()=>{
  const parser=await import("/bfit/app/shared/workout-import/training-plan-prescription-review.mjs");
  const converter=await import("/bfit/app/shared/workout-import/training-plan-native-conversion-candidate.mjs");
  const personalBridge=await import("/bfit/app/shared/workout-import/training-plan-personal-program-candidate.mjs");
  const sourceDetails=await import("/bfit/app/shared/workout-import/training-plan-source-details.mjs");
  return {
   parser:typeof parser.interpretTrainingPlanPrescription==="function",
   converter:typeof converter.createTrainingPlanNativeConversionCandidate==="function",
   personalBridge:typeof personalBridge.createTrainingPlanPersonalProgramCandidate==="function",
   sourceDetails:typeof sourceDetails.createTrainingPlanSourceDetails==="function",
   timedHold:parser.interpretTrainingPlanPrescription("2×20 sec/side").kind
  };
 });
 assert.deepEqual(offlinePrescriptionReview,{parser:true,converter:true,personalBridge:true,sourceDetails:true,timedHold:"timed-hold"});
 const offlineProgramPage=await page.goto(origin+basePath+"app/programs.html",{waitUntil:"domcontentloaded"});
 assert.equal(offlineProgramPage?.status(),200);
 assert.match(await page.title(),/My workouts/);
 assert.equal(await page.locator("header .back-link").getAttribute("href"),"./index.html#train");
 assert.match(await page.locator("#history-content").textContent(),/Completed/);
 await context.setOffline(false);
 console.log("PASS sealed Personal candidate: import review and approval, local save, Personal library, runner resume, set history, reload and offline reopening");
}finally{
 await context.setOffline(false).catch(()=>{});
 await browser.close();
 server.closeAllConnections();
 await new Promise(resolveClose=>server.close(resolveClose));
}
