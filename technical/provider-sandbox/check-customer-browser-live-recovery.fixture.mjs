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
assert(["write","recover"].includes(p.phase));
const profile=join(process.env.RUNNER_TEMP,"bfit-live-receipt-profile");
let context;
try{
 context=await chromium.launchPersistentContext(profile,{headless:true});
 const page=context.pages()[0]??await context.newPage();
 await page.goto(p.origin);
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
  const result=await page.evaluate(scope=>recover({outbox:q,scope,readScope}),p.scope);
  assert.deepEqual(result,p.receipt);
  assert.deepEqual(await pending(),{intent:p.intent,receipt:p.receipt});
  const resolved=await page.evaluate(scope=>reconcile({outbox:q,scope,explicit:true}),p.scope);
  assert.equal(resolved.status,"receipt-reconciled");
  assert.equal(await pending(),null);
  console.log("BFIT_LIVE_BROWSER_PEER_RECOVERY_PASS; same disk profile after process restart, second synthetic session, real receipt and independent SQL history");
 }
}finally{
 if(context)await context.close();
 if(p.phase==="recover")rmSync(profile,{recursive:true,force:true});
}
