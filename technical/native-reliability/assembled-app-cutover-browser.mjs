import assert from "node:assert/strict";
import {chromium,firefox,webkit} from "playwright";
const base="http://127.0.0.1:8765";
let checks=0;const check=(v,m)=>{assert(v,m);checks++};
for(const [name,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext();
  const a=await ctx.newPage(),b=await ctx.newPage();
  await ctx.route("**/*",r=>r.request().url().startsWith(base+"/")?r.continue():r.abort());
  // Only synthetic blank documents; no public or app workout controller runs.
  await ctx.route(base+"/cutover-test/*",r=>r.fulfill({contentType:"text/html",body:"<!doctype html><title>Fictional cutover rehearsal</title>"}));
  await a.goto(base+"/cutover-test/app");await b.goto(base+"/cutover-test/website");
  const install=()=>a.evaluate(async()=>{
   const {createLegacyChangeGuard}=await import("/technical/app-integration/local-production-isolation.mjs");
   if(window.cutoverListener)removeEventListener("storage",window.cutoverListener);
   window.cutoverGuard=createLegacyChangeGuard(localStorage);
   window.cutoverEvents=0;
   window.cutoverListener=e=>{window.cutoverEvents++;window.cutoverGuard.observe(e);};
   addEventListener("storage",window.cutoverListener);
   return window.cutoverGuard.check();
  });
  const initial=await install();
  check(initial.status==="unchanged-observation"&&!initial.trainingAuthorized,name+" no authorization from empty origin");
  await b.evaluate(()=>localStorage.setItem("bfit-mobility-draft-v1",JSON.stringify({synthetic:true})));
  await a.waitForFunction(()=>window.cutoverEvents>0);
  check(await a.evaluate(()=>window.cutoverGuard.check().status==="review-required"),name+" real cross-tab record detected");
  await b.evaluate(()=>localStorage.removeItem("bfit-mobility-draft-v1"));
  check(await a.evaluate(()=>window.cutoverGuard.check().status==="review-required"),name+" deletion cannot clear review latch");
  await a.evaluate(()=>{removeEventListener("storage",window.cutoverListener);});
  // Scan must catch changed bytes even if events are not being delivered/handled.
  await install();await a.evaluate(()=>removeEventListener("storage",window.cutoverListener));
  await b.evaluate(()=>localStorage.setItem("bfit-safety-v1:hold:synthetic-review",JSON.stringify({synthetic:true})));
  check(await a.evaluate(()=>window.cutoverGuard.check().status==="review-required"),name+" synchronous scan sees hold without event handling");
  const before=await b.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
  await a.evaluate(()=>window.cutoverGuard.check());
  check(before===await b.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),name+" no original record changes");
  await install();
  await b.evaluate(()=>localStorage.clear());
  await a.waitForFunction(()=>window.cutoverEvents>0);
  check(await a.evaluate(()=>window.cutoverGuard.check().status==="review-required"),name+" storage clear requires review");
  await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"cross-tab synthetic detection only; no writer exclusion or production admission",releaseAdmission:false}));
assert.equal(checks,18);
