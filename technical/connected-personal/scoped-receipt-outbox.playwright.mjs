import assert from "node:assert/strict";
import {readFileSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {chromium,webkit} from "playwright";
const engine=process.env.BFIT_MIGRATION_BROWSER==="webkit"?webkit:chromium;
const profile=mkdtempSync(join(tmpdir(),"bfit-receipt-")),root=resolve("technical/connected-personal");
const origin="https://receipt-fixture.example.invalid",subject="11111111-1111-4111-8111-111111111111",account="22222222-2222-4222-8222-222222222222",other="33333333-3333-4333-8333-333333333333";
let ctx,n=0;const pass=x=>{n++;console.log("PASS "+x);};
async function launch(){
 ctx=await engine.launchPersistentContext(profile,{headless:true});
 await ctx.route("**/*",route=>{const u=new URL(route.request().url());if(u.origin!==origin)return route.abort();if(u.pathname==="/")return route.fulfill({contentType:"text/html",body:"<!doctype html><title>Receipt fixture</title>"});if(u.pathname==="/scoped-local-consent.mjs")return route.fulfill({contentType:"text/javascript",body:readFileSync(join(root,"scoped-local-consent.mjs"))});if(u.pathname==="/outbox.mjs")return route.fulfill({contentType:"text/javascript",body:readFileSync(join(root,"scoped-receipt-outbox.mjs"))});return route.abort();});
}
async function page(){
 const p=await ctx.newPage();await p.goto(origin);
 await p.evaluate(async ({subject,account,other})=>{
  const {createScopedReceiptOutbox}=await import("/outbox.mjs");
  globalThis.scope={status:"scope-verified",subject,accountId:account,identityRevision:1,releaseAdmission:false};
  const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,"0")).join("");
  globalThis.intent={account,subject,request:"44444444-4444-4444-8444-444444444444",identityRevision:1,consentRevision:0,epoch:1,nextDigest:await hash("next"),domain:"training",baseDigest:await hash("base"),baseRevision:2,historyProofDigest:await hash("history"),localDigest:await hash("local"),explicit:true};
  intent.sourceDigest=await hash(JSON.stringify(["bfit-scoped-update-source-v1",intent.historyProofDigest,intent.localDigest]));
  globalThis.calls=0;globalThis.reply="valid";
  const config={enabled:true,subject,account,readScope:async()=>structuredClone(scope),readReceipt:async i=>{calls++;if(reply==="missing")return null;if(reply==="switch")scope.accountId=other;return {status:"receipt-verified",subject,account,domain:i.domain,request:i.request,sourceDigest:i.sourceDigest,baseDigest:i.baseDigest,revision:i.baseRevision+1,digest:reply==="wrong"?"a".repeat(64):i.nextDigest,uploadAuthorized:false,releaseAdmission:false};}};
  globalThis.box=createScopedReceiptOutbox(config);globalThis.off=createScopedReceiptOutbox({...config,enabled:false});
  globalThis.otherBox=createScopedReceiptOutbox({...config,account:other});
  globalThis.disk=async()=>{const db=await new Promise((res,rej)=>{const q=indexedDB.open("bfit-private-receipt-candidate-v1",1);q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error);});try{return await new Promise((res,rej)=>{const q=db.transaction("pending").objectStore("pending").get(JSON.stringify([subject,account]));q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error);});}finally{db.close();}};
 },{subject,account,other});return p;
}
try{
 await launch();let p=await page();
 assert.equal((await p.evaluate(()=>off.reserveNew(intent,true))).status,"review-required");assert.equal(await p.evaluate(async()=> (await indexedDB.databases()).length),0);pass("default off creates no storage or transport");
 assert.equal((await p.evaluate(()=>box.reserveNew(intent,false))).status,"review-required");
 assert.equal((await p.evaluate(()=>box.reserveNew({...intent,confirmationToken:"secret"},true))).status,"review-required");
 assert.equal((await p.evaluate(()=>box.reserveNew({...intent,sourceDigest:"a".repeat(64)},true))).status,"review-required");pass("explicit exact digest-only intent required");
 const q=await page();const race=await Promise.all([p.evaluate(()=>box.reserveNew(intent,true)),q.evaluate(()=>box.reserveNew(intent,true))]);assert.equal(race.filter(v=>v.status==="reserved-for-single-attempt").length,1);pass("two tabs reserve exactly one write attempt");
 const original=await p.evaluate(()=>disk());assert.equal(original.receipt,null);assert.equal(original.schema,"bfit-scoped-receipt-v1");assert(!JSON.stringify(original).includes("secret"));
 assert.equal((await p.evaluate(()=>box.reserveNew({...intent,domain:"nutrition"},true))).status,"review-required");pass("unresolved training receipt blocks another domain and no raw data or credential persisted");
 await ctx.close();ctx=null;await launch();p=await page();
 assert.equal((await p.evaluate(()=>box.inspect())).status,"receipt-pending");assert.deepEqual(await p.evaluate(()=>disk()),original);
 assert.equal((await p.evaluate(()=>box.reserveNew(intent,true))).status,"review-required");pass("pending intent survives actual browser process restart without resend");
 await p.evaluate(()=>reply="missing");assert.equal((await p.evaluate(()=>box.recover())).status,"review-required");await p.evaluate(()=>reply="wrong");assert.equal((await p.evaluate(()=>box.recover())).status,"review-required");assert.deepEqual(await p.evaluate(()=>disk()),original);pass("missing or mismatched receipt retains exact pending intent");
 await p.evaluate(other=>scope.accountId=other,other);assert.equal((await p.evaluate(()=>box.recover())).status,"review-required");assert.equal((await p.evaluate(()=>otherBox.inspect())).status,"empty");await p.evaluate(account=>scope.accountId=account,account);assert.equal(await p.evaluate(()=>calls),2);pass("wrong account cannot recover original pending receipt");
 await p.evaluate(()=>reply="switch");assert.equal((await p.evaluate(()=>box.recover())).status,"review-required");assert.deepEqual(await p.evaluate(()=>disk()),original);await p.evaluate(account=>{scope.accountId=account;reply="valid";},account);pass("account switch during receipt read cannot accept evidence");
 assert.equal((await p.evaluate(()=>box.recover())).status,"receipt-verified-awaiting-local-apply");assert.equal((await p.evaluate(()=>disk())).receipt.status,"receipt-verified");pass("independent receipt persists but does not apply or retire local records");
 await ctx.close();ctx=null;await launch();p=await page();assert.equal((await p.evaluate(()=>box.inspect())).status,"receipt-verified-awaiting-local-apply");assert.equal((await p.evaluate(()=>box.reserveNew(intent,true))).status,"review-required");await p.evaluate(()=>scope.identityRevision=2);assert.equal((await p.evaluate(()=>box.recover())).status,"review-required");pass("verified receipt survives restart and changed identity holds recovery");
 console.log("PASS "+n+" actual "+engine.name()+" scoped durable receipt scenarios; simulated trusted scope/receipt transport, no local apply");
}finally{if(ctx)await ctx.close();rmSync(profile,{recursive:true,force:true});}
