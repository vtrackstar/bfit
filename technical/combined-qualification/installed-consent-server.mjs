// Test-only loopback server for the already sealed mobile candidate. Never deployed.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {createServer} from "node:http";
import {mobileManager,managerPath} from "../mobile-offline/mobile-installation-adapter.mjs";
export async function startInstalledConsentServer(){
 const root=process.env.BFIT_COMBINED_CANDIDATE_ROOT||"mobile-offline-candidate",dir=root+"/candidate",meta=JSON.parse(readFileSync(root+"/review.json","utf8")),prefix=meta.basePath;
 assert(["mobile-offline-candidate","combined-mobile-candidate","combined-visual-preview","combined-reading-upgrade-preview","combined-nutrition-current-candidate"].includes(root));
 const hash=b=>createHash("sha256").update(b).digest("hex"),raw=readFileSync(dir+"/app/package-inventory.json");
 assert.equal(hash(raw),meta.candidateSeal);assert.equal(meta.releaseAdmission,false);assert.equal(meta.deploy,false);assert.equal(prefix,"/bfit/app/");
 const files=new Map(JSON.parse(raw).entries.map(e=>{const b=readFileSync(dir+"/"+e.path);assert.equal(hash(b),e.sha256);assert.equal(b.length,e.bytes);return [e.path,b];}));
 let disconnected=false,requests=0,guestMode=false;
 const guestFiles=new Map();
 if(root==="combined-nutrition-current-candidate"){
  const guestRoot="combined-guest-release2-source",manifest=readFileSync(guestRoot+"/app/package-inventory.json");
  assert.equal(hash(manifest),"c5d1194d4646b99fb7f651a41279e7bb481eacd30ca6d59e38d2c0dd4cfb2619");
  const entries=JSON.parse(manifest).entries;assert.equal(entries.length,173);
  for(const e of entries){const b=readFileSync(guestRoot+"/"+e.path);assert.equal(hash(b),e.sha256);assert.equal(b.length,e.bytes);assert(!guestFiles.has(e.path));guestFiles.set(e.path,b);}
  guestFiles.set("app/package-inventory.json",manifest);
 }
 const offlineAttempts=[];let offlineWindow=false,servedDuringWindow=0;
 const privateFixture=process.env.BFIT_COMBINED_DURABLE_HTTP==="1"? (await import("./durable-initial-http-fixture.mjs")).createDurableInitialHttpFixture():null;
 const incrementFixture=privateFixture?(await import("./durable-increment-http-fixture.mjs")).createDurableIncrementHttpFixture():null;
 const mime=p=>p.endsWith(".html")?"text/html; charset=utf-8":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":p.endsWith(".svg")?"image/svg+xml":p.endsWith(".png")?"image/png":p.endsWith(".webmanifest")?"application/manifest+json":"application/octet-stream";
 const server=createServer((req,res)=>{
  requests++;
  const u=new URL(req.url,"http://127.0.0.1"),p=u.pathname.slice(prefix.length);
  if(disconnected){
   if(offlineWindow){
    // Count browser maintenance attempts separately from application traffic.
    // Record only bounded static paths and standard request metadata, never
    // query values, cookies, payloads, or account evidence.
    const known=u.pathname===prefix+"install-worker.js"||files.has(p)&&u.pathname.startsWith(prefix);
    const dest=req.headers["sec-fetch-dest"]||"",worker=req.headers["service-worker"]||"";
    offlineAttempts.push({path:known?u.pathname:"unlisted",method:req.method,query:!!u.search,destination:dest,worker,blocked:true});
   }
   req.socket.destroy();return;
  }
  if(offlineWindow)servedDuringWindow++;
  if(privateFixture?.handle(req,res,u)||incrementFixture?.handle(req,res,u))return;
  const b=req.method==="GET"&&u.pathname.startsWith(prefix)&&!u.search?(guestMode?guestFiles:files).get(p):null;
  const headers={...meta.headers,"Content-Type":mime(p)};if(root==="combined-nutrition-current-candidate"&&p.startsWith("nutrition/")&&p.endsWith(".html")&&typeof headers["Content-Security-Policy"]==="string")headers["Content-Security-Policy"]=headers["Content-Security-Policy"].replace("frame-ancestors 'none'","frame-ancestors 'self'");
  res.writeHead(b?200:404,headers);res.end(b||"Not found");
 });
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 const origin="http://127.0.0.1:"+server.address().port,base=origin+prefix;
 privateFixture?.bind(origin,prefix);incrementFixture?.bind(origin,prefix);
 const changed=[];
 for(const [p,b] of files)if(/\.m?js$/.test(p)&&!p.startsWith("offline/")&&p!=="install-worker.js"&&p!=="install/download.mjs"){
  const t=b.toString(),n=t.replaceAll(meta.origin,origin);if(n!==t){files.set(p,Buffer.from(n));changed.push(p);}
 }
 assert(changed.includes("runtime/common-transaction.fixture.mjs"));
 for(const [p,b] of guestFiles)if(/\.m?js$/.test(p)&&p!=="install-worker.js")guestFiles.set(p,Buffer.from(b.toString().replaceAll(meta.origin,origin)));
 const entries=meta.cohort.entries.map(e=>{const b=files.get(e.path);return {path:e.path,bytes:b.length,sha256:hash(b)};});
 const cohort={entries,id:hash(JSON.stringify(entries)),bytes:entries.reduce((n,e)=>n+e.bytes,0),releaseAdmission:false};
 for(const [p,b] of mobileManager({origin,cohort,loopback:true}))files.set(p,b);
 const cacheName="bfit-mobile-training-v1-"+cohort.id;
 async function cacheFingerprint(p){
  const rows=await p.evaluate(async n=>{const c=await caches.open(n),out=[];for(const req of await c.keys()){const r=await c.match(req),b=await r.arrayBuffer();out.push([req.url,Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",b)),x=>x.toString(16).padStart(2,"0")).join("")]);}return out.sort((a,b)=>a[0].localeCompare(b[0]));},cacheName);
  assert.deepEqual(new Map(rows),new Map(entries.map(e=>[base+e.path,e.sha256])));return rows;
 }
 async function install(p){
  disconnected=false;await p.goto(origin+managerPath);
  await p.getByRole("button",{name:"Download training",exact:true}).click();
  await p.getByRole("status").filter({hasText:"Saved download verified."}).waitFor();
  await p.getByRole("link",{name:"Open BFit training"}).click();
  await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  if(root!=="mobile-offline-candidate")await p.goto(base+"app/index.html#today");
  assert.equal(await p.evaluate(()=>navigator.serviceWorker.controller.scriptURL),base+"install-worker.js");
  const start=p.getByRole("button",{name:"Start saving workouts on this device",exact:true});
  await start.waitFor();assert(await start.isDisabled());
  const declaration=root!=="mobile-offline-candidate"?p.getByRole("checkbox",{name:/starting fresh/i}):p.getByLabel("I have no known previous BFit training records to move or recover. This is a fresh start.",{exact:true});
  await declaration.check();await start.click();
  if(root!=="mobile-offline-candidate")await p.getByRole("heading",{name:"Choose what to work on",exact:true}).waitFor();
  else await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  await cacheFingerprint(p);
 }
 function beginOfflineWindow(){
  assert(!offlineWindow&&!disconnected);offlineAttempts.length=0;servedDuringWindow=0;offlineWindow=true;disconnected=true;
 }
 function finishOfflineWindow(){
  assert(offlineWindow&&disconnected);
  const result={attempts:structuredClone(offlineAttempts),served:servedDuringWindow};
  offlineWindow=false;return result;
 }
 return {base,files,install,cacheFingerprint,serveGuest(v){assert(root==="combined-nutrition-current-candidate"&&typeof v==="boolean"&&!offlineWindow&&!disconnected);guestMode=v;},privateFixture,incrementFixture,requestCount:()=>requests,beginOfflineWindow,finishOfflineWindow,disconnect:v=>{assert(!offlineWindow,"End offline window before changing connectivity");disconnected=v;},close:async()=>{privateFixture?.clear();incrementFixture?.clear();server.closeAllConnections();await new Promise(r=>server.close(r));}};
}
