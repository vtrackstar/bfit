// Private Chromium fixture using real IndexedDB, isolated browser contexts,
// and synthetic receipt transport. No hosted endpoints or customer data.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFileSync} from "node:fs";
import {chromium} from "playwright";
assert.equal(process.env.CI,"true");
const module=readFileSync(new URL("./customer-browser-receipt-outbox-candidate.mjs",import.meta.url));
const server=createServer((req,res)=>{
 if(req.url==="/module.mjs"){res.writeHead(200,{"content-type":"text/javascript"});res.end(module);}
 else if(req.url==="/"){res.writeHead(200,{"content-type":"text/html"});res.end("<!doctype html><title>Private recovery fixture</title>");}
 else{res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const url="http://127.0.0.1:"+server.address().port;
const scope={subject:"11111111-1111-4111-8111-111111111111",account:"22222222-2222-4222-8222-222222222222"};
const intent={operation:"increment-receipt",account:scope.account,request:"33333333-3333-4333-8333-333333333333",baseRevision:1,baseDigest:"a".repeat(64),nextDigest:"b".repeat(64),sourceDigest:"c".repeat(64)};
const receipt={status:"receipt-verified",revision:2,digest:intent.nextDigest,releaseAdmission:false};
let browser;
try{
 browser=await chromium.launch();
 const a=await browser.newContext(),b=await browser.newContext();
 let p=await a.newPage();await p.goto(url);const peer=await b.newPage();await peer.goto(url);
 const setup=async page=>page.evaluate(async scope=>{
  const m=await import("/module.mjs");globalThis.q=m.createCustomerReceiptOutbox(scope);globalThis.recover=m.recoverCustomerReceipt;
 },scope);
 await setup(p);await setup(peer);
 assert.deepEqual(await p.evaluate(r=>q.reserve(r),intent),{intent,receipt:null});
 assert.equal(await peer.evaluate(()=>q.read()),null);
 assert.equal(await p.evaluate(async r=>{try{await q.reserve({...r,sourceDigest:"d".repeat(64)});return false;}catch{return true;}},intent),true);
 // A disconnected page cannot verify a receipt. Close it and reopen the
 // same browser storage context after reconnect without reseeding the queue.
 await a.setOffline(true);
 const lost=await p.evaluate(s=>recover({outbox:q,scope:s,readScope:async()=>s}),scope);
 assert.equal(lost.status,"review-required");
 await p.close();await a.setOffline(false);p=await a.newPage();await p.goto(url);await setup(p);
 assert.deepEqual(await p.evaluate(()=>q.read()),{intent,receipt:null});
 // Race reservations from two same-origin tabs; neither can overwrite the
 // existing request. A distinct account cannot see its pending metadata.
 const tab=await a.newPage();await tab.goto(url);await setup(tab);
 const races=await Promise.all([p,tab].map(page=>page.evaluate(async r=>{try{await q.reserve({...r,request:crypto.randomUUID()});return false;}catch{return true;}},intent)));
 assert.deepEqual(races,[true,true]);
 assert.equal(await p.evaluate(async s=>{const m=await import("/module.mjs");return m.createCustomerReceiptOutbox({...s,account:crypto.randomUUID()}).read();},scope),null);
 // Explicitly synthetic server replies: mismatches and session changes
 // must retain the unresolved request. No mutation endpoint is called.
 for(const altered of [{...receipt,digest:"d".repeat(64)},{...receipt,revision:3},{...receipt,releaseAdmission:true},{...receipt,extra:true}]){
  const r=await p.evaluate(async ({s,r})=>recover({outbox:q,scope:s,readScope:async()=>s,fetcher:async()=>new Response(JSON.stringify(r),{status:200})}),{s:scope,r:altered});
  assert.equal(r.status,"review-required");assert.deepEqual(await p.evaluate(()=>q.read()),{intent,receipt:null});
 }
 const switched=await p.evaluate(async ({s,r})=>{let n=0;return recover({outbox:q,scope:s,readScope:async()=>++n===1?s:{...s,account:crypto.randomUUID()},fetcher:async()=>new Response(JSON.stringify(r),{status:200})});},{s:scope,r:receipt});
 assert.equal(switched.status,"review-required");assert.deepEqual(await p.evaluate(()=>q.read()),{intent,receipt:null});
 const done=await p.evaluate(async ({s,r,i})=>recover({outbox:q,scope:s,readScope:async()=>s,fetcher:async(path,options)=>{
  if(path!=="/bfit/api/customer-service"||options.method!=="POST"||options.credentials!=="same-origin"||options.cache!=="no-store"||JSON.stringify(JSON.parse(options.body))!==JSON.stringify(i))throw Error("intent mismatch");
  return new Response(JSON.stringify(r),{status:200});
 }}),{s:scope,r:receipt,i:intent});
 assert.deepEqual(done,receipt);assert.deepEqual(await tab.evaluate(()=>q.read()),{intent,receipt});
 await p.reload();await setup(p);assert.deepEqual(await p.evaluate(()=>q.read()),{intent,receipt});
 for(const h of [{...scope,revision:3,digest:receipt.digest},{...scope,revision:2,digest:"d".repeat(64)},{...scope,subject:peer.url(),revision:2,digest:receipt.digest}]){
  assert.equal(await p.evaluate(async ({i,h})=>{try{await q.retire(i,h);return false;}catch{return true;}},{i:intent,h}),true);
 }
 await p.evaluate(({i,h})=>q.retire(i,h),{i:intent,h:{...scope,revision:2,digest:receipt.digest}});
 assert.equal(await tab.evaluate(()=>q.read()),null);assert.equal(await peer.evaluate(()=>q.read()),null);
 console.log("BFIT_BROWSER_RECEIPT_OUTBOX_PASS; real IndexedDB, offline page reopen, separate contexts, exact receipt and readback, no write transport, synthetic responses only");
 await a.close();await b.close();
}finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
