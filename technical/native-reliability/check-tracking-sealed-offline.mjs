// Exact sealed files, actual network-only worker on an isolated loopback origin.
// Host-bound workout record qualification remains in the separate native tests.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {createServer} from "node:http";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {chromium} from "playwright";
const root="tracking-sealed-candidate",manifest="app/package-inventory.json",prefix="/bfit/app/",sha=b=>createHash("sha256").update(b).digest("hex"),raw=readFileSync(join(root,manifest)),inv=JSON.parse(raw);
assert.equal(sha(raw),"b2a083d0b52b1794d534d1e40021d163b26bf464d6e8736e0f13c435d20fa564");
execFileSync(process.execPath,["technical/native-reliability/check-local-package-seal.mjs",root],{stdio:"inherit"});
const files=new Map([...inv.entries,{path:manifest,bytes:raw.length,sha256:sha(raw)}].map(e=>[prefix+e.path,readFileSync(join(root,e.path))]));
const mime=p=>p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".webmanifest")?"application/manifest+json":p.endsWith(".json")?"application/json":p.endsWith(".png")?"image/png":p.endsWith(".svg")?"image/svg+xml":"application/octet-stream";
let requests=0;
const server=createServer((req,res)=>{requests++;const path=new URL(req.url,"http://localhost").pathname,body=files.get(path);if(req.method!=="GET"||!body){res.writeHead(404,{"Cache-Control":"no-store"});res.end("Not found");return;}const headers={"Content-Type":mime(path),"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};if(path===prefix+"install-worker.js")headers["Service-Worker-Allowed"]=prefix;res.writeHead(200,headers);res.end(body);});
await new Promise(r=>server.listen(0,"127.0.0.1",r));const origin="http://127.0.0.1:"+server.address().port,base=origin+prefix;
let checks=0;const ck=(v,m)=>{assert(v,m);checks++;};
const browser=await chromium.launch();try{
 for(const [p,body] of files){const response=await fetch(origin+p,{redirect:"manual"});ck(response.status===200&&sha(Buffer.from(await response.arrayBuffer()))===sha(body),p+" exact HTTP bytes");}
 for(const p of ["/",prefix,prefix+"probe.html",prefix+"offline/pilot.html",prefix+"app/migration.html",prefix+"app/coaching.html","/_headers","/wrangler-config-review.json"]){ck((await fetch(origin+p)).status===404,p+" unavailable");}
 const c=await browser.newContext({serviceWorkers:"allow"}),p=await c.newPage();p.setDefaultTimeout(15000);
 await p.goto(base+"app/index.html");await p.evaluate(async()=>{await navigator.serviceWorker.ready;});await p.reload();await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
 ck(await p.evaluate(()=>navigator.serviceWorker.controller.scriptURL.endsWith("/bfit/app/install-worker.js")),"actual registered worker");
 ck(await p.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();return r.scope.endsWith("/bfit/app/");}),"exact installation scope");
 // A fictional marker demonstrates the worker does not clear origin storage.
 // Never treat this loopback fixture as production training authority.
 await p.evaluate(async()=>{localStorage.setItem("bfit-worker-audit-marker","fictional");await new Promise((resolve,reject)=>{const q=indexedDB.open("bfit-worker-audit",1);q.onupgradeneeded=()=>q.result.createObjectStore("marker");q.onsuccess=()=>{const db=q.result,t=db.transaction("marker","readwrite");t.objectStore("marker").put("fictional","record");t.oncomplete=()=>{db.close();resolve();};t.onerror=reject;};q.onerror=reject;});});
 await c.setOffline(true);const n=requests;const offline=await p.goto(base+"app/index.html");
 ck(offline.status()===503,"home offline fallback HTTP");ck(await p.getByRole("heading",{name:"Connect to continue",exact:true}).isVisible(),"beginner reconnect wording");
 ck(!await p.locator("form").count(),"offline fallback no workout form");ck(await p.evaluate(async()=>!(await caches.keys()).length),"no cached workout assets");
 ck(await p.evaluate(()=>localStorage.getItem("bfit-worker-audit-marker")==="fictional"),"offline no storage clear");
 const g=await p.goto(base+"guides/build-your-glutes/index.html");ck(g.status()===503&&await p.getByRole("heading",{name:"Connect to continue",exact:true}).isVisible(),"native guide offline fallback");
 ck(requests===n,"no server contact offline");await c.setOffline(false);await p.getByRole("link",{name:"Try BFit again",exact:true}).click();await p.waitForURL(base+"app/index.html");
 ck(await p.evaluate(async()=>new Promise(resolve=>{const q=indexedDB.open("bfit-worker-audit",1);q.onsuccess=()=>{const db=q.result,t=db.transaction("marker"),v=t.objectStore("marker").get("record");v.onsuccess=()=>{db.close();resolve(v.result==="fictional");};};q.onerror=()=>resolve(false);})), "IDB marker survives reconnect");
 await c.close();
}finally{await browser.close();await new Promise(r=>server.close(r));}
console.log(JSON.stringify({checks,seal:sha(raw),scope:"exact sealed HTTP and real Chromium install-worker offline fallback, isolated loopback origin",physicalInstallationVerified:false,offlineTrainingAuthorized:false,deploy:false}));
