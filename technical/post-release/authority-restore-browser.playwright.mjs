// Real hosted guest backup regression: disposable synthetic records, no account,
// no provider credentials, no restore, no mutation outside this browser profile.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { chromium, webkit } from "playwright";
import { resolve, sep } from "node:path";
import { decryptPortableMigrationBundle } from "../personal-migration/encrypted-portable-migration.mjs";
import { inspectPortableMigrationBundle } from "../personal-migration/portable-migration.mjs";

const origin="https://bfit-app.trainwithbfit.workers.dev";
const base=origin+"/bfit/app/";
const parentSeal="41d74ff374e657cbb25a62d936e66cef7bd34f35a10033941ca6d91e6541af9a";
const reviewRoot=process.env.BFIT_BACKUP_REVIEW_ROOT?resolve(process.env.BFIT_BACKUP_REVIEW_ROOT):null;
const liveMode=process.env.BFIT_LIVE_RESTORE==="1";
assert.ok(liveMode!==Boolean(reviewRoot),"Exactly one of isolated package or live acceptance required");
const integratedMode=process.env.BFIT_INTEGRATED_RESTORE==="1";
const expectedSeal=integratedMode?process.env.BFIT_INTEGRATED_RESTORE_SEAL:parentSeal;
assert.match(expectedSeal,/^[a-f0-9]{64}$/);
if(liveMode){
 assert.ok(integratedMode);
 const receipt=JSON.parse(readFileSync(new URL("./verified-release.json",import.meta.url),"utf8"));
 assert.match(receipt.seal,/^[a-f0-9]{64}$/);
 assert.equal(expectedSeal,receipt.seal,"Live acceptance must use the reviewed release receipt, not a discovered live seal");
}
const hash=b=>createHash("sha256").update(b).digest("hex");
const browserName=process.env.BFIT_IMPORT_BROWSER==="webkit"?"webkit":"chromium";
const report={browser:browserName,mode:liveMode?"actual-host-acceptance":integratedMode?"sealed-integrated-package":"isolated-package-review",expectedSeal,stage:"initial",passed:false,restoreTested:false};
const out=integratedMode?"artifacts/integrated-restore-browser":"artifacts/authority-restore-browser";
mkdirSync(out,{recursive:true});
const browser=await (browserName==="webkit"?webkit:chromium).launch({headless:true,timeout:20000});
const context=await browser.newContext({acceptDownloads:true,viewport:{width:390,height:844},serviceWorkers:"block"});
// Serve only exact packaged bytes in a disposable browser context. No request
// escapes to the production host or another origin during candidate review.
const transactionMode=process.env.BFIT_RESTORE_TRANSACTION==="1";
const serveReview=async route=>{
 const u=new URL(route.request().url());
 if(u.origin!==origin||!u.pathname.startsWith("/bfit/app/")||route.request().method()!=="GET")return route.abort();
 if(liveMode)return route.continue();
 const testPrefix=u.pathname.startsWith("/bfit/app/technical/personal-migration/")?"/bfit/app/technical/personal-migration/":"/bfit/app/__restore-review/";
 if(!integratedMode&&u.pathname.startsWith(testPrefix)){
  const file=u.pathname.slice(testPrefix.length);
  if(!["authority-restore-review.mjs","portable-migration.mjs","encrypted-portable-migration.mjs","restore-review.html","restore-review-page.mjs"].includes(file))return route.abort();
  return route.fulfill({status:200,contentType:file.endsWith(".html")?"text/html":"text/javascript",body:readFileSync(resolve("technical/personal-migration",file))});
 }
 const path=resolve(reviewRoot,decodeURIComponent(u.pathname.slice("/bfit/app/".length)));
 if(!path.startsWith(reviewRoot+sep))return route.abort();
 if(transactionMode&&!integratedMode&&u.pathname==="/bfit/app/runtime/guest-record-authority.mjs"){
  const marker="// Private restoration candidate:";
  const source=readFileSync("runtime/guest-record-authority.mjs","utf8");
  assert.ok(source.includes(marker));
  const addition=source.slice(source.indexOf(marker));
  return route.fulfill({status:200,contentType:"text/javascript",body:readFileSync(path,"utf8")+"\n"+addition});
 }
 const ext=path.split(".").pop();
 const type=({html:"text/html",js:"text/javascript",mjs:"text/javascript",json:"application/json",css:"text/css",svg:"image/svg+xml",png:"image/png",webp:"image/webp"})[ext]??"application/octet-stream";
 try{await route.fulfill({status:200,contentType:type,body:readFileSync(path)});}catch{await route.fulfill({status:404,body:"Not found"});}
};
await context.route("**/*",serveReview);
const page=await context.newPage();
page.setDefaultTimeout(20000);
const goto=async path=>{
 const response=await page.goto(base+path,{waitUntil:"domcontentloaded"});
 assert.equal(response?.status(),200);
 assert.equal(new URL(page.url()).origin,origin);
};
const seal=async()=>{
 if(reviewRoot)return hash(readFileSync(resolve(reviewRoot,"app/package-inventory.json")));
 const response=await context.request.get(base+"app/package-inventory.json",{headers:{"Cache-Control":"no-cache"}});
 assert.equal(response.status(),200);
 return hash(await response.body());
};
const snapshot=()=>page.evaluate(async()=>{
 const runtime=await import("/bfit/app/runtime/guest-record-authority.mjs");
 const result=await runtime.inspectAuthority(indexedDB);
 if(result.status!=="ready")throw Error("Guest authority not ready");
 return result.snapshot;
});
const names=()=>page.evaluate(async()=>{
 const databases=await indexedDB.databases();
 const result=[];
 for(const entry of databases){
  if(!entry.name)continue;
  const db=await new Promise((resolve,reject)=>{
   const request=indexedDB.open(entry.name);
   request.onupgradeneeded=()=>request.transaction.abort();
   request.onerror=()=>reject(request.error);
   request.onsuccess=()=>resolve(request.result);
  });
  try{result.push({name:db.name,stores:Array.from(db.objectStoreNames).sort()});}
  finally{db.close();}
 }
 return {localStorageKeys:Object.keys(localStorage).sort(),databases:result.sort((a,b)=>a.name.localeCompare(b.name))};
});
try{
 report.stage="verify-release";
 assert.equal(await seal(),expectedSeal);
 report.stage="admit-and-record-workout";
 await goto("app/programs.html");
 const admitted=await page.evaluate(async()=>{
  const runtime=await import("/bfit/app/runtime/guest-record-authority.mjs");
  return runtime.admitFreshFixture(indexedDB);
 });
 assert.equal(admitted.status,"fresh-guest-ready");
 await page.reload({waitUntil:"domcontentloaded"});
 await page.waitForFunction(()=>document.querySelector("#status")?.textContent.includes("0 saved workout(s) available on this device."));
 await page.locator("#manual-workout-name").fill("Synthetic backup workout");
 const inputs=page.locator("#manual-movements .manual-movement input");
 await inputs.nth(0).fill("Goblet squat");
 await inputs.nth(1).fill("1");
 await inputs.nth(2).fill("5");
 await inputs.nth(4).fill("5");
 await page.locator("#save-manual-workout").click();
 await page.getByText("One workout saved to your Personal library on this device.").waitFor();
 await page.locator("#library button").filter({hasText:"Start session"}).first().click();
 await page.locator("#actual-reps").fill("5");
 await page.locator("#runner button").filter({hasText:"Save set"}).click();
 await page.locator("#runner").getByText("Session completed and saved.",{exact:true}).last().waitFor();
 report.stage="record-nutrition";
 await goto("nutrition/full-session-preview.html");
 const diary=page.frameLocator("#diary-frame");
 await diary.getByRole("heading",{name:"My food diary",exact:true}).waitFor();
 await diary.locator("#start-log").click();
 await diary.locator("#mode").selectOption("custom");
 await diary.locator("#custom-name").fill("Synthetic backup food");
 await diary.locator("#basis").fill("1");
 await diary.locator("#basis-unit").selectOption("serving");
 await diary.locator("#kcal").fill("150");
 await diary.locator("#protein").fill("5");
 await diary.locator("#carbs").fill("25");
 await diary.locator("#fat").fill("3");
 await diary.locator("#custom-amount").fill("1");
 await diary.locator("#save-entry").click();
 await diary.getByText("Synthetic backup food",{exact:false}).waitFor();
 await page.locator("#summary-tab").click();
 await page.getByText("Food entries today: 1").waitFor();
 report.stage="progress-and-preferences";
 await goto("app/index.html");
 await page.locator('nav.navigation button[data-tab="Progress"]').click();
 await page.locator('[data-progress-view="Basics"][aria-pressed="true"]').waitFor();
 await page.locator("#unified-progress-range").selectOption("30");
 await page.locator('[data-progress-view="Training"]').click();
 await page.locator("#progress-date-filter").waitFor();
 await page.locator('[data-progress-view="Nutrition"]').click();
 await page.locator("#unified-progress-panel").getByText("1 of 30 days with food entries",{exact:true}).waitFor();
 await goto("exercise-library/index.html");
 await page.getByRole("searchbox").first().fill("push-up");
 report.stage="backup-inventory";
 await goto("app/data-transfer.html");
 const before=await snapshot();
 report.storageNames=await names();
 await page.waitForFunction(()=>/read successfully|compatibility check/i.test(document.querySelector("#status")?.textContent??""));
 report.backupStatus=(await page.locator("#status").innerText()).slice(0,500);
 if(await page.locator("#held").isVisible()){
  report.hold=(await page.locator("#held").innerText()).slice(0,1500);
  assert.deepEqual(await snapshot(),before,"Blocked backup must preserve the authority");
  assert.equal(await page.locator("#export").isDisabled(),true);
  throw Error("Mixed-record backup held: inspect synthetic storage inventory");
 }
 report.stage="encrypted-export";
 const phrase="BFit synthetic hosted regression phrase 2026";
 await page.locator("#passphrase").fill(phrase);
 await page.locator("#passphrase-confirm").fill(phrase);
 await page.locator("#export").click();
 await page.locator("#download-ready a").waitFor({state:"visible"});
 const waiting=page.waitForEvent("download");
 await page.locator("#download-ready a").click();
 const file=await (await waiting).path();
 const envelope=JSON.parse(readFileSync(file,"utf8"));
 assert.equal(envelope.cipher,"AES-256-GCM");
 const bundle=await decryptPortableMigrationBundle(envelope,phrase);
 assert.equal((await inspectPortableMigrationBundle(bundle,{targetOrigin:origin})).valid,true);
 assert.equal(bundle.source.origin,origin);
 assert.ok(bundle.records.some(r=>r.collection==="legacy.indexeddb.bfit-guest-records-v1.authority"&&r.id==="s:snapshot"),"Missing authoritative training snapshot");
 report.stage="verify-and-preserve";
 await page.locator("#backup-file").setInputFiles(file);
 await page.locator("#unlock-passphrase").fill("incorrect synthetic passphrase");
 await page.locator("#verify").click();
 await page.waitForFunction(()=>document.querySelector("#verify-result")?.textContent.includes("could not be verified"));
 await page.locator("#unlock-passphrase").fill(phrase);
 await page.locator("#verify").click();
 await page.waitForFunction(()=>document.querySelector("#verify-result")?.textContent.includes("Backup verified"));
 assert.deepEqual(await snapshot(),before,"Export/verification must not write authority");
 assert.equal(await seal(),expectedSeal,"Production changed during test");
 report.stage="restore-review-real-validator";
 const reviews=await page.evaluate(async({envelope,phrase,before})=>{
  const {reviewEncryptedAuthorityBackup}=await import("/bfit/app/technical/personal-migration/authority-restore-review.mjs");
  const {validateGuestSnapshot}=await import("/bfit/app/runtime/guest-record-authority.mjs");
  const options={targetOrigin:location.origin,validateSnapshot:validateGuestSnapshot};
  const same=await reviewEncryptedAuthorityBackup(envelope,phrase,{...options,destination:before});
  const fresh=await reviewEncryptedAuthorityBackup(envelope,phrase,{...options,destination:{schema:1,revision:0,quarantined:false,rows:[]}});
  return {same,fresh};
 },{envelope,phrase,before});
 assert.equal(reviews.same.restoreAuthorized,false);
 assert.equal(reviews.same.unchangedCount,before.rows.length);
 assert.equal(reviews.same.insertCount,0);
 assert.equal(reviews.same.conflicts.length,0);
 assert.equal(reviews.same.semanticValid,true);
 assert.equal(reviews.fresh.restoreAuthorized,false);
 assert.ok(reviews.fresh.insertCount>0);
 assert.equal(reviews.fresh.semanticValid,true);
 assert.equal(reviews.fresh.conflicts.length,0);
 assert.equal(reviews.fresh.ready,true,"All authority rows including historical receipts should be reviewable");
 assert.equal(reviews.fresh.deferred.length,0);
 assert.equal(reviews.fresh.insertCount,before.rows.length);
 assert.ok(reviews.fresh.insertedReceiptCount>0);
 assert.ok(reviews.fresh.proposedRevision>before.revision);
 assert.equal(reviews.fresh.excludedAdmissionCount,1);
 assert.deepEqual(await snapshot(),before);
 report.restoreReview={same:{unchanged:reviews.same.unchangedCount,deferred:reviews.same.deferred.length},fresh:{insert:reviews.fresh.insertCount,deferred:reviews.fresh.deferred.length,receipts:reviews.fresh.insertedReceiptCount,excludedAdmission:reviews.fresh.excludedAdmissionCount,proposedRevision:reviews.fresh.proposedRevision},writes:false};
 console.log("BFIT_REAL_AUTHORITY_RESTORE_REVIEW_PASS",JSON.stringify(report.restoreReview));
 if(transactionMode){
  report.stage="private-atomic-restore";
  const destContext=await browser.newContext({serviceWorkers:"block",viewport:{width:390,height:844}});
  try{
   await destContext.route("**/*",serveReview);
   const destPage=await destContext.newPage();
   await destPage.goto(base+"app/programs.html",{waitUntil:"domcontentloaded"});
   const outcome=await destPage.evaluate(async({envelope,phrase,before})=>{
    const runtime=await import("/bfit/app/runtime/guest-record-authority.mjs");
    const {reviewEncryptedAuthorityBackup}=await import("/bfit/app/technical/personal-migration/authority-restore-review.mjs");
    const {createLegacyBrowserExport}=await import("/bfit/app/shared/personal-migration/browser-legacy-export.mjs");
    const {encryptPortableMigrationBundle}=await import("/bfit/app/shared/personal-migration/encrypted-portable-migration.mjs");
    const ensure=(condition,message)=>{if(!condition)throw Error(message);};
    const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    await runtime.admitFreshFixture(indexedDB,{confirmed:true,initialRows:[]});
    const initial=await runtime.inspectAdmissionFixture(indexedDB);
    ensure(initial.snapshot.rows.length===0,"Destination must be empty");
    const checkpoint=async()=>encryptPortableMigrationBundle((await createLegacyBrowserExport()).bundle,phrase);
    const review=async snapshot=>reviewEncryptedAuthorityBackup(envelope,phrase,{targetOrigin:location.origin,destination:snapshot,validateSnapshot:runtime.validateGuestSnapshot});
    const approved=await review(initial.snapshot);
    ensure(approved.ready,"Real backup must be ready");
    const preRestoreEnvelope=await checkpoint();
    const params={incomingEnvelope:envelope,incomingPassphrase:phrase,preRestoreEnvelope,preRestorePassphrase:phrase,approvedReviewDigest:approved.reviewDigest,confirmed:true};
    for(const change of [{confirmed:false},{approvedReviewDigest:"a".repeat(64)},{preRestoreEnvelope:envelope}]){
     let rejected=false;try{await runtime.reviewOnlyRestoreTransactionCandidate(indexedDB,{...params,...change});}catch{rejected=true;}
     ensure(rejected,"Unsafe restoration must reject");
     ensure(equal(await runtime.inspectAdmissionFixture(indexedDB),initial),"Rejected restoration changed records");
    }
    const applied=await runtime.reviewOnlyRestoreTransactionCandidate(indexedDB,params);
    ensure(applied.ok&&!applied.noOp,"Atomic candidate must restore");
    const after=await runtime.inspectAdmissionFixture(indexedDB);
    ensure(equal(after.snapshot.rows,before.rows),"Restored rows differ");
    ensure(after.snapshot.revision>before.revision,"Revision did not advance");
    ensure(equal(after.admission,initial.admission)&&equal(after.conflict,initial.conflict),"Destination sidecars changed");
    let staleRejected=false;try{await runtime.reviewOnlyRestoreTransactionCandidate(indexedDB,params);}catch{staleRejected=true;}
    ensure(staleRejected,"Old review must reject after commit");
    const repeated=await review(after.snapshot);
    const noOp=await runtime.reviewOnlyRestoreTransactionCandidate(indexedDB,{...params,preRestoreEnvelope:await checkpoint(),approvedReviewDigest:repeated.reviewDigest});
    ensure(noOp.ok&&noOp.noOp&&noOp.revision===after.snapshot.revision,"Repeated approved review must be a no-op");
    ensure(equal(await runtime.inspectAdmissionFixture(indexedDB),after),"No-op changed records");
    return {inserted:applied.insertCount,revision:after.snapshot.revision,staleRejected,noOp:true,sidecarsPreserved:true};
   },{envelope,phrase,before});
   report.atomicRestore=outcome;
   assert.deepEqual(await snapshot(),before,"Source authority changed");
   console.log("BFIT_PRIVATE_ATOMIC_RESTORE_PASS",JSON.stringify(outcome));
  }finally{await destContext.close();}
 }
 report.stage="read-only-review-ui";
 if(integratedMode){await goto("app/data-transfer.html");await page.getByRole("link",{name:"Review a backup for restoration"}).click();await page.getByRole("heading",{name:"Review a BFit backup",exact:true}).waitFor();}
 else await goto("technical/personal-migration/restore-review.html");
 const reviewButton=page.getByRole("button",{name:"Review backup"});
 assert.equal(await reviewButton.isDisabled(),true);
 await page.locator("#restore-file").setInputFiles({name:"synthetic-backup.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(envelope))});
 await page.locator("#restore-passphrase").fill("incorrect synthetic passphrase");
 await reviewButton.click();
 await page.waitForFunction(()=>document.querySelector("#restore-status")?.textContent.includes("could not be reviewed"));
 assert.equal(await page.locator("#review-summary").isVisible(),false);
 await page.locator("#restore-passphrase").fill(phrase);
 await reviewButton.click();
 await page.locator("#review-summary").waitFor({state:"visible"});
 assert.equal(await page.locator("#same-count").innerText(),String(before.rows.length));
 assert.equal(await page.locator("#new-count").innerText(),"0");
 assert.match(await page.locator("#review-next").innerText(),/No restoration is needed/);
 assert.equal(await page.locator("#restore-passphrase").inputValue(),"");
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
 assert.deepEqual(await snapshot(),before);
 report.reviewUI={wrongPassphraseRejected:true,noOpExplained:true,passphraseCleared:true,mobileWidth:true,sourceUnchanged:true};
 console.log("BFIT_RESTORE_REVIEW_UI_PASS",JSON.stringify(report.reviewUI));
 if(transactionMode){
  report.stage="approval-ui-restore";
  const uiContext=await browser.newContext({serviceWorkers:"block",viewport:{width:390,height:844}});
  try{
   await uiContext.route("**/*",serveReview);
   const ui=await uiContext.newPage();
   await ui.goto(base+"technical/personal-migration/restore-review.html",{waitUntil:"domcontentloaded"});
   const initial=await ui.evaluate(async phrase=>{
    const runtime=await import("/bfit/app/runtime/guest-record-authority.mjs");
    const {createLegacyBrowserExport}=await import("/bfit/app/shared/personal-migration/browser-legacy-export.mjs");
    const {encryptPortableMigrationBundle}=await import("/bfit/app/shared/personal-migration/encrypted-portable-migration.mjs");
    await runtime.admitFreshFixture(indexedDB,{confirmed:true,initialRows:[]});
    return {state:await runtime.inspectAdmissionFixture(indexedDB),checkpoint:await encryptPortableMigrationBundle((await createLegacyBrowserExport()).bundle,phrase)};
   },phrase);
   const state=()=>ui.evaluate(async()=> (await import("/bfit/app/runtime/guest-record-authority.mjs")).inspectAdmissionFixture(indexedDB));
   const fileData=(name,value)=>({name,mimeType:"application/json",buffer:Buffer.from(JSON.stringify(value))});
   const begin=async()=>{
    await ui.locator("#restore-file").setInputFiles(fileData("source.json",envelope));
    await ui.locator("#restore-passphrase").fill(phrase);
    await ui.locator("#review-button").click();
    await ui.locator("#restore-approval").waitFor({state:"visible"});
    assert.equal(await ui.locator("#new-count").innerText(),String(before.rows.length));
   };
   const approve=async checkpoint=>{
    await ui.locator("#checkpoint-file").setInputFiles(fileData("checkpoint.json",checkpoint));
    await ui.locator("#checkpoint-passphrase").fill(phrase);
    await ui.locator("#incoming-passphrase").fill(phrase);
    assert.equal(await ui.locator("#apply-restore").isDisabled(),true);
    await ui.locator("#restore-confirm").check();
    assert.equal(await ui.locator("#apply-restore").isEnabled(),true);
    await ui.locator("#apply-restore").click();
   };
   await begin();
   await ui.locator("#cancel-restore").click();
   assert.deepEqual(await state(),initial.state);
   await begin();
   await approve(envelope);
   await ui.waitForFunction(()=>document.querySelector("#restore-status")?.textContent.includes("Restoration could not be completed"));
   assert.deepEqual(await state(),initial.state);
   await begin();
   await approve(initial.checkpoint);
   await ui.waitForFunction(()=>document.querySelector("#restore-status")?.textContent.includes("Restoration complete."));
   const restored=await state();
   assert.deepEqual(restored.snapshot.rows,before.rows);
   assert.deepEqual(restored.admission,initial.state.admission);
   assert.equal(await ui.locator("#incoming-passphrase").inputValue(),"");
   assert.equal(await ui.locator("#checkpoint-passphrase").inputValue(),"");
   await ui.reload({waitUntil:"domcontentloaded"});
   assert.deepEqual(await state(),restored);
   report.approvalUI={cancelPreserved:true,wrongCheckpointRejected:true,explicitApproval:true,recordsRestored:restored.snapshot.rows.length,reloadPreserved:true};
   console.log("BFIT_RESTORE_APPROVAL_UI_PASS",JSON.stringify(report.approvalUI));
  }finally{await uiContext.close();}
 }
 if(integratedMode){
  report.stage="first-use-device-restore";
  const freshContext=await browser.newContext({serviceWorkers:"block",acceptDownloads:true,viewport:{width:390,height:844}});
  try{
   await freshContext.route("**/*",serveReview);
   const fresh=await freshContext.newPage();fresh.setDefaultTimeout(30000);
   await fresh.goto(base+"app/index.html",{waitUntil:"domcontentloaded"});
   const start=fresh.getByRole("button",{name:"Start saving workouts on this device",exact:true});
   await start.waitFor({state:"visible"});
   await start.click();
   await fresh.locator("#screen h1").filter({hasText:"Today"}).waitFor();
   const state=()=>fresh.evaluate(async()=> (await import("/bfit/app/runtime/guest-record-authority.mjs")).inspectAdmissionFixture(indexedDB));
   // Poll from the runner and retain the actual successful snapshot; an async
   // page predicate can resolve before the admission transaction is stable.
   let initial=null;
   const deadline=Date.now()+15000;
   do{
    initial=await state();
    if(initial?.snapshot?.revision===0&&initial?.admission?.kind==="fresh-local")break;
    await new Promise(resolve=>setTimeout(resolve,200));
   }while(Date.now()<deadline);
   if(!(initial?.snapshot?.revision===0&&initial?.admission?.kind==="fresh-local")){
    report.firstUseDiagnostic=await fresh.evaluate(async()=>{
     const runtime=await import("/bfit/app/runtime/guest-record-authority.mjs");
     const observed=await runtime.inspectGuestAuthority(indexedDB);
     return {status:observed?.status,reason:observed?.reason??null,admission:!!(await runtime.inspectAdmissionFixture(indexedDB)),heading:document.querySelector("#screen h1")?.textContent,dbNames:(await indexedDB.databases()).map(d=>d.name)};
    });
    console.log("BFIT_FIRST_USE_DIAGNOSTIC",JSON.stringify(report.firstUseDiagnostic));
    assert.fail("Fresh guest authority failed to become ready");
   }
   assert.equal(initial.snapshot.revision,0,"First-use UI must initialize a fresh destination");
   const incoming=new Map(before.rows),existing=new Map(initial.snapshot.rows);
   assert.ok([...existing].every(([key,value])=>!incoming.has(key)||incoming.get(key)===value),"Fresh starting rows must not conflict with the synthetic source");
   const expected=new Map([...existing,...incoming]);
   await fresh.goto(base+"app/index.html#more",{waitUntil:"domcontentloaded"});
   await fresh.getByText("Backup and records",{exact:true}).waitFor();
   // Follow the existing More screen link to the backup tool.
   await fresh.locator('#screen a[href="./data-transfer.html"],#screen a[href="data-transfer.html"],#screen a[href="../app/data-transfer.html"],#screen a[href$="/data-transfer.html"]').first().click();
   await fresh.waitForFunction(()=>document.querySelector("#status")?.textContent.includes("read successfully"));
   await fresh.locator("#passphrase").fill(phrase);
   await fresh.locator("#passphrase-confirm").fill(phrase);
   await fresh.locator("#export").click();
   await fresh.locator("#download-ready a").waitFor({state:"visible"});
   const pending=fresh.waitForEvent("download");await fresh.locator("#download-ready a").click();
   const checkpoint=JSON.parse(readFileSync(await (await pending).path(),"utf8"));
   assert.deepEqual(await state(),initial);
   await fresh.getByRole("link",{name:"Review a backup for restoration"}).click();
   const upload=(name,value)=>({name,mimeType:"application/json",buffer:Buffer.from(JSON.stringify(value))});
   await fresh.locator("#restore-file").setInputFiles(upload("old-device.json",envelope));
   await fresh.locator("#restore-passphrase").fill(phrase);
   await fresh.locator("#review-button").click();
   await fresh.locator("#restore-approval").waitFor({state:"visible"});
   assert.equal(Number(await fresh.locator("#new-count").innerText()),[...incoming.keys()].filter(k=>!existing.has(k)).length);
   await fresh.locator("#checkpoint-file").setInputFiles(upload("new-device.json",checkpoint));
   await fresh.locator("#checkpoint-passphrase").fill(phrase);
   await fresh.locator("#incoming-passphrase").fill(phrase);
   await fresh.locator("#restore-confirm").check();
   await fresh.locator("#apply-restore").click();
   await fresh.waitForFunction(()=>document.querySelector("#restore-status")?.textContent.includes("Restoration complete."));
   const restored=await state();
   assert.deepEqual(new Map(restored.snapshot.rows),expected);
   assert.deepEqual(restored.admission,initial.admission);
   await fresh.goto(base+"app/programs.html",{waitUntil:"domcontentloaded"});
   await fresh.locator("#library").getByText("Synthetic backup workout",{exact:true}).waitFor();
   await fresh.locator("#history-content .history-row").getByText("Completed",{exact:true}).waitFor();
   report.firstUseRestore={actualOnboarding:true,downloadedCheckpoint:true,restoredRows:restored.snapshot.rows.length,existingRows:existing.size,workoutVisible:true,admissionPreserved:true};
   console.log("BFIT_FIRST_USE_RESTORE_PASS",JSON.stringify(report.firstUseRestore));
  }finally{await freshContext.close();}
 }
 assert.equal(await seal(),expectedSeal,"Production changed during restoration test");
 // Report only restoration paths whose actual assertions completed.
 if(transactionMode){assert.ok(report.atomicRestore?.sidecarsPreserved&&report.atomicRestore?.staleRejected&&report.atomicRestore?.noOp);assert.ok(report.approvalUI?.explicitApproval&&report.approvalUI?.reloadPreserved);}
 if(integratedMode)assert.ok(report.firstUseRestore?.actualOnboarding&&report.firstUseRestore?.admissionPreserved&&report.firstUseRestore?.workoutVisible);
 report.restoreCoverage={atomicTransaction:Boolean(report.atomicRestore?.sidecarsPreserved),explicitApproval:Boolean(report.approvalUI?.explicitApproval),firstUseDevice:Boolean(report.firstUseRestore?.actualOnboarding)};
 report.restoreTested=Object.values(report.restoreCoverage).some(Boolean);
 report.stage="complete";
 report.passed=true;
}finally{
 writeFileSync(out+"/"+browserName+".json",JSON.stringify(report,null,2)+"\n");
 await context.close();
 await browser.close();
}
