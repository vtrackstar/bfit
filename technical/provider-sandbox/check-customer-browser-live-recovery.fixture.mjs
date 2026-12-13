// Disposable browser-to-Deno-to-PostgreSQL recovery test. Invoked only by
// the synthetic Deno fixture; loopback relay uses server-owned test sessions.
import assert from "node:assert/strict";
import {readFileSync,rmSync} from "node:fs";
import {join} from "node:path";
import {chromium} from "playwright";
assert.equal(process.env.CI,"true");
assert.equal(process.env.BFIT_BROWSER_RECEIPT_LIVE_FIXTURE,"1");
const p=JSON.parse(readFileSync(0,"utf8"));
assert(/^http:\/\/127\.0\.0\.1:[0-9]+$/.test(p.origin));
assert(["write","recover","history"].includes(p.phase));
const profile=join(process.env.RUNNER_TEMP,p.phase==="history"?"bfit-live-account-profile":"bfit-live-receipt-profile");
let context;
try{
 context=await chromium.launchPersistentContext(profile,{headless:true});
 const page=context.pages()[0]??await context.newPage();
 if(p.phase==="history"){
  await context.route("**/*",route=>new URL(route.request().url()).origin===p.origin?route.continue():route.abort());
  await page.goto(p.origin+"/bfit/app/app/account.html");
  const panel=page.locator("[data-connected-training]");
  const read=page.waitForResponse(r=>r.url()===p.origin+"/bfit/api/customer-service",{timeout:125000});
  await panel.getByRole("button",{name:"Check account records"}).click();
  const response=await read;
  console.error("browser-stage=returned");
  assert.equal(response.status(),200);
  console.error("browser-stage=status-ok");
  const bytes=await response.body();
  console.error("browser-stage=bytes");
  const {createHash}=await import("node:crypto");
  assert.equal(createHash("sha256").update(bytes).digest("hex"),p.archiveDigest);
  const archive=JSON.parse(bytes.toString());
  assert.equal(archive.revision,p.revision);
  console.error("browser-stage=digest-ok");
  const expected="Account revision "+p.revision+" contains "+archive.workouts.length+" workout records and "+archive.nutrition.diary.entries.length+" food diary entries. Your device records are unchanged.";
  await panel.getByText(expected,{exact:true}).waitFor({timeout:30000});
  console.error("browser-stage=rendered");
  assert.equal(await panel.locator("li").count(),archive.workouts.length+Math.min(10,archive.nutrition.diary.entries.length));
  const row=archive.nutrition.diary.entries.slice().sort((a,b)=>b.date.localeCompare(a.date))[0];
  assert((await panel.innerText()).includes(row.date));
  await page.evaluate(()=>{const channel=new BroadcastChannel("bfit-account-review-change-v1");channel.postMessage("changed");channel.close();});
  await panel.locator("li").first().waitFor({state:"detached"});
  assert.equal(await panel.getByRole("status").textContent(),"");
  console.error("browser-stage=cleared");
  await page.reload();
  assert.equal(await panel.getByRole("status").textContent(),"");
  console.log("BFIT_CONNECTED_ACCOUNT_BROWSER_PASS; actual private module and current archive");
 }else{
 await context.route("**/*",route=>new URL(route.request().url()).origin===p.origin?route.continue():route.abort());
 await page.goto(p.phase==="recover"?p.origin+"/bfit/app/app/account.html":p.origin);
 assert.equal(await page.evaluate(async()=>{
  const reply=await fetch("/bfit/api/customer-auth/receipt-scope",{method:"POST",body:"x"});
  return reply.status;
 }),409);
 await page.evaluate(async scope=>{
  const m=await import("/module.mjs");
  globalThis.readScope=m.readCustomerReceiptScope;
  const current=await readScope();
  if(!current||current.account!==scope.account||current.subject!==scope.subject)throw Error("server scope mismatch");
  globalThis.q=m.createCustomerReceiptOutbox(current);
  globalThis.recover=m.recoverCustomerReceipt;
  globalThis.submit=m.confirmCustomerTraining;
  globalThis.reconcile=m.reconcileCustomerReceipt;
 },p.scope);
 const pending=()=>page.evaluate(()=>q.read());
 if(p.phase==="write"){
  assert.equal(await pending(),null);
  let observed=null;
  await page.route("**/bfit/api/customer-service",async route=>{
   if(route.request().postDataJSON().operation==="confirm-training")return route.continue();
   try{
    const response=await route.fetch({maxRetries:0});
    observed={status:response.status(),body:await response.json()};
   }finally{await route.abort();}
  });
  const result=await page.evaluate(({scope,request})=>submit({outbox:q,scope,explicit:true,readCurrentSource:async()=>request.source,reviewedRequest:request}),p);
  assert.deepEqual(observed,{status:200,body:{status:"committed",revision:p.intent.baseRevision+1,digest:p.intent.nextDigest,releaseAdmission:false}});
  assert.equal(result.status,"review-required");
  assert.deepEqual(await pending(),{intent:p.intent,receipt:null});
  await context.setOffline(true);
  assert.equal((await page.evaluate(scope=>recover({outbox:q,scope,readScope}),p.scope)).status,"review-required");
  assert.deepEqual(await pending(),{intent:p.intent,receipt:null});
  console.log("BFIT_LIVE_BROWSER_WRITE_LOST_PASS; real committed response dropped; IndexedDB pending intent retained");
 }else{
  assert.deepEqual(await pending(),{intent:p.intent,receipt:null});
  let beforeReadback;
  const operations=[];
  await page.route("**/bfit/api/customer-service",async route=>{
   const op=route.request().postDataJSON().operation;
   operations.push(op);
   if(op==="current-training-head")beforeReadback=await pending();
   await route.continue();
  });
  const panel=page.locator("[data-connected-training]");
  await panel.getByRole("button",{name:"Verify interrupted save"}).click();
  await panel.getByText("Your interrupted save matches the current account records. Nothing was sent again.",{exact:true}).waitFor({timeout:60000});
  assert.deepEqual(operations,["increment-receipt","current-training-head"]);
  assert.deepEqual(beforeReadback,{intent:p.intent,receipt:p.receipt});
  assert.equal(await pending(),null);
  console.log("BFIT_LIVE_BROWSER_PEER_RECOVERY_PASS; same disk profile after process restart, second synthetic session, real receipt and independent SQL history");
 }
 }
}finally{
 if(context)await context.close();
 if(p.phase!=="write")rmSync(profile,{recursive:true,force:true});
}
