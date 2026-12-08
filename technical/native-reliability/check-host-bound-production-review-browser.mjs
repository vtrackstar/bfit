import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {chromium,firefox,webkit} from "playwright";
const root="host-bound-production-review",report=JSON.parse(readFileSync(root+"/integration-review.json","utf8")),config=JSON.parse(readFileSync(root+"/host-config-review.json","utf8")),candidate=root+"/candidate",origin=config.origin,base=config.basePath;
const seal=JSON.parse(readFileSync(candidate+"/app/package-inventory.json","utf8")),hash=b=>createHash("sha256").update(b).digest("hex");
assert.equal(hash(readFileSync(candidate+"/app/package-inventory.json")),report.candidateSeal);
const files=new Map(seal.entries.map(e=>{const b=readFileSync(join(candidate,e.path));assert.equal(hash(b),e.sha256);return [e.path,b];}));
for(const k of ["productionWrites","restoreAuthorized","trainingAuthorized","releaseAdmission","deploy","offlineAuthorized"])assert.equal(report[k],false);
const mime=p=>p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":p.endsWith(".svg")?"image/svg+xml":"application/octet-stream";
let checks=0;
const ck=(v,m)=>{assert(v,m);checks++;console.log("PASS "+m);};
for(const [name,engine] of Object.entries({chromium,firefox,webkit})){
 const browser=await engine.launch();
 try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/New_York",serviceWorkers:"block"});
 await ctx.addInitScript(()=>{
  globalThis.probe={db:0,storage:0,locks:0};
  IDBFactory.prototype.open=function(){probe.db++;throw Error("Test detected attempted database opening");};
  for(const method of ["setItem","removeItem","clear"])Storage.prototype[method]=function(){probe.storage++;throw Error("Test detected storage mutation");};
  if(navigator.locks)Object.getPrototypeOf(navigator.locks).request=function(){probe.locks++;throw Error("Test detected lock request");};
 });
 await ctx.route("**/*",r=>{
  const u=new URL(r.request().url());if(u.origin!==origin||!u.pathname.startsWith(base))return r.abort();
  const path=u.pathname.slice(base.length),b=files.get(path);
  return r.fulfill({status:b?200:404,contentType:b?mime(path):"text/plain",headers:config.headers,body:b??"Not found"});
 });
 const page=await ctx.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.clock.install({time:new Date("2026-12-08T23:00:00Z")});
 const response=await page.goto(origin+base+"destination-record-review.html");
 ck(response.status()===200&&response.headers()["cache-control"]==="no-store",name+" exact host review route with proposed headers");
 const input=page.getByLabel("Choose your saved BFit record file",{exact:true});
 await input.waitFor();ck(await input.isEnabled(),name+" read-only review enabled on proposed host");
 const check=page.getByRole("button",{name:"Check this copy",exact:true});
 // Synthetic empty canonical envelope; actual native reviewer, not a test double.
 const payload={kind:"bfit-local-fixture-evidence",version:1,trainingAuthorized:false,restoreAuthorized:false,snapshot:{schema:1,revision:0,quarantined:true,rows:[]}};
 const raw=JSON.stringify({payload,sha256:hash(JSON.stringify(payload))});
 await input.setInputFiles({name:"sample.json",mimeType:"application/json",buffer:Buffer.from(raw)});await check.click();
 await page.getByRole("status").filter({hasText:"File checked. No records were changed."}).waitFor();
 ck(await page.getByText("0 milestone training record types passed initial checks.",{exact:true}).isVisible(),name+" actual native empty-file review");
 await input.setInputFiles({name:"bad.json",mimeType:"application/json",buffer:Buffer.from(raw+" ")});await check.click();
 await page.getByRole("status").filter({hasText:"This copy could not be verified."}).waitFor();
 ck(!await page.locator("#result").isVisible(),name+" noncanonical bytes refused");
 const blocked=await page.evaluate(async()=>{
  const a=await import("./runtime/common-transaction.fixture.mjs"),d=await import("./runtime/pistol-action-recovery.fixture.mjs"),t=await import("./runtime/5k-page-lock.fixture.mjs");
  const empty={schema:1,revision:0,quarantined:true,rows:[]},calls=[()=>a.initializeFixture(indexedDB,true),()=>a.mutateFixture(indexedDB,{expectedRevision:0,decide:()=>({ok:true})}),()=>a.stageProtectedArchive(indexedDB,empty,{confirmed:true}),()=>a.stageQuarantinedFixture(indexedDB,empty,{confirmed:true}),()=>a.exportFixture(indexedDB,true),()=>d.createRecoveryFixture(indexedDB,"pistol").prepare({},0)];
  const results=await Promise.allSettled(calls.map(f=>Promise.resolve().then(f)));
  return {denied:results.every(r=>r.status==="rejected"),status:(await a.inspectFixture(indexedDB)).status,timer:await t.acquireTimerPageLock(navigator.locks),probe:{...probe}};
 });
 ck(blocked.denied&&blocked.status!=="ready"&&blocked.timer===null,name+" native runtime direct mutation, archive and timer requests denied");
 ck(blocked.probe.db===0&&blocked.probe.storage===0&&blocked.probe.locks===0,name+" zero database opens, storage writes or lock requests");
 ck(errors.length===0,name+" file review no uncaught error");
 // Exact route availability under the proposed base. These are intercepted GETs,
 // not execution or evidence of physical device behavior.
 for(const entry of report.routes.filter(x=>x.proposedDestination)){
  const got=await page.evaluate(async url=>{const r=await fetch(url);return {status:r.status,type:r.headers.get("content-type")};},entry.proposedDestination);
  ck(got.status===200&&got.type.includes("text/html"),name+" exact training route present "+entry.path);
 }
 await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"intercepted host-bound file review and central hard denial; no live hostname or native training admission",deploy:false,releaseAdmission:false}));
