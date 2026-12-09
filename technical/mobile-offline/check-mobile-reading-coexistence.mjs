// Actual nested reading and training workers, same origin, exact sealed files.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {createServer} from "node:http";
import {chromium,firefox,webkit} from "playwright";
import {mobileManager,managerPath} from "./mobile-installation-adapter.mjs";
import {readingEntries} from "../native-reliability/assembled-reading-builder.mjs";
import {createPrivateBoundaryProbe,qualifyPrivateBoundary} from "../combined-qualification/private-cache-boundary-probe.mjs";
assert.equal(readingEntries.length,9);
const root=process.env.BFIT_COMBINED_CANDIDATE_ROOT||"mobile-offline-candidate",dir=root+"/candidate",prefix="/bfit/app/",sha=b=>createHash("sha256").update(b).digest("hex");
assert(["mobile-offline-candidate","combined-mobile-candidate"].includes(root));
const raw=readFileSync(join(dir,"app/package-inventory.json")),inventory=JSON.parse(raw),review=JSON.parse(readFileSync(root+"/review.json"));
assert.equal(review.candidateSeal,sha(raw));assert.equal(review.releaseAdmission,false);
const files=new Map(inventory.entries.map(e=>{const b=readFileSync(join(dir,e.path));assert.equal(sha(b),e.sha256);assert.equal(b.length,e.bytes);return [e.path,b];}));
let offline=false,corruptTraining=false;
const privateProbe=createPrivateBoundaryProbe(prefix);
const server=createServer((q,r)=>{
 const u=new URL(q.url,"http://127.0.0.1");r.setHeader("Cache-Control","no-store");
 if(offline){q.socket.destroy();return;}
 if(privateProbe.handle(q,r,u))return;
 if(q.method!=="GET"||!u.pathname.startsWith(prefix)){r.writeHead(404);r.end();return;}
 const path=u.pathname.slice(prefix.length);let b=(!u.search||path.startsWith("offline/"))?files.get(path):null;
 if(corruptTraining&&path==="app/empty-records.json"&&b)b=Buffer.concat([b,Buffer.from("corrupt")]);
 if(!b){r.writeHead(404);r.end();return;}
 r.setHeader("Content-Type",path.endsWith(".html")?"text/html; charset=utf-8":/\.m?js$/.test(path)?"text/javascript":path.endsWith(".css")?"text/css":path.endsWith(".json")?"application/json":path.endsWith(".png")?"image/png":"application/octet-stream");r.end(b);
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin="http://127.0.0.1:"+server.address().port,base=origin+prefix;
for(const [p,b] of files)if(!p.startsWith("offline/")&&/\.m?js$/.test(p))files.set(p,Buffer.from(b.toString().replaceAll(review.origin,origin)));
const entries=review.cohort.entries.map(e=>{assert(!e.path.startsWith("offline/"));const b=files.get(e.path);return {path:e.path,bytes:b.length,sha256:sha(b)};});
const cohort={id:sha(JSON.stringify(entries)),entries,bytes:entries.reduce((n,e)=>n+e.bytes,0),releaseAdmission:false},cacheName="bfit-mobile-training-v1-"+cohort.id;
for(const [p,b] of mobileManager({origin,cohort,loopback:true}))files.set(p,b);
let checks=0;const ck=(v,m)=>{assert(v,m);checks++;console.log("COEXIST-CHECK "+checks+" "+m);};
try{for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();try{for(const order of ["training-first","reading-first"]){
  const ctx=await browser.newContext({viewport:{width:390,height:844}}),p=await ctx.newPage(),q=await ctx.newPage();
  const label=engine+" "+order;
  async function installTraining(){
   await p.goto(origin+managerPath);
   const download=p.getByRole("button",{name:"Download training",exact:true});
   if(order==="reading-first"){
    const readingState=()=>q.evaluate(async()=>{const out=[];for(const n of (await caches.keys()).sort()){if(n.startsWith("bfit-mobile-training-v1-"))continue;const c=await caches.open(n);for(const req of await c.keys()){const r=await c.match(req),bytes=await r.arrayBuffer();const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");out.push([n,req.url,hash]);}}return out.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));});
    const previous=await readingState();ck(previous.length>0,label+" real reading cached before rejected install");
    corruptTraining=true;try{await download.click();await p.getByRole("status").filter({hasText:"Download could not be confirmed."}).waitFor();}finally{corruptTraining=false;}
    ck(await p.evaluate(async()=>!(await caches.keys()).some(n=>n.startsWith("bfit-mobile-training-v1-"))),label+" failed training install cleans only partial training cohort");
    ck(JSON.stringify(await readingState())===JSON.stringify(previous),label+" rejected training install preserves exact reading cache bytes");
    ck(await q.getByRole("link",{name:"Open Exercise Library",exact:true}).isVisible(),label+" reading remains available after rejected training install");
   }
   await download.click();
   await p.getByRole("status").filter({hasText:"Saved download verified."}).waitFor();
   await p.getByRole("link",{name:"Open BFit training"}).click();
   await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
   if(root==="combined-mobile-candidate"){
    await p.goto(base+"app/index.html#more");
    ck(await p.getByRole("link",{name:"Manage training downloads",exact:true}).getAttribute("href")==="../install/download.html",label+" current More training entry");
    ck(await p.getByRole("link",{name:"Manage educational downloads",exact:true}).getAttribute("href")==="../offline/pilot.html",label+" current More reading entry");
    await p.goto(base+"app/index.html#learn");
    ck(await p.getByRole("link",{name:"Manage educational downloads",exact:true}).getAttribute("href")==="../offline/pilot.html",label+" current Learn reading entry");
    await p.goto(base+"app/index.html#today");
   }
   const start=p.getByRole("button",{name:"Start saving workouts on this device",exact:true});
   await start.waitFor();ck(await start.isDisabled(),label+" fresh start requires declaration");
   const declaration=root==="combined-mobile-candidate"?p.getByRole("checkbox",{name:/starting fresh/i}):p.getByLabel("I have no known previous BFit training records to move or recover. This is a fresh start.",{exact:true});
   await declaration.check();
   ck(await start.isEnabled(),label+" explicit declaration enables fresh start");
   await start.click();
   if(root==="combined-mobile-candidate")await p.getByRole("heading",{name:"Choose what to work on",exact:true}).waitFor();
   else await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  }
  async function installReading(){
   await q.goto(base+"offline/pilot.html");try{await q.locator("#choices:not([disabled])").waitFor();}catch(e){throw Error(label+" reading init "+JSON.stringify(await q.evaluate(async()=>({screen:document.body.innerText,controller:navigator.serviceWorker.controller?.scriptURL,registrations:(await navigator.serviceWorker.getRegistrations()).map(r=>({scope:r.scope,active:r.active?.scriptURL,waiting:r.waiting?.scriptURL,installing:r.installing?.scriptURL}))}))),{cause:e});}
   for(const [title,path,blob,purpose,id] of readingEntries)await q.locator("#resource-options input[value="+id+"]").check();
   await q.getByRole("button",{name:"Download selected",exact:true}).click();
   for(const [title] of readingEntries)await q.getByRole("link",{name:"Open "+title,exact:true}).waitFor();
  }
  if(order==="training-first"){await installTraining();await installReading();}else{await installReading();await installTraining();}
  const read=()=>p.evaluate(async()=>{const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs");return a.inspectAdmissionFixture(indexedDB);});
  const before=await read();ck(before?.snapshot?.revision===0&&before.admission?.kind==="fresh-explicit"&&!before.conflict,label+" explicit training authority");
  const registrations=await p.evaluate(async()=> (await navigator.serviceWorker.getRegistrations()).map(r=>r.scope).sort());
  ck(JSON.stringify(registrations)===JSON.stringify([base,base+"offline/"].sort()),label+" exact nested registrations");
  const controls=await Promise.all([p,q].map(x=>x.evaluate(()=>navigator.serviceWorker.controller?.scriptURL)));
  ck(controls[0]===base+"install-worker.js"&&controls[1]===base+"offline/advanced-worker.js",label+" correct worker per document");
  const cacheKeys=()=>p.evaluate(async n=>(await(await caches.open(n)).keys()).map(k=>k.url).sort(),cacheName);
  const trainingKeys=await cacheKeys();
  ck(JSON.stringify(trainingKeys)===JSON.stringify(entries.map(e=>base+e.path).sort()),label+" exact training cache");
  const readingCaches=await q.evaluate(async n=>(await caches.keys()).filter(k=>k!==n).sort(),cacheName);
  ck(readingCaches.length>0,label+" independent reading cache names");
  offline=true;await ctx.setOffline(true);
  for(const [title,path] of readingEntries){
   await q.getByRole("link",{name:"Open "+title,exact:true}).click();
   await q.waitForFunction(()=>document.documentElement.dataset.exampleSafety==="paused");
   ck(new URL(q.url()).pathname.endsWith("/"+path)&&new URL(q.url()).pathname.includes("/offline/releases/"),label+" offline reading-only boundary "+title);
   await q.getByRole("link",{name:"Back to downloads",exact:true}).click();
  }
  ck(JSON.stringify(await read())===JSON.stringify(before),label+" all nine reading resources leave native records unchanged");
  await q.getByRole("link",{name:"Open Exercise Library",exact:true}).click();await q.locator("#search").fill("squat");
  // Catalog delivery and rendering are asynchronous in the nested worker.
  // Wait for actual matching content, not an arbitrary sleep or an empty page.
  await q.locator("article.movement").filter({hasText:/squat/i}).first().waitFor({timeout:15000});
  ck(await q.locator("article.movement").filter({hasText:/squat/i}).count()>0,label+" offline reading search");
  await q.getByRole("link",{name:"Back to downloads",exact:true}).click();
  await q.getByRole("button",{name:"Remove Mobility",exact:true}).click();await q.getByRole("link",{name:"Open Mobility",exact:true}).waitFor({state:"detached"});
  ck(await q.getByRole("link",{name:"Open Exercise Library",exact:true}).isVisible(),label+" reading removal retains other reading");
  for(const [title] of readingEntries.filter(r=>r[0]!=="Mobility"))await q.getByRole("link",{name:"Open "+title,exact:true}).waitFor();
  ck(await q.getByRole("link",{name:"Open Mobility",exact:true}).count()===0,label+" removing one pack retains all eight other packs");
  ck(JSON.stringify(await cacheKeys())===JSON.stringify(trainingKeys),label+" reading removal leaves exact training keys");
  await p.goto(base+"guides/build-your-glutes/index.html");await p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved"}).waitFor();
  await p.getByLabel("Hip-thrust machine: Weight",{exact:true}).fill("20");await p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved"}).waitFor();
  await p.goto(base+"app/index.html#train");await p.getByRole("link",{name:"Open Build Your Glutes",exact:true}).waitFor();
  if(root==="combined-mobile-candidate"){
   await p.goto(base+"app/index.html#progress");
   const filter=p.locator("#progress-program-filter");await filter.waitFor();await filter.selectOption("build-glutes");
   ck(await p.locator(".training-progress-results h2").innerText()==="Build Your Glutes",label+" current offline Progress renders saved program");
  }
  const after=await read();
  ck(after?.admission?.kind==="fresh-explicit"&&!after.conflict&&after.snapshot.revision>before.snapshot.revision&&after.snapshot.rows.some(([k])=>k==="bfit-glutes-v1"),label+" actual disconnected native save");
  ck(await q.getByRole("link",{name:"Open Exercise Library",exact:true}).isVisible(),label+" training save leaves reading available");
  ck(JSON.stringify(await cacheKeys())===JSON.stringify(trainingKeys),label+" training save does not add cached responses");
  await ctx.setOffline(false);offline=false;
  await qualifyPrivateBoundary({ctx,p,origin,privateProbe,read,expected:after,ck,label,setOffline:v=>{offline=v;}});
  await ctx.close();
 }}finally{offline=false;await browser.close();}
}}finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
assert.equal(checks,156+6*16+(root==="combined-mobile-candidate"?6*4:0));console.log(JSON.stringify({checks,scope:"mobile manager and actual reading packs; two installation orders; loopback candidate",releaseAdmission:false}));
