// Actual public HTTPS, isolated fictional training data, deliberately delayed
// real module request to expose first-visit readiness. No response substitution.
import assert from "node:assert/strict";
import {chromium,firefox,webkit} from "playwright";
const origin="https://bfit-app.trainwithbfit.workers.dev",base="/bfit/app/";
const results=[];
for(const [name,engine] of Object.entries({chromium,firefox,webkit})){
 const browser=await engine.launch();
 try{
 const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block",timezoneId:"America/New_York"});
 const p=await c.newPage();
 await p.addInitScript(()=>{
  const orig=EventTarget.prototype.addEventListener,registered=new WeakSet();
  Object.defineProperty(window,"__bfitSubmitReady",{value:id=>registered.has(document.getElementById(id))});
  EventTarget.prototype.addEventListener=function(type,...args){const result=orig.call(this,type,...args);if(type==="submit"&&this instanceof HTMLFormElement)registered.add(this);return result;};
 });
 const violations=[];p.on("console",m=>{if(m.type()==="error")violations.push(m.text());});
 p.on("pageerror",e=>violations.push(String(e)));
 await p.goto(origin+base+"app/index.html");
 await p.getByLabel("I have no known previous BFit training records to move or recover. This is a fresh start.",{exact:true}).check();
 await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).click();
 await p.getByRole("link",{name:"Open Your First 5K",exact:true}).waitFor();
 let delayed=false,release;
 const gate=new Promise(r=>release=r);
 await c.route("**/runtime/common-5k-lifecycle.fixture.mjs",async r=>{delayed=true;await gate;await r.continue();});
 const nav=p.goto(origin+base+"milestones/first-5k/index.html",{waitUntil:"commit"});
 await nav;
 const form=p.locator("#intake"),button=form.getByRole("button",{name:"Build my running plan",exact:true});
 try{
  await button.waitFor({timeout:10000});
  await p.locator("#walk").selectOption("5");await p.locator("#days").selectOption("2");await p.locator("#ready").check();
  // No requirement to wait for hidden implementation details as a user.
  await p.waitForFunction(()=>!window.__bfitSubmitReady("intake"),null,{timeout:3000});
  assert(delayed,"Expected slow real module request");
  const earlyEnabled=await button.isEnabled();
  const earlyStatus=await p.locator("#status").textContent();
  if(earlyEnabled)await button.click({noWaitAfter:true,timeout:3000});
  console.log("LIVE 5K EARLY",JSON.stringify({name,earlyEnabled,earlyStatus,violations}));
  release();
  await p.waitForFunction(()=>window.__bfitSubmitReady("intake"),null,{timeout:15000});
  // A protected UI may allow the intended action only after readiness.
  // Never silently retry an accepted click: explicitly report early exposure.
  const savedBeforeRetry=await p.locator("#pre").isVisible();
  if(!savedBeforeRetry){await button.click({noWaitAfter:true,timeout:10000});await p.locator("#pre").waitFor({timeout:15000});}
  await p.getByText("Saved on this device.",{exact:true}).waitFor();
  const row=await p.evaluate(async()=>{const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs");return (await a.inspectAdmissionFixture(indexedDB)).snapshot.rows.find(([k])=>k==="bfit-first-5k-dev-v1");});
  assert(row&&JSON.parse(row[1]).state&&JSON.parse(row[1]).state.history.length===0);
  results.push({name,earlyEnabled,savedBeforeRetry,planSaved:true,violations,pass:!earlyEnabled||savedBeforeRetry});
 }finally{release();await c.close();}
 }finally{await browser.close();}
}
console.log("LIVE 5K FIRST CLICK",JSON.stringify(results));
assert(results.every(r=>r.pass),"An enabled pre-initialization click was not honored; gate the form until ready.");
