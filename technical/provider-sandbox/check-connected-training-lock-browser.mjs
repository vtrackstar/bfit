// Fast source/build and actual browser Web Locks coordination proof.
// Full authenticated download/sync journey requires the assembled host.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {chromium} from "playwright";
const root=process.argv[2],code=readFileSync(root,"utf8");
assert.equal((code.match(/\.onclick=async\(\)=>locked\(async\(\)=>\{/g)||[]).length,7);
assert(code.includes('button.addEventListener("click",()=>locked('));
const lock=readFileSync("technical/provider-sandbox/connected-training-lock-candidate.mjs","utf8");
const browser=await chromium.launch();
try{
 const ctx=await browser.newContext();
 await ctx.route("https://bfit-connected-qa.trainwithbfit.workers.dev/**",r=>r.fulfill({contentType:r.request().url().endsWith(".mjs")?"text/javascript":"text/html",body:r.request().url().endsWith(".mjs")?lock:"<!doctype html><title>Lock review</title>"}));
 const a=await ctx.newPage(),b=await ctx.newPage();await Promise.all([a.goto("https://bfit-connected-qa.trainwithbfit.workers.dev/"),b.goto("https://bfit-connected-qa.trainwithbfit.workers.dev/")]);
 await a.evaluate(async()=>{const {withConnectedTrainingLock}=await import("/lock.mjs");window.hold=new Promise(resolve=>{window.release=resolve;});window.entered=false;window.op=withConnectedTrainingLock(async()=>{window.entered=true;await window.hold;});});
 await a.waitForFunction(()=>window.entered);
 assert(await b.evaluate(async()=>{const {withConnectedTrainingLock}=await import("/lock.mjs");try{await withConnectedTrainingLock(()=>{throw Error("unexpected callback")});return false;}catch(e){return e.message==="Another account review is active";}}));
 await a.evaluate(async()=>{release();await op;});
 assert.equal(await b.evaluate(async()=>{const {withConnectedTrainingLock}=await import("/lock.mjs");return withConnectedTrainingLock(()=>42);}),42);
 assert(await b.evaluate(async()=>{const {withConnectedTrainingLock}=await import("/lock.mjs");try{await withConnectedTrainingLock(()=>42,{locks:null});return false;}catch{return true;}}));
 console.log("BFIT_CONNECTED_TRAINING_LOCK_BROWSER_PASS; two actual tabs, concurrent operation held, release and unsupported browser fail closed");
}finally{await browser.close();}
