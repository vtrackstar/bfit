// Actual Chromium/WebKit IndexedDB. Verified historical package dependencies
// plus exact current repository authority/Personal/nutrition/backup modules.
// No network requests escape the intercepted origin, no production records.
import assert from "node:assert/strict";
import {readFileSync,existsSync,statSync} from "node:fs";
import {resolve,join} from "node:path";
import {chromium,webkit} from "playwright";
const root=resolve("current-guest-source-capture"),repo=resolve("."),origin="https://bfit-app.trainwithbfit.workers.dev",prefix="/bfit/app/";
const browserType=process.env.BFIT_MIGRATION_BROWSER==="webkit"?webkit:chromium;
const browser=await browserType.launch({headless:true});
const account="11111111-1111-4111-8111-111111111111",other="22222222-2222-4222-8222-222222222222";
let count=0;const pass=x=>{count++;console.log("PASS "+x);};
async function pageFor(context){
 await context.route("**/*",async route=>{
  const u=new URL(route.request().url());
  if(u.origin!==origin||!u.pathname.startsWith(prefix))return route.abort();
  const p=u.pathname.slice(prefix.length);if(p==="migration-test.html")return route.fulfill({contentType:"text/html",body:"<!doctype html><title>Local migration test</title>"});
  if(!/^[a-zA-Z0-9_./-]+$/.test(p)||p.split("/").some(s=>s===".."||s==="."))return route.abort();
  const candidates=p.startsWith("technical/")||p==="runtime/guest-record-authority.mjs"?[join(repo,p)]:p.startsWith("nutrition/")?[join(repo,"technical",p),join(root,p)]:[join(root,p),join(repo,p)];
  const file=candidates.find(f=>existsSync(f)&&statSync(f).isFile());if(!file)return route.fulfill({status:404,body:"not found"});
  return route.fulfill({contentType:"text/javascript",body:readFileSync(file)});
 });
 const page=await context.newPage();await page.goto(origin+prefix+"migration-test.html");
 await page.evaluate(async account=>{
  const a=await import("/bfit/app/runtime/guest-record-authority.mjs"),m=await import("/bfit/app/technical/connected-personal/browser-guest-migration.mjs");
  globalThis.a=a;globalThis.target={status:"identity-inspected",accountId:account,identityRevision:1,lifecycle:"active",uploadAuthorized:false,releaseAdmission:false};
  globalThis.inventory={status:"candidate-history-empty",accountId:account,identityRevision:1,consentRevision:0,epoch:1,legacyInventoryVerified:true,legacySnapshotPresent:false,uploadAuthorized:false,releaseAdmission:false};
  globalThis.m=m.createBrowserGuestMigration({enabled:true,readDestination:async()=>structuredClone(target),guestNutritionOwner:"fixture-guest",readMigrationScope:async()=>({status:"scope-verified",subject:"33333333-3333-4333-8333-333333333333",accountId:target.accountId,identityRevision:target.identityRevision,releaseAdmission:false}),readMigrationInventory:async()=>structuredClone(globalThis.inventory),readPersonalDestination:async()=>({status:"verified-personal-history",accountId:target.accountId,identityRevision:target.identityRevision,revision:0,complete:true,rows:[]})});
  globalThis.snapshot=async()=>JSON.stringify(await a.inspectAdmissionFixture(indexedDB));
  globalThis.approve=async()=>{const p=await globalThis.m.preview();if(p.status!=="preview-ready")throw Error("preview not ready");const r=await globalThis.m.review({ticket:p.ticket,selection:{training:true,nutrition:false},explicit:true});if(r.status!=="reviewed-local-only")throw Error("review not ready");return r;};
 },account);
 return page;
}
try{
 const c=await browser.newContext(),page=await pageFor(c);
 assert.equal((await page.evaluate(()=>m.preview())).status,"review-required");
 assert.equal(await page.evaluate(async()=> (await indexedDB.databases()).length),0);pass("missing authority never initialized by migration preview");
 await page.evaluate(async()=>{await a.initializeGuestAuthority(indexedDB,{confirmed:true});});
 const before=await page.evaluate(()=>snapshot());
 const p=await page.evaluate(()=>m.preview());assert.equal(p.status,"preview-ready");assert.equal(p.counts.guideRows,2);
 assert.equal(await page.evaluate(()=>snapshot()),before);pass("production authority fresh guide records preview without mutation");
 await page.evaluate(async()=>{
  const {emptyBundle,encodeBundle,transition}=await import("/bfit/app/technical/nutrition/nutrition-local-adapter.mjs");
  const {note}=await import("/bfit/app/technical/nutrition/nutrition-core.mjs");
  const food=transition(emptyBundle("fixture-guest"),"fixture-guest",0,{type:"diary",action:{type:"add",entry:{id:"fixture-food",date:"2026-12-23",meal:"Lunch",item:note("Fixture meal")}}},{today:"2026-12-23"});
  const n=encodeBundle(food,"fixture-guest");
  const date="2026-12-23T12:00:00.000Z";
  const program={schema:1,id:"program_0001",name:"Fixture training plan",createdAt:date,updatedAt:date,source:{kind:"manual",sourceRowCount:1},sessions:[{id:"session_01",order:0,sourceContext:{phase:null,week:null,day:null,date:null},sourceSessionLabel:"Monday",dayType:"training",sourceRows:[{sourceRow:2,sourceId:null,cells:[],dayType:"training"}],movements:[{id:"movement_01",sourceRow:2,order:0,name:"Squat",sourceMetric:null,executionMetric:"repetitions",target:{sets:{min:1,max:1},reps:{min:5,max:5},metric:"repetitions",rest:null,tempo:null,load:null,loadBasis:null,sideBasis:null}}]}]};
const attempt={id:"attempt_01",programId:program.id,sessionId:"session_01",startedAt:date,completedAt:date,status:"completed",entries:[{movementId:"movement_01",setIndex:0,reps:5,recordedAt:date,belowTarget:false,aboveTarget:false,load:null,loadUnit:null,loadBasis:null,sideBasis:null}],skipped:[],remainingMovementIds:[]};

  const r=await a.mutateGuestAuthority(indexedDB,{expectedRevision:0,decide(s){s.setItem("bfit-personal-programs-v1",JSON.stringify({schema:1,programs:[program]}));s.setItem("bfit-personal-session-history-v1",JSON.stringify({schema:1,attempts:[attempt]}));s.setItem("bfit-nutrition-v1:fixture-guest",n);return {ok:true};}});
  if(!r.ok)throw Error("actual mixed fixture write held");
 });
 const mixed=await page.evaluate(()=>snapshot()),preview=await page.evaluate(()=>m.preview());
 assert.equal(preview.counts.nutritionRows,1);assert.equal(preview.counts.programRows,1);assert.equal(preview.counts.historyRows,1);pass("actual mixed Personal and nutrition authority validated");
 const r=await page.evaluate(p=>m.review({ticket:p.ticket,selection:{training:true,nutrition:true},explicit:true}),preview);
 assert.equal(r.status,"reviewed-local-only");const phrase="fixture-only backup passphrase 2026";
 const generated=await page.evaluate(async ({r,phrase})=>m.createCheckpoint({reviewDigest:r.reviewDigest,passphrase:phrase,explicit:true}),{r,phrase});
 assert.equal(generated.status,"encrypted-checkpoint-generated");assert.equal(generated.savedFileVerified,false);assert(!JSON.stringify(generated.envelope).includes("fixture-guest"));
 assert.equal(await page.evaluate(()=>snapshot()),mixed);pass("existing encrypted backup roundtrip preserves full source and sidecars");
 assert.equal((await page.evaluate(()=>m.reconcilePersonal())).status,"checkpoint-review-required");pass("generated but unopened checkpoint cannot authorize reconciliation");
 assert.equal((await page.evaluate(()=>m.reviewScopedPayload())).status,"checkpoint-review-required");pass("scoped payload cannot bypass unopened backup");
 const fileText=JSON.stringify(generated.envelope,null,2);
 const verify=async(passphrase=phrase,text=fileText)=>page.evaluate(async x=>m.verifyCheckpoint(x),{reviewDigest:r.reviewDigest,fileText:text,passphrase,explicit:true});
 assert.equal((await verify()).status,"checkpoint-bytes-verified");assert.equal((await verify("incorrect fixture passphrase")).status,"checkpoint-review-required");pass("reopened backup bytes verified and wrong passphrase denied");
 assert.equal((await page.evaluate(()=>m.reconcilePersonal())).status,"checkpoint-review-required");
 assert.equal((await verify()).status,"checkpoint-bytes-verified");
 const comparison=await page.evaluate(()=>m.reconcilePersonal());assert.equal(comparison.status,"personal-reconciliation-reviewed");assert.equal(comparison.uploadAuthorized,false);assert.equal(comparison.sourcePreserved,true);pass("verified actual checkpoint enables read-only reconciliation with trusted fixture destination");
 const scoped=await page.evaluate(()=>m.reviewScopedPayload());assert.equal(scoped.status,"scoped-payload-reviewed");assert.equal(scoped.counts.trainingRows,4);assert.equal(scoped.counts.nutritionRows,1);assert.equal(scoped.writerCompatible,false);assert(!Object.hasOwn(scoped,"privatePacket"));assert.equal(await page.evaluate(()=>snapshot()),mixed);pass("actual populated guest source and verified backup prepare both scoped payload digests without exposing records");
 await page.evaluate(()=>inventory.legacySnapshotPresent=true);assert.equal((await page.evaluate(()=>m.reviewScopedPayload())).status,"review-required");await page.evaluate(()=>inventory.legacySnapshotPresent=false);pass("legacy destination presence blocks scoped payload");
 const tampered=structuredClone(generated.envelope);tampered.ciphertext=(tampered.ciphertext[0]==="A"?"B":"A")+tampered.ciphertext.slice(1);
 assert.equal((await verify(phrase,JSON.stringify(tampered))).status,"checkpoint-review-required");pass("modified encrypted backup denied");
 await page.evaluate(other=>target.accountId=other,other);assert.equal((await verify()).status,"checkpoint-review-required");await page.evaluate(account=>target.accountId=account,account);pass("destination switch invalidates checkpoint verification");
 const page2=await c.newPage();await page2.goto(origin+prefix+"migration-test.html");
 await page2.evaluate(async()=>{const a=await import("/bfit/app/runtime/guest-record-authority.mjs"),o=await a.inspectGuestAuthority(indexedDB);const r=await a.mutateGuestAuthority(indexedDB,{expectedRevision:o.snapshot.revision,decide(s){s.setItem("bfit-safety-v1:hold:abcdefghijklmnop",JSON.stringify({version:1,id:"abcdefghijklmnop",source:"first-push-up",scope:"local",day:"2026-12-23"}));return {ok:true};}});if(!r.ok)throw Error("second tab write held");});
 assert.equal((await verify()).status,"checkpoint-review-required");pass("actual second-tab authority change invalidates checkpoint");
 assert.equal((await page.evaluate(()=>m.reconcilePersonal())).status,"checkpoint-review-required");pass("changed local authority invalidates reconciliation");
 assert.equal((await page.evaluate(()=>m.reviewScopedPayload())).status,"checkpoint-review-required");pass("changed local authority invalidates scoped payload");
 const r2=await page.evaluate(()=>approve());await page.evaluate(()=>m.cancel());assert.equal((await page.evaluate(async ({r2,phrase})=>m.createCheckpoint({reviewDigest:r2.reviewDigest,passphrase:phrase,explicit:true}),{r2,phrase})).status,"checkpoint-review-required");pass("canceled review cannot create checkpoint");
 const context2=await browser.newContext(),otherPage=await pageFor(context2);
 assert.equal((await otherPage.evaluate(()=>m.preview())).status,"review-required");assert.equal(await otherPage.evaluate(async()=> (await indexedDB.databases()).length),0);
 await context2.close();pass("separate browser profile has no access to original guest authority");
 const r3=await page.evaluate(()=>approve());await page.evaluate(()=>localStorage.setItem("bfit-unmapped-test-key","fixture"));
 assert.equal((await page.evaluate(async ({r3,phrase})=>m.createCheckpoint({reviewDigest:r3.reviewDigest,passphrase:phrase,explicit:true}),{r3,phrase})).status,"checkpoint-review-required");
 pass("unmapped local evidence holds complete backup");
 await page.evaluate(async account=>{
  localStorage.removeItem("bfit-unmapped-test-key");
  const {createScopedLocalTrainingApply}=await import("/bfit/app/technical/connected-personal/scoped-local-training-apply.mjs");
  const {GUEST_AUTHORITY_ROW_KEYS:K}=await import("/bfit/app/technical/workout-import/guest-authority-snapshot-validator.mjs");
  const {sha256}=await import("/bfit/app/technical/personal-migration/portable-migration.mjs");
  const subject="33333333-3333-4333-8333-333333333333",snapshot=(await a.inspectGuestAuthority(indexedDB)).snapshot,keys=new Set([...K.native,...K.routines,...K.personal]);
  const rows=snapshot.rows.filter(([k])=>keys.has(k)).sort(([x],[y])=>x<y?-1:x>y?1:0),localDigest=await sha256(JSON.stringify(rows));
  const next=structuredClone(rows),entry=next.find(x=>x[0]===K.personal[1]),history=JSON.parse(entry[1]);history.attempts.push({...history.attempts[0],id:"attempt_02"});entry[1]=JSON.stringify(history);
  const raw=JSON.stringify(next),nextDigest=await sha256(raw),historyProofDigest=await sha256("fixture history");
  const intent={account,subject,request:"44444444-4444-4444-8444-444444444444",identityRevision:1,consentRevision:0,epoch:1,sourceDigest:await sha256(JSON.stringify(["bfit-scoped-update-source-v1",historyProofDigest,localDigest])),nextDigest,domain:"training",baseDigest:await sha256("fixture base"),baseRevision:2,historyProofDigest,localDigest,explicit:true};
  const receipt={status:"receipt-verified",subject,account,domain:"training",request:intent.request,sourceDigest:intent.sourceDigest,baseDigest:intent.baseDigest,revision:3,digest:nextDigest,uploadAuthorized:false,releaseAdmission:false};
  globalThis.localScope={status:"scope-verified",accountId:account,subject,identityRevision:1,releaseAdmission:false};
  globalThis.attachment={status:"local-attachment-verified",accountId:account,subject,identityRevision:1,backupVerified:true,releaseAdmission:false};
  globalThis.pending={schema:"bfit-scoped-receipt-v1",intent,receipt};
  globalThis.cloud={accountId:account,subject,domain:"training",revision:3,digest:nextDigest,raw};
  const config={enabled:true,indexedDBRef:indexedDB,readScope:async()=>structuredClone(localScope),readAttachment:async()=>structuredClone(attachment),readPending:async()=>structuredClone(pending),readCloudRevision:async()=>structuredClone(cloud)};
  globalThis.applyBox=createScopedLocalTrainingApply(config);globalThis.disabledApply=createScopedLocalTrainingApply({...config,enabled:false});
 },account);
 const unchanged=await page.evaluate(()=>snapshot());
 assert.equal((await page.evaluate(()=>disabledApply.prepare())).status,"review-required");
 await page.evaluate(()=>attachment.backupVerified=false);assert.equal((await page.evaluate(()=>applyBox.prepare())).status,"review-required");await page.evaluate(()=>attachment.backupVerified=true);
 assert.equal(await page.evaluate(()=>snapshot()),unchanged);pass("local application default off and independently verified attachment required");
 const savedReceipt=await page.evaluate(()=>{const r=pending.receipt;pending.receipt=null;return r;});assert.equal((await page.evaluate(()=>applyBox.prepare())).status,"review-required");await page.evaluate(r=>pending.receipt=r,savedReceipt);
 await page.evaluate(()=>cloud.digest="a".repeat(64));assert.equal((await page.evaluate(()=>applyBox.prepare())).status,"review-required");await page.evaluate(()=>cloud.digest=pending.receipt.digest);
 assert.equal(await page.evaluate(()=>snapshot()),unchanged);pass("missing receipt and wrong cloud revision digest cannot modify local data");
 const plan=await page.evaluate(()=>applyBox.prepare());assert.equal(plan.status,"local-apply-reviewed");assert.equal(plan.counts.attemptsAdded,1);assert.equal(await page.evaluate(()=>snapshot()),unchanged);
 assert.equal((await page.evaluate(d=>applyBox.apply({reviewDigest:d,explicit:false}),plan.reviewDigest)).status,"review-required");pass("additive training preview is read-only and explicit approval required");
 await page2.evaluate(async()=>{const a=await import("/bfit/app/runtime/guest-record-authority.mjs"),o=await a.inspectGuestAuthority(indexedDB);const r=await a.mutateGuestAuthority(indexedDB,{expectedRevision:o.snapshot.revision,decide(s){s.setItem("bfit-safety-v1:hold:abcdefghijklmnox",JSON.stringify({version:1,id:"abcdefghijklmnox",source:"first-push-up",scope:"local",day:"2026-12-23"}));return {ok:true};}});if(!r.ok)throw Error("second tab safety write held");});
 const latest=await page.evaluate(()=>snapshot());assert.equal((await page.evaluate(d=>applyBox.apply({reviewDigest:d,explicit:true}),plan.reviewDigest)).status,"review-required");assert.equal(await page.evaluate(()=>snapshot()),latest);pass("second-tab sidecar change invalidates explicit apply review");
 const fresh=await page.evaluate(()=>applyBox.prepare());assert.equal(fresh.status,"local-apply-reviewed");
 const applied=await page.evaluate(d=>applyBox.apply({reviewDigest:d,explicit:true}),fresh.reviewDigest);assert.equal(applied.status,"local-apply-readback-verified");assert.equal(applied.retirementAuthorized,false);
 const old=JSON.parse(latest).snapshot,now=JSON.parse(await page.evaluate(()=>snapshot())).snapshot,oldRows=new Map(old.rows),newRows=new Map(now.rows);
 assert.equal(now.revision,old.revision+1);assert.equal(JSON.parse(newRows.get("bfit-personal-session-history-v1")).attempts.length,2);
 for(const [k,v] of oldRows)if(k!=="bfit-personal-session-history-v1"&&k!=="bfit-personal-programs-v1")assert.equal(newRows.get(k),v);
 assert(newRows.has("bfit-fixture-receipt:44444444-4444-4444-8444-444444444444"));pass("actual authority commits additive workout and receipt atomically with all sidecars preserved");
 const appliedBytes=await page.evaluate(()=>snapshot());
 assert.equal((await page.evaluate(()=>applyBox.prepare())).status,"local-already-applied");assert.equal((await page.evaluate(d=>applyBox.apply({reviewDigest:d,explicit:true}),fresh.reviewDigest)).status,"review-required");
 assert.equal(await page.evaluate(()=>snapshot()),appliedBytes);assert.equal((await page.evaluate(()=>pending.receipt)).status,"receipt-verified");pass("duplicate local apply held and pending receipt retained");
 await c.close();
 console.log("PASS "+count+" actual "+browserType.name()+" migration checkpoint scenarios; historical dependency capture, exact source authority, no upload");
}finally{await browser.close();}
