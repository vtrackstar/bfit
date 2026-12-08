// Actual public HTTPS, isolated fictional training data, deliberately delayed
// real module request to expose first-visit readiness. No response substitution.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {chromium,firefox,webkit} from "playwright";
const origin="https://bfit-app.trainwithbfit.workers.dev",base="/bfit/app/";
const local=process.env.BFIT_5K_READY_OVERLAY==="1",root="beta-5k-startup-ready-overlay/candidate",meta=local?JSON.parse(readFileSync("beta-5k-startup-ready-overlay/review.json","utf8")):null,files=local?new Map(JSON.parse(readFileSync(root+"/app/package-inventory.json","utf8")).entries.map(e=>{const b=readFileSync(root+"/"+e.path);assert.equal(createHash("sha256").update(b).digest("hex"),e.sha256);return [e.path,b];})):null;
const mime=p=>p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":p.endsWith(".svg")?"image/svg+xml":"application/octet-stream";
const results=[];
for(const [name,engine] of Object.entries({chromium,firefox,webkit})){
 const browser=await engine.launch();
 try{
 const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block",timezoneId:"America/New_York"});
 let delayed=false,release,observe;const gate=new Promise(r=>release=r),observed=new Promise(r=>observe=r);
 if(local)await c.route("**/*",async r=>{const u=new URL(r.request().url());if(u.origin!==origin||!u.pathname.startsWith(base))return r.abort();const path=u.pathname.slice(base.length),b=files.get(path);if(path==="runtime/common-5k-lifecycle.fixture.mjs"){delayed=true;observe();await gate;}return r.fulfill({status:b?200:404,contentType:mime(path),headers:meta.headers,body:b??"Not found"});});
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
 if(!local)await c.route("**/runtime/common-5k-lifecycle.fixture.mjs",async r=>{delayed=true;observe();await gate;await r.continue();});
 const nav=p.goto(origin+base+"milestones/first-5k/index.html",{waitUntil:"commit"});
 await nav;
 const form=p.locator("#intake"),button=form.getByRole("button",{name:"Build my running plan",exact:true});
 try{
  await button.waitFor({timeout:10000});
  await p.locator("#walk").selectOption("5");await p.locator("#days").selectOption("2");await p.locator("#ready").check();
  // No requirement to wait for hidden implementation details as a user.
  await p.waitForFunction(()=>!window.__bfitSubmitReady("intake"),null,{timeout:3000});
  await Promise.race([observed,new Promise((_,reject)=>setTimeout(()=>reject(Error("Expected delayed module request")),5000))]);assert(delayed,"Expected slow module request");
  const earlyEnabled=await button.isEnabled();
  const earlyStatus=await p.locator("#status").textContent();
  if(earlyEnabled)await button.click({noWaitAfter:true,timeout:3000});
  console.log("LIVE 5K EARLY",JSON.stringify({name,earlyEnabled,earlyStatus,violations}));
  release();
  await p.waitForFunction(()=>window.__bfitSubmitReady("intake"),null,{timeout:15000});
  if(local)await p.waitForFunction(()=>!document.querySelector("#intake button").disabled,null,{timeout:15000});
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
console.log(local?"SEALED OVERLAY 5K FIRST CLICK":"LIVE 5K FIRST CLICK",JSON.stringify(results));
assert(results.every(r=>r.pass),"An enabled pre-initialization click was not honored; gate the form until ready.");
