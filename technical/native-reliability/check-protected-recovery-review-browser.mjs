// Intercepted independent HTTPS origins, fictional data only, no actual host.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {chromium,firefox,webkit} from "playwright";
const root="consolidated-app-audit",site="https://vtrackstar.github.io",src="https://bfit-source.invalid",dst="https://bfit-destination.invalid",prefix="/bfit/app-rehearsal/";
const inventoryBytes=readFileSync(root+"/app/package-inventory.json"),hash=b=>createHash("sha256").update(b).digest("hex"),seal=hash(inventoryBytes);
assert.equal(seal,"44cde9302d25e58a20f7d2d8838a1be280fc3d363dd5469b94613a89a93e49fd");
const entries=JSON.parse(inventoryBytes).entries,files=new Map();
for(const e of entries){const b=readFileSync(root+"/"+e.path);assert.equal(hash(b),e.sha256);files.set(e.path,b);}
const adapter=readFileSync("technical/native-reliability/protected-transfer-rehearsal.mjs"),contract=readFileSync("technical/app-integration/portable-transfer-contract.mjs");
const recovery=readFileSync("technical/native-reliability/protected-recovery-review.mjs"),reconciliation=readFileSync("technical/app-integration/protected-evidence-reconciliation.mjs"),exporter=readFileSync("technical/native-reliability/legacy-export-review.mjs");
const plan={version:1,source:{origin:src,basePath:prefix,authority:"bfit-source-review-v1",schema:1},destination:{origin:dst,basePath:prefix,authority:"bfit-destination-review-v1",schema:1},candidate:"a42e2e092541920dbe3a2ac65f27c77dc4f125b3",inventory:seal,adapterDigest:hash(Buffer.concat([adapter,contract,recovery,reconciliation,exporter]))};
let checks=0;const ck=(v,m)=>{assert(v,m);checks++};
for(const [name,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/New_York",serviceWorkers:"block"});
  await ctx.route("**/*",r=>{
   const u=new URL(r.request().url());if(![src,dst].includes(u.origin)||!u.pathname.startsWith(prefix))return r.abort();
   const p=u.pathname.slice(prefix.length);
   if(p==="probe.html")return r.fulfill({contentType:"text/html",body:"<!doctype html><title>Fictional protected transfer</title>"});
   if(p==="runtime/protected-transfer-rehearsal.mjs")return r.fulfill({contentType:"text/javascript",body:adapter});
   if(p==="runtime/portable-transfer-contract.mjs")return r.fulfill({contentType:"text/javascript",body:contract});
   if(p==="runtime/protected-recovery-review.mjs")return r.fulfill({contentType:"text/javascript",body:recovery});
   if(p==="runtime/protected-evidence-reconciliation.mjs")return r.fulfill({contentType:"text/javascript",body:reconciliation});
   if(p==="runtime/legacy-export-review.mjs")return r.fulfill({contentType:"text/javascript",body:exporter});
   let b=files.get(p);if(!b)return r.abort();
   if(/\.m?js$/.test(p)&&!p.startsWith("offline/")){
    let s=b.toString().replaceAll('"'+site+'"','"'+u.origin+'"').replaceAll("'"+site+"'","'"+u.origin+"'");
    if(p==="runtime/local-record-backup.fixture.mjs"){assert.equal(s.split("async function parseBackup(file){").length,2);s=s.replace("async function parseBackup(file){","export async function parseBackup(file){");}
    b=Buffer.from(s);
   }
   return r.fulfill({contentType:p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":"application/octet-stream",body:b});
  });
  const old=await ctx.newPage();await old.goto(src+prefix+"app/index.html");
  await old.getByRole("button",{name:"Start saving workouts on this device",exact:true}).click();
  await old.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  await old.goto(src+prefix+"guides/build-your-glutes/index.html");
  const ready=()=>old.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved"}).waitFor();
  await ready();await old.getByLabel("Hip-thrust machine: Weight",{exact:true}).fill("20");await ready();await old.getByLabel("Hip-thrust machine: Set 1 reps",{exact:true}).fill("8");await ready();
  // Explicit synthetic transaction receipt exercises real durable receipt write,
  // not a claim of a user-facing workout or legacy transaction history.
  const evidence=await old.evaluate(async prefix=>{
   const a=await import(prefix+"runtime/common-transaction.fixture.mjs");await import(prefix+"shared/safety-ledger.js");
   const id="11111111-1111-4111-8111-111111111111",action=JSON.stringify({method:"snapshot-draft",guide:"first-push-up",fixture:"transfer-receipt"});
   const before=await a.inspectFixture(indexedDB);
   const rec=await a.mutateFixture(indexedDB,{expectedRevision:before.snapshot.revision,receipt:{id,action},decide:()=>({ok:true})});
   if(!rec.ok)throw Error("Synthetic receipt transaction not confirmed");
   const ledger=(s,today)=>BFitSafetyLedger.createStore(s,{today:()=>today});
   const holds=await a.mutateFixture(indexedDB,{allowStaleSafety:true,decide:s=>{
    const first=ledger(s,"2026-12-06").report("build-mobility","broad");
    if(!first.ok)throw Error("First hold failed");
    const resolved=ledger(s,"2026-12-07").resolve("build-mobility",first.hold.id,{advice:true,safeNow:true});
    if(!resolved.ok)throw Error("Return event failed");
    const second=ledger(s,"2026-12-07").report("first-push-up","broad");
    if(!second.ok)throw Error("Current hold failed");
    return {ok:true};
   }});
   if(!holds.ok)throw Error("Safety evidence fixture failed");
   const m=await import(prefix+"runtime/local-record-backup.fixture.mjs");
   const raw=await m.makeBackup(indexedDB),again=await m.makeBackup(indexedDB);
   return {raw,again,id,action};
  },prefix);
  await old.goto(src+prefix+"probe.html");
  const capture=(page,kind="transactional")=>page.evaluate(async({plan,prefix,kind})=>(await import(prefix+"runtime/protected-recovery-review.mjs")).captureRecoveryObservation(indexedDB,localStorage,plan,{confirmed:true,sourceKind:kind}),{plan,prefix,kind});
  const original=await capture(old),second=await capture(old);
  ck(original.raw===evidence.raw&&original.sourceObservation===second.sourceObservation&&original.draftState==="observed-none",name+" exact source export and observed draft absence");
  const p=await ctx.newPage();await p.goto(dst+prefix+"probe.html");
  const review=(a,b,target=p,override=plan)=>target.evaluate(async({plan,a,b,prefix})=>(await import(prefix+"runtime/protected-recovery-review.mjs")).reviewProtectedRecovery(indexedDB,plan,a,b),{plan:override,a,b,prefix});
  const blocked=async(a,b,reason,target=p)=>{const q=await review(a,b,target);ck(q.status==="conflict-review-required"&&q.reasons.includes(reason)&&!q.restoreAuthorized&&!q.trainingAuthorized&&!q.writeAuthorized&&!q.deploy,name+" "+reason+" "+JSON.stringify(q));return q;};
  await blocked(original,second,"destination-protection-unavailable-or-changed");
  const stage=await p.evaluate(async({plan,raw,prefix})=>{
   const t=await import(prefix+"runtime/protected-transfer-rehearsal.mjs"),f=new Blob([raw]),r=await t.reviewProtectedTransfer(indexedDB,plan,f,f);
   return t.stageReviewedTransfer(indexedDB,plan,f,f,{confirmed:true,review:r});
  },{plan,raw:original.raw,prefix});
  ck(stage.status==="protected-copy-confirmed",name+" exact protected copy");
  const read=page=>page.evaluate(async prefix=>(await (await import(prefix+"runtime/common-transaction.fixture.mjs")).inspectFixture(indexedDB)),prefix);
  const saved=await read(p),before=await read(old);
  const matching=await review(original,second);
  ck(matching.status==="matching-protected-evidence"&&matching.nativeEvidenceReviewed&&matching.observedDraftState==="observed-none"&&!matching.sourceObservationAuthenticated&&!matching.restoreAuthorized&&!matching.trainingAuthorized&&!matching.legacyWriterExclusionProven,name+" matching actual files and readback never activates: "+JSON.stringify(matching));
  await blocked(original,{...second,raw:second.raw+" "},"parsed-native-evidence-unavailable-or-invalid");
  await blocked(original,{...second,plan:{...plan,adapterDigest:"e".repeat(64)}},"parsed-native-evidence-unavailable-or-invalid");
  // Excluded legacy-only evidence changes while the selected backup stays equal.
  await old.evaluate(()=>localStorage.setItem("foundation-prototype-v1","fictional excluded state"));
  const excluded=await capture(old);
  ck(excluded.raw===original.raw&&excluded.sourceObservation!==original.sourceObservation,name+" actual excluded legacy evidence detected independently of backup bytes");
  await blocked(original,excluded,"source-observation-changed");
  // Reconciliation must not erase the historical return or ignore a later hold.
  await old.evaluate(async prefix=>{
   const a=await import(prefix+"runtime/common-transaction.fixture.mjs");await import(prefix+"shared/safety-ledger.js");
   const r=await a.mutateFixture(indexedDB,{allowStaleSafety:true,decide:s=>{
    const ledger=BFitSafetyLedger.createStore(s,{today:()=>"2026-12-08"});
    const existing=ledger.inspect("first-push-up").active.find(h=>h.source==="first-push-up");
    if(!existing||!ledger.resolve("first-push-up",existing.id,{advice:true,safeNow:true}).ok||!ledger.report("build-mobility","broad").ok)throw Error("Late safety fixture failed");return {ok:true};
   }});if(!r.ok)throw Error("Late safety transaction failed");
  },prefix);
  const late=await capture(old),safety=await blocked(original,late,"safety-lineage-review-required");
  ck(safety.sourceChanges.hold.added===1&&safety.sourceChanges.return.added===1,name+" new actual hold and return both classified");
  // Add a real synthetic durable receipt without editing previous receipts.
  await old.evaluate(async prefix=>{
   const a=await import(prefix+"runtime/common-transaction.fixture.mjs"),s=await a.inspectFixture(indexedDB);
   const r=await a.mutateFixture(indexedDB,{expectedRevision:s.snapshot.revision,receipt:{id:"22222222-2222-4222-8222-222222222222",action:JSON.stringify({method:"snapshot-draft",guide:"first-push-up",fixture:"late-receipt"})},decide:()=>({ok:true})});
   if(!r.ok)throw Error("Late receipt transaction refused");
  },prefix);
  const receipt=await capture(old),receiptReview=await blocked(original,receipt,"receipt-lineage-review-required");
  ck(receiptReview.sourceChanges.receipt.added===1,name+" later receipt recognized");
  // The draft store is separate from the authoritative record; actually read it.
  await old.evaluate(async prefix=>{
   const a=await import(prefix+"runtime/common-transaction.fixture.mjs"),d=await import(prefix+"runtime/pistol-action-recovery.fixture.mjs"),s=await a.inspectFixture(indexedDB);
   await d.createRecoveryFixture(indexedDB,"first-push-up").prepare({method:"snapshot-draft",guide:"first-push-up",fixture:"unconfirmed-transfer"},s.snapshot.revision);
  },prefix);
  const pending=await capture(old);
  ck(pending.draftState==="pending"&&pending.raw===receipt.raw,name+" real pending draft independent of canonical backup");
  await blocked(original,pending,"unconfirmed-actions-need-review");
  ck(await old.evaluate(async prefix=>(await import(prefix+"runtime/protected-recovery-review.mjs")).observeDraftState(indexedDB),prefix)==="pending",name+" draft observation never clears evidence");
  ck(await p.evaluate(async prefix=>(await import(prefix+"runtime/protected-recovery-review.mjs")).observeDraftState({open(){throw Error("unavailable");}}),prefix)==="unknown",name+" unavailable draft store is not empty");
  // A destination-local unconfirmed action must also block otherwise matching records.
  await p.evaluate(async prefix=>{const a=await import(prefix+"runtime/common-transaction.fixture.mjs"),d=await import(prefix+"runtime/pistol-action-recovery.fixture.mjs"),s=await a.inspectFixture(indexedDB);await d.createRecoveryFixture(indexedDB,"first-pull-up").prepare({method:"snapshot-draft",guide:"first-pull-up",fixture:"destination-pending"},s.snapshot.revision);},prefix);
  await blocked(original,second,"unconfirmed-actions-need-review");
  ck(JSON.stringify(await read(p))===JSON.stringify(saved),name+" all reconciliation leaves protected destination exact");
  ck((await read(old)).snapshot.revision>before.snapshot.revision,name+" only explicit fictional source transactions advanced revision");
  await p.reload();
  await blocked(original,second,"unconfirmed-actions-need-review");
  ck(JSON.stringify(await read(p))===JSON.stringify(saved),name+" quarantine and pending evidence survive reload");
  await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"actual parsed backup and native review, full observed source fingerprint, read-only draft store and protected readback; intercepted HTTPS, no active restore",releaseAdmission:false}));
