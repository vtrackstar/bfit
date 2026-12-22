// Qualify the Personal manual workout path through a real service-worker offline reload.
// Uses a localhost-only origin relaxation in the test server; never changes production code.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { readFileSync, statSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import { chromium, webkit } from "playwright";
const engine=process.env.BFIT_PROGRESS_BROWSER??"chromium";assert(["chromium","webkit"].includes(engine));

const root=resolve("artifacts/unified-progress/candidate");
const basePath="/bfit/app/";
const evidenceDir=resolve("artifacts/unified-progress/browser",engine);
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
const context=await browser.newContext({serviceWorkers:"allow",viewport:{width:390,height:844},timezoneId:"UTC"});
const pageErrors=[],offlineFailures=[];
try{
 const page=await context.newPage();
 page.setDefaultTimeout(20000);page.setDefaultNavigationTimeout(20000);
 page.on("pageerror",error=>pageErrors.push(error.stack??error.message));
 const origin="http://127.0.0.1:"+server.address().port;
 page.on("requestfailed",request=>{if(disconnected&&new URL(request.url()).origin===origin)offlineFailures.push({url:request.url(),error:request.failure()?.errorText??"unknown"});});
 const goto=path=>page.goto(origin+basePath+path,{waitUntil:"domcontentloaded"});
 await goto("app/index.html#progress");
 await page.locator('[data-progress-view="Basics"]').waitFor();
 assert.equal(await page.locator('[data-progress-view="Basics"]').getAttribute("aria-pressed"),"true");
 await page.getByText("No training records saved yet.",{exact:true}).waitFor();
 await page.locator('[data-progress-view="Nutrition"]').click();
 await page.getByText("No nutrition records saved yet.",{exact:true}).waitFor();
 console.log("PASS empty Progress without starting a writer");
 console.log("BFIT_PERSONAL_CORE_OFFLINE_STAGE manual guest workout");
 await goto("app/programs.html");
 const admission=await page.evaluate(async()=>{
  const runtime=await import("/bfit/app/runtime/guest-record-authority.mjs");
  return await runtime.admitFreshFixture(indexedDB);
 });
 assert.equal(admission.status,"fresh-guest-ready");
 await page.reload({waitUntil:"domcontentloaded"});
 await page.waitForFunction(()=>document.querySelector("#status")?.textContent.includes("0 saved workout(s) available on this device."));
 await page.locator("#manual-workout-name").fill("Core offline workout");
 const inputs=page.locator("#manual-movements .manual-movement input");
 await inputs.nth(0).fill("Goblet squat");
 await inputs.nth(1).fill("2");
 await inputs.nth(2).fill("5");
 await inputs.nth(4).fill("5");
 await page.locator("#save-manual-workout").click();
 await page.getByText("One workout saved to your Personal library on this device.").waitFor();
 await page.locator("#library").getByText("Core offline workout").waitFor();
 await page.locator("#library button").filter({hasText:"Start session"}).first().click();
 await page.locator("#runner #actual-reps").waitFor();
 assert.equal(await page.evaluate(()=>document.activeElement?.tagName==="H2"&&document.activeElement?.textContent==="Core offline workout"),true);
 await page.locator("#runner details.exercise-options summary").click();
 await page.locator("#runner button").filter({hasText:"Change exercise"}).click();
 await page.locator("#replacement-exercise-name").fill("Box squat");
 await page.locator("#replacement-exercise-reason").fill("No goblet available");
 await page.locator("#runner button").filter({hasText:"Save exercise change"}).click();
 await page.locator("#runner").getByText("Substituted from Goblet squat").waitFor();
 await page.locator("#actual-reps").fill("5");
 await page.locator("#runner button").filter({hasText:"Save set"}).click();
 await page.locator("#rest-countdown").waitFor();
 await page.locator("#skip-rest-timer").click();
 await page.locator("#actual-reps").fill("5");
 await page.locator("#runner button").filter({hasText:"Save set"}).click();
 await page.locator("#runner .session-review").getByText("Box squat · Set 1: 5 reps").waitFor();
 await page.locator("#runner .session-review").getByText("Box squat · Set 2: 5 reps").waitFor();
 await page.locator("#runner").getByText("Session completed and saved.",{exact:true}).last().waitFor();
 await page.locator("#runner button").filter({hasText:"Back to my programs"}).click();
 const onlineReadback=await page.evaluate(async()=>{
  const runtime=await import("/bfit/app/runtime/guest-record-authority.mjs");
  const records=await import("/bfit/app/shared/workout-import/personal-records-candidate.mjs");
  const inspected=await runtime.inspectAuthority(indexedDB),rows=new Map(inspected.snapshot.rows);
  const programs=records.validatePersonalProgramsRow("bfit-personal-programs-v1",rows.get("bfit-personal-programs-v1"));
  const history=records.validatePersonalHistoryRow("bfit-personal-session-history-v1",rows.get("bfit-personal-session-history-v1"),programs);
  const movement=programs.programs[0]?.sessions[0]?.movements[0];
  return {status:inspected.status,revision:inspected.snapshot.revision,programs:programs.programs,attempts:history.attempts,movement:movement?{name:movement.name,substitution:movement.substitution??movement.sourceDetails?.additionalFields?.bfitSubstitution??null}:null};
 });
 assert.equal(onlineReadback.status,"ready");
 assert.equal(onlineReadback.programs.length,1);
 assert.equal(onlineReadback.programs[0].name,"Core offline workout");
 assert.equal(onlineReadback.movement.name,"Box squat");
 assert.equal(onlineReadback.movement.substitution.originalExercise,"Goblet squat");
 assert.equal(onlineReadback.movement.substitution.reason,"No goblet available");
 assert.equal(onlineReadback.attempts.length,1);
 assert.equal(onlineReadback.attempts[0].status,"completed");
 assert.equal(onlineReadback.attempts[0].entries.length,2);
 console.log("BFIT_PERSONAL_CORE_OFFLINE_STAGE nutrition create and persist");
 await goto("nutrition/full-session-preview.html");
 await page.waitForFunction(()=>document.querySelector("#workspace")&&!document.querySelector("#workspace").hidden,null,{timeout:15000});
 const diary=page.frameLocator("#diary-frame");
 await diary.getByRole("heading",{name:"My food diary",exact:true}).waitFor();
 await diary.locator("#start-log").click();
 await diary.locator("#mode").selectOption("custom");
 await diary.locator("#custom-name").fill("Core offline food");
 await diary.locator("#basis").fill("1");
 await diary.locator("#basis-unit").selectOption("serving");
 await diary.locator("#kcal").fill("150");
 await diary.locator("#protein").fill("5");
 await diary.locator("#carbs").fill("25");
 await diary.locator("#fat").fill("3");
 await diary.locator("#custom-amount").fill("1");
 await diary.locator("#save-entry").click();
 await diary.getByText("Core offline food",{exact:false}).waitFor();
 await diary.locator("#show-numbers").check();
 await diary.locator("#daily-total").getByText("Calories: 150 kcal",{exact:true}).waitFor();
 const today=await diary.locator("#date").inputValue(),yesterday=new Date(Date.parse(today+"T00:00:00Z")-86400000).toISOString().slice(0,10);
 await diary.locator("#date").fill(yesterday);
 await diary.locator("#mode").selectOption("note");await diary.locator("#note-name").fill("Fictional unmeasured meal");await diary.locator("#save-entry").click();
 await diary.locator("#history").getByText("Fictional unmeasured meal",{exact:true}).waitFor();
 await diary.locator("#confirm-day").click();
 await diary.locator("#day-confirmation-state").getByText("Day marked done by you.",{exact:true}).waitFor();
 await diary.locator("#date").fill(today);
 await diary.locator("#confirm-day").click();
 await diary.locator("#day-confirmation-state").getByText("Day marked done by you.",{exact:true}).waitFor();
 await page.locator("#summary-tab").click();
 await page.getByText("Food entries today: 1").waitFor();
 await page.reload({waitUntil:"domcontentloaded"});
 await page.waitForFunction(()=>document.querySelector("#workspace")&&!document.querySelector("#workspace").hidden,null,{timeout:15000});
 await page.frameLocator("#diary-frame").getByText("Core offline food",{exact:false}).waitFor();
 console.log("BFIT_PERSONAL_CORE_OFFLINE_STAGE production training download manager");
 await goto("install/download.html");
 await page.waitForFunction(()=>{
  const button=document.querySelector("#download"),status=document.querySelector("#status");
  return button&&!button.disabled&&status?.textContent.includes("Training is not downloaded on this device.");
 },null,{timeout:15000});
 await page.locator("#download").click();
 await page.getByText("Saved download verified.",{exact:true}).waitFor({timeout:60000});
 await page.locator("#details").getByText("saved files").waitFor();
 assert.equal(await page.locator("#open").isVisible(),true,"Verified training download must expose the Open BFit training link.");
 await page.locator("#check").click();
 await page.getByText("Saved download verified.",{exact:true}).waitFor({timeout:30000});
 const registration=await page.evaluate(async()=>{
  const r=await navigator.serviceWorker.getRegistration("/bfit/app/");
  return {scope:r?.scope??null,active:r?.active?.state??null};
 });
 assert(registration.scope.endsWith("/bfit/app/"));
 assert.equal(registration.active,"activated");
 await page.reload({waitUntil:"domcontentloaded"});
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller,{timeout:15000});
 assert.equal(await page.evaluate(()=>navigator.serviceWorker.controller.scriptURL),origin+"/bfit/app/install-worker.js");
 console.log("BFIT_PERSONAL_CORE_OFFLINE_STAGE reading-copy qualification");
 await page.goto(origin+basePath+"app/index.html#learn",{waitUntil:"domcontentloaded"});
 await page.locator("#screen").getByText("Learn & resources",{exact:true}).waitFor();
 const readingLink=page.locator("#screen a").filter({hasText:"Open saved reading copy"}).first();
 assert.equal(await readingLink.getAttribute("href"),"../guides/mobility/example-week.html");
 await readingLink.click();
 await page.waitForURL(/guides\/mobility\/example-week\.html/);
 await page.getByRole("heading",{name:"Mobility",exact:true}).waitFor();
 await goto("nutrition/full-session-preview.html");
 await page.waitForFunction(()=>document.querySelector("#workspace")&&!document.querySelector("#workspace").hidden,null,{timeout:15000});
 await page.frameLocator("#diary-frame").getByText("Core offline food",{exact:false}).waitFor();
 // The hidden habit iframe independently loads its catalog. Finish its
 // initialization before changing connectivity or abandoning its document.
 await page.frameLocator("#habit-frame").locator("#catalog details").first().waitFor({state:"attached"});
 assert.ok(await page.frameLocator("#habit-frame").locator("#practice-guidance").textContent());
 console.log("BFIT_PERSONAL_CORE_OFFLINE_STAGE disconnected reading, nutrition and workout reload");
 disconnected=true;await context.setOffline(true);
 const offlineGuideResponse=await page.goto(origin+basePath+"guides/mobility/example-week.html",{waitUntil:"domcontentloaded"});
 assert.equal(offlineGuideResponse?.status(),200);
 await page.getByRole("heading",{name:"Mobility",exact:true}).waitFor();
 const offlineNutritionResponse=await page.goto(origin+basePath+"nutrition/full-session-preview.html",{waitUntil:"domcontentloaded"});
 assert.equal(offlineNutritionResponse?.status(),200);
 await page.locator("#workspace").waitFor({state:"visible"});
 await page.frameLocator("#diary-frame").getByText("Core offline food",{exact:false}).waitFor();
 await page.frameLocator("#habit-frame").locator("#catalog details").first().waitFor({state:"attached"});
 assert.ok(await page.frameLocator("#habit-frame").locator("#practice-guidance").textContent());
 const habitCatalogHash=await page.evaluate(async()=>{
  const r=await fetch("/bfit/app/nutrition/nutrition-habits.json");
  const bytes=await r.arrayBuffer();
  return {status:r.status,hash:Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("")};
 });
 assert.equal(habitCatalogHash.status,200);
 assert.equal(habitCatalogHash.hash,sha256(readFileSync(resolve(root,"nutrition/nutrition-habits.json"))),"Offline habit catalog exact readback");
 await page.locator("#summary-tab").click();
 await page.getByText("Food entries today: 1").waitFor();
 const offlineProgramsResponse=await page.goto(origin+basePath+"app/programs.html",{waitUntil:"domcontentloaded"});
 assert.equal(offlineProgramsResponse?.status(),200);
 assert.match(await page.title(),/My workouts/i);
 await page.locator("#library").getByText("Core offline workout").waitFor();
 await page.locator("#history-content .history-row").getByText("Completed",{exact:true}).waitFor();
 const offlineReadback=await page.evaluate(async()=>{
  const runtime=await import("/bfit/app/runtime/guest-record-authority.mjs");
  const records=await import("/bfit/app/shared/workout-import/personal-records-candidate.mjs");
  const inspected=await runtime.inspectAuthority(indexedDB),rows=new Map(inspected.snapshot.rows);
  const programs=records.validatePersonalProgramsRow("bfit-personal-programs-v1",rows.get("bfit-personal-programs-v1"));
  const history=records.validatePersonalHistoryRow("bfit-personal-session-history-v1",rows.get("bfit-personal-session-history-v1"),programs);
  const movement=programs.programs[0]?.sessions[0]?.movements[0];
  const moduleResponse=await fetch("/bfit/app/shared/workout-import/personal-records-candidate.mjs");
  const moduleBody=await moduleResponse.arrayBuffer();
  const moduleHash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",moduleBody)),x=>x.toString(16).padStart(2,"0")).join("");
  return {status:inspected.status,revision:inspected.snapshot.revision,programs:programs.programs,attempts:history.attempts,movement:movement?{name:movement.name,substitution:movement.substitution??movement.sourceDetails?.additionalFields?.bfitSubstitution??null}:null,moduleStatus:moduleResponse.status,moduleHash};
 });
 assert.equal(offlineReadback.status,"ready");
 assert.equal(offlineReadback.programs[0].name,"Core offline workout");
 assert.equal(offlineReadback.movement.name,"Box squat");
 assert.equal(offlineReadback.movement.substitution.originalExercise,"Goblet squat");
 assert.equal(offlineReadback.movement.substitution.reason,"No goblet available");
 assert.equal(offlineReadback.attempts[0].status,"completed");
 assert.equal(offlineReadback.attempts[0].entries.length,2);
 assert.equal(offlineReadback.moduleStatus,200);
 assert.equal(offlineReadback.moduleHash,sha256(readFileSync(resolve(root,"shared/workout-import/personal-records-candidate.mjs"))),"Offline cached module body must match the reviewed package");
 await goto("app/index.html");
 await page.locator("#screen h1").filter({hasText:"Today"}).waitFor();
 assert.equal(await page.locator("#screen").getByText("Your progress",{exact:true}).count(),0,"The full Progress view must remain separate from Today after an offline reload.");
 assert.equal((await page.locator("nav.navigation [aria-current='page']").innerText()).trim(),"Today","Today dashboard and navigation must work after an offline reload.");
 const snapshot=()=>page.evaluate(async()=>{const a=await import("/bfit/app/runtime/guest-record-authority.mjs"),r=await a.inspectAuthority(indexedDB);return JSON.stringify(r.snapshot);});
 const beforeProgress=await snapshot();
 await page.locator('nav.navigation button[data-tab="Progress"]').click();
 const panel=page.locator("#unified-progress-panel");
 await panel.getByText("1 completed workout",{exact:true}).waitFor();
 await panel.getByText("2 of 7 days with food entries",{exact:true}).waitFor();
 assert.equal(await page.locator('[data-progress-view="Basics"]').getAttribute("aria-pressed"),"true");
 await page.locator("#unified-progress-range").selectOption("30");
 await panel.getByText("2 of 30 days with food entries",{exact:true}).waitFor();
 await panel.getByText("2 of 2 logged days marked done",{exact:true}).waitFor();
 await page.screenshot({path:resolve(evidenceDir,"basics-390.png"),fullPage:true});
 await page.locator('[data-progress-view="Training"]').click();
 await panel.getByText("2 recorded repetition sets",{exact:true}).waitFor();
 await panel.getByText("No eligible primary-muscle references in this period.",{exact:true}).waitFor();
 await panel.getByText("0 of 2 repetition sets have a unique exact library-name or alias match. Unmatched, ambiguous and changed exercise identities are excluded from muscle counts.",{exact:true}).waitFor();
 await panel.getByText("Your saved training",{exact:true}).waitFor();await page.locator("#progress-date-filter").waitFor();
 await page.screenshot({path:resolve(evidenceDir,"training-390.png"),fullPage:true});
 await page.locator('[data-progress-view="Nutrition"]').click();
 await panel.getByText("Calories: 150 kcal (1 of 2 logged days with known values)",{exact:true}).waitFor();
 await panel.getByText("Averages for days marked done",{exact:true}).click();
 await panel.getByText("Calories: 150 kcal (1 of 2 days marked done with known values)",{exact:true}).waitFor();
 await panel.getByText("View daily nutrient amounts",{exact:true}).click();
 const chart=panel.locator("#progress-nutrient-bars");
 await chart.getByText(today+" (today) · marked done — 150 kcal",{exact:true}).waitFor();
 await chart.getByText(yesterday+" · marked done — Not available",{exact:true}).waitFor();
 assert.equal(await chart.locator("meter").count(),1,"No bar for unknown or unlogged values");
 await panel.locator("#progress-nutrient-choice").selectOption("protein_g");
 await chart.getByText(today+" (today) · marked done — 5 g",{exact:true}).waitFor();
 await panel.getByText("View daily food entries",{exact:true}).click();
 await panel.getByText("Calories not available",{exact:true}).waitFor();
 await page.screenshot({path:resolve(evidenceDir,"nutrition-390.png"),fullPage:true});
 for(const width of [320,390,768,1366]){await page.setViewportSize({width,height:844});for(const view of ["Basics","Training","Nutrition"]){await page.locator('[data-progress-view="'+view+'"]').focus();await page.keyboard.press("Enter");assert.equal(await page.locator('[data-progress-view="'+view+'"]').getAttribute("aria-pressed"),"true");assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth<=2),view+" overflow at "+width);}}
 await page.setViewportSize({width:390,height:844});
 assert.equal(await snapshot(),beforeProgress,"Progress navigation is read-only");
 console.log("PASS populated offline Basics, Training, Nutrition, actual coverage, substitution exclusion, keyboard, responsive and record preservation");
 await page.locator('nav.navigation button[data-tab="Today"]').click();
 await page.locator("#screen h1").filter({hasText:"Today"}).waitFor();
 assert.deepEqual(disconnectedServerRequests,[],"No offline requests may reach server");
 assert.equal(offlineFailures.length,0,"Offline Personal app must not need a network request for Today, saved workout or history paths: "+JSON.stringify(offlineFailures));
 assert.equal(pageErrors.length,0,"Personal app must not raise browser errors: "+JSON.stringify(pageErrors));
 disconnected=false;await context.setOffline(false);
 await goto("app/programs.html");
 await page.locator("#history-content .history-row").getByText("Completed",{exact:true}).waitFor();
 const report={engine,checks:["empty unified progress","populated Basics/Training/Nutrition","nutrient coverage","substitution exclusion","responsive keyboard and read-only progress","manual create and save","native runner completion","IndexedDB record readback","service worker activation","offline app reload","offline workout and history readback","offline Today dashboard","offline module load"],onlineRevision:onlineReadback.revision,offlineRevision:offlineReadback.revision,serviceWorker:registration,offlineFailures,pageErrors,servedFiles:served.length,releaseAdmission:false};
 writeFileSync(resolve(evidenceDir,"report.json"),JSON.stringify(report,null,2)+"\n");
 console.log("BFIT_PERSONAL_CORE_OFFLINE_PASS "+JSON.stringify({checks:report.checks.length,onlineRevision:report.onlineRevision,offlineRevision:report.offlineRevision,offlineFailures:0,pageErrors:0}));
}finally{
 disconnected=false;await context.setOffline(false).catch(()=>{});
 await browser.close();server.closeAllConnections();await new Promise(resolveClose=>server.close(resolveClose));
}
