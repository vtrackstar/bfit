// Exact private package lifecycle rehearsal. Only test worker scope is
// relaxed to localhost. No production requests or user data.
import assert from "node:assert/strict";
import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
import {resolve,sep} from "node:path";
import {createHash} from "node:crypto";
import {createServer} from "node:http";
import {chromium} from "playwright";
const [parentArg,candidateArg,receiptArg]=process.argv.slice(2);
assert(parentArg&&candidateArg&&receiptArg);
const hash=b=>createHash("sha256").update(b).digest("hex");
const receipt=JSON.parse(readFileSync(receiptArg));
const parentSeal="059a0aa5387757deaaba33940a3e387dd977111fa4aeb6ff17544665ac91a782";
assert.equal(receipt.parentSeal,parentSeal);assert.equal(receipt.deploy,false);assert.equal(receipt.releaseAdmission,false);
function packageAt(root,seal){
 root=resolve(root);const raw=readFileSync(resolve(root,"app/package-inventory.json"));assert.equal(hash(raw),seal);
 const inventory=JSON.parse(raw),files=new Map();assert.equal(inventory.releaseAdmission,false);
 for(const row of inventory.entries){const p=resolve(root,row.path);assert(p.startsWith(root+sep)&&!files.has(row.path));const b=readFileSync(p);assert.equal(b.length,row.bytes);assert.equal(hash(b),row.sha256);files.set(row.path,b);}
 const worker=files.get("install-worker.js").toString(),line=worker.split("\n")[0];assert(line.startsWith("const COHORT=")&&line.endsWith(";"));
 const cohort=JSON.parse(line.slice(13,-1));assert.equal(hash(JSON.stringify(cohort.entries)),cohort.id);
 for(const e of cohort.entries){const b=files.get(e.path);assert(b);assert.equal(b.length,e.bytes);assert.equal(hash(b),e.sha256);}
 const guard='if(prefix.href!=="https://bfit-app.trainwithbfit.workers.dev/bfit/app/")throw Error("Unreviewed worker scope");';
 assert.equal(worker.split(guard).length,2);
 const patched=worker.replace(guard,'if(prefix.hostname!=="127.0.0.1"||prefix.pathname!=="/bfit/app/")throw Error("Unreviewed worker scope");');
 return {files,cohort,worker:Buffer.from(patched),seal};
}
const parent=packageAt(parentArg,parentSeal),candidate=packageAt(candidateArg,receipt.candidateSeal);
assert.notEqual(parent.cohort.id,candidate.cohort.id);assert.equal(candidate.cohort.id,receipt.cohort);
for(const e of parent.cohort.entries)assert(candidate.cohort.entries.some(n=>n.path===e.path),"Preserve prior cached paths");
let selected=parent,disconnected=false,failPath=null,injectedFailures=0,workerRequests=0;
const prefix="/bfit/app/",testPage="__cache_rehearsal__.html",controlledPage="guides/mobility/example-week.html",checks=[];
assert(parent.cohort.entries.some(e=>e.path===controlledPage)&&candidate.cohort.entries.some(e=>e.path===controlledPage));
const lifecycleRequests=[];
const types={html:"text/html",mjs:"text/javascript",js:"text/javascript",json:"application/json",css:"text/css",svg:"image/svg+xml",png:"image/png",webp:"image/webp",webmanifest:"application/manifest+json"};
const server=createServer((req,res)=>{
 const pathname=new URL(req.url,"http://127.0.0.1").pathname;
 if(disconnected){req.socket.destroy();return;}
 if(pathname==="/__transition_control__.html"){res.writeHead(200,{"Content-Type":"text/html","Cache-Control":"no-store"});res.end("<!doctype html><title>Outside worker scope</title>");return;}
 if(!pathname.startsWith(prefix)){res.writeHead(404);res.end();return;}
 const path=pathname.slice(prefix.length);
 if(path==="install-worker.js")workerRequests++;
 if(path==="install-worker.js"||path==="app/index.html")lifecycleRequests.push({path,seal:selected.seal,failed:path===failPath});
 if(path===failPath){injectedFailures++;res.writeHead(503);res.end();return;}
 let bytes=path===testPage?Buffer.from("<!doctype html><title>Isolated cache rehearsal</title>"):path==="install-worker.js"?selected.worker:selected.files.get(path);
 if(!bytes){res.writeHead(404);res.end();return;}
 if(path==="install/download.mjs"){
  const source=bytes.toString(),guard='if(location.origin!=="https://bfit-app.trainwithbfit.workers.dev"||!isSecureContext||!navigator.serviceWorker||!globalThis.caches)throw Error("Unsupported diagnostic environment");';
  assert.equal(source.split(guard).length,2);bytes=Buffer.from(source.replace(guard,'if(!isSecureContext||!navigator.serviceWorker||!globalThis.caches)throw Error("Unsupported diagnostic environment");'));
 }
 res.writeHead(200,{"Content-Type":types[path.split(".").pop()]||"application/octet-stream","Cache-Control":"no-store"});res.end(bytes);
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin="http://127.0.0.1:"+server.address().port,base=origin+prefix;
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({serviceWorkers:"allow",viewport:{width:390,height:844}});
 const page=await context.newPage();page.setDefaultTimeout(60000);
 const check=label=>{checks.push(label);console.log("CACHE_TRANSITION_PASS "+label);};
 const go=async(p,path=controlledPage)=>{const r=await p.goto(base+path,{waitUntil:"domcontentloaded"});assert.equal(r.status(),200);};
 const cachesFor=p=>p.evaluate(()=>caches.keys());
 const name=p=>"bfit-mobile-training-v1-"+p.cohort.id;
 async function waitActive(p){await p.waitForFunction(async()=>{const r=await navigator.serviceWorker.getRegistration("/bfit/app/");return r?.active?.state==="activated"&&!r.installing&&!r.waiting;},null,{timeout:60000});}
 async function bodyHash(p,path){return p.evaluate(async path=>{const r=await fetch(path);if(!r.ok)throw Error("Fetch failed "+r.status);const b=await crypto.subtle.digest("SHA-256",await r.arrayBuffer());return Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,"0")).join("");},base+path);}
 // CDP exposes service-worker version IDs across documents. Keep an
 // out-of-scope observer alive before the update, so a fresh navigation
 // cannot race the registration's per-document waiting reference.
 const observer=await context.newPage();await observer.goto(origin+"/__transition_control__.html");
 const cdp=await context.newCDPSession(observer),versions=new Map();
 cdp.on("ServiceWorker.workerVersionUpdated",e=>{for(const v of e.versions)versions.set(v.versionId,v);});
 await cdp.send("ServiceWorker.enable");
 const states=()=>[...versions.values()].filter(v=>v.scriptURL===base+"install-worker.js");
 async function waitVersion(predicate,label){
  const start=Date.now();
  while(Date.now()-start<60000){const matches=states().filter(predicate);if(matches.length===1)return matches[0];await new Promise(r=>setTimeout(r,100));}
  console.log("CACHE_VERSION_DIAGNOSTIC "+JSON.stringify({label,versions:states()}));
  throw Error(label);
 }
 async function activateWaiting(oldPage){
  const waiting=await waitVersion(v=>v.status==="installed","Expected one installed waiting worker");
  await oldPage.close();
  await waitVersion(v=>v.versionId===waiting.versionId&&v.status==="activated","Expected exact waiting version to activate");
  const next=await context.newPage();return next;
 }
 async function requireExactResponse(p,expected,label){
  const value=await bodyHash(p,"app/index.html");
  if(value!==hash(expected.files.get("app/index.html")))console.log("CACHE_BYTES_DIAGNOSTIC "+JSON.stringify({label,actual:value,expected:hash(expected.files.get("app/index.html")),parent:hash(parent.files.get("app/index.html")),candidate:hash(candidate.files.get("app/index.html")),requests:lifecycleRequests.slice(-15)}));
  assert.equal(value,hash(expected.files.get("app/index.html")),label);
 }
 async function waitControl(p){
  // Match the already qualified offline test: a normal reload after the
  // registration becomes active, rather than assuming a goto is controlled.
  await p.reload({waitUntil:"domcontentloaded"});
  try{await p.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:15000});}catch(error){
   console.log("CACHE_CONTROL_DIAGNOSTIC "+JSON.stringify(await p.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration("/bfit/app/");return {href:location.href,scope:r?.scope,active:r?.active?.state??null,script:r?.active?.scriptURL??null,controller:navigator.serviceWorker.controller?.scriptURL??null,cacheNames:await caches.keys()};})));
   throw error;
  }
 }
 await go(page,"install/download.html");
 await page.waitForFunction(()=>!document.querySelector("#download").disabled&&document.querySelector("#status").textContent.includes("Training is not downloaded on this device."));
 await page.locator("#download").click();await page.getByText("Saved download verified.",{exact:true}).waitFor({timeout:60000});
 await waitActive(page);await waitControl(page);
 assert((await cachesFor(page)).includes(name(parent)));assert.equal(await bodyHash(page,"app/index.html"),hash(parent.files.get("app/index.html")));
 // Sentinel in an isolated test-only database proves lifecycle does not
 // clear IndexedDB. Real authority record persistence is tested separately.
 await page.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open("bfit-cache-rehearsal-only",1);r.onupgradeneeded=()=>r.result.createObjectStore("sentinel");r.onerror=()=>reject(r.error);r.onsuccess=()=>{const d=r.result,t=d.transaction("sentinel","readwrite");t.objectStore("sentinel").put("retain-me","record");t.oncomplete=()=>{d.close();resolve();};t.onerror=()=>reject(t.error);};}));
 check("prior cohort installed and serving exact bytes");
 selected=candidate;failPath="app/index.html";
 // Observe the new worker itself, before update() returns. Registration
 // properties can be briefly empty before updatefound is dispatched.
 const beforeRequests=workerRequests;
 const terminal=await page.evaluate(async()=>{
  const r=await navigator.serviceWorker.getRegistration("/bfit/app/");
  return await new Promise((resolve,reject)=>{
   let w=null;
   const deadline=setTimeout(()=>finish(Error("Injected update never reached a terminal state")),45000);
   function finish(error,value){clearTimeout(deadline);r.removeEventListener("updatefound",track);w?.removeEventListener("statechange",state);error?reject(error):resolve(value);}
   function state(){if(w&&["redundant","installed","activated"].includes(w.state))finish(null,w.state);}
   function track(){const candidate=r.installing||r.waiting;if(!candidate||candidate===w)return;w?.removeEventListener("statechange",state);w=candidate;w.addEventListener("statechange",state);state();}
   r.addEventListener("updatefound",track);
   r.update().then(track).catch(error=>{if(!w)finish(error);});
  });
 });
 assert.equal(terminal,"redundant","Injected update must fail installation");
 assert(workerRequests>beforeRequests,"Candidate worker script must actually be requested");
 // A registration update can resolve before the asynchronous install
 // failure and partial-cache cleanup are observable. Require both the real
 // injected fetch failure and settled worker/cache state, never a blind delay.
 await page.waitForFunction(async cacheName=>{const r=await navigator.serviceWorker.getRegistration("/bfit/app/");return r?.active?.state==="activated"&&!r.installing&&!r.waiting&&!await caches.has(cacheName);},name(candidate),{timeout:60000});
 assert(injectedFailures>0,"The candidate install must actually encounter the injected failed resource");
 assert(!(await cachesFor(page)).includes(name(candidate)));assert.equal(await bodyHash(page,"app/index.html"),hash(parent.files.get("app/index.html")));
 check("failed successor leaves prior active cache intact");
 failPath=null;
 await page.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration("/bfit/app/");await r.update();});
 await page.waitForFunction(async()=>{const r=await navigator.serviceWorker.getRegistration("/bfit/app/");return r.waiting?.state==="installed";},null,{timeout:60000});
 assert((await cachesFor(page)).includes(name(candidate)));assert.equal(await bodyHash(page,"app/index.html"),hash(parent.files.get("app/index.html")));
 check("successor waits for existing controlled window to close");
 const next=await activateWaiting(page);await go(next,"install/download.html");await waitControl(next);
 await requireExactResponse(next,candidate,"Activated successor must serve candidate bytes");
 for(const n of [name(parent),name(candidate)])assert((await cachesFor(next)).includes(n));
 disconnected=true;assert.equal(await bodyHash(next,"app/index.html"),hash(candidate.files.get("app/index.html")));disconnected=false;
 check("new cohort serves exact offline bytes; previous cache retained");
 selected=parent;
 await next.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration("/bfit/app/");await r.update();});
 await next.waitForFunction(async()=>{const r=await navigator.serviceWorker.getRegistration("/bfit/app/");return r.waiting?.state==="installed";},null,{timeout:60000});
 assert.equal(await bodyHash(next,"app/index.html"),hash(candidate.files.get("app/index.html")));
 const rollback=await activateWaiting(next);await go(rollback,"install/download.html");await waitControl(rollback);
 await requireExactResponse(rollback,parent,"Activated rollback must serve parent bytes");
 const sentinel=await rollback.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open("bfit-cache-rehearsal-only",1);r.onerror=()=>reject(r.error);r.onsuccess=()=>{const d=r.result,q=d.transaction("sentinel").objectStore("sentinel").get("record");q.onsuccess=()=>{d.close();resolve(q.result);};q.onerror=()=>reject(q.error);};}));
 assert.equal(sentinel,"retain-me");
 check("normal rollback serves parent bytes and preserves local sentinel");
 await cdp.detach();await context.close();
}finally{await browser.close();await new Promise(r=>server.close(r));}
mkdirSync("artifacts/experience-cache-transition",{recursive:true});
writeFileSync("artifacts/experience-cache-transition/report.json",JSON.stringify({parentSeal,candidateSeal:receipt.candidateSeal,checks,releaseAdmission:false,deploy:false,limitation:"Loopback test-only origin, sentinel storage; real workout and nutrition records covered separately."},null,2));
