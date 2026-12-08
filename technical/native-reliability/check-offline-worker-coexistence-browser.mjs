// Actual nested reading and training workers, same origin, exact sealed files.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {createServer} from "node:http";
import {chromium,firefox,webkit} from "playwright";
const root="consolidated-app-audit",prefix="/bfit/app-rehearsal/",sha=b=>createHash("sha256").update(b).digest("hex");
const raw=readFileSync(join(root,"app/package-inventory.json")),inventory=JSON.parse(raw),review=JSON.parse(readFileSync("offline-training-closure-review.json"));
assert.equal(review.inventorySha256,sha(raw));assert.equal(review.releaseAdmission,false);
const original=new Map(inventory.entries.map(e=>[e.path,e])),training=new Map(),reading=new Map();
let offline=false,worker;
const server=createServer((q,r)=>{
 const u=new URL(q.url,"http://127.0.0.1");r.setHeader("Cache-Control","no-store");
 if(offline){r.writeHead(503);r.end("Disconnected");return;}
 if(q.method!=="GET"||!u.pathname.startsWith(prefix)){r.writeHead(404);r.end();return;}
 const path=u.pathname.slice(prefix.length);
 if(path==="training-worker-diagnostic.js"&&!u.search){r.setHeader("Content-Type","text/javascript");r.end(worker);return;}
 const b=reading.get(path)||(!u.search&&training.get(path));
 if(!b){r.writeHead(404);r.end();return;}
 r.setHeader("Content-Type",path.endsWith(".html")?"text/html; charset=utf-8":/\.m?js$/.test(path)?"text/javascript":path.endsWith(".css")?"text/css":path.endsWith(".json")?"application/json":"application/octet-stream");r.end(b);
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin="http://127.0.0.1:"+server.address().port,base=origin+prefix;
const load=e=>{const b=readFileSync(join(root,e.path));assert.equal(sha(b),e.sha256,e.path);return b;};
for(const e of review.candidateFiles){assert.equal(original.get(e.path)?.sha256,e.sha256);assert(!e.path.startsWith("offline/"));let b=load(e);if(/\.m?js$/.test(e.path))b=Buffer.from(b.toString().replaceAll('"https://vtrackstar.github.io"','"'+origin+'"').replaceAll("'https://vtrackstar.github.io'","'"+origin+"'"));training.set(e.path,b);}
for(const e of inventory.entries.filter(e=>e.path.startsWith("offline/")))reading.set(e.path,load(e));
const entries=[...training].map(([path,b])=>({path,bytes:b.length,sha256:sha(b)})),cohort={id:sha(JSON.stringify(entries)),entries},cacheName="bfit-training-diagnostic-"+cohort.id;
worker="const COHORT="+JSON.stringify(cohort)+";\n"+readFileSync(new URL("./training-offline-worker-diagnostic.js",import.meta.url),"utf8");
let checks=0;const ck=(v,m)=>{assert(v,m);checks++;console.log("COEXIST-CHECK "+checks+" "+m);};
try{for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();try{for(const order of ["training-first","reading-first"]){
  const ctx=await browser.newContext({viewport:{width:390,height:844}}),p=await ctx.newPage(),q=await ctx.newPage();
  const label=engine+" "+order;
  async function installTraining(){
   await p.goto(base+"app/index.html");
   await p.evaluate(async()=>{await navigator.serviceWorker.register("../training-worker-diagnostic.js",{scope:"../"});await navigator.serviceWorker.ready;});
   await p.reload();await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
   await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).click();
   await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  }
  async function installReading(){
   await q.goto(base+"offline/pilot.html");try{await q.locator("#choices:not([disabled])").waitFor();}catch(e){throw Error(label+" reading init "+JSON.stringify(await q.evaluate(async()=>({screen:document.body.innerText,controller:navigator.serviceWorker.controller?.scriptURL,registrations:(await navigator.serviceWorker.getRegistrations()).map(r=>({scope:r.scope,active:r.active?.scriptURL,waiting:r.waiting?.scriptURL,installing:r.installing?.scriptURL}))}))),{cause:e});}
   await q.locator("#resource-options input[value=library]").check();await q.locator("#resource-options input[value=mobility]").check();
   await q.getByRole("button",{name:"Download selected",exact:true}).click();
   await q.getByRole("link",{name:"Open Exercise Library",exact:true}).waitFor();await q.getByRole("link",{name:"Open Mobility",exact:true}).waitFor();
  }
  if(order==="training-first"){await installTraining();await installReading();}else{await installReading();await installTraining();}
  const read=()=>p.evaluate(async()=>{const a=await import("../runtime/common-transaction.fixture.mjs");return a.inspectFixture(indexedDB);});
  const before=await read();ck(before.status==="ready",label+" explicit training authority");
  const registrations=await p.evaluate(async()=> (await navigator.serviceWorker.getRegistrations()).map(r=>r.scope).sort());
  ck(JSON.stringify(registrations)===JSON.stringify([base,base+"offline/"].sort()),label+" exact nested registrations");
  const controls=await Promise.all([p,q].map(x=>x.evaluate(()=>navigator.serviceWorker.controller?.scriptURL)));
  ck(controls[0]===base+"training-worker-diagnostic.js"&&controls[1]===base+"offline/advanced-worker.js",label+" correct worker per document");
  const cacheKeys=()=>p.evaluate(async n=>(await(await caches.open(n)).keys()).map(k=>k.url).sort(),cacheName);
  const trainingKeys=await cacheKeys();
  ck(JSON.stringify(trainingKeys)===JSON.stringify(entries.map(e=>base+e.path).sort()),label+" exact training cache");
  const readingCaches=await q.evaluate(async n=>(await caches.keys()).filter(k=>k!==n).sort(),cacheName);
  ck(readingCaches.length>0,label+" independent reading cache names");
  offline=true;await ctx.setOffline(true);
  await q.getByRole("link",{name:"Open Exercise Library",exact:true}).click();await q.locator("#search").fill("squat");
  ck(await q.locator("article.movement").count()>0,label+" offline reading search");
  await q.getByRole("link",{name:"Back to downloads",exact:true}).click();
  await q.getByRole("button",{name:"Remove Mobility",exact:true}).click();await q.getByRole("link",{name:"Open Mobility",exact:true}).waitFor({state:"detached"});
  ck(await q.getByRole("link",{name:"Open Exercise Library",exact:true}).isVisible(),label+" reading removal retains other reading");
  ck(JSON.stringify(await cacheKeys())===JSON.stringify(trainingKeys),label+" reading removal leaves exact training keys");
  await p.goto(base+"guides/build-your-glutes/index.html");await p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved"}).waitFor();
  await p.getByLabel("Hip-thrust machine: Weight",{exact:true}).fill("20");await p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved"}).waitFor();
  await p.goto(base+"app/index.html#train");await p.getByRole("link",{name:"Open Build Your Glutes",exact:true}).waitFor();
  const after=await read();
  ck(after.status==="ready"&&after.snapshot.revision>before.snapshot.revision&&after.snapshot.rows.some(([k])=>k==="bfit-glutes-v1"),label+" actual disconnected native save");
  ck(await q.getByRole("link",{name:"Open Exercise Library",exact:true}).isVisible(),label+" training save leaves reading available");
  ck(JSON.stringify(await cacheKeys())===JSON.stringify(trainingKeys),label+" training save does not add cached responses");
  await ctx.setOffline(false);offline=false;await ctx.close();
 }}finally{offline=false;await browser.close();}
}}finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
assert.equal(checks,66);console.log(JSON.stringify({checks,scope:"real nested service workers; two installation orders; transformed training origin, pinned reading bytes",releaseAdmission:false}));
