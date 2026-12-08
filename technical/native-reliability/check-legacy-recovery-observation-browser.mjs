// New cross-origin legacy-export qualification. Existing native controllers produce
// fictional rows; no production URL is contacted. No active restore.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {chromium,firefox,webkit} from "playwright";
const root="consolidated-app-audit",site="https://vtrackstar.github.io",dst="https://bfit-destination.invalid",prefix="/bfit/app-rehearsal/",legacy=site+"/bfit/";
const hash=b=>createHash("sha256").update(b).digest("hex"),seal=hash(readFileSync(root+"/app/package-inventory.json"));
assert.equal(seal,"44cde9302d25e58a20f7d2d8838a1be280fc3d363dd5469b94613a89a93e49fd");
const files=new Map();for(const e of JSON.parse(readFileSync(root+"/app/package-inventory.json")).entries){const b=readFileSync(root+"/"+e.path);assert.equal(hash(b),e.sha256);files.set(e.path,b);}
const main=new Set(execFileSync("git",["ls-files","-z"],{cwd:"main-source",encoding:"utf8"}).split("\0"));
const adapter=readFileSync("technical/native-reliability/protected-transfer-rehearsal.mjs"),contract=readFileSync("technical/app-integration/portable-transfer-contract.mjs"),exporter=readFileSync("technical/native-reliability/legacy-export-review.mjs");
const recovery=readFileSync("technical/native-reliability/protected-recovery-review.mjs"),reconciliation=readFileSync("technical/app-integration/protected-evidence-reconciliation.mjs");
const keys=["bfit-glutes-v1","bfit-mobility-draft-v1","bfit.conditioning.public.v1","bfit-50plus-v1","bfit-weekend-warrior-v1"];
const nine=[...keys,"bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1"];
const plan={version:1,source:{origin:site,basePath:"/bfit/",authority:"bfit-legacy-v1",schema:1},destination:{origin:dst,basePath:prefix,authority:"bfit-destination-review-v1",schema:1},candidate:"a42e2e092541920dbe3a2ac65f27c77dc4f125b3",inventory:seal,adapterDigest:hash(Buffer.concat([adapter,contract,exporter,recovery,reconciliation]))};
let checks=0;const ck=(v,m)=>{assert(v,m);checks++};
const mime=p=>p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":"application/octet-stream";
for(const [name,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
 const route=r=>{
  const u=new URL(r.request().url());let p,b;
  if(u.origin===site&&u.pathname.startsWith("/bfit/")&&!u.pathname.startsWith(prefix)){
   p=u.pathname.slice(6);
   if(p==="legacy-export-probe.mjs")b=exporter;
   else if(main.has(p))b=readFileSync("main-source/"+p);
  }else if([site,dst].includes(u.origin)&&u.pathname.startsWith(prefix)){
   p=u.pathname.slice(prefix.length);
   if(p==="probe.html")b=Buffer.from("<!doctype html><title>Protected transfer probe</title>");
   else if(p==="runtime/protected-transfer-rehearsal.mjs")b=adapter;
   else if(p==="runtime/portable-transfer-contract.mjs")b=contract;
   else if(p==="runtime/protected-recovery-review.mjs")b=recovery;
   else if(p==="runtime/protected-evidence-reconciliation.mjs")b=reconciliation;
   else if(p==="runtime/legacy-export-review.mjs")b=exporter;
   else {b=files.get(p);if(b&&/\.m?js$/.test(p)&&!p.startsWith("offline/")){
    let s=b.toString().replaceAll('"'+site+'"','"'+u.origin+'"').replaceAll("'"+site+"'","'"+u.origin+"'");
    if(p==="runtime/local-record-backup.fixture.mjs"){assert.equal(s.split("async function parseBackup(file){").length,2);s=s.replace("async function parseBackup(file){","export async function parseBackup(file){");}
    b=Buffer.from(s);
   }}
  }
  return b?r.fulfill({contentType:mime(p),body:b}):r.abort();
 };
 const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/New_York",serviceWorkers:"block"});
 await ctx.route("**/*",route);
 const w=await ctx.newPage();await w.clock.install({time:new Date("2026-12-07T23:00:00Z")});
  await w.goto(legacy+"milestones/first-push-up/index.html#setup");
  await w.locator("#pain").selectOption("no");await w.locator("#height").selectOption("Wall");
  await w.getByRole("button",{name:"Continue to movement check",exact:true}).click();
  await w.locator("#checkReps").fill("2");await w.locator("#checkResult").selectOption("manageable");await w.getByRole("button",{name:"Record check",exact:true}).click();await w.getByRole("button",{name:"Use this surface",exact:true}).click();
  await w.locator("#rep1").fill("2");await w.locator("#recovery").selectOption("ready");await w.locator('#logForm input[name="effortChoice"][value="manageable"]').check();await w.locator('#logForm input[name="logPainChoice"][value="no"]').check();await w.locator("#logForm").getByRole("button",{name:"Save session",exact:true}).click();


 const capture=()=>w.evaluate(async({plan,prefix})=>(await import(prefix+"runtime/protected-recovery-review.mjs")).captureRecoveryObservation(indexedDB,localStorage,plan,{sourceKind:"legacy",confirmed:true}),{plan,prefix});
 const initial=await capture(),second=await capture();
 ck(initial.raw===second.raw&&initial.sourceObservation===second.sourceObservation&&initial.draftState==="unknown",name+" exact explicit legacy observation, unknown draft coverage");
 const p=await ctx.newPage();await p.clock.install({time:new Date("2026-12-07T23:00:00Z")});await p.goto(dst+prefix+"probe.html");
 const stage=await p.evaluate(async({plan,raw,prefix})=>{const t=await import(prefix+"runtime/protected-transfer-rehearsal.mjs"),f=new Blob([raw]),r=await t.reviewProtectedTransfer(indexedDB,plan,f,f);return t.stageReviewedTransfer(indexedDB,plan,f,f,{confirmed:true,review:r});},{plan,raw:initial.raw,prefix});
 ck(stage.status==="protected-copy-confirmed",name+" exact legacy protected copy");
 const review=latest=>p.evaluate(async({plan,initial,latest,prefix})=>(await import(prefix+"runtime/protected-recovery-review.mjs")).reviewProtectedRecovery(indexedDB,plan,initial,latest),{plan,initial,latest,prefix});
 const read=()=>p.evaluate(async prefix=>(await (await import(prefix+"runtime/common-transaction.fixture.mjs")).inspectFixture(indexedDB)),prefix);
 const saved=await read(),same=await review(second);
 ck(same.status==="conflict-review-required"&&same.reasons.includes("unconfirmed-actions-need-review")&&same.observedDraftState==="unknown"&&!same.trainingAuthorized&&!same.restoreAuthorized,name+" same legacy record cannot establish draft completeness: "+JSON.stringify(same));
 await w.evaluate(()=>localStorage.setItem("foundation-prototype-v1","fictional new excluded evidence"));
 const changed=await capture(),r=await review(changed);
 ck(changed.raw===initial.raw&&changed.sourceObservation!==initial.sourceObservation&&r.reasons.includes("source-observation-changed"),name+" excluded legacy source changes detected");
 await w.evaluate(()=>{if(!BFitSafetyLedger.createStore(localStorage).report("build-mobility","broad").ok)throw Error("Late legacy safety report failed");});
 const held=await capture(),q=await review(held);
 ck(q.reasons.includes("safety-lineage-review-required")&&q.sourceChanges.hold.added===1&&!q.trainingAuthorized,name+" actual later legacy hold blocks recovery");
 ck(JSON.stringify(await read())===JSON.stringify(saved),name+" destination unchanged");
 ck(await w.evaluate(()=>JSON.parse(localStorage.getItem("bfit-first-pushup-v1")).history.length===1),name+" original history retained");
 await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"actual legacy website record, read-only recovery observations, excluded source state and late safety hold; intercepted HTTPS, no active restore",releaseAdmission:false}));
