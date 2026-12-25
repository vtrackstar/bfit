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
  const {createScopedLocalAttachment}=await import("/bfit/app/technical/connected-personal/scoped-local-attachment.mjs");
  const {createScopedReceiptOutbox}=await import("/bfit/app/technical/connected-personal/scoped-receipt-outbox.mjs");
  const {GUEST_AUTHORITY_ROW_KEYS:K}=await import("/bfit/app/technical/workout-import/guest-authority-snapshot-validator.mjs");
  const {sha256}=await import("/bfit/app/technical/personal-migration/portable-migration.mjs");
  const subject="33333333-3333-4333-8333-333333333333",snapshot=(await a.inspectGuestAuthority(indexedDB)).snapshot,keys=new Set([...K.native,...K.routines,...K.personal]);
  const rows=snapshot.rows.filter(([k])=>keys.has(k)).sort(([x],[y])=>x<y?-1:x>y?1:0),localDigest=await sha256(JSON.stringify(rows));
  const next=structuredClone(rows),entry=next.find(x=>x[0]===K.personal[1]),history=JSON.parse(entry[1]);history.attempts.push({...history.attempts[0],id:"attempt_02"});entry[1]=JSON.stringify(history);
  const raw=JSON.stringify(next),nextDigest=await sha256(raw),historyProofDigest=await sha256("fixture history");
  const intent={account,subject,request:"44444444-4444-4444-8444-444444444444",identityRevision:1,consentRevision:0,epoch:1,sourceDigest:await sha256(JSON.stringify(["bfit-scoped-update-source-v1",historyProofDigest,localDigest])),nextDigest,domain:"training",baseDigest:await sha256("fixture base"),baseRevision:2,historyProofDigest,localDigest,explicit:true};
  const receipt={status:"receipt-verified",subject,account,domain:"training",request:intent.request,sourceDigest:intent.sourceDigest,baseDigest:intent.baseDigest,revision:3,digest:nextDigest,uploadAuthorized:false,releaseAdmission:false};
  globalThis.localScope={status:"scope-verified",accountId:account,subject,identityRevision:1,releaseAdmission:false};
  globalThis.initialProof={status:"initial-attachment-proof-verified",accountId:account,subject,identityRevision:1,request:"55555555-5555-4555-8555-555555555555",sourceRevision:snapshot.revision,sourceDigest:await sha256(JSON.stringify([snapshot.schema,snapshot.revision,snapshot.quarantined,snapshot.rows])),checkpointDigest:await sha256("fixture backup"),trainingDigest:localDigest,backupVerified:true,releaseAdmission:false};
  const ac={enabled:true,indexedDBRef:indexedDB,readScope:async()=>structuredClone(localScope),readInitialProof:async()=>structuredClone(initialProof)};
  globalThis.attachBox=createScopedLocalAttachment(ac);globalThis.reopenAttach=()=>createScopedLocalAttachment(ac);
  globalThis.attachment={backupVerified:true};
  globalThis.pending={schema:"bfit-scoped-receipt-v1",intent,receipt};
  globalThis.receiptMode="valid";const oc={enabled:true,subject,account,indexedDBRef:indexedDB,readScope:async()=>structuredClone(localScope),readReceipt:async()=>receiptMode==="valid"?structuredClone(pending.receipt):null,readAttachment:()=>attachBox.inspect(),retirementEnabled:true};globalThis.outbox=createScopedReceiptOutbox(oc);globalThis.reopenOutbox=()=>createScopedReceiptOutbox(oc);
  globalThis.cloud={accountId:account,subject,domain:"training",revision:3,digest:nextDigest,raw};
  const config={enabled:true,indexedDBRef:indexedDB,readScope:async()=>structuredClone(localScope),readAttachment:async()=>attachment.backupVerified?attachBox.inspect():null,readPending:async()=>structuredClone(pending),readCloudRevision:async()=>structuredClone(cloud)};
  globalThis.applyBox=createScopedLocalTrainingApply(config);globalThis.disabledApply=createScopedLocalTrainingApply({...config,enabled:false});
 },account);
 const preAttach=await page.evaluate(()=>snapshot());
 assert.equal((await page.evaluate(()=>applyBox.prepare())).status,"review-required");assert.equal((await page.evaluate(()=>attachBox.inspect())).status,"review-required");
 await page.evaluate(()=>initialProof.backupVerified=false);assert.equal((await page.evaluate(()=>attachBox.prepare())).status,"review-required");await page.evaluate(()=>initialProof.backupVerified=true);
 assert.equal(await page.evaluate(()=>snapshot()),preAttach);pass("unattached device and unverified initial backup cannot authorize local application");
 const attachmentPlan=await page.evaluate(()=>attachBox.prepare());assert.equal(attachmentPlan.status,"attachment-reviewed");
 assert.equal((await page.evaluate(d=>attachBox.attach({reviewDigest:d,explicit:false}),attachmentPlan.reviewDigest)).status,"review-required");
 await page.evaluate(()=>initialProof.sourceDigest="a".repeat(64));assert.equal((await page.evaluate(d=>attachBox.attach({reviewDigest:d,explicit:true}),attachmentPlan.reviewDigest)).status,"review-required");
 await page.evaluate(async()=>{const {sha256}=await import("/bfit/app/technical/personal-migration/portable-migration.mjs");const s=(await a.inspectGuestAuthority(indexedDB)).snapshot;initialProof.sourceDigest=await sha256(JSON.stringify([s.schema,s.revision,s.quarantined,s.rows]));});
 assert.equal(await page.evaluate(()=>snapshot()),preAttach);pass("attachment requires explicit approval and exact reviewed source");
 const race=await page.evaluate(d=>Promise.all([attachBox.attach({reviewDigest:d,explicit:true}),reopenAttach().attach({reviewDigest:d,explicit:true})]),attachmentPlan.reviewDigest);
 assert.equal(race.filter(x=>x.status==="attachment-readback-verified").length,1);
 const att=await page.evaluate(()=>reopenAttach().inspect());assert.equal(att.status,"local-attachment-verified");assert.equal(att.accountId,account);
 const pre=JSON.parse(preAttach).snapshot,post=JSON.parse(await page.evaluate(()=>snapshot())).snapshot;
 assert.equal(post.revision,pre.revision+1);assert.deepEqual(post.rows.slice(0,-1),pre.rows);pass("atomic attachment race admits one marker and preserves all records");
 await page.evaluate(other=>{localScope.accountId=other;initialProof.accountId=other;},other);
 assert.equal((await page.evaluate(()=>reopenAttach().inspect())).status,"review-required");assert.equal((await page.evaluate(()=>reopenAttach().prepare())).status,"review-required");
 await page.evaluate(account=>{localScope.accountId=account;initialProof.accountId=account;},account);
 assert.equal((await page.evaluate(()=>reopenAttach().inspect())).status,"local-attachment-verified");pass("durable attachment rejects another account even with substituted initial proof");
 const unchanged=await page.evaluate(()=>snapshot());
 assert.equal((await page.evaluate(()=>outbox.reserveNew(pending.intent,true))).status,"reserved-for-single-attempt");
 assert.equal((await page.evaluate(()=>outbox.recover())).status,"receipt-verified-awaiting-local-apply");
 assert.equal((await page.evaluate(()=>outbox.retire({request:pending.intent.request,explicit:true}))).status,"review-required");
 assert.equal((await page.evaluate(()=>outbox.inspect())).status,"receipt-verified-awaiting-local-apply");pass("actual pending receipt cannot retire before durable local application");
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
 assert.equal((await page.evaluate(()=>outbox.retire({request:pending.intent.request,explicit:false}))).status,"review-required");
 await page.evaluate(()=>receiptMode="missing");assert.equal((await page.evaluate(()=>outbox.retire({request:pending.intent.request,explicit:true}))).status,"review-required");await page.evaluate(()=>receiptMode="valid");
 assert.equal((await page.evaluate(()=>reopenOutbox().inspect())).status,"receipt-verified-awaiting-local-apply");pass("retirement requires explicit action and fresh independent receipt");
 await page.evaluate(other=>localScope.accountId=other,other);assert.equal((await page.evaluate(()=>outbox.retire({request:pending.intent.request,explicit:true}))).status,"review-required");await page.evaluate(account=>localScope.accountId=account,account);
 assert.equal((await page.evaluate(()=>reopenOutbox().inspect())).status,"receipt-verified-awaiting-local-apply");pass("wrong account cannot retire exact persisted receipt");
 const retired=await page.evaluate(()=>Promise.all([outbox.retire({request:pending.intent.request,explicit:true}),reopenOutbox().retire({request:pending.intent.request,explicit:true})]));
 assert.equal(retired.filter(v=>v.status==="receipt-retired").length,1);const checkpoint=retired.find(v=>v.status==="receipt-retired").checkpoint;
 assert.equal(checkpoint.revision,3);assert.equal(checkpoint.digest,await page.evaluate(()=>pending.receipt.digest));assert.equal((await page.evaluate(()=>reopenOutbox().inspect())).status,"empty");assert.equal(await page.evaluate(()=>snapshot()),appliedBytes);pass("exact applied checkpoint retires only one pending slot while authority stays intact");
 await page.evaluate(async()=>{
  const {createScopedNutritionAttachment,projectAttachedNutrition}=await import("/bfit/app/technical/connected-personal/scoped-local-nutrition-attachment.mjs");
  const {sha256}=await import("/bfit/app/technical/personal-migration/portable-migration.mjs");
  const s=(await a.inspectGuestAuthority(indexedDB)).snapshot,localOwner="fixture-guest";
  const raw=projectAttachedNutrition(s,localOwner,localScope.subject);
  globalThis.nutritionProof={status:"initial-nutrition-attachment-proof-verified",accountId:localScope.accountId,subject:localScope.subject,identityRevision:1,request:"66666666-6666-4666-8666-666666666666",sourceRevision:s.revision,sourceDigest:await sha256(JSON.stringify([s.schema,s.revision,s.quarantined,s.rows])),checkpointDigest:await sha256("fixture nutrition backup"),nutritionDigest:await sha256(raw),localOwner,backupVerified:true,releaseAdmission:false};
  const cfg={enabled:true,indexedDBRef:indexedDB,readScope:async()=>structuredClone(localScope),readInitialProof:async()=>structuredClone(nutritionProof)};
  globalThis.nutritionAttach=createScopedNutritionAttachment(cfg);globalThis.reopenNutrition=()=>createScopedNutritionAttachment(cfg);globalThis.projectFood=()=>projectAttachedNutrition(s,localOwner,localScope.subject);
 });
 const foodBefore=await page.evaluate(()=>snapshot());
 assert.equal((await page.evaluate(()=>nutritionAttach.inspect())).status,"review-required");
 await page.evaluate(()=>nutritionProof.backupVerified=false);assert.equal((await page.evaluate(()=>nutritionAttach.prepare())).status,"review-required");await page.evaluate(()=>nutritionProof.backupVerified=true);
 assert.equal(await page.evaluate(()=>snapshot()),foodBefore);pass("training attachment does not admit nutrition without its separate proof");
 const projected=JSON.parse(await page.evaluate(()=>projectFood()));const sourceFood=JSON.parse(JSON.parse(foodBefore).snapshot.rows.find(([k])=>k==="bfit-nutrition-v1:fixture-guest")[1]);const mapped=JSON.parse(projected[0][1]);
 assert.equal(projected[0][0],"bfit-nutrition-v1:"+mapped.owner);assert.notEqual(mapped.owner,"fixture-guest");mapped.owner="fixture-guest";mapped.nutrition.owner="fixture-guest";assert.deepEqual(mapped,sourceFood);pass("nutrition projection changes only owner fields and retains original local diary");
 const np=await page.evaluate(()=>nutritionAttach.prepare());assert.equal(np.status,"nutrition-attachment-reviewed");
 assert.equal((await page.evaluate(d=>nutritionAttach.attach({reviewDigest:d,explicit:false}),np.reviewDigest)).status,"review-required");
 await page.evaluate(()=>nutritionProof.localOwner="different-guest");assert.equal((await page.evaluate(()=>nutritionAttach.prepare())).status,"review-required");await page.evaluate(()=>nutritionProof.localOwner="fixture-guest");
 assert.equal(await page.evaluate(()=>snapshot()),foodBefore);pass("nutrition attachment requires exact owner and explicit review");
 const nr=await page.evaluate(d=>Promise.all([nutritionAttach.attach({reviewDigest:d,explicit:true}),reopenNutrition().attach({reviewDigest:d,explicit:true})]),np.reviewDigest);
 assert.equal(nr.filter(x=>x.status==="nutrition-attachment-readback-verified").length,1);
 assert.equal((await page.evaluate(()=>reopenNutrition().inspect())).status,"nutrition-attachment-verified");
 const nAfter=JSON.parse(await page.evaluate(()=>snapshot())).snapshot,nBefore=JSON.parse(foodBefore).snapshot;assert.equal(nAfter.revision,nBefore.revision+1);assert.deepEqual(nAfter.rows.slice(0,-1),nBefore.rows);pass("nutrition attachment commits one marker without rekeying or altering local records");
 await page.evaluate(other=>{localScope.accountId=other;nutritionProof.accountId=other;},other);
 assert.equal((await page.evaluate(()=>reopenNutrition().inspect())).status,"review-required");assert.equal((await page.evaluate(()=>reopenNutrition().prepare())).status,"review-required");
 await page.evaluate(account=>{localScope.accountId=account;nutritionProof.accountId=account;},account);
 assert.equal((await page.evaluate(()=>reopenNutrition().inspect())).status,"nutrition-attachment-verified");assert.equal((await page.evaluate(()=>reopenAttach().inspect())).status,"local-attachment-verified");pass("separate attachment markers reject foreign scope and retain training binding");
 await page.evaluate(async()=>{
  const {createScopedLocalNutritionApply}=await import("/bfit/app/technical/connected-personal/scoped-local-nutrition-apply.mjs");
  const {createScopedReceiptOutbox}=await import("/bfit/app/technical/connected-personal/scoped-receipt-outbox.mjs");
  const {projectAttachedNutrition}=await import("/bfit/app/technical/connected-personal/scoped-local-nutrition-attachment.mjs");
  const {sha256}=await import("/bfit/app/technical/personal-migration/portable-migration.mjs");
  const {transition,encodeBundle}=await import("/bfit/app/technical/nutrition/nutrition-local-adapter.mjs");
  const {note}=await import("/bfit/app/technical/nutrition/nutrition-core.mjs");
  const s=(await a.inspectGuestAuthority(indexedDB)).snapshot,att=await nutritionAttach.inspect(),subject=localScope.subject,account=localScope.accountId;
  const raw=projectAttachedNutrition(s,att.localOwner,subject),localDigest=await sha256(raw),[key,bytes]=JSON.parse(raw)[0],base=JSON.parse(bytes);
  const next=transition(base,subject,base.revision,{type:"diary",action:{type:"add",entry:{id:"fixture-nutrition-sync",date:"2026-12-23",meal:"Dinner",item:note("Fixture synchronized dinner")}}},{today:"2026-12-23"});
  const cloudRaw=JSON.stringify([[key,encodeBundle(next,subject)]]),nextDigest=await sha256(cloudRaw),historyProofDigest=await sha256("fixture food history");
  const intent={account,subject,request:"77777777-7777-4777-8777-777777777777",identityRevision:1,consentRevision:0,epoch:1,sourceDigest:await sha256(JSON.stringify(["bfit-scoped-update-source-v1",historyProofDigest,localDigest])),nextDigest,domain:"nutrition",baseDigest:await sha256("fixture food base"),baseRevision:2,historyProofDigest,localDigest,explicit:true};
  const receipt={status:"receipt-verified",subject,account,domain:"nutrition",request:intent.request,sourceDigest:intent.sourceDigest,baseDigest:intent.baseDigest,revision:3,digest:nextDigest,uploadAuthorized:false,releaseAdmission:false};
  globalThis.foodPending={schema:"bfit-scoped-receipt-v1",intent,receipt};
  globalThis.foodCloud={accountId:account,subject,domain:"nutrition",revision:3,digest:nextDigest,raw:cloudRaw};
  globalThis.foodAttachmentEnabled=true;globalThis.foodReceiptMode="valid";
  const rc={enabled:true,subject,account,indexedDBRef:indexedDB,readScope:async()=>structuredClone(localScope),readReceipt:async()=>foodReceiptMode==="valid"?structuredClone(foodPending.receipt):null,readNutritionAttachment:async()=>foodAttachmentEnabled?nutritionAttach.inspect():null,nutritionRetirementEnabled:true};
  globalThis.foodOutbox=createScopedReceiptOutbox(rc);globalThis.reopenFoodOutbox=()=>createScopedReceiptOutbox(rc);globalThis.trainingOnlyOutbox=createScopedReceiptOutbox({...rc,nutritionRetirementEnabled:false,retirementEnabled:true,readAttachment:()=>attachBox.inspect()});
  const cfg={enabled:true,indexedDBRef:indexedDB,readScope:async()=>structuredClone(localScope),readAttachment:async()=>foodAttachmentEnabled?nutritionAttach.inspect():null,readPending:async()=>structuredClone(foodPending),readCloudRevision:async()=>structuredClone(foodCloud)};
  globalThis.foodApply=createScopedLocalNutritionApply(cfg);globalThis.reopenFoodApply=()=>createScopedLocalNutritionApply(cfg);globalThis.offFoodApply=createScopedLocalNutritionApply({...cfg,enabled:false});
 });
 const foodSource=await page.evaluate(()=>snapshot());
 assert.equal((await page.evaluate(()=>offFoodApply.prepare())).status,"review-required");await page.evaluate(()=>foodAttachmentEnabled=false);assert.equal((await page.evaluate(()=>foodApply.prepare())).status,"review-required");await page.evaluate(()=>foodAttachmentEnabled=true);assert.equal(await page.evaluate(()=>snapshot()),foodSource);pass("nutrition apply default off and independent durable attachment required");
 const foodReceipt=await page.evaluate(()=>{const r=foodPending.receipt;foodPending.receipt=null;return r;});assert.equal((await page.evaluate(()=>foodApply.prepare())).status,"review-required");await page.evaluate(r=>foodPending.receipt=r,foodReceipt);
 await page.evaluate(()=>foodCloud.digest="a".repeat(64));assert.equal((await page.evaluate(()=>foodApply.prepare())).status,"review-required");await page.evaluate(()=>foodCloud.digest=foodPending.receipt.digest);assert.equal(await page.evaluate(()=>snapshot()),foodSource);pass("nutrition apply requires exact verified receipt and cloud digest");
 assert.equal((await page.evaluate(()=>foodOutbox.reserveNew(foodPending.intent,true))).status,"reserved-for-single-attempt");
 assert.equal((await page.evaluate(()=>foodOutbox.recover())).status,"receipt-verified-awaiting-local-apply");
 assert.equal((await page.evaluate(()=>foodOutbox.retire({request:foodPending.intent.request,explicit:true}))).status,"review-required");
 assert.equal((await page.evaluate(()=>trainingOnlyOutbox.retire({request:foodPending.intent.request,explicit:true}))).status,"review-required");pass("nutrition pending receipt requires local apply and separate retirement opt-in");
 const foodPlan=await page.evaluate(()=>foodApply.prepare());assert.equal(foodPlan.status,"local-apply-reviewed");assert.equal(foodPlan.counts.diaryEntriesAdded,1);assert.equal((await page.evaluate(d=>foodApply.apply({reviewDigest:d,explicit:false}),foodPlan.reviewDigest)).status,"review-required");assert.equal(await page.evaluate(()=>snapshot()),foodSource);pass("nutrition append preview requires explicit approval");
 await page2.evaluate(async()=>{const a=await import("/bfit/app/runtime/guest-record-authority.mjs"),o=await a.inspectGuestAuthority(indexedDB);const r=await a.mutateGuestAuthority(indexedDB,{expectedRevision:o.snapshot.revision,decide(s){s.setItem("bfit-safety-v1:hold:abcdefghijklmnoy",JSON.stringify({version:1,id:"abcdefghijklmnoy",source:"first-push-up",scope:"local",day:"2026-12-23"}));return {ok:true};}});if(!r.ok)throw Error("second tab safety write held");});
 const foodLatest=await page.evaluate(()=>snapshot());assert.equal((await page.evaluate(d=>foodApply.apply({reviewDigest:d,explicit:true}),foodPlan.reviewDigest)).status,"review-required");assert.equal(await page.evaluate(()=>snapshot()),foodLatest);pass("second tab activity invalidates nutrition application review");
 const freshFood=await page.evaluate(()=>foodApply.prepare());assert.equal(freshFood.status,"local-apply-reviewed");
 const foodApplied=await page.evaluate(d=>foodApply.apply({reviewDigest:d,explicit:true}),freshFood.reviewDigest);assert.equal(foodApplied.status,"local-apply-readback-verified");assert.equal(foodApplied.retirementAuthorized,false);
 const f0=JSON.parse(foodLatest).snapshot,f1=JSON.parse(await page.evaluate(()=>snapshot())).snapshot,fr0=new Map(f0.rows),fr1=new Map(f1.rows);
 assert.equal(f1.revision,f0.revision+1);for(const [k,v] of fr0)if(k!=="bfit-nutrition-v1:fixture-guest")assert.equal(fr1.get(k),v);
 const beforeFood=JSON.parse(fr0.get("bfit-nutrition-v1:fixture-guest")),afterFood=JSON.parse(fr1.get("bfit-nutrition-v1:fixture-guest"));
 assert.equal(afterFood.owner,"fixture-guest");assert.equal(afterFood.nutrition.owner,"fixture-guest");assert.equal(afterFood.nutrition.diary.entries.length,beforeFood.nutrition.diary.entries.length+1);assert.deepEqual(afterFood.nutrition.diary.entries.slice(0,-1),beforeFood.nutrition.diary.entries);assert.equal([...fr1.keys()].filter(k=>k.startsWith("bfit-nutrition-v1:")).length,1);assert(fr1.has("bfit-fixture-receipt:77777777-7777-4777-8777-777777777777"));pass("actual nutrition apply keeps original guest owner and all unrelated records");
 const foodAppliedBytes=await page.evaluate(()=>snapshot());assert.equal((await page.evaluate(()=>reopenFoodApply().prepare())).status,"local-already-applied");assert.equal((await page.evaluate(d=>foodApply.apply({reviewDigest:d,explicit:true}),freshFood.reviewDigest)).status,"review-required");assert.equal(await page.evaluate(()=>snapshot()),foodAppliedBytes);pass("nutrition local receipt prevents duplicate application");
 await page.evaluate(()=>foodReceiptMode="missing");assert.equal((await page.evaluate(()=>foodOutbox.retire({request:foodPending.intent.request,explicit:true}))).status,"review-required");await page.evaluate(()=>foodReceiptMode="valid");
 assert.equal((await page.evaluate(()=>foodOutbox.retire({request:foodPending.intent.request,explicit:false}))).status,"review-required");pass("nutrition retirement requires fresh server receipt and explicit action");
 await page.evaluate(()=>foodAttachmentEnabled=false);assert.equal((await page.evaluate(()=>foodOutbox.retire({request:foodPending.intent.request,explicit:true}))).status,"review-required");await page.evaluate(()=>foodAttachmentEnabled=true);
 await page.evaluate(other=>localScope.accountId=other,other);assert.equal((await page.evaluate(()=>foodOutbox.retire({request:foodPending.intent.request,explicit:true}))).status,"review-required");await page.evaluate(account=>localScope.accountId=account,account);
 assert.equal((await page.evaluate(()=>reopenFoodOutbox().inspect())).status,"receipt-verified-awaiting-local-apply");pass("missing nutrition attachment or foreign scope retains pending receipt");
 const foodRetired=await page.evaluate(()=>Promise.all([foodOutbox.retire({request:foodPending.intent.request,explicit:true}),reopenFoodOutbox().retire({request:foodPending.intent.request,explicit:true})]));
 assert.equal(foodRetired.filter(v=>v.status==="receipt-retired").length,1);const fc=foodRetired.find(v=>v.status==="receipt-retired").checkpoint;
 assert.equal(fc.domain,"nutrition");assert.equal(fc.revision,3);assert.equal(fc.digest,await page.evaluate(()=>foodPending.receipt.digest));assert.equal((await page.evaluate(()=>reopenFoodOutbox().inspect())).status,"empty");assert.equal(await page.evaluate(()=>snapshot()),foodAppliedBytes);pass("nutrition checkpoint retires exactly one slot without modifying authority");

 // Actual authority, durable attachment and independently reopened encrypted
 // scoped bytes. The revoked consent and cloud checkpoint are fixture readers.
 await page.evaluate(async()=>{
  const {createScopedRecoveryBackup}=await import("/bfit/app/technical/connected-personal/scoped-recovery-backup.mjs");
  const {reviewMatchingRecoveryHead}=await import("/bfit/app/technical/connected-personal/scoped-recovery-match.mjs");
  const {sha256}=await import("/bfit/app/technical/personal-migration/portable-migration.mjs");
  const {GUEST_AUTHORITY_ROW_KEYS:K}=await import("/bfit/app/technical/workout-import/guest-authority-snapshot-validator.mjs");
  const s=(await a.inspectGuestAuthority(indexedDB)).snapshot,keys=new Set([...K.native,...K.routines,...K.personal]);
  const raw=JSON.stringify(s.rows.filter(([k])=>keys.has(k)).sort(([x],[y])=>x<y?-1:x>y?1:0));
  globalThis.recoveryPoints={nutrition:{accountId:localScope.accountId,subject:localScope.subject,domain:"nutrition",revision:foodCloud.revision,digest:foodCloud.digest},training:{accountId:localScope.accountId,subject:localScope.subject,domain:"training",revision:2,digest:await sha256(raw)}};
  globalThis.recoveryEpoch=2;
  globalThis.recoveryConsent=domain=>({status:"scope-consent-verified",accountId:localScope.accountId,subject:localScope.subject,domain,identityRevision:localScope.identityRevision,revision:recoveryEpoch,epoch:recoveryEpoch,enabled:false,lifecycle:"active",releaseAdmission:false});
  globalThis.recoveryBox=(domain,enabled=true)=>createScopedRecoveryBackup({enabled,domain,readScope:async()=>structuredClone(localScope),readConsent:async()=>recoveryConsent(domain),readAttachment:async()=>domain==="nutrition"?nutritionAttach.inspect():attachBox.inspect(),readCheckpoint:async()=>structuredClone(recoveryPoints[domain])});
  globalThis.recoveryPhrase="fixture scoped recovery only 2026";
  globalThis.verifyRecovery=(domain,file,phrase=recoveryPhrase,explicit=true)=>recoveryBox(domain).verify({explicit,fileText:file,passphrase:phrase});
  globalThis.matchRecovery=async(domain,file)=>{const v=await verifyRecovery(domain,file);if(v.status!=="scoped-recovery-backup-verified")return v;
   const k=recoveryPoints[domain],head={status:"recovery-head-reviewed",...k,identityRevision:localScope.identityRevision,scopeRevision:recoveryEpoch,scopeEpoch:recoveryEpoch,consentAuthorized:false,uploadAuthorized:false,releaseAdmission:false};
   return reviewMatchingRecoveryHead({enabled:true,explicit:true,domain,readScope:async()=>structuredClone(localScope),readConsent:async()=>recoveryConsent(domain),readRecoveryHead:async()=>head,readAttachment:async()=>v.attachment,readBackup:async()=>v.backup,readCheckpoint:async()=>v.checkpoint,readLocal:async()=>v.local});
  };
 });
 const recoveryBefore=await page.evaluate(()=>snapshot());
 assert.equal((await page.evaluate(()=>recoveryBox("nutrition",false).create({explicit:true,passphrase:recoveryPhrase}))).status,"review-required");
 assert.equal((await page.evaluate(()=>recoveryBox("nutrition").create({explicit:false,passphrase:recoveryPhrase}))).status,"review-required");pass("scoped browser recovery backup defaults off and requires explicit choice");
 const files={};
 for(const domain of ["training","nutrition"]){
  const v=await page.evaluate(domain=>recoveryBox(domain).create({explicit:true,passphrase:recoveryPhrase}),domain);
  assert.equal(v.status,"scoped-recovery-backup-created");assert.equal(v.savedFileVerified,false);assert(!JSON.stringify(v.envelope).includes("fixture-guest"));
  files[domain]=JSON.stringify(v.envelope);
  const verified=await page.evaluate(({domain,file})=>verifyRecovery(domain,file),{domain,file:files[domain]});assert.equal(verified.status,"scoped-recovery-backup-verified");assert.equal(verified.backup.backupDigest,v.envelopeDigest);assert.equal(verified.local.domain,domain);assert.equal(verified.local.digest,verified.checkpoint.digest);
  const matched=await page.evaluate(({domain,file})=>matchRecovery(domain,file),{domain,file:files[domain]});assert.equal(matched.status,"matching-recovery-reviewed");assert.equal(matched.consentAuthorized,false);
 }
 assert.equal(await page.evaluate(()=>snapshot()),recoveryBefore);pass("both actual IndexedDB scope projections reopen encrypted bytes and feed matching recovery review without mutation");
 assert.equal((await page.evaluate(file=>verifyRecovery("nutrition",file,"wrong recovery passphrase"),files.nutrition)).status,"review-required");
 assert.equal((await page.evaluate(file=>verifyRecovery("nutrition",file),files.training)).status,"review-required");
 await page.evaluate(other=>localScope.accountId=other,other);
 assert.equal((await page.evaluate(file=>verifyRecovery("nutrition",file),files.nutrition)).status,"review-required");
 await page.evaluate(account=>localScope.accountId=account,account);
 assert.equal(await page.evaluate(()=>snapshot()),recoveryBefore);pass("wrong passphrase, foreign domain and switched account cannot verify recovery bytes");

 // Change only the trusted consent cycle, leaving identical local bytes.
 // Earlier encrypted files must not become current proof just because the
 // records and digests are still the same.
 await page.evaluate(()=>recoveryEpoch=4);
 assert.equal((await page.evaluate(file=>verifyRecovery("nutrition",file),files.nutrition)).status,"review-required");
 const repeated=await page.evaluate(()=>recoveryBox("nutrition").create({explicit:true,passphrase:recoveryPhrase}));assert.equal(repeated.status,"scoped-recovery-backup-created");
 const repeatFile=JSON.stringify(repeated.envelope),repeatProof=await page.evaluate(file=>verifyRecovery("nutrition",file),repeatFile);assert.equal(repeatProof.status,"scoped-recovery-backup-verified");assert.equal(repeatProof.backup.scopeEpoch,4);assert.equal(repeatProof.backup.identityRevision,await page.evaluate(()=>localScope.identityRevision));assert.equal(repeatProof.backup.backupDigest,repeated.envelopeDigest);
 const repeatReview=await page.evaluate(file=>matchRecovery("nutrition",file),repeatFile);assert.equal(repeatReview.status,"matching-recovery-reviewed");assert.equal(repeatReview.scopeEpoch,4);assert.equal(repeatReview.consentAuthorized,false);
 assert.equal(await page.evaluate(()=>snapshot()),recoveryBefore);pass("second-cycle encrypted recovery requires fresh epoch-bound backup despite unchanged IndexedDB bytes");
 await page.evaluate(()=>recoveryEpoch=2);
 assert.equal((await page.evaluate(file=>verifyRecovery("nutrition",file),repeatFile)).status,"review-required");
 assert.equal((await page.evaluate(file=>verifyRecovery("nutrition",file),files.nutrition)).status,"scoped-recovery-backup-verified");assert.equal(await page.evaluate(()=>snapshot()),recoveryBefore);pass("cross-cycle backup verification cannot silently roll consent forward or backward");

 await page2.evaluate(async()=>{const a=await import("/bfit/app/runtime/guest-record-authority.mjs"),o=await a.inspectGuestAuthority(indexedDB);const key="bfit-safety-v1:hold:abcdefghijklmnof";if(o.snapshot.rows.some(([k])=>k===key))throw Error("recovery race fixture key already exists");const r=await a.mutateGuestAuthority(indexedDB,{expectedRevision:o.snapshot.revision,decide(s){s.setItem(key,JSON.stringify({version:1,id:"abcdefghijklmnof",source:"first-push-up",scope:"local",day:"2026-12-23"}));return {ok:true};}});if(!r.ok||r.revision!==o.snapshot.revision+1)throw Error("recovery race fixture failed to advance revision");});
 const recoveryAfter=await page.evaluate(()=>snapshot());assert.notEqual(recoveryAfter,recoveryBefore);
 assert.equal((await page.evaluate(file=>verifyRecovery("nutrition",file),files.nutrition)).status,"review-required");assert.equal(await page.evaluate(()=>snapshot()),recoveryAfter);pass("second tab authority change invalidates old encrypted recovery checkpoint");


 // Epoch-five receipt, actual IndexedDB and local CAS; injected cloud proof.
 await page.evaluate(async()=>{
  const {createScopedLocalNutritionApply}=await import("/bfit/app/technical/connected-personal/scoped-local-nutrition-apply.mjs");
  const {createScopedReceiptOutbox}=await import("/bfit/app/technical/connected-personal/scoped-receipt-outbox.mjs");
  const {projectAttachedNutrition}=await import("/bfit/app/technical/connected-personal/scoped-local-nutrition-attachment.mjs");
  const {sha256}=await import("/bfit/app/technical/personal-migration/portable-migration.mjs");
  const {transition,encodeBundle}=await import("/bfit/app/technical/nutrition/nutrition-local-adapter.mjs");
  const {note}=await import("/bfit/app/technical/nutrition/nutrition-core.mjs");
  const s=(await a.inspectGuestAuthority(indexedDB)).snapshot,att=await nutritionAttach.inspect(),subject=localScope.subject,account=localScope.accountId;
  const raw=projectAttachedNutrition(s,att.localOwner,subject),localDigest=await sha256(raw),[key,bytes]=JSON.parse(raw)[0],base=JSON.parse(bytes);
  const next=transition(base,subject,base.revision,{type:"diary",action:{type:"add",entry:{id:"fixture-nutrition-restored-sync",date:"2026-12-23",meal:"Dinner",item:note("Restored scope dinner")}}},{today:"2026-12-23"});
  const cloudRaw=JSON.stringify([[key,encodeBundle(next,subject)]]),nextDigest=await sha256(cloudRaw),historyProofDigest=await sha256("restored food history");
  globalThis.restoredConsent={status:"scope-consent-verified",accountId:account,subject,domain:"nutrition",identityRevision:1,revision:5,epoch:5,enabled:true,lifecycle:"active",releaseAdmission:false};
  const intent={account,subject,request:"88888888-8888-4888-8888-888888888888",identityRevision:1,consentRevision:0,epoch:1,sourceDigest:await sha256(JSON.stringify(["bfit-scoped-update-source-v1",historyProofDigest,localDigest])),nextDigest,domain:"nutrition",baseDigest:localDigest,baseRevision:3,historyProofDigest,localDigest,scopeEpoch:5,explicit:true};
  globalThis.restoredIntent=intent;
  globalThis.restoredReceipt={status:"receipt-verified",subject,account,domain:"nutrition",request:intent.request,sourceDigest:intent.sourceDigest,baseDigest:intent.baseDigest,revision:4,digest:nextDigest,scopeEpoch:5,uploadAuthorized:false,releaseAdmission:false};
  globalThis.restoredCloud={accountId:account,subject,domain:"nutrition",revision:4,digest:nextDigest,raw:cloudRaw,scopeRevision:5,scopeEpoch:5};
  const rc={enabled:true,subject,account,indexedDBRef:indexedDB,readScope:async()=>structuredClone(localScope),readConsent:async()=>structuredClone(restoredConsent),readReceipt:async()=>structuredClone(restoredReceipt),readNutritionAttachment:()=>nutritionAttach.inspect(),nutritionRetirementEnabled:true};
  globalThis.restoredBox=createScopedReceiptOutbox(rc);globalThis.reopenRestoredBox=()=>createScopedReceiptOutbox(rc);globalThis.noConsentBox=createScopedReceiptOutbox({...rc,readConsent:undefined});
  const cfg={enabled:true,indexedDBRef:indexedDB,readScope:async()=>structuredClone(localScope),readConsent:rc.readConsent,readAttachment:()=>nutritionAttach.inspect(),readPending:()=>restoredBox.readPending(),readCloudRevision:async()=>structuredClone(restoredCloud)};
  globalThis.restoredApply=createScopedLocalNutritionApply(cfg);globalThis.reopenRestoredApply=()=>createScopedLocalNutritionApply(cfg);
 });
 const restoredBefore=await page.evaluate(()=>snapshot());
 assert.equal((await page.evaluate(()=>noConsentBox.reserveNew(restoredIntent,true))).status,"review-required");
 assert.equal((await page.evaluate(()=>restoredBox.reserveNew({...restoredIntent,scopeEpoch:3},true))).status,"review-required");
 assert.equal((await page.evaluate(()=>restoredBox.reserveNew(restoredIntent,true))).status,"reserved-for-single-attempt");
 await page.evaluate(()=>restoredReceipt.scopeEpoch=3);assert.equal((await page.evaluate(()=>restoredBox.recover())).status,"review-required");
 await page.evaluate(()=>restoredReceipt.scopeEpoch=5);assert.equal((await page.evaluate(()=>reopenRestoredBox().recover())).status,"receipt-verified-awaiting-local-apply");
 const restoredPlan=await page.evaluate(()=>restoredApply.prepare());assert.equal(restoredPlan.status,"local-apply-reviewed");
 await page.evaluate(()=>{restoredConsent.revision=6;restoredConsent.epoch=6;restoredConsent.enabled=false;});
 assert.equal((await page.evaluate(d=>restoredApply.apply({reviewDigest:d,explicit:true}),restoredPlan.reviewDigest)).status,"review-required");
 assert.equal((await page.evaluate(()=>restoredBox.recover())).status,"review-required");
 assert.equal((await page.evaluate(()=>restoredBox.retire({request:restoredIntent.request,explicit:true}))).status,"review-required");
 assert.equal(await page.evaluate(()=>snapshot()),restoredBefore);pass("restored consent outbox and local apply hold on revoked or stale epoch without discarding pending receipt");
 // Fixture-only restoration of the prior observation.
 await page.evaluate(()=>{restoredConsent.revision=5;restoredConsent.epoch=5;restoredConsent.enabled=true;restoredCloud.scopeEpoch=3;});
 assert.equal((await page.evaluate(()=>restoredApply.prepare())).status,"review-required");
 await page.evaluate(()=>restoredCloud.scopeEpoch=5);
 const restoredFresh=await page.evaluate(()=>restoredApply.prepare());assert.equal(restoredFresh.status,"local-apply-reviewed");
 assert.equal((await page.evaluate(d=>restoredApply.apply({reviewDigest:d,explicit:true}),restoredFresh.reviewDigest)).status,"local-apply-readback-verified");
 const restored0=JSON.parse(restoredBefore).snapshot,restored1=JSON.parse(await page.evaluate(()=>snapshot())).snapshot,restoredMap=new Map(restored1.rows);
 assert.equal(restored1.revision,restored0.revision+1);for(const [k,v] of restored0.rows)if(k!=="bfit-nutrition-v1:fixture-guest")assert.equal(restoredMap.get(k),v);
 assert.equal(JSON.parse(restoredMap.get("bfit-fixture-receipt:88888888-8888-4888-8888-888888888888")).action.endsWith(",5]"),true);
 assert.equal((await page.evaluate(()=>reopenRestoredApply().prepare())).status,"local-already-applied");
 const restoredAppliedBytes=await page.evaluate(()=>snapshot());assert.equal((await page.evaluate(()=>reopenRestoredBox().retire({request:restoredIntent.request,explicit:true}))).status,"receipt-retired");
 assert.equal((await page.evaluate(()=>restoredBox.inspect())).status,"empty");assert.equal(await page.evaluate(()=>snapshot()),restoredAppliedBytes);pass("restored epoch nutrition applies exactly once and retires only after version-bound durable marker and receipt");


 // Restored training uses the same pending slot, independent consent and
 // existing durable attachment. Nutrition remains untouched.
 await page.evaluate(async()=>{
  const {createScopedLocalTrainingApply}=await import("/bfit/app/technical/connected-personal/scoped-local-training-apply.mjs");
  const {createScopedReceiptOutbox}=await import("/bfit/app/technical/connected-personal/scoped-receipt-outbox.mjs");
  const {GUEST_AUTHORITY_ROW_KEYS:K}=await import("/bfit/app/technical/workout-import/guest-authority-snapshot-validator.mjs");
  const {sha256}=await import("/bfit/app/technical/personal-migration/portable-migration.mjs");
  const s=(await a.inspectGuestAuthority(indexedDB)).snapshot,{subject,accountId:account}=localScope,keys=new Set([...K.native,...K.routines,...K.personal]);
  const rows=s.rows.filter(([k])=>keys.has(k)).sort(([x],[y])=>x<y?-1:x>y?1:0),localDigest=await sha256(JSON.stringify(rows));
  const next=structuredClone(rows),entry=next.find(x=>x[0]===K.personal[1]),history=JSON.parse(entry[1]);history.attempts.push({...history.attempts[0],id:"attempt_restored_03"});entry[1]=JSON.stringify(history);
  const raw=JSON.stringify(next),nextDigest=await sha256(raw),historyProofDigest=await sha256("restored training history");
  globalThis.trainingConsent={status:"scope-consent-verified",accountId:account,subject,domain:"training",identityRevision:1,revision:3,epoch:3,enabled:true,lifecycle:"active",releaseAdmission:false};
  const intent={account,subject,request:"99999999-9999-4999-8999-999999999999",identityRevision:1,consentRevision:0,epoch:1,sourceDigest:await sha256(JSON.stringify(["bfit-scoped-update-source-v1",historyProofDigest,localDigest])),nextDigest,domain:"training",baseDigest:localDigest,baseRevision:3,historyProofDigest,localDigest,scopeEpoch:3,explicit:true};
  globalThis.trainingIntent=intent;
  globalThis.trainingReceipt={status:"receipt-verified",subject,account,domain:"training",request:intent.request,sourceDigest:intent.sourceDigest,baseDigest:intent.baseDigest,revision:4,digest:nextDigest,scopeEpoch:3,uploadAuthorized:false,releaseAdmission:false};
  globalThis.trainingCloud={accountId:account,subject,domain:"training",revision:4,digest:nextDigest,raw,scopeRevision:3,scopeEpoch:3};
  const rc={enabled:true,subject,account,indexedDBRef:indexedDB,readScope:async()=>structuredClone(localScope),readConsent:async()=>structuredClone(trainingConsent),readReceipt:async()=>structuredClone(trainingReceipt),readAttachment:()=>attachBox.inspect(),retirementEnabled:true};
  globalThis.restoredTrainingBox=createScopedReceiptOutbox(rc);globalThis.reopenRestoredTrainingBox=()=>createScopedReceiptOutbox(rc);
  const cfg={enabled:true,indexedDBRef:indexedDB,readScope:rc.readScope,readConsent:rc.readConsent,readAttachment:rc.readAttachment,readPending:()=>restoredTrainingBox.readPending(),readCloudRevision:async()=>structuredClone(trainingCloud)};
  globalThis.restoredTrainingApply=createScopedLocalTrainingApply(cfg);globalThis.reopenRestoredTrainingApply=()=>createScopedLocalTrainingApply(cfg);
 });
 const restoredTrainingBefore=await page.evaluate(()=>snapshot());
 assert.equal((await page.evaluate(()=>restoredTrainingBox.reserveNew(pending.intent,true))).status,"review-required");
 await page.evaluate(()=>trainingConsent.domain="nutrition");assert.equal((await page.evaluate(()=>restoredTrainingBox.reserveNew(trainingIntent,true))).status,"review-required");await page.evaluate(()=>trainingConsent.domain="training");
 assert.equal((await page.evaluate(()=>restoredTrainingBox.reserveNew(trainingIntent,true))).status,"reserved-for-single-attempt");
 assert.equal((await page.evaluate(()=>reopenRestoredTrainingBox().recover())).status,"receipt-verified-awaiting-local-apply");
 const restoredTrainingPlan=await page.evaluate(()=>restoredTrainingApply.prepare());assert.equal(restoredTrainingPlan.status,"local-apply-reviewed");assert.equal(restoredTrainingPlan.counts.attemptsAdded,1);
 await page.evaluate(()=>trainingConsent.identityRevision=2);
 assert.equal((await page.evaluate(d=>restoredTrainingApply.apply({reviewDigest:d,explicit:true}),restoredTrainingPlan.reviewDigest)).status,"review-required");
 await page.evaluate(()=>trainingConsent.identityRevision=1);
 await page.evaluate(()=>{trainingConsent.revision=5;trainingConsent.epoch=5;});
 assert.equal((await page.evaluate(()=>restoredTrainingBox.recover())).status,"review-required");
 assert.equal((await page.evaluate(()=>restoredTrainingApply.prepare())).status,"review-required");
 assert.equal(await page.evaluate(()=>snapshot()),restoredTrainingBefore);pass("restored training holds legacy intent, wrong domain and identity or later consent cycle");
 // Reset fixture evidence only; no actual consent rollback path.
 await page.evaluate(()=>{trainingConsent.revision=3;trainingConsent.epoch=3;trainingCloud.scopeRevision=5;});
 assert.equal((await page.evaluate(()=>restoredTrainingApply.prepare())).status,"review-required");
 await page.evaluate(()=>trainingCloud.scopeRevision=3);
 const restoredTrainingFresh=await page.evaluate(()=>restoredTrainingApply.prepare());assert.equal(restoredTrainingFresh.status,"local-apply-reviewed");
 const trainingRace=await page.evaluate(d=>Promise.all([restoredTrainingApply.apply({reviewDigest:d,explicit:true}),reopenRestoredTrainingApply().apply({reviewDigest:d,explicit:true})]),restoredTrainingFresh.reviewDigest);
 assert.equal(trainingRace.filter(x=>x.status==="local-apply-readback-verified").length,1);
 const rt0=JSON.parse(restoredTrainingBefore).snapshot,rt1=JSON.parse(await page.evaluate(()=>snapshot())).snapshot,rtmap=new Map(rt1.rows);
 assert.equal(rt1.revision,rt0.revision+1);
 for(const [k,v] of rt0.rows)if(k!=="bfit-personal-session-history-v1")assert.equal(rtmap.get(k),v);
 const priorAttempts=JSON.parse(new Map(rt0.rows).get("bfit-personal-session-history-v1")).attempts,newAttempts=JSON.parse(rtmap.get("bfit-personal-session-history-v1")).attempts;
 assert.equal(newAttempts.length,priorAttempts.length+1);assert.deepEqual(newAttempts.slice(0,-1),priorAttempts);
 assert.equal(JSON.parse(rtmap.get("bfit-fixture-receipt:99999999-9999-4999-8999-999999999999")).action.endsWith(",3]"),true);
 assert.equal((await page.evaluate(()=>reopenRestoredTrainingApply().prepare())).status,"local-already-applied");
 const restoredTrainingBytes=await page.evaluate(()=>snapshot());
 await page.evaluate(()=>trainingReceipt.scopeEpoch=5);
 assert.equal((await page.evaluate(()=>restoredTrainingBox.retire({request:trainingIntent.request,explicit:true}))).status,"review-required");
 await page.evaluate(()=>trainingReceipt.scopeEpoch=3);
 const trainingRetireRace=await page.evaluate(()=>Promise.all([restoredTrainingBox.retire({request:trainingIntent.request,explicit:true}),reopenRestoredTrainingBox().retire({request:trainingIntent.request,explicit:true})]));
 assert.equal(trainingRetireRace.filter(x=>x.status==="receipt-retired").length,1);
 assert.equal((await page.evaluate(()=>restoredTrainingBox.inspect())).status,"empty");assert.equal(await page.evaluate(()=>snapshot()),restoredTrainingBytes);pass("restored training commits one additive application and retires one exact epoch receipt while preserving nutrition");


 // Device controller uses actual existing IndexedDB attachment, outbox,
 // merge apply and retirement. HTTP responses are intercepted fixtures.
 await page.evaluate(async()=>{
  const {createConnectedDeviceSync}=await import("/bfit/app/technical/connected-personal/connected-device-sync.mjs");
  const {GUEST_AUTHORITY_ROW_KEYS:K}=await import("/bfit/app/technical/workout-import/guest-authority-snapshot-validator.mjs");
  const {sha256}=await import("/bfit/app/technical/personal-migration/portable-migration.mjs");
  const s=(await a.inspectGuestAuthority(indexedDB)).snapshot,scope=structuredClone(localScope),keys=new Set([...K.native,...K.routines,...K.personal]);
  const rows=s.rows.filter(([k])=>keys.has(k)).sort(([x],[y])=>x<y?-1:x>y?1:0),raw=JSON.stringify(rows),digest=await sha256(raw);
  const checkpoint={accountId:scope.accountId,subject:scope.subject,domain:"training",revision:4,digest};
  const next=structuredClone(rows),entry=next.find(x=>x[0]===K.personal[1]),history=JSON.parse(entry[1]);history.attempts.push({...history.attempts[0],id:"attempt_device_sync_04"});entry[1]=JSON.stringify(history);
  const merged=JSON.stringify(next),nextDigest=await sha256(merged),proof=await sha256("device controller fixture");
  let committed=false,intent=null;globalThis.deviceCommits=0;
  const call=async(action,args)=>{
   if(action==="head")return {status:"sync-head-ready",scope,scopeEpoch:3,revision:committed?5:4,digest:committed?nextDigest:digest};
   if(action==="prepare"){intent={account:scope.accountId,subject:scope.subject,request:args.request,identityRevision:1,consentRevision:0,epoch:1,sourceDigest:await sha256(JSON.stringify(["bfit-scoped-update-source-v1",proof,digest])),nextDigest,domain:"training",baseDigest:digest,baseRevision:4,historyProofDigest:proof,localDigest:digest,scopeEpoch:3,explicit:true};return {status:"scoped-update-reviewed",intent,counts:{attemptsAdded:1}};}
   if(action==="commit"){deviceCommits++;committed=true;throw Error("lost response");}
   if(action==="receipt"&&committed)return {status:"receipt-verified",subject:scope.subject,account:scope.accountId,domain:"training",request:intent.request,sourceDigest:intent.sourceDigest,baseDigest:digest,revision:5,digest:nextDigest,scopeEpoch:3,uploadAuthorized:false,releaseAdmission:false};
   if(action==="cloud"&&committed)return {accountId:scope.accountId,subject:scope.subject,domain:"training",revision:5,digest:nextDigest,raw:merged,scopeRevision:3,scopeEpoch:3};
   throw Error("fixture held");
  };
  const cfg={enabled:true,indexedDBRef:indexedDB,scope,readTrainingAttachment:()=>attachBox.inspect(),readNutritionAttachment:()=>nutritionAttach.inspect(),call};
  const {createDurableDeviceCheckpointReader}=await import("/bfit/app/technical/connected-personal/durable-device-checkpoint.mjs");
  globalThis.reopenDeviceCheckpoint=()=>createDurableDeviceCheckpointReader(cfg);
  const observed=await reopenDeviceCheckpoint()("training");if(JSON.stringify(observed)!==JSON.stringify(checkpoint))throw Error("reopened training checkpoint differs");
  globalThis.deviceSync=createConnectedDeviceSync(cfg);globalThis.reopenDeviceSync=()=>createConnectedDeviceSync(cfg);
 });
 const deviceBefore=await page.evaluate(()=>snapshot()),devicePlan=await page.evaluate(()=>deviceSync.prepare("training"));assert.equal(devicePlan.status,"device-sync-reviewed");
 assert.equal((await page.evaluate(request=>deviceSync.commit({request,explicit:false}),devicePlan.request)).status,"review-required");
 assert.equal((await page.evaluate(request=>deviceSync.commit({request,explicit:true}),devicePlan.request)).status,"receipt-verified-awaiting-local-apply");
 assert.equal(await page.evaluate(()=>deviceCommits),1);assert.equal(await page.evaluate(()=>snapshot()),deviceBefore);
 const deviceRecovery=await page.evaluate(()=>reopenDeviceSync().recover("training"));assert.equal(deviceRecovery.status,"local-apply-reviewed");
 assert.equal((await page.evaluate(reviewDigest=>reopenDeviceSync().apply({domain:"training",reviewDigest,explicit:true}),deviceRecovery.reviewDigest)).status,"device-sync-complete");
 assert.equal(await page.evaluate(()=>deviceCommits),1);assert.equal((await page.evaluate(()=>reopenDeviceSync().inspect("training"))).status,"empty");
 const db0=JSON.parse(deviceBefore).snapshot,db1=JSON.parse(await page.evaluate(()=>snapshot())).snapshot,dbmap=new Map(db1.rows);assert.equal(db1.revision,db0.revision+1);
 for(const [k,v] of db0.rows)if(k!=="bfit-personal-session-history-v1")assert.equal(dbmap.get(k),v);
 pass("connected device controller recovers lost response after reopen, applies and retires once with real IndexedDB");
 const completedCheckpoint=await page.evaluate(()=>reopenDeviceCheckpoint()("training"));
 assert.equal(completedCheckpoint.revision,5);assert.equal(completedCheckpoint.digest,await page.evaluate(async()=>{const {sha256}=await import("/bfit/app/technical/personal-migration/portable-migration.mjs");const {GUEST_AUTHORITY_ROW_KEYS:K}=await import("/bfit/app/technical/workout-import/guest-authority-snapshot-validator.mjs");const s=(await a.inspectGuestAuthority(indexedDB)).snapshot;return sha256(JSON.stringify(s.rows.filter(([k])=>new Set([...K.native,...K.routines,...K.personal]).has(k)).sort(([x],[y])=>x<y?-1:x>y?1:0)));}));
 const foodCheckpointAfter=await page.evaluate(()=>reopenDeviceCheckpoint()("nutrition"));assert.equal(foodCheckpointAfter.revision,4);assert.equal(foodCheckpointAfter.digest,await page.evaluate(()=>restoredIntent.nextDigest));
 await page.evaluate(async()=>{const s=(await a.inspectGuestAuthority(indexedDB)).snapshot;const result=await a.mutateGuestAuthority(indexedDB,{expectedRevision:s.revision,decide(storage){const key="bfit-personal-session-history-v1",h=JSON.parse(storage.getItem(key));h.attempts.push({...h.attempts[0],id:"attempt_after_sync_05"});storage.setItem(key,JSON.stringify(h));return {ok:true};}});if(!result.ok)throw Error("fixture edit failed");});
 const edited=await page.evaluate(()=>snapshot());assert.deepEqual(await page.evaluate(()=>reopenDeviceCheckpoint()("training")),completedCheckpoint);assert.deepEqual(await page.evaluate(()=>reopenDeviceCheckpoint()("nutrition")),foodCheckpointAfter);assert.equal(await page.evaluate(()=>snapshot()),edited);
 pass("reopened device derives separate durable training and nutrition checkpoints after retirement and subsequent local edits");



 // Separate fresh browser context exercises actual encrypted backup and
 // selected initial transfer, durable intent recovery and local attachment.
 const linkedContext=await browser.newContext(),linkedPage=await pageFor(linkedContext);
 await linkedPage.evaluate(async source=>{
  await a.initializeGuestAuthority(indexedDB,{confirmed:true});const s=(await a.inspectGuestAuthority(indexedDB)).snapshot;
  const x=await a.mutateGuestAuthority(indexedDB,{expectedRevision:s.revision,decide(storage){for(const [k,v] of source.rows)storage.setItem(k,v);return {ok:true};}});if(!x.ok)throw Error("seed held");
  const {createConnectedDeviceLink}=await import("/bfit/app/technical/connected-personal/connected-device-link.mjs");
  const {sha256}=await import("/bfit/app/technical/personal-migration/portable-migration.mjs");
  const scope={status:"scope-verified",accountId:target.accountId,subject:"33333333-3333-4333-8333-333333333333",identityRevision:1,releaseAdmission:false};
  let saved=null,commits=0;
  const call=async(action,args)=>{
   if(action==="inventory")return {status:"initial-inventory-ready",identity:target,scope,inventory};
   if(action==="prepare"){if(args.domain!=="nutrition"||args.proposal.rows.length!==1||!args.proposal.rows[0][0].endsWith(scope.subject))throw Error("unselected data");const q=args.proposal;return {status:"scoped-intent-reviewed",intent:{account:scope.accountId,subject:scope.subject,request:args.request,identityRevision:1,consentRevision:0,epoch:1,sourceDigest:q.sourceDigest,nextDigest:await sha256(JSON.stringify(q.rows)),domain:args.domain,checkpointDigest:q.checkpointDigest,packetDigest:await sha256("fixture packet"),explicit:true}};}
   if(action==="commit"){commits++;saved=structuredClone(args.intent);throw Error("response lost");}
   if(action==="receipt"&&saved&&args.intent.request===saved.request)return {status:"receipt-verified",account:saved.account,subject:saved.subject,domain:saved.domain,request:saved.request,sourceDigest:saved.sourceDigest,checkpointDigest:saved.checkpointDigest,revision:1,digest:saved.nextDigest};
   throw Error("not committed");
  };
  const config={enabled:true,indexedDBRef:indexedDB,scope,guestNutritionOwner:"fixture-guest",call,readCurrentScope:async()=>scope};globalThis.link=createConnectedDeviceLink(config);globalThis.reopenLink=()=>createConnectedDeviceLink(config);globalThis.linkCommits=()=>commits;
 },JSON.parse(mixed).snapshot);
 const linkBefore=await linkedPage.evaluate(()=>snapshot()),lp=await linkedPage.evaluate(()=>link.preview());assert.equal(lp.status,"preview-ready");
 const lr=await linkedPage.evaluate(p=>link.review({ticket:p.ticket,selection:{training:false,nutrition:true},explicit:true}),lp);assert.equal(lr.status,"reviewed-local-only");
 const lb=await linkedPage.evaluate(async({lr,phrase})=>link.createCheckpoint({reviewDigest:lr.reviewDigest,passphrase:phrase,explicit:true}),{lr,phrase});assert.equal(lb.status,"encrypted-checkpoint-generated");
 assert.equal((await linkedPage.evaluate(()=>link.prepare("nutrition"))).status,"review-required");
 assert.equal((await linkedPage.evaluate(x=>link.verifyCheckpoint(x),{reviewDigest:lr.reviewDigest,fileText:JSON.stringify(lb.envelope),passphrase:phrase,explicit:true})).status,"checkpoint-bytes-verified");
 const lplan=await linkedPage.evaluate(()=>link.prepare("nutrition"));assert.equal(lplan.status,"initial-device-reviewed");
 assert.equal((await linkedPage.evaluate(request=>link.commit({request,explicit:true}),lplan.request)).status,"initial-receipt-verified");assert.equal(await linkedPage.evaluate(()=>linkCommits()),1);
 const recoveredLink=await linkedPage.evaluate(()=>reopenLink().recover("nutrition"));assert.equal(recoveredLink.status,"nutrition-attachment-reviewed");assert.equal(await linkedPage.evaluate(()=>snapshot()),linkBefore);
 assert.equal((await linkedPage.evaluate(reviewDigest=>reopenLink().attach({domain:"nutrition",reviewDigest,explicit:true}),recoveredLink.reviewDigest)).status,"device-linked");
 assert.equal((await linkedPage.evaluate(()=>reopenLink().readAttachment("nutrition"))).status,"nutrition-attachment-verified");assert.equal(await linkedPage.evaluate(()=>reopenLink().readAttachment("training")),null);assert.equal(await linkedPage.evaluate(()=>linkCommits()),1);
 const l0=JSON.parse(linkBefore).snapshot,l1=JSON.parse(await linkedPage.evaluate(()=>snapshot())).snapshot;assert.equal(l1.revision,l0.revision+1);assert.deepEqual(l1.rows.slice(0,-1),l0.rows);
 await linkedContext.close();pass("initial device link reopens encrypted backup, sends selected nutrition once, recovers receipt and attaches without altering existing records");

 await c.close();
 console.log("PASS "+count+" actual "+browserType.name()+" migration checkpoint scenarios; historical dependency capture, exact source authority, no upload");
}finally{await browser.close();}
