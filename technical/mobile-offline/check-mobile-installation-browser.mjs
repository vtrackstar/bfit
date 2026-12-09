// Real loopback browser proof for the combined installation/download adapter.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createServer} from "node:http";
import {chromium,firefox,webkit} from "playwright";
import {scope,entry,attachInstallation} from "../app-integration/pwa-installation-contract.mjs";
import {buildMobileCohort} from "./build-mobile-cohort.mjs";
import {mobileManager,mobileInstallationAssets,managerPath,workerPath} from "./mobile-installation-adapter.mjs";
const hash=b=>createHash("sha256").update(b).digest("hex");
const files=mobileInstallationAssets();
files.set("app/index.html",Buffer.from(attachInstallation('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BFit test</title></head><body><h1>BFit Training</h1><a href="'+managerPath+'">Prepare for offline training</a><script type="module" src="./shell.mjs"></script></body></html>')));
files.set("app/shell.mjs",Buffer.from('import "../runtime/common-transaction.fixture.mjs"; document.body.dataset.ready="yes";'));
files.set("app/empty-records.json",Buffer.from("{}"));
files.set("runtime/common-transaction.fixture.mjs",Buffer.from("// synthetic stand-in, no training or storage authority"));
const inventory=Buffer.from(JSON.stringify({releaseAdmission:false,entries:[...files].map(([path,b])=>({path,bytes:b.length,sha256:hash(b)}))}));
const inventorySha256=hash(inventory);
const cohort=buildMobileCohort({inventory,inventorySha256,review:{inventorySha256,releaseAdmission:false,paths:[...files.keys()]},readBytes:p=>files.get(p)});
let origin,offline=false,corrupt=false,requests=[];
const server=createServer((req,res)=>{
 const u=new URL(req.url,"http://127.0.0.1");requests.push(u.pathname+u.search);
 if(offline){req.socket.destroy();return;}
 const p=u.pathname.slice(scope.length);
 let b=req.method==="GET"&&u.pathname.startsWith(scope)&&!u.search?files.get(p):null;
 if(p==="reading-test/worker.js")b=Buffer.from("self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open('unrelated-reading-fixture');await c.put(new URL('reading.txt',self.registration.scope).href,new Response('keep',{headers:{'Content-Type':'text/plain'}}));})())); self.addEventListener('activate',e=>e.waitUntil(self.clients.claim())); self.addEventListener('fetch',e=>{if(e.request.mode==='navigate'&&new URL(e.request.url).pathname===new URL('index.html',self.registration.scope).pathname){e.respondWith(new Response('<!doctype html><html lang=\"en\"><title>Reading test</title><h1>Reading test</h1></html>',{headers:{'Content-Type':'text/html; charset=utf-8'}}));return;}if(e.request.url===new URL('reading.txt',self.registration.scope).href)e.respondWith((async()=>{const c=await caches.open('unrelated-reading-fixture');return (await c.match(e.request))||new Response('missing',{status:503});})());});");
 if(p==="reading-test/index.html"&&(!u.search||u.search==="?controlled=1"))b=Buffer.from("<!doctype html><html lang='en'><title>Reading test</title><h1>Reading test</h1></html>");
 if(corrupt&&p==="app/shell.mjs"&&b)b=Buffer.concat([b,Buffer.from("corrupt")]);
 const mime=p.endsWith(".png")?"image/png":p.endsWith(".webmanifest")?"application/manifest+json":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".json")?"application/json":"text/html; charset=utf-8";
 res.writeHead(b?200:404,{"Content-Type":mime,"Cache-Control":"no-store","Content-Security-Policy":"default-src 'self'; script-src 'self'; style-src 'unsafe-inline'; img-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'"});
 res.end(b||"Not found");
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));origin="http://127.0.0.1:"+server.address().port;
for(const [p,b] of mobileManager({origin,cohort,loopback:true}))files.set(p,b);
let checks=0;const ck=(v,m)=>{assert(v,m);checks++;console.log("MOBILE "+checks+" "+m);};
try{
 for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
  const browser=await type.launch();try{
   const ctx=await browser.newContext({viewport:{width:320,height:740},serviceWorkers:"allow"}),p=await ctx.newPage();
   const errors=[];p.on("pageerror",e=>errors.push(e.message));
   await p.goto(origin+entry);await p.locator('body[data-ready="yes"]').waitFor();
   ck(await p.evaluate(async()=>!(await navigator.serviceWorker.getRegistration())&&(await caches.keys()).length===0),engine+" no automatic download");
   const m=await p.evaluate(async()=>await (await fetch(document.querySelector('link[rel="manifest"]').href)).json());
   ck(m.start_url===entry&&m.scope===scope&&m.display==="standalone",engine+" same manifest");
   // Match real reading architecture: keep a separate active nested worker.
   // Register from the reading document itself, as the real reading manager does.
   const reader=await ctx.newPage();await reader.goto(origin+scope+"reading-test/index.html");
   await reader.evaluate(async()=>{const r=await navigator.serviceWorker.register("./worker.js",{scope:"./"});if(r.active?.state==="activated")return;const w=r.installing||r.waiting||r.active;if(!w)throw Error("Missing reading worker");await new Promise((resolve,reject)=>{const check=()=>{if(w.state==="activated")resolve();if(w.state==="redundant")reject(Error("Reading worker rejected"));};w.addEventListener("statechange",check);check();});});
   await reader.goto(origin+scope+"reading-test/index.html?controlled=1");
   try{await reader.waitForFunction(()=>navigator.serviceWorker.controller?.scriptURL===location.origin+"/bfit/app/reading-test/worker.js",{},{timeout:10000});}
   catch(e){throw Error(engine+" reading control missing "+JSON.stringify(await reader.evaluate(async()=>({url:location.href,controller:navigator.serviceWorker.controller?.scriptURL,registrations:(await navigator.serviceWorker.getRegistrations()).map(r=>({scope:r.scope,active:r.active?.state,script:r.active?.scriptURL}))}))),{cause:e});}
   ck(await reader.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();return r?.scope===location.origin+"/bfit/app/reading-test/"&&r.active?.state==="activated";}),engine+" nested reading registration verified");
   await p.evaluate(()=>localStorage.setItem("mobile-fixture-marker","unchanged"));
   const readNested=()=>reader.evaluate(async()=>{const r=await fetch("./reading.txt");return {status:r.status,body:await r.text()};});
   assert.deepEqual(await readNested(),{status:200,body:"keep"},engine+" actual reading worker serves fixture");
   const initialUnrelated=await p.evaluate(async()=>{const c=await caches.open("unrelated-reading-fixture");const r=await c.match(location.origin+"/bfit/app/reading-test/reading.txt");return {keys:(await c.keys()).map(x=>x.url),body:r?await r.text():null};});
   assert.equal(initialUnrelated.body,"keep",engine+" initial unrelated cache fixture "+JSON.stringify(initialUnrelated));
   await p.getByRole("link",{name:"Prepare for offline training"}).click();
   const status=p.getByRole("status"),button=p.getByRole("button",{name:"Download training",exact:true});
   await status.filter({hasText:"Training is not downloaded"}).waitFor();
   ck(await button.isEnabled(),engine+" explicit download ready");
   corrupt=true;await button.click();await status.filter({hasText:"Download could not be confirmed"}).waitFor();corrupt=false;
   ck(await p.evaluate(async()=>!(await caches.keys()).some(k=>k.startsWith("bfit-mobile-training-v1-"))),engine+" corrupt candidate cleanup");
   const afterRejected=await p.evaluate(async()=>{const c=await caches.open("unrelated-reading-fixture");const r=await c.match(location.origin+"/bfit/app/reading-test/reading.txt");return {keys:(await c.keys()).map(x=>x.url),body:r?await r.text():null};});
   assert.equal(afterRejected.body,"keep",engine+" unrelated cache after rejected download "+JSON.stringify(afterRejected));
   assert.deepEqual(await readNested(),{status:200,body:"keep"},engine+" reading worker still serves after failed training install");
   await button.click();await status.filter({hasText:"Saved download verified."}).waitFor();
   ck(await p.getByRole("link",{name:"Open BFit training"}).isVisible(),engine+" verified download");
   await p.getByRole("link",{name:"Open BFit training"}).click();await p.locator('body[data-ready="yes"]').waitFor();
   ck(await p.evaluate(async()=>navigator.serviceWorker.controller?.scriptURL===location.origin+"/bfit/app/install-worker.js"&&(await navigator.serviceWorker.getRegistrations()).filter(r=>r.scope===location.origin+"/bfit/app/").length===1),engine+" one root worker alongside reading worker");
   const before=await p.evaluate(async()=>{const n=(await caches.keys()).find(k=>k.startsWith("bfit-mobile-training-v1-"));return (await(await caches.open(n)).keys()).map(r=>r.url).sort();});
   ck(JSON.stringify(before)===JSON.stringify(cohort.entries.map(e=>origin+scope+e.path).sort()),engine+" exact static cache");
   const unrelated=await p.evaluate(async()=>{const c=await caches.open("unrelated-reading-fixture");const r=await c.match(location.origin+"/bfit/app/reading-test/reading.txt");return {keys:(await c.keys()).map(x=>x.url),body:r?await r.text():null};});
   assert.equal(unrelated.body,"keep",engine+" unrelated fixture before close "+JSON.stringify(unrelated));
   await p.close();offline=true;await ctx.setOffline(true);
   const q=await ctx.newPage();await q.goto(origin+entry+"#train");await q.locator('body[data-ready="yes"]').waitFor();
   ck(await q.evaluate(()=>location.hash==="#train"&&localStorage.getItem("mobile-fixture-marker")==="unchanged"),engine+" disconnected new page, fragment and marker");
   const seed=await q.evaluate(async()=>{async function probe(cache){try{const r=await fetch("./empty-records.json",{cache});return {status:r.status,body:await r.text()};}catch(e){return {error:String(e)};}}return {controller:navigator.serviceWorker.controller?.scriptURL,standard:await probe("default"),noStore:await probe("no-store")};});
   console.log("MOBILE-SEED "+JSON.stringify({engine,...seed}));
   ck(seed.controller===origin+workerPath&&seed.standard.status===200&&seed.standard.body==="{}",engine+" required seed offline using existing runtime fetch contract");
   ck(await q.evaluate(async()=>{const r=await fetch("./empty-records.json?unreviewed=1");return r.status===503;}),engine+" query not admitted");
   const retained=await q.evaluate(async()=>{const names=await caches.keys();if(!names.includes("unrelated-reading-fixture"))return {names,body:null};const c=await caches.open("unrelated-reading-fixture");const r=await c.match(location.origin+"/bfit/app/reading-test/reading.txt");return {names,keys:(await c.keys()).map(x=>x.url),body:r?await r.text():null};});
   console.log("MOBILE-RETENTION "+JSON.stringify({engine,before:unrelated,after:retained}));
   ck(retained.body==="keep",engine+" unrelated cache preserved");
   ck((await readNested()).body==="keep",engine+" nested reading worker serves disconnected content");
   await ctx.setOffline(false);offline=false;await q.goto(origin+managerPath);await q.getByRole("status").filter({hasText:"Saved download verified."}).waitFor();
   ck(await q.getByRole("link",{name:"Open BFit training"}).isVisible(),engine+" reconnect verified");
   ck(errors.length===0,engine+" no initial-page errors");await ctx.close();
  }finally{offline=false;corrupt=false;await browser.close();}
 }
}finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
console.log(JSON.stringify({checks,files:cohort.entries.length,bytes:cohort.bytes,scope:"synthetic shell; real browser worker and download lifecycle; no native training qualification",releaseAdmission:false}));
