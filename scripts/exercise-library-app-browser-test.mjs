// Actual assembled guest app on a loopback worker; fictional training records.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync as read,mkdirSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {createServer} from "node:http";
import {chromium,webkit} from "playwright";
const engine=process.env.BFIT_LIBRARY_BROWSER||"chromium";
assert(["chromium","webkit"].includes(engine),"Unsupported browser engine");
import {mobileManager} from "../technical/mobile-offline/mobile-installation-adapter.mjs";
assert.equal(process.env.CI,"true");
const dir=join(process.env.RUNNER_TEMP,"bfit-library-private-candidate");
const meta=JSON.parse(read(join(dir,"review.json"))),raw=read(join(dir,"app/package-inventory.json"));
const hash=b=>createHash("sha256").update(b).digest("hex");
assert.equal(hash(raw),meta.candidateSeal);assert.equal(meta.deploy,false);assert.equal(meta.releaseAdmission,false);
let files=new Map(JSON.parse(raw).entries.map(e=>{const b=read(join(dir,e.path));assert.equal(b.length,e.bytes);assert.equal(hash(b),e.sha256);return [e.path,b];}));
const base=meta.basePath;let disconnected=false;const served=[];
const mime=p=>p.endsWith(".html")?"text/html; charset=utf-8":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":p.endsWith(".svg")?"image/svg+xml":p.endsWith(".png")?"image/png":p.endsWith(".webmanifest")?"application/manifest+json":"application/octet-stream";
const server=createServer((req,res)=>{if(disconnected){req.socket.destroy();return;}const u=new URL(req.url,"http://127.0.0.1"),p=u.pathname.slice(base.length);const b=req.method==="GET"&&u.pathname.startsWith(base)&&!u.search?files.get(p):null;served.push(p);res.writeHead(b?200:404,{"Content-Type":mime(p),"Cache-Control":"no-store"});res.end(b||"Not found");});
await new Promise(r=>server.listen(0,"127.0.0.1",r));const origin="http://127.0.0.1:"+server.address().port;
function adapt(map,sourceCohort){
 for(const [p,b] of map)if(/\.m?js$/.test(p)&&!["install-worker.js","install/download.mjs"].includes(p)){const s=b.toString(),t=s.replaceAll(meta.origin,origin);if(t!==s)map.set(p,Buffer.from(t));}
 const entries=sourceCohort.entries.map(e=>{const b=map.get(e.path);assert(b,"Missing cohort asset "+e.path);return {path:e.path,bytes:b.length,sha256:hash(b)};});
 const cohort={entries,id:hash(JSON.stringify(entries)),bytes:entries.reduce((a,e)=>a+e.bytes,0),releaseAdmission:false};
 assert(cohort.bytes<=5000000);
 for(const [p,b] of mobileManager({origin,cohort,loopback:true}))map.set(p,b);
 return cohort;
}
const cohort=adapt(files,meta.cohort),candidateFiles=files;
const upgrade=process.env.BFIT_LIBRARY_UPGRADE==="1";
let parentCohort=null;
if(upgrade){
 const parent=join(process.env.RUNNER_TEMP,"bfit-library-verified-parent"),parentRaw=read(join(parent,"app/package-inventory.json"));
 assert.equal(hash(parentRaw),meta.parentSeal);
 files=new Map(JSON.parse(parentRaw).entries.map(e=>{const b=read(join(parent,e.path));assert.equal(b.length,e.bytes);assert.equal(hash(b),e.sha256);return [e.path,b];}));
 const first=files.get("install-worker.js").toString().split("\n")[0];
 assert(first.startsWith("const COHORT=")&&first.endsWith(";"));
 const prior=JSON.parse(first.slice("const COHORT=".length,-1));
 assert.equal(prior.id,meta.parentCohort);assert.equal(hash(JSON.stringify(prior.entries)),prior.id);
 assert.equal(prior.entries.length,181);assert(prior.entries.some(e=>e.path==="exercise-library/catalog.json"));
 parentCohort=adapt(files,prior);
 assert.notEqual(parentCohort.id,cohort.id);
}
const out="artifacts/exercise-library-app-preflight",checks=[],errors=[];
mkdirSync(out,{recursive:true});
const ck=(v,name)=>{assert(v,name);checks.push(name);console.log("BFIT_LIBRARY_APP_PASS "+name);};
const browser=await ({chromium,webkit}[engine]).launch();
try{
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"allow",timezoneId:"America/New_York",reducedMotion:"reduce"});
 await context.route("**/*",r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 context.on("page",p=>p.on("pageerror",e=>errors.push(e.message)));
 let p=await context.newPage();p.setDefaultTimeout(20000);
 const goto=path=>p.goto(origin+base+path);
 const btn=name=>p.getByRole("button",{name,exact:true});
 // Read the current production authority, not the old compatibility fixture.
 const readSnapshot=()=>p.evaluate(async()=>{const a=await import("/bfit/app/runtime/guest-record-authority.mjs");const r=await a.inspectGuestAuthority(indexedDB);if(r.status!=="ready"||!r.snapshot)throw Error("Guest authority not ready: "+r.status);return r;});
 async function follow(name){
  const link=p.getByRole("link",{name,exact:true});
  await link.waitFor();
  const target=await link.getAttribute("target");
  if(target==="_blank"){const old=p;const popup=old.waitForEvent("popup");await link.click();p=await popup;await p.waitForLoadState("domcontentloaded");await old.close();}
  else {await link.click();await p.waitForLoadState("domcontentloaded");}
 }
 async function libraryJourney(width,offline){
  await p.setViewportSize({width,height:844});
  await goto("app/index.html#more");await btn("More").click();
  await follow("Find an exercise");
  ck(new URL(p.url()).pathname===base+"exercise-library/index.html","direct exercise lookup from More "+width+" offline="+offline);
  await p.locator("#search").waitFor();
  ck(await p.locator(".tools #reset").count()===1&&await p.locator("#reset").count()===1,"Reset filters inside search and filter panel");
  ck(await p.locator("#reset").innerText()==="Reset filters"&&(await p.locator("#reset").boundingBox()).height>=44,"Reset label and touch target");
  await p.waitForFunction(()=>/Exercise list checked|Live updates are unavailable/.test(document.querySelector("#feed-status").textContent));
  ck(await p.locator("#cards article").count()===263,"263 available, withheld excluded");
  await p.locator("#level").selectOption("Beginner");
  await p.locator("#search").fill("wall push-up");
  const card=p.locator("#BFIT-00152");await card.waitFor({state:"visible"});
  const labels=await card.locator(":scope > .section strong").allTextContents();
  ck(labels.includes("Starting level")&&labels.includes("Required equipment")&&labels.includes("Before you start")&&labels.includes("Safety")&&labels.includes("How to do it")&&labels.indexOf("Safety")<labels.indexOf("How to do it"),"readiness and safe setup before movement");
  ck(await card.locator("details.more").getAttribute("open")===null,"technical details initially collapsed");
  const disclosure=card.locator("details.more summary");await disclosure.focus();
  ck(await disclosure.evaluate(e=>e===document.activeElement),"technical disclosure keyboard focus");
  await disclosure.press("Enter");ck(await card.getByText("Primary muscles",{exact:true}).isVisible(),"optional technical detail opens by keyboard");
  await disclosure.press("Enter");
  ck(await card.locator("details.more").getAttribute("open")===null,"keyboard closes optional detail");
  ck(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"library fits viewport "+width);
  await p.locator("#reset").click();
  await p.locator("#muscle-filter").selectOption("frontdelts");
  await p.locator("#pattern-filter").selectOption("horizontalpush");
  await p.locator("#equipment-filter").selectOption("barbell");
  ck(await p.locator("#cards article").count()>0,"specific combined filters on actual app");
  await p.locator("#reset").click();
  await p.evaluate(()=>location.hash="BFIT-99999");await p.locator("#route-status").waitFor({state:"visible"});
  ck(/not available in the current catalog/i.test(await p.locator("#route-status").innerText()),"missing exercise recovery");
  await p.evaluate(()=>location.hash="BFIT-00265");const withheld=p.locator("#BFIT-00265");await withheld.waitFor();
  ck(await withheld.getAttribute("data-publication-status")==="withheld","withheld direct reference retains warning");
  await p.locator("#reset").click();
  const count=await p.evaluate(async()=>{const response=await fetch(new URL("catalog.json",location.href),{cache:"no-store"});return response.ok?(await response.json()).entries.length:0;});
  ck(count===264,"same-origin catalog accessible "+(offline?"offline":"online"));
  await follow("Back to BFit App");await btn("More").waitFor();
  ck(new URL(p.url()).pathname===base+"app/index.html","return to actual app");
  await btn("More").click();await btn("Open learning resources").click();
  await p.getByRole("link",{name:"Find an exercise",exact:true}).waitFor();
  ck(await p.getByRole("link",{name:"Find an exercise",exact:true}).isVisible(),"exercise lookup also available from Learn");
  await btn("Train").click();
  ck(JSON.stringify((await readSnapshot()).snapshot)===JSON.stringify(saved),"library journey does not mutate existing records");
 }
 await goto("app/index.html#today");
 await btn("Start saving workouts on this device").click();
 await p.waitForFunction(async()=>{const a=await import("/bfit/app/runtime/guest-record-authority.mjs");return (await a.inspectGuestAuthority(indexedDB)).status==="ready";});
 // Reuse the validated Personal program shape from the repository's
 // guest-record-authority-validation.test.mjs. Seed fictional records via
 // the real authority transaction without bypassing validation.
 const seeded=await p.evaluate(async()=>{
  const a=await import("/bfit/app/runtime/guest-record-authority.mjs");
  const before=await a.inspectGuestAuthority(indexedDB);
  if(before.status!=="ready")throw Error("Admission not ready: "+before.status);
  const program={schema:1,id:"program_0001",name:"Fictional library review workout",
   createdAt:"2026-12-17T12:00:00.000Z",updatedAt:"2026-12-17T12:00:00.000Z",
   source:{kind:"manual",sourceRowCount:1},
   sessions:[{id:"session_01",order:0,sourceContext:{phase:null,week:null,day:null,date:null},
    sourceSessionLabel:"Monday",dayType:"training",sourceRows:[{sourceRow:2,sourceId:null,cells:[],dayType:"training"}],
    movements:[{id:"movement_01",sourceRow:2,order:0,name:"Squat",sourceMetric:null,executionMetric:"repetitions",
     target:{sets:{min:3,max:3},reps:{min:5,max:5},metric:"repetitions",rest:null,tempo:null,load:null,loadBasis:null,sideBasis:null}}]}]};
  return a.mutateGuestAuthority(indexedDB,{expectedRevision:before.snapshot.revision,decide(storage){
   storage.setItem("bfit-personal-programs-v1",JSON.stringify({schema:1,programs:[program]}));
   storage.setItem("bfit-personal-session-history-v1",JSON.stringify({schema:1,attempts:[]}));
   return {ok:true};
  }});
 });
 assert.equal(seeded.ok,true,"Fictional Personal program transaction: "+JSON.stringify(seeded));
 const saved=(await readSnapshot()).snapshot;
 ck(saved.rows.some(([k,v])=>k==="bfit-personal-programs-v1"&&v.includes("Fictional library review workout")),"validated nonempty fictional workout before lookup");
 if(upgrade){
  // Install the verified old production cohort, then switch the loopback
  // server to the exact candidate. Never clear browser data or force activation.
  await goto("app/index.html#more");await btn("More").click();await follow("Manage training downloads");
  await btn("Download training").click();await p.getByRole("status").filter({hasText:"Saved download verified."}).waitFor({timeout:90000});
  const cacheName=id=>"bfit-mobile-training-v1-"+id;
  const oldCache=cacheName(parentCohort.id),newCache=cacheName(cohort.id);
  ck(await p.evaluate(async n=>await caches.has(n),oldCache),"existing downloaded cohort retained before update");
  await follow("Open BFit training");await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  ck(JSON.stringify((await readSnapshot()).snapshot)===JSON.stringify(saved),"old downloaded app retains saved records");
  const oldTraining=p;
  files=candidateFiles;
  p=await context.newPage();p.setDefaultTimeout(20000);
  await goto("install/download.html");
  await btn("Check for an update").click();
  await p.getByRole("status").filter({hasText:"Update downloaded."}).waitFor({timeout:90000});
  ck(await p.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration("/bfit/app/")).waiting),"new download waits while old training remains open");
  ck(await p.evaluate(async names=>(await Promise.all(names.map(n=>caches.has(n)))).every(Boolean),[oldCache,newCache]),"both versions retained during update");
  ck(JSON.stringify((await oldTraining.evaluate(async()=>{const a=await import("/bfit/app/runtime/guest-record-authority.mjs");return (await a.inspectGuestAuthority(indexedDB)).snapshot;})))===JSON.stringify(saved),"waiting update preserves active training records");
  await oldTraining.close();await p.close();
  // Wait for the normal browser activation lifecycle, not skipWaiting.
  p=await context.newPage();p.setDefaultTimeout(20000);
  await goto("install/download.html");
  await p.waitForFunction(async()=>{const r=await navigator.serviceWorker.getRegistration("/bfit/app/");return r?.active?.state==="activated"&&!r.waiting&&!r.installing;},{},{timeout:90000});
  await p.reload();
  await btn("Check saved download").click();
  await p.getByRole("status").filter({hasText:"Saved download verified."}).waitFor({timeout:90000});
  ck((await p.locator("#details").innerText()).includes(cohort.entries.length+" saved files"),"updated cohort verified by existing download manager");
  ck(await p.evaluate(async names=>(await Promise.all(names.map(n=>caches.has(n)))).every(Boolean),[oldCache,newCache]),"normal activation preserves earlier cache");
  await follow("Open BFit training");await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  ck(JSON.stringify((await readSnapshot()).snapshot)===JSON.stringify(saved),"updated app retains original records");
 }else{
  await libraryJourney(320,false);await libraryJourney(390,false);
  await goto("app/index.html#more");await btn("More").click();await follow("Manage training downloads");
  await btn("Download training").click();await p.getByRole("status").filter({hasText:"Saved download verified."}).waitFor({timeout:90000});
  await follow("Open BFit training");await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
 }
 ck(await p.evaluate(()=>navigator.serviceWorker.controller.scriptURL===location.origin+"/bfit/app/install-worker.js"),"existing worker controls app");
 disconnected=true;await context.setOffline(true);const mark=served.length;
 await libraryJourney(390,true);
 ck(served.length===mark,"zero server requests while disconnected");
 await context.setOffline(false);disconnected=false;
 await goto("app/index.html#today");
 ck(JSON.stringify((await readSnapshot()).snapshot)===JSON.stringify(saved),"reconnect preserves exact records");
 ck(errors.length===0,"no browser script errors");
 await context.close();
}catch(error){
 console.error("BFIT_LIBRARY_APP_FAILURE "+JSON.stringify({checks,errors,served:served.slice(-40)}));
 throw error;
}finally{disconnected=false;await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));writeFileSync(out+"/private-app-browser-"+engine+(upgrade?"-upgrade":"")+"-report.json",JSON.stringify({checks,errors,candidateSeal:meta.candidateSeal,loopbackCohort:cohort.id,browser:engine,upgrade,scope:"ephemeral private browser loopback; not physical-device or production admission",releaseAdmission:false},null,2));}
console.log("BFIT_LIBRARY_APP_DONE "+JSON.stringify({browser:engine,upgrade,checks:checks.length,releaseAdmission:false}));
