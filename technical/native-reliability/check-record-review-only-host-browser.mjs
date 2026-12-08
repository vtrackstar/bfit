import assert from "node:assert/strict";
import {readFileSync,readdirSync,lstatSync} from "node:fs";
import {join,relative} from "node:path";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {chromium,firefox,webkit} from "playwright";
const root="record-review-only-host-package",assets=root+"/assets",report=JSON.parse(readFileSync(root+"/review-inventory.json","utf8")),config=JSON.parse(readFileSync(root+"/host-config-review.json","utf8"));
const hash=b=>createHash("sha256").update(b).digest("hex");
assert.equal(report.configSha256,hash(readFileSync(root+"/host-config-review.json")));
const walk=(d)=>readdirSync(d).flatMap(n=>{const p=join(d,n),s=lstatSync(p);assert(!s.isSymbolicLink());return s.isDirectory()?walk(p):[relative(assets,p)];});
assert.deepEqual(walk(assets).sort(),report.entries.map(e=>e.path).sort());
const files=new Map(report.entries.map(e=>{const b=readFileSync(join(assets,e.path));assert.equal(hash(b),e.sha256);assert.equal(b.length,e.bytes);return [e.path,b];}));
assert.equal(report.releaseAdmission,false);assert.equal(report.deploy,false);
const main=new Set(execFileSync("git",["ls-files","-z"],{cwd:"main-source",encoding:"utf8"}).split("\0"));
const exporter=readFileSync("technical/native-reliability/legacy-export-review.mjs");
const legacy="https://vtrackstar.github.io",origin=config.origin,base=config.basePath;
const mime=p=>p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":"application/octet-stream";
let checks=0;const ck=(v,m)=>{assert(v,m);checks++;console.log("PASS "+m);};
for(const [name,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:320,height:700},timezoneId:"America/New_York",serviceWorkers:"block"});
  await ctx.route("**/*",r=>{
   const u=new URL(r.request().url());let p,b,h={};
   if(u.origin===legacy&&u.pathname.startsWith("/bfit/")){p=u.pathname.slice(6);if(p==="legacy-export-probe.mjs")b=exporter;else if(main.has(p))b=readFileSync("main-source/"+p);}
   else if(u.origin===origin){p=u.pathname.slice(1);b=files.get(p);h=config.headers;}
   else return r.abort();
   return r.fulfill({status:b?200:404,contentType:b?mime(p):"text/plain",headers:h,body:b??"Not found"});
  });
  const source=await ctx.newPage();await source.clock.install({time:new Date("2026-12-07T23:00:00Z")});
  await source.goto(legacy+"/bfit/milestones/first-5k/index.html");
  const data=await source.evaluate(async()=>{
   const el=id=>document.getElementById(id);el("ready").checked=true;el("walk").value="30";el("days").value="2";el("goal").value="runwalk";el("intake").dispatchEvent(new Event("submit",{cancelable:true}));el("recovery").value="normal";el("symptoms").value="none";el("pre").dispatchEvent(new Event("submit",{cancelable:true}));
   if(!JSON.parse(localStorage.getItem("bfit-first-5k-dev-v1")||"null")?.active)throw Error("Missing native active attempt");
   const m=await import("/bfit/legacy-export-probe.mjs"),api=m.createLegacyExportReview(localStorage),get=async()=>api.exportReviewed({confirmed:true,review:await api.review()});
   const clean=await get();const ledger=BFitSafetyLedger.createStore(localStorage);if(!ledger.report("first-5k","broad").ok)throw Error("Missing native hold");
   return {clean,held:await get(),source:JSON.stringify(Object.entries(localStorage).sort())};
  });
  await ctx.addInitScript(()=>{if(location.origin!=="https://bfit-app.trainwithbfit.workers.dev")return;globalThis.probe={db:0,write:0,lock:0};IDBFactory.prototype.open=function(){probe.db++;throw Error("Unexpected database");};for(const k of ["setItem","removeItem","clear"])Storage.prototype[k]=function(){probe.write++;throw Error("Unexpected storage mutation");};if(navigator.locks)Object.getPrototypeOf(navigator.locks).request=function(){probe.lock++;throw Error("Unexpected lock");};});
  const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));await p.clock.install({time:new Date("2026-12-07T23:00:00Z")});
  await p.goto(origin+base+"destination-record-review.html");
  const input=p.getByLabel("Choose your saved BFit record file",{exact:true}),button=p.getByRole("button",{name:"Check this copy",exact:true}),status=p.getByRole("status");
  ck(await button.isDisabled(),name+" explicit file selection required");
  const review=async raw=>{await input.setInputFiles({name:"fictional.json",mimeType:"application/json",buffer:Buffer.from(raw)});await button.click();};
  await review(data.clean);await status.filter({hasText:"File checked. No records were changed."}).waitFor();
  ck(await p.getByText("Your First 5K: unfinished work or a safety pause needs separate review. Keep this copy; do not restart a saved timer.",{exact:true}).isVisible(),name+" native ownerless attempt archive only");
  await review(data.held);await status.filter({hasText:"File checked. No records were changed."}).waitFor();
  ck(await p.getByText("A recorded safety concern affects 4 milestone guides.",{exact:true}).isVisible(),name+" actual broad hold recognized");
  await review(data.held+" ");await status.filter({hasText:"This copy could not be verified."}).waitFor();
  ck(!await p.locator("#result").isVisible(),name+" damaged file refused and stale result cleared");
  ck(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+" 320px width");
  const exported=await p.evaluate(async()=>{const a=await import("./runtime/common-transaction.fixture.mjs"),b=await import("./runtime/local-record-backup.fixture.mjs");return {authority:Object.keys(a),backup:Object.keys(b),probe:{...probe}};});
  ck(JSON.stringify(exported.authority)===JSON.stringify(["validateFixtureSnapshot"])&&JSON.stringify(exported.backup)===JSON.stringify(["parseBackup","reviewNativeBackup"]),name+" no authority or restore API exported");
  ck(Object.values(exported.probe).every(v=>v===0),name+" no database, storage writes or locks");
  ck(errors.length===0,name+" no uncaught errors");
  for(const path of ["app/index.html","milestones/first-5k/index.html","runtime/pistol-action-recovery.fixture.mjs","offline/sw.js","app/package-inventory.json"]){
   const r=await p.goto(origin+base+path);ck(r.status()===404,name+" excluded "+path);
  }
  ck(await source.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()))===data.source,name+" source bytes retained");
  await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"intercepted minimal file-only recovery surface, actual native legacy 5K evidence; no live hosting or activation",deploy:false,releaseAdmission:false}));
