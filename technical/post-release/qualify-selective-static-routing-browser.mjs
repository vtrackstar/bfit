// Local-only Chromium and WebKit journey. Production hostname is a synthetic TLS origin
// behind a deny-by-default CONNECT proxy; no connection to the real host.
import assert from "node:assert/strict";
import {createServer as httpServer,request as httpRequest} from "node:http";
import {createServer as httpsServer} from "node:https";
import {connect} from "node:net";
import {mkdtempSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {chromium,webkit} from "playwright";
import {decryptPortableMigrationBundle} from "../personal-migration/encrypted-portable-migration.mjs";
const engine=process.env.BFIT_ROUTING_ENGINE??"chromium";assert(["chromium","webkit"].includes(engine));
const host="bfit-app.trainwithbfit.workers.dev",origin="https://"+host,base=origin+"/bfit/app/";

const listen=s=>new Promise((ok,fail)=>{s.once("error",fail);s.listen(0,"127.0.0.1",ok);});
export async function runBrowser(port,label,cohort,recovery=null){
 const scratch=mkdtempSync(join(tmpdir(),"bfit-local-tls-"));
 execFileSync("openssl",["req","-x509","-newkey","rsa:2048","-nodes","-days","1","-subj","/CN="+host,"-addext","subjectAltName=DNS:"+host,"-keyout",join(scratch,"key.pem"),"-out",join(scratch,"cert.pem")],{stdio:"ignore"});
 const requests=[],offlineBlocked=[];let phase="setup",activePort=port,interrupt=false,interruptedRequests=0;const sockets=new Set();
 const tls=httpsServer({key:readFileSync(join(scratch,"key.pem")),cert:readFileSync(join(scratch,"cert.pem"))},(req,res)=>{
  if(req.headers.host!==host||!req.url?.startsWith("/")){res.writeHead(403);res.end();return;}
  const p=phase;
  if(p==="offline"){offlineBlocked.push(req.url.split("?")[0]);req.socket.destroy();return;}
  if(interrupt&&req.url.split("?")[0]==="/bfit/app/app/index.html"){interruptedRequests++;res.writeHead(503,{"cache-control":"no-store"});res.end("fictional interrupted asset");return;}
  const upstream=httpRequest({host:"127.0.0.1",port:activePort,path:req.url,method:req.method,headers:{...req.headers,host:"127.0.0.1:"+activePort}},r=>{
   const h={...r.headers,"x-bfit-local-tls":"1"};
   requests.push({phase:p,path:req.url.split("?")[0],status:r.statusCode,worker:h["x-bfit-local-worker-invoked"]==="1"});
   res.writeHead(r.statusCode,h);r.pipe(res);
  });upstream.on("error",()=>{res.writeHead(502);res.end();});req.pipe(upstream);
 });
 const proxy=httpServer((req,res)=>{res.writeHead(403);res.end();});
 proxy.on("connect",(req,socket,head)=>{
  if(req.url!==host+":443"){socket.end("HTTP/1.1 403 Forbidden\r\n\r\n");return;}
  const dest=connect(tls.address().port,"127.0.0.1");
  sockets.add(socket);sockets.add(dest);socket.on("close",()=>sockets.delete(socket));dest.on("close",()=>sockets.delete(dest));
  dest.once("connect",()=>{socket.write("HTTP/1.1 200 Connection Established\r\n\r\n");if(head.length)dest.write(head);socket.pipe(dest);dest.pipe(socket)});
  dest.on("error",()=>socket.destroy());socket.on("error",()=>dest.destroy());
 });
 let browser;
 try{
  await listen(tls);await listen(proxy);
  browser=await ({chromium,webkit}[engine]).launch({headless:true,proxy:{server:"http://127.0.0.1:"+proxy.address().port},...(engine==="chromium"?{args:["--ignore-certificate-errors","--disable-quic","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]}:{})});
  const ctx=await browser.newContext({serviceWorkers:"allow",ignoreHTTPSErrors:true,viewport:{width:390,height:844},timezoneId:"UTC",acceptDownloads:true});
  let page=await ctx.newPage();page.setDefaultTimeout(30000);const errors=[];page.on("pageerror",e=>errors.push(String(e)));
  const go=async p=>{const r=await page.goto(base+p,{waitUntil:"domcontentloaded"});assert.equal(r.status(),200,p);return r};
  const r=await go("app/programs.html");assert.equal(r.headers()["x-bfit-local-tls"],"1");
  assert.equal(await page.evaluate(()=>({origin:location.origin,secure:isSecureContext})).then(x=>x.secure&&x.origin===origin),true);
  const admitted=await page.evaluate(async()=>{const a=await import("/bfit/app/runtime/guest-record-authority.mjs");return a.admitFreshFixture(indexedDB)});
  assert.equal(admitted.status,"fresh-guest-ready");
  await page.reload({waitUntil:"domcontentloaded"});
  await page.waitForFunction(()=>document.querySelector("#status")?.textContent.includes("0 saved workout(s) available on this device."));
  await page.locator("#manual-workout-name").fill("Routing QA fictional workout");
  const inputs=page.locator("#manual-movements .manual-movement input");
  await inputs.nth(0).fill("Goblet squat");await inputs.nth(1).fill("1");await inputs.nth(2).fill("5");await inputs.nth(4).fill("5");
  await page.locator("#save-manual-workout").click();await page.getByText("One workout saved to your Personal library on this device.").waitFor();
  await page.locator("#library button").filter({hasText:"Start session"}).first().click();
  await page.locator("#actual-reps").fill("5");await page.locator("#runner button").filter({hasText:"Save set"}).click();
  await page.locator("#runner").getByText("Session completed and saved.",{exact:true}).last().waitFor();
  await go("nutrition/full-session-preview.html");await page.locator("#workspace").waitFor({state:"visible"});
  const diary=page.frameLocator("#diary-frame");await diary.locator("#start-log").click();await diary.locator("#mode").selectOption("note");await diary.locator("#note-name").fill("Routing QA fictional food");
  await diary.locator("#save-entry").click();await diary.locator("#history").getByText("Routing QA fictional food",{exact:true}).waitFor();
  const snapshot=()=>page.evaluate(async()=>{const a=await import("/bfit/app/runtime/guest-record-authority.mjs");const v=await a.inspectAuthority(indexedDB);if(v.status!=="ready")throw Error("Authority not ready: "+v.status);return JSON.stringify(v.snapshot)});
  const before=await snapshot();
  await go("install/download.html");await page.getByText("Training is not downloaded on this device.",{exact:true}).waitFor();
  phase="install";await page.locator("#download").click();await page.getByText("Saved download verified.",{exact:true}).waitFor({timeout:90000});
  assert.equal(await snapshot(),before);
  const counts=()=>requests.filter(x=>x.phase==="install"&&cohort.entries.some(e=>"/bfit/app/"+e.path===x.path));
  const got=counts();assert.equal(new Set(got.map(x=>x.path)).size,181,"actual download reached local proxy for every cohort asset");
  const installWorker=got.filter(x=>x.worker).length;
  assert.equal(installWorker,label==="baseline"?got.length:got.filter(x=>x.path.startsWith("/bfit/app/nutrition/")).length);
  phase="repair";await page.reload({waitUntil:"domcontentloaded"});await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const cacheName="bfit-mobile-training-v1-"+cohort.id;
  const cacheCheck=()=>page.evaluate(async({cacheName,entries})=>{
   const c=await caches.open(cacheName),keys=await c.keys();if(keys.length!==entries.length)return false;
   for(const e of entries){const r=await c.match("/bfit/app/"+e.path);if(!r)return false;const b=await r.arrayBuffer();const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",b)),x=>x.toString(16).padStart(2,"0")).join("");if(b.byteLength!==e.bytes||hash!==e.sha256)return false;}return true;
  },{cacheName,entries:cohort.entries});
  assert(await cacheCheck());
  const damaged=["app/index.html","nutrition/full-session-preview.html"];for(const p of damaged)assert(cohort.entries.some(e=>e.path===p));
  await page.evaluate(async({cacheName,damaged})=>{const c=await caches.open(cacheName);for(const p of damaged)if(!await c.delete("/bfit/app/"+p))throw Error("Expected cached asset missing");},{cacheName,damaged});
  await page.locator("#check").click();await page.getByText("Saved download needs attention. Reconnect and check your download; your training records are separate.",{exact:true}).waitFor();
  await page.locator("#repair").click();await page.getByText("Saved download verified.",{exact:true}).waitFor({timeout:90000});assert(await cacheCheck());
  for(const p of damaged)assert(requests.some(r=>r.phase==="repair"&&r.path==="/bfit/app/"+p&&r.status===200));
  assert.equal(await snapshot(),before);
  await ctx.setOffline(true);phase="offline";
  await go("app/index.html#progress");await page.locator("#unified-progress-panel").getByText("1 completed workout",{exact:true}).waitFor();
  await page.locator("#unified-progress-panel").getByText("1 of 7 days with food entries",{exact:true}).waitFor();
  await page.locator('[data-progress-view="Training"]').click();await page.locator("#unified-progress-panel").getByText("Goblet Squat · 1 set",{exact:true}).click();
  await page.locator("#unified-progress-panel").getByRole("link",{name:"View exercise in library",exact:true}).click();await page.locator("#BFIT-00001").waitFor({state:"visible"});
  assert.equal(await snapshot(),before);
  await go("nutrition/full-session-preview.html");await page.locator("#workspace").waitFor({state:"visible"});await page.frameLocator("#diary-frame").locator("#history").getByText("Routing QA fictional food",{exact:true}).waitFor();
  assert.equal(await snapshot(),before);
  // Export through the real offline UI; verify the encrypted authoritative record.
  const phrase="BFIT fictional routing QA backup only";
  const download=async p=>{
   await p.waitForFunction(()=>document.querySelector("#status")?.textContent.includes("read successfully"));
   await p.locator("#passphrase").fill(phrase);await p.locator("#passphrase-confirm").fill(phrase);
   await p.locator("#export").click();await p.locator("#download-ready a").waitFor({state:"visible"});
   const pending=p.waitForEvent("download");await p.locator("#download-ready a").click();
   return JSON.parse(readFileSync(await (await pending).path(),"utf8"));
  };
  await go("app/data-transfer.html");
  const envelope=await download(page);
  const bundle=await decryptPortableMigrationBundle(envelope,phrase);
  const stored=bundle.records.find(r=>r.collection==="legacy.indexeddb.bfit-guest-records-v1.authority"&&r.id==="s:snapshot");
  assert.deepEqual(stored?.payload.value,JSON.parse(before));
  await assert.rejects(decryptPortableMigrationBundle(envelope,"wrong fictional passphrase"));
  assert.equal(await snapshot(),before);
  assert.equal(requests.filter(r=>r.phase==="offline").length,0,"offline journey must use no upstream network");
  console.log("BFIT_ROUTING_OFFLINE_CUTOFF "+JSON.stringify({engine,label,blockedAttempts:offlineBlocked,upstreamRequests:0}));
  phase="reconnect";await ctx.setOffline(false);await go("app/programs.html");await page.locator("#library").getByText("Routing QA fictional workout",{exact:true}).waitFor();assert.equal(await snapshot(),before);
  let recoveryPassed=false;
  if(recovery){
   // Recovery is a different exact sealed cohort. No application bytes patched.
   phase="recovery";
   // Follow the supported separate download-manager window journey. Keep the
   // completed workout window controlled by the old worker until activation.
   const oldTraining=page;
   page=await ctx.newPage();page.setDefaultTimeout(30000);page.on("pageerror",e=>errors.push(String(e)));
   await go("install/download.html");
   async function readyForUpdate(){
    try{
     await page.getByText("Saved download verified.",{exact:true}).waitFor({timeout:45000});
     await page.waitForFunction(()=>!document.querySelector("#update")?.disabled,{}, {timeout:15000});
    }catch(error){
     const state=await page.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration("/bfit/app/");return {status:document.querySelector("#status")?.textContent,disabled:document.querySelector("#update")?.disabled,active:r?.active?.state,installing:r?.installing?.state,waiting:r?.waiting?.state,cacheNames:(await caches.keys()).filter(n=>n.startsWith("bfit-mobile-training-v1-"))}});
     console.error("BFIT_ROUTING_UPDATE_MANAGER_HOLD "+JSON.stringify({engine,label,state}));
     throw error;
    }
   }
   await readyForUpdate();
   const oldCaches=await page.evaluate(async()=> (await caches.keys()).filter(n=>n.startsWith("bfit-mobile-training-v1-")).sort());
   assert.deepEqual(oldCaches,[cacheName]);
   activePort=recovery.port;interrupt=true;
   await page.locator("#update").click();
   await page.getByText("Download could not be confirmed. Keep your saved records and try again when connected.",{exact:true}).waitFor({timeout:90000});
   assert(interruptedRequests>0,"New cohort must hit injected failure");
   // WebKit may report the failed registration settled before its CacheStorage cleanup is observable. Require both, without deleting anything in the harness.
   await page.waitForFunction(async expected=>{const r=await navigator.serviceWorker.getRegistration("/bfit/app/");const names=(await caches.keys()).filter(n=>n.startsWith("bfit-mobile-training-v1-")).sort();return !!r?.active&&!r.installing&&!r.waiting&&JSON.stringify(names)===JSON.stringify(expected);},oldCaches,{timeout:15000});
   assert.deepEqual(await page.evaluate(async()=> (await caches.keys()).filter(n=>n.startsWith("bfit-mobile-training-v1-")).sort()),oldCaches);
   assert.equal(await snapshot(),before);assert(await cacheCheck());
   // Refresh the manager using its public UI after failed registration/cleanup.
   // Keep serving the original package until the explicit retry is ready.
   interrupt=false;activePort=port;
   await page.reload({waitUntil:"domcontentloaded"});await readyForUpdate();
   activePort=recovery.port;
   await page.locator("#update").click();
   await page.getByText("Update downloaded. Finish and save any workout, then close all open BFit windows, including this page, before reopening.",{exact:true}).waitFor({timeout:90000});
   assert.equal(await snapshot(),before);
   const recCache="bfit-mobile-training-v1-"+recovery.cohort.id;
   assert.deepEqual(await page.evaluate(async()=> (await caches.keys()).filter(n=>n.startsWith("bfit-mobile-training-v1-")).sort()),[cacheName,recCache].sort());
   const waiting=await page.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration("/bfit/app/"))?.waiting);assert(waiting);
   const observer=await ctx.newPage();await observer.goto(origin+"/",{waitUntil:"domcontentloaded"});await page.close();await oldTraining.close();
   await observer.waitForFunction(async()=>{const r=await navigator.serviceWorker.getRegistration("/bfit/app/");return !!r?.active&&r.active.state==="activated"&&!r.waiting&&!r.installing;},{},{timeout:90000});
   const recovered=await ctx.newPage();recovered.setDefaultTimeout(30000);
   recovered.on("pageerror",e=>errors.push(String(e)));
   await recovered.goto(base+"app/programs.html",{waitUntil:"domcontentloaded"});
   await recovered.locator("#library").getByText("Routing QA fictional workout",{exact:true}).waitFor();
   await recovered.locator("#history-content .history-row").getByText("Completed",{exact:true}).waitFor();
   const state=()=>recovered.evaluate(async()=>{const a=await import("/bfit/app/runtime/guest-record-authority.mjs");const v=await a.inspectAuthority(indexedDB);if(v.status!=="ready")throw Error("Authority not ready: "+v.status);return JSON.stringify(v.snapshot)});
   assert.equal(await state(),before);
   assert(await recovered.evaluate(async({name,entries})=>{const c=await caches.open(name);if((await c.keys()).length!==entries.length)return false;for(const e of entries){const r=await c.match("/bfit/app/"+e.path);if(!r)return false;const b=await r.arrayBuffer();const h=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",b)),x=>x.toString(16).padStart(2,"0")).join("");if(b.byteLength!==e.bytes||h!==e.sha256)return false;}return true;},{name:recCache,entries:recovery.cohort.entries}));
   // Confirm diary remains usable in the compatible recovery package.
   await recovered.goto(base+"nutrition/full-session-preview.html",{waitUntil:"domcontentloaded"});
   await recovered.frameLocator("#diary-frame").locator("#history").getByText("Routing QA fictional food",{exact:true}).waitFor();
   assert.equal(await state(),before);
   await ctx.setOffline(true);phase="offline";
   await recovered.reload({waitUntil:"domcontentloaded"});await recovered.frameLocator("#diary-frame").locator("#history").getByText("Routing QA fictional food",{exact:true}).waitFor();
   await recovered.goto(base+"app/data-transfer.html",{waitUntil:"domcontentloaded"});const recEnvelope=await download(recovered);
   const recBundle=await decryptPortableMigrationBundle(recEnvelope,phrase);assert.deepEqual(recBundle.records.find(r=>r.collection==="legacy.indexeddb.bfit-guest-records-v1.authority"&&r.id==="s:snapshot")?.payload.value,JSON.parse(before));assert.equal(await state(),before);
   assert.equal(requests.filter(r=>r.phase==="offline").length,0);
   phase="restore";await ctx.setOffline(false);
   activePort=port; // new disposable restoration profile uses normal package
   await recovered.close();await observer.close();recoveryPassed=true;
   console.log("BFIT_ROUTING_COMPATIBLE_RECOVERY_PASS "+JSON.stringify({engine,label,recoverySeal:recovery.seal,interruptedRequests,oldCohortPreserved:true,waitingActivation:true,recoveryFiles:recovery.cohort.entries.length,offlineBackup:true,recordsPreserved:true,productionTraffic:false}));
  }
  // Fresh disposable destination; actual first-use UI and checkpoint download.
  phase="restore";
  const fresh=await browser.newContext({serviceWorkers:"block",ignoreHTTPSErrors:true,viewport:{width:390,height:844},timezoneId:"UTC",acceptDownloads:true});
  try{
   const p=await fresh.newPage();p.setDefaultTimeout(30000);
   const first=await p.goto(base+"app/index.html",{waitUntil:"domcontentloaded"});assert.equal(first.headers()["x-bfit-local-tls"],"1");
   await p.getByRole("button",{name:"Start saving workouts on this device",exact:true}).click();
   await p.locator("#screen h1").filter({hasText:"Today"}).waitFor();
   const state=()=>p.evaluate(async()=> (await import("/bfit/app/runtime/guest-record-authority.mjs")).inspectAdmissionFixture(indexedDB));
   await p.waitForFunction(async()=>{const a=await import("/bfit/app/runtime/guest-record-authority.mjs");return !!(await a.inspectAdmissionFixture(indexedDB))?.snapshot;});
   const initial=await state();assert.equal(initial.snapshot.revision,0);
   const incoming=new Map(JSON.parse(before).rows),existing=new Map(initial.snapshot.rows);
   assert([...existing].every(([k,v])=>!incoming.has(k)||incoming.get(k)===v));
   const expected=new Map([...existing,...incoming]);
   await p.goto(base+"app/data-transfer.html",{waitUntil:"domcontentloaded"});
   const checkpoint=await download(p);assert.deepEqual(await state(),initial);
   await p.getByRole("link",{name:"Review a backup for restoration"}).click();
   const upload=(name,value)=>({name,mimeType:"application/json",buffer:Buffer.from(JSON.stringify(value))});
   await p.locator("#restore-file").setInputFiles(upload("fictional-source.json",envelope));
   await p.locator("#restore-passphrase").fill("wrong fictional passphrase");await p.locator("#review-button").click();
   await p.waitForFunction(()=>document.querySelector("#restore-status")?.textContent.includes("could not be reviewed"));
   assert.deepEqual(await state(),initial);
   const begin=async()=>{await p.locator("#restore-file").setInputFiles(upload("fictional-source.json",envelope));await p.locator("#restore-passphrase").fill(phrase);await p.locator("#review-button").click();await p.locator("#restore-approval").waitFor({state:"visible"});assert.equal(Number(await p.locator("#new-count").innerText()),[...incoming.keys()].filter(k=>!existing.has(k)).length)};
   const apply=async cp=>{await p.locator("#checkpoint-file").setInputFiles(upload("fictional-checkpoint.json",cp));await p.locator("#checkpoint-passphrase").fill(phrase);await p.locator("#incoming-passphrase").fill(phrase);assert(await p.locator("#apply-restore").isDisabled());await p.locator("#restore-confirm").check();await p.locator("#apply-restore").click()};
   await begin();await p.locator("#cancel-restore").click();assert.deepEqual(await state(),initial);
   await begin();await apply(envelope);await p.waitForFunction(()=>document.querySelector("#restore-status")?.textContent.includes("Restoration could not be completed"));assert.deepEqual(await state(),initial);
   await begin();await apply(checkpoint);await p.waitForFunction(()=>document.querySelector("#restore-status")?.textContent.includes("Restoration complete."));
   const restored=await state();assert.deepEqual(new Map(restored.snapshot.rows),expected);assert.deepEqual(restored.admission,initial.admission);
   await p.reload({waitUntil:"domcontentloaded"});assert.deepEqual(await state(),restored);
   await p.goto(base+"app/programs.html",{waitUntil:"domcontentloaded"});await p.locator("#library").getByText("Routing QA fictional workout",{exact:true}).waitFor();await p.locator("#history-content .history-row").getByText("Completed",{exact:true}).waitFor();
   await p.goto(base+"nutrition/full-session-preview.html",{waitUntil:"domcontentloaded"});await p.frameLocator("#diary-frame").locator("#history").getByText("Routing QA fictional food",{exact:true}).waitFor();
   assert.deepEqual(await state(),restored);
   console.log("BFIT_ROUTING_ENCRYPTED_RESTORE_PASS "+JSON.stringify({engine,label,offlineExport:true,wrongPassphraseRejected:true,cancelPreserved:true,wrongCheckpointRejected:true,explicitApproval:true,restoredRows:restored.snapshot.rows.length,admissionPreserved:true,reloadPreserved:true,productionTraffic:false}));
  }finally{await fresh.close();}
  if(!recovery)assert.equal(await snapshot(),before);
  assert.deepEqual(errors,[]);
  await ctx.close();
  const result={engine,label,recoveryPassed,encryptedRestore:true,cohort:181,installAssetRequests:got.length,installWorker,repairFiles:damaged.length,offlineNetworkRequests:0,offlineBlockedAttempts:offlineBlocked.length,workoutAndFoodPersisted:true,exactOrigin:true,productionTraffic:false};
  console.log("BFIT_ROUTING_BROWSER_PASS "+JSON.stringify(result));return result;
 }finally{
  await browser?.close();for(const s of sockets)s.destroy();proxy.closeAllConnections?.();tls.closeAllConnections?.();await Promise.all([new Promise(r=>proxy.close(r)),new Promise(r=>tls.close(r))]);rmSync(scratch,{recursive:true,force:true});
 }
}
