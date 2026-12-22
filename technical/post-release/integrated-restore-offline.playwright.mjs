// Qualify the Personal manual workout path through a real service-worker offline reload.
// Uses a localhost-only origin relaxation in the test server; never changes production code.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { readFileSync, statSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import { chromium, webkit } from "playwright";
import { decryptPortableMigrationBundle } from "../personal-migration/encrypted-portable-migration.mjs";
import { inspectPortableMigrationBundle } from "../personal-migration/portable-migration.mjs";
const backupReview=true;
const engine=process.env.BFIT_PROGRESS_BROWSER??"chromium";assert(["chromium","webkit"].includes(engine));

const nextRoot=resolve("integrated-normal"),oldRoot=resolve("qualified-backup/review-candidate"),recoveryRoot=resolve("integrated-recovery");
let root=oldRoot,interrupt=false,interruptedRequests=0;
const basePath="/bfit/app/";
const evidenceDir=resolve("artifacts/integrated-restore-offline",engine);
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

let disconnected=false, recoveryEnvelope=null, recoverySnapshot=null;
const recoveryPhrase="BFit synthetic compatible recovery backup phrase";
const disconnectedServerRequests=[],blockedWorkerChecks=[];
const served=[];
const server=createServer((req,res)=>{
 if(disconnected){if(req.url===basePath+'install-worker.js'&&(req.headers['service-worker']==='script'||req.headers['sec-fetch-dest']==='serviceworker'))blockedWorkerChecks.push(req.url);else disconnectedServerRequests.push(req.url);req.socket.destroy();return;}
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
try{
 const page=await open("app/programs.html");
 const admitted=await page.evaluate(async()=>{const a=await import("/bfit/app/runtime/guest-record-authority.mjs");return a.admitFreshFixture(indexedDB);});
 assert.equal(admitted.status,"fresh-guest-ready");
 await page.reload({waitUntil:"domcontentloaded"});
 await page.waitForFunction(()=>document.querySelector("#status")?.textContent.includes("0 saved workout(s) available on this device."));
 await page.locator("#manual-workout-name").fill("Previous version workout");
 const inputs=page.locator("#manual-movements .manual-movement input");
 await inputs.nth(0).fill("Goblet squat");await inputs.nth(1).fill("1");await inputs.nth(2).fill("5");await inputs.nth(4).fill("5");
 await page.locator("#save-manual-workout").click();await page.getByText("One workout saved to your Personal library on this device.").waitFor();
 await page.locator("#library button").filter({hasText:"Start session"}).first().click();
 await page.locator("#actual-reps").fill("5");await page.locator("#runner button").filter({hasText:"Save set"}).click();
 await page.locator("#runner").getByText("Session completed and saved.",{exact:true}).last().waitFor();
 await page.goto(url("nutrition/full-session-preview.html"),{waitUntil:"domcontentloaded"});
 await page.locator("#workspace").waitFor({state:"visible"});
 const diary=page.frameLocator("#diary-frame");
 await diary.locator("#start-log").click();await diary.locator("#mode").selectOption("note");await diary.locator("#note-name").fill("Previous version food");
 await diary.locator("#save-entry").click();await diary.locator("#history").getByText("Previous version food",{exact:true}).waitFor();
 const oldSnapshot=await snapshot(page);
 if(!backupReview)assert.equal(JSON.parse(JSON.parse(oldSnapshot).rows.find(([k])=>k.startsWith("bfit-nutrition-v1:"))[1]).nutrition.diary.schema,1);
 // Keep an uncontrolled stale page alive with the old authority module graph.
 const stale=await open("app/programs.html");await stale.evaluate(async()=>{window.oldAuthority=await import("/bfit/app/runtime/guest-record-authority.mjs");});
 await page.goto(url("install/download.html"),{waitUntil:"domcontentloaded"});
 await page.getByText("Training is not downloaded on this device.",{exact:true}).waitFor();await page.locator("#download").click();
 await page.getByText("Saved download verified.",{exact:true}).waitFor({timeout:60000});
 const oldCaches=await cacheNames(page);assert.equal(oldCaches.length,1);
 assert.equal(await snapshot(page),oldSnapshot);
 await page.reload({waitUntil:"domcontentloaded"});await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 // Old service worker remains active while a new cohort fails to install.
 root=nextRoot;interrupt=true;
 await page.locator("#update").click();
 await page.getByText("Download could not be confirmed. Keep your saved records and try again when connected.",{exact:true}).waitFor({timeout:60000});
 assert.ok(interruptedRequests>0,"New cohort actually attempted to fetch interrupted asset");
 await page.waitForFunction(async()=>{const r=await navigator.serviceWorker.getRegistration("/bfit/app/");return !!r?.active&&!r.installing&&!r.waiting;});
 assert.deepEqual(await cacheNames(page),oldCaches);
 assert.equal(await snapshot(page),oldSnapshot);
 await page.locator("#check").click();await page.getByText("Saved download verified.",{exact:true}).waitFor({timeout:30000});
 console.log("PASS interrupted new cohort removed; prior verified download and records unchanged");
 interrupt=false;
 await page.locator("#update").click();await page.getByText("Update downloaded. Finish and save any workout, then close all open BFit windows, including this page, before reopening.",{exact:true}).waitFor({timeout:60000});
 assert.equal(await snapshot(page),oldSnapshot);
 const pending=await cacheNames(page);assert.equal(pending.length,2);assert.ok(pending.includes(oldCaches[0]));
 // Verify the older UI and records while the new worker is waiting.
 await page.goto(url("app/programs.html"),{waitUntil:"domcontentloaded"});
 await page.locator("#library").getByText("Previous version workout",{exact:true}).waitFor();
 await page.locator("#history-content .history-row").getByText("Completed",{exact:true}).waitFor();
 assert.equal(await snapshot(page),oldSnapshot);
 // Leave the old scope. A neutral page on the same origin can observe activation.
 await page.close();await stale.close();
 const observer=await context.newPage();await observer.goto(origin+"/",{waitUntil:"domcontentloaded"});
 await observer.waitForFunction(async()=>{const r=await navigator.serviceWorker.getRegistration("/bfit/app/");return !!r?.active&&r.active.state==="activated"&&!r.waiting&&!r.installing;},{},{timeout:60000});
 const upgraded=await open("app/index.html#progress");
 await upgraded.locator('[data-progress-view="Basics"]').waitFor();
 await upgraded.locator("#unified-progress-panel").getByText("1 completed workout",{exact:true}).waitFor();
 await upgraded.locator("#unified-progress-panel").getByText("1 of 7 days with food entries",{exact:true}).waitFor();
 assert.equal(await snapshot(upgraded),oldSnapshot,"Upgrade is byte-for-byte read-only for old saved records");
 await upgraded.locator('[data-progress-view="Training"]').click();
 const training=upgraded.locator("#unified-progress-panel");
 await training.getByText("Goblet Squat · 1 set",{exact:true}).click();
 const drilldown=training.getByRole("link",{name:"View exercise in library",exact:true});
 assert.equal(await drilldown.getAttribute("href"),"../exercise-library/index.html#BFIT-00001");
 await context.setOffline(true);disconnected=true;
 await drilldown.click();
 await upgraded.locator("#BFIT-00001").waitFor({state:"visible"});
 await upgraded.locator("#BFIT-00001 details.more summary").click();
 await upgraded.locator("#BFIT-00001").getByText("Primary muscles",{exact:true}).waitFor({state:"visible"});
 const libraryReadback=await upgraded.evaluate(async()=>{const res=await fetch("catalog.json");const bytes=await res.arrayBuffer();const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");return {hash,catalog:JSON.parse(new TextDecoder().decode(bytes))};});
 assert.equal(libraryReadback.hash,sha256(readFileSync(resolve(nextRoot,"exercise-library/catalog.json"))));
 assert.equal(libraryReadback.catalog.entries.length,264);
 assert.equal(await snapshot(upgraded),oldSnapshot,"Opening library does not modify records");
 await upgraded.locator("#BFIT-00001").scrollIntoViewIfNeeded();
 await upgraded.screenshot({path:resolve(evidenceDir,"linked-library-offline-390.png"),fullPage:false});
 await upgraded.locator("#BFIT-00001").getByRole("link",{name:"View my exercise history",exact:true}).click();
 await upgraded.locator("#unified-progress-panel").getByText("Exercise history from library",{exact:true}).waitFor();
 assert.equal(await upgraded.locator("#unified-progress-range").inputValue(),"90");
 await upgraded.locator("#unified-progress-range").selectOption("all");await upgraded.locator("#unified-progress-panel").getByText(/^All saved training through /).waitFor();
 await upgraded.locator("#unified-progress-panel").getByText("Goblet Squat · 1 set",{exact:true}).waitFor();
 await upgraded.locator('[data-progress-view="Nutrition"]').click();assert.equal(await upgraded.locator("#unified-progress-range").inputValue(),"90");await upgraded.locator("#unified-progress-panel").getByText("1 of 90 days with food entries",{exact:true}).waitFor();
 assert.equal(await snapshot(upgraded),oldSnapshot);
 await upgraded.getByRole("link",{name:"Show all progress",exact:true}).click();
 await upgraded.locator('[data-progress-view="Basics"][aria-pressed="true"]').waitFor();
 await upgraded.locator("#unified-progress-panel").getByText("1 completed workout",{exact:true}).waitFor();
 assert.equal(new URL(upgraded.url()).hash,"#progress");
 assert.equal(await upgraded.getByRole("link",{name:"Show all progress",exact:true}).count(),0);
 assert.equal(await snapshot(upgraded),oldSnapshot);
 if(backupReview){
  // The localhost-only library cache key differs from production. Seed the exact
  // public cache key from the catalog bytes already verified above; do not alter
  // the candidate exporter's production key or any authoritative record.
  await upgraded.evaluate(({catalog})=>{
   const liveKey="bfit-approved-feed-v1.1:https://bfit-app.trainwithbfit.workers.dev/bfit/app/exercise-library/catalog.json";
   const testKey="bfit-approved-feed-v1.1:"+location.origin+"/bfit/app/exercise-library/catalog.json";
   const cached=localStorage.getItem(testKey);
   if(cached!==null)localStorage.removeItem(testKey);
   localStorage.setItem(liveKey,cached??JSON.stringify({checked:Date.now(),data:catalog}));
  },{catalog:libraryReadback.catalog});
  await upgraded.goto(url("app/data-transfer.html"),{waitUntil:"domcontentloaded"});
  await upgraded.waitForFunction(()=>document.querySelector("#status")?.textContent.includes("read successfully"));
  const phrase="BFit synthetic offline upgrade backup phrase";
  await upgraded.locator("#passphrase").fill(phrase);
  await upgraded.locator("#passphrase-confirm").fill(phrase);
  await upgraded.locator("#export").click();
  await upgraded.locator("#download-ready a").waitFor({state:"visible"});
  const waiting=upgraded.waitForEvent("download");
  await upgraded.locator("#download-ready a").click();
  const file=await (await waiting).path();
  const envelope=JSON.parse(readFileSync(file,"utf8"));
  const bundle=await decryptPortableMigrationBundle(envelope,phrase);
  assert.equal((await inspectPortableMigrationBundle(bundle,{targetOrigin:origin})).valid,true);
  const stored=bundle.records.find(r=>r.collection==="legacy.indexeddb.bfit-guest-records-v1.authority"&&r.id==="s:snapshot");
  assert.deepEqual(stored?.payload.value,JSON.parse(oldSnapshot));
  await assert.rejects(decryptPortableMigrationBundle(envelope,"wrong synthetic phrase"));
  const corrupt=structuredClone(envelope);
  // Change a valid base64 ciphertext character rather than a metadata field.
  assert.equal(typeof corrupt.ciphertext,"string");
  corrupt.ciphertext=(corrupt.ciphertext[0]==="A"?"B":"A")+corrupt.ciphertext.slice(1);
  await assert.rejects(decryptPortableMigrationBundle(corrupt,phrase));
  assert.equal(await snapshot(upgraded),oldSnapshot);
  assert.deepEqual(disconnectedServerRequests,[]);
  assert.deepEqual(pageErrors,[]);
  writeFileSync(resolve(evidenceDir,"backup-upgrade-report.json"),JSON.stringify({engine,interruptedRequests,offlineBackup:true,wrongPassphraseRejected:true,corruptionRejected:true,unchangedAuthority:true,releaseAdmission:false,deploy:false},null,2));
  console.log("BFIT_BACKUP_UPGRADE_PASS interrupted update, saved records, offline encrypted backup, wrong passphrase and corruption rejection");
 }
 assert.deepEqual(disconnectedServerRequests,[]);
 disconnected=false;await context.setOffline(false);
 console.log("PASS exact library exercise drilldown from training history while offline; unchanged authority");
 await upgraded.goto(url("nutrition/full-session-preview.html"),{waitUntil:"domcontentloaded"});
 await upgraded.locator("#workspace").waitFor({state:"visible"});
 const d=upgraded.frameLocator("#diary-frame");
 await d.locator("#history").getByText("Previous version food",{exact:true}).waitFor();
 await d.locator("#confirm-day").click();await d.locator("#day-confirmation-state").getByText("Day marked done by you.",{exact:true}).waitFor();
 const confirmed=await snapshot(upgraded),newState=JSON.parse(confirmed),oldState=JSON.parse(oldSnapshot);
 const nutritionKey=oldState.rows.find(([k])=>k.startsWith("bfit-nutrition-v1:"))[0],nutrition=JSON.parse(newState.rows.find(([k])=>k===nutritionKey)[1]);
 assert.equal(nutrition.nutrition.diary.schema,2);assert.equal(nutrition.nutrition.diary.confirmedDays.length,1);assert.equal(nutrition.nutrition.diary.entries.length,1);
 for(const k of ["bfit-personal-programs-v1","bfit-personal-session-history-v1"])assert.equal(new Map(newState.rows).get(k),new Map(oldState.rows).get(k));
 await upgraded.reload({waitUntil:"domcontentloaded"});await upgraded.locator("#workspace").waitFor({state:"visible"});await d.locator("#day-confirmation-state").getByText("Day marked done by you.",{exact:true}).waitFor();
 await upgraded.goto(url("app/index.html#progress"),{waitUntil:"domcontentloaded"});
 await upgraded.locator("#unified-progress-panel").getByText("1 of 1 logged days marked done",{exact:true}).waitFor();
 assert.equal(await snapshot(upgraded),confirmed);
 await upgraded.screenshot({path:resolve(evidenceDir,"upgraded-progress-390.png"),fullPage:true});
 // Forward-compatible recovery: retire only the new Progress UI, NEVER the new diary reader.
 root=recoveryRoot;
 await upgraded.goto(url("install/download.html"),{waitUntil:"domcontentloaded"});
 await upgraded.locator("#update").click();
 await upgraded.getByText("Update downloaded. Finish and save any workout, then close all open BFit windows, including this page, before reopening.",{exact:true}).waitFor({timeout:60000});
 assert.equal(await snapshot(upgraded),confirmed);
 await upgraded.close();
 await observer.waitForFunction(async()=>{const r=await navigator.serviceWorker.getRegistration("/bfit/app/");return !!r?.active&&r.active.state==="activated"&&!r.waiting&&!r.installing;},{},{timeout:60000});
 const recovered=await open("app/programs.html");
 await recovered.locator("#library").getByText("Previous version workout",{exact:true}).waitFor();
 await recovered.locator("#history-content .history-row").getByText("Completed",{exact:true}).waitFor();
 assert.equal(await snapshot(recovered),confirmed,"Recovery activation preserves the entire confirmed snapshot");
 await recovered.goto(url("nutrition/full-session-preview.html"),{waitUntil:"domcontentloaded"});
 await recovered.locator("#workspace").waitFor({state:"visible"});
 const recoveredDiary=recovered.frameLocator("#diary-frame");
 await recoveredDiary.locator("#history").getByText("Previous version food",{exact:true}).waitFor();
 await recoveredDiary.locator("#day-confirmation-state").getByText("Day marked done by you.",{exact:true}).waitFor();
 assert.equal(await snapshot(recovered),confirmed);
 await recoveredDiary.locator("#confirm-day").click();
 await recoveredDiary.locator("#day-confirmation-state").getByText("Day not marked done.",{exact:true}).waitFor();
 await recoveredDiary.locator("#confirm-day").click();
 await recoveredDiary.locator("#day-confirmation-state").getByText("Day marked done by you.",{exact:true}).waitFor();
 const afterRecovery=JSON.parse(await snapshot(recovered));
 for(const k of ["bfit-personal-programs-v1","bfit-personal-session-history-v1"])assert.equal(new Map(afterRecovery.rows).get(k),new Map(newState.rows).get(k));
 const recoveredBundle=JSON.parse(new Map(afterRecovery.rows).get(nutritionKey));
 assert.deepEqual(recoveredBundle.nutrition.diary.entries,nutrition.nutrition.diary.entries);
 assert.deepEqual(recoveredBundle.nutrition.diary.confirmedDays,nutrition.nutrition.diary.confirmedDays);
 await context.setOffline(true);disconnected=true;
 await recovered.reload({waitUntil:"domcontentloaded"});
 await recoveredDiary.locator("#day-confirmation-state").getByText("Day marked done by you.",{exact:true}).waitFor();
 assert.equal(await snapshot(recovered),JSON.stringify(afterRecovery));
 await recovered.screenshot({path:resolve(evidenceDir,"recovery-nutrition-390.png"),fullPage:true});
 if(backupReview){
  await recovered.goto(url("app/data-transfer.html"),{waitUntil:"domcontentloaded"});
  await recovered.waitForFunction(()=>document.querySelector("#status")?.textContent.includes("read successfully"));
  const phrase=recoveryPhrase;
  await recovered.locator("#passphrase").fill(phrase);
  await recovered.locator("#passphrase-confirm").fill(phrase);
  await recovered.locator("#export").click();
  await recovered.locator("#download-ready a").waitFor({state:"visible"});
  const waiting=recovered.waitForEvent("download");
  await recovered.locator("#download-ready a").click();
  const file=await (await waiting).path();
  const envelope=JSON.parse(readFileSync(file,"utf8"));
  const bundle=await decryptPortableMigrationBundle(envelope,phrase);
  assert.equal((await inspectPortableMigrationBundle(bundle,{targetOrigin:origin})).valid,true);
  assert.deepEqual(bundle.records.find(r=>r.collection==="legacy.indexeddb.bfit-guest-records-v1.authority"&&r.id==="s:snapshot")?.payload.value,afterRecovery);
  assert.equal(await snapshot(recovered),JSON.stringify(afterRecovery));
  recoveryEnvelope=envelope;recoverySnapshot=afterRecovery;
  // Prove that an unknown record still fails closed after recovery.
  await recovered.evaluate(()=>localStorage.setItem("bfit-synthetic-unknown-recovery-v1","preserve"));
  await recovered.reload({waitUntil:"domcontentloaded"});
  await recovered.waitForFunction(()=>document.querySelector("#status")?.textContent.includes("compatibility check"));
  assert.equal(await recovered.locator("#export").isDisabled(),true);
  assert.equal(await snapshot(recovered),JSON.stringify(afterRecovery));
  assert.equal(await recovered.evaluate(()=>localStorage.getItem("bfit-synthetic-unknown-recovery-v1")),"preserve");
  writeFileSync(resolve(evidenceDir,"backup-recovery-report.json"),JSON.stringify({engine,offlineBackup:true,confirmedDiaryPreserved:true,unknownKeyHeld:true,unchangedAuthority:true,releaseAdmission:false,deploy:false},null,2));
  console.log("BFIT_BACKUP_RECOVERY_PASS compatible recovery retains offline backup and unknown-key protection");
 }
 assert.deepEqual(disconnectedServerRequests,[],"Recovery must remain usable offline");
 disconnected=false;await context.setOffline(false);
 console.log("PASS confirmation-compatible recovery activation, unchanged legacy records, writable diary and offline reload");
 assert.deepEqual(pageErrors,[]);
 writeFileSync(resolve(evidenceDir,"report.json"),JSON.stringify({engine,oldCohort:oldCaches[0],retainedCohorts:await cacheNames(recovered),compatibleRecovery:true,interruptedRequests,blockedWorkerUpdateChecks:blockedWorkerChecks.length,previousRevision:oldState.revision,confirmedRevision:newState.revision,unchangedLegacyRecords:true,confirmedReload:true,releaseAdmission:false},null,2));
 console.log("BFIT_PROGRESS_UPGRADE_PASS interrupted install, old cohort retained, waiting activation, byte-identical legacy records, confirmed-day upgrade/readback");
 // Use a new isolated destination, install the recovery cohort, then disconnect
 // both browser and server before creating the checkpoint and restoring.
 const dest=await browser.newContext({serviceWorkers:"allow",viewport:{width:390,height:844},acceptDownloads:true});
 try{
  const p=await dest.newPage();p.setDefaultTimeout(30000);p.on("pageerror",e=>pageErrors.push(String(e)));
  await p.goto(url("app/programs.html"),{waitUntil:"domcontentloaded"});
  const admission=await p.evaluate(async()=>{const a=await import("/bfit/app/runtime/guest-record-authority.mjs");await a.admitFreshFixture(indexedDB,{confirmed:true,initialRows:[]});return a.inspectAdmissionFixture(indexedDB);});
  assert.equal(admission.snapshot.rows.length,0);
  await p.goto(url("install/download.html"),{waitUntil:"domcontentloaded"});
  await p.getByText("Training is not downloaded on this device.",{exact:true}).waitFor();
  await p.locator("#download").click();await p.getByText("Saved download verified.",{exact:true}).waitFor({timeout:60000});
  await p.reload({waitUntil:"domcontentloaded"});await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await dest.setOffline(true);disconnected=true;
  await p.goto(url("app/data-transfer.html"),{waitUntil:"domcontentloaded"});
  await p.waitForFunction(()=>document.querySelector("#status")?.textContent.includes("read successfully"));
  await p.locator("#passphrase").fill(recoveryPhrase);await p.locator("#passphrase-confirm").fill(recoveryPhrase);await p.locator("#export").click();
  await p.locator("#download-ready a").waitFor({state:"visible"});
  const downloaded=p.waitForEvent("download");await p.locator("#download-ready a").click();
  const checkpoint=JSON.parse(readFileSync(await (await downloaded).path(),"utf8"));
  await p.getByRole("link",{name:"Review a backup for restoration"}).click();
  const upload=(name,value)=>({name,mimeType:"application/json",buffer:Buffer.from(JSON.stringify(value))});
  await p.locator("#restore-file").setInputFiles(upload("source.json",recoveryEnvelope));await p.locator("#restore-passphrase").fill(recoveryPhrase);await p.locator("#review-button").click();
  await p.locator("#restore-approval").waitFor({state:"visible"});
  await p.locator("#checkpoint-file").setInputFiles(upload("checkpoint.json",checkpoint));
  await p.locator("#checkpoint-passphrase").fill(recoveryPhrase);await p.locator("#incoming-passphrase").fill(recoveryPhrase);await p.locator("#restore-confirm").check();await p.locator("#apply-restore").click();
  await p.waitForFunction(()=>document.querySelector("#restore-status")?.textContent.includes("Restoration complete."));
  const restored=await p.evaluate(async()=> (await import("/bfit/app/runtime/guest-record-authority.mjs")).inspectAdmissionFixture(indexedDB));
  assert.deepEqual(restored.snapshot.rows,recoverySnapshot.rows);assert.deepEqual(restored.admission,admission.admission);
  await p.goto(url("app/programs.html"),{waitUntil:"domcontentloaded"});
  await p.locator("#library").getByText("Previous version workout",{exact:true}).waitFor();
  await p.locator("#history-content .history-row").getByText("Completed",{exact:true}).waitFor();
  assert.equal(await snapshot(p),JSON.stringify(restored.snapshot));
  await p.goto(url("nutrition/full-session-preview.html"),{waitUntil:"domcontentloaded"});
  await p.frameLocator("#diary-frame").locator("#history").getByText("Previous version food",{exact:true}).waitFor();
  await p.frameLocator("#diary-frame").locator("#day-confirmation-state").getByText("Day marked done by you.",{exact:true}).waitFor();
  assert.deepEqual(disconnectedServerRequests,[]);assert.deepEqual(pageErrors,[]);
  writeFileSync(resolve(evidenceDir,"offline-restore-report.json"),JSON.stringify({engine,restoredRows:restored.snapshot.rows.length,offline:true,sourcePreserved:true,sidecarsPreserved:true,workoutVisible:true,nutritionVisible:true,releaseAdmission:false},null,2));
  console.log("BFIT_INTEGRATED_OFFLINE_RESTORE_PASS restored workout and nutrition from encrypted backup while disconnected");
 }finally{disconnected=false;await dest.close();}
}finally{await context.close();await browser.close();server.closeAllConnections();await new Promise(resolveClose=>server.close(resolveClose));}
