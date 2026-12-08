// New cross-origin legacy-export qualification. Existing native controllers produce
// fictional rows; no production URL is contacted. No active restore.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {chromium,firefox,webkit} from "playwright";
const root="consolidated-app-audit",site="https://vtrackstar.github.io",dst="https://bfit-restore-fixture.invalid",prefix="/bfit/app-rehearsal/",legacy=site+"/bfit/";
const hash=b=>createHash("sha256").update(b).digest("hex"),seal=hash(readFileSync(root+"/app/package-inventory.json"));
assert.equal(seal,"44cde9302d25e58a20f7d2d8838a1be280fc3d363dd5469b94613a89a93e49fd");
const files=new Map();for(const e of JSON.parse(readFileSync(root+"/app/package-inventory.json")).entries){const b=readFileSync(root+"/"+e.path);assert.equal(hash(b),e.sha256);files.set(e.path,b);}
const main=new Set(execFileSync("git",["ls-files","-z"],{cwd:"main-source",encoding:"utf8"}).split("\0"));
const adapter=readFileSync("technical/native-reliability/protected-transfer-rehearsal.mjs"),contract=readFileSync("technical/app-integration/portable-transfer-contract.mjs"),exporter=readFileSync("technical/native-reliability/legacy-export-review.mjs");
const synthetic=readFileSync("technical/native-reliability/synthetic-restoration-transaction.mjs");
const keys=["bfit-glutes-v1","bfit-mobility-draft-v1","bfit.conditioning.public.v1","bfit-50plus-v1","bfit-weekend-warrior-v1"];
const nine=[...keys,"bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1"];
const plan={version:1,source:{origin:site,basePath:"/bfit/",authority:"bfit-legacy-v1",schema:1},destination:{origin:dst,basePath:prefix,authority:"bfit-destination-review-v1",schema:1},candidate:"a42e2e092541920dbe3a2ac65f27c77dc4f125b3",inventory:seal,adapterDigest:hash(Buffer.concat([adapter,contract,exporter]))};
let checks=0;const ck=(v,m)=>{assert(v,m);checks++};
const mime=p=>p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":"application/octet-stream";
for(const [name,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
 const route=r=>{
  const u=new URL(r.request().url());let p,b;
  if(u.origin===site&&u.pathname.startsWith("/bfit/")){
   p=u.pathname.slice(6);
   if(p==="legacy-export-probe.mjs")b=exporter;
   else if(main.has(p))b=readFileSync("main-source/"+p);
  }else if(u.origin===dst&&u.pathname.startsWith(prefix)){
   p=u.pathname.slice(prefix.length);
   if(p==="probe.html")b=Buffer.from("<!doctype html><title>Protected transfer probe</title>");
   else if(p==="runtime/synthetic-restoration-transaction.mjs")b=synthetic;
   else if(p==="wrong.html")b=Buffer.from("<!doctype html><title>Wrong path</title>");
   else if(p==="runtime/protected-transfer-rehearsal.mjs")b=adapter;
   else if(p==="runtime/portable-transfer-contract.mjs")b=contract;
   else {b=files.get(p);if(b&&/\.m?js$/.test(p)&&!p.startsWith("offline/")){
    let s=b.toString().replaceAll('"'+site+'"','"'+dst+'"').replaceAll("'"+site+"'","'"+dst+"'");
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

 // Native Pull-Up validator with the existing test's completed history shape.
 await w.goto(legacy+"milestones/first-pull-up/index.html");
 await w.evaluate(()=>{const s=fresh();s.profile={method:"machine",setting:"70 lb assistance",name:"Fictional gym",mode:"solo",days:"2"};s.history=[{profile:{...s.profile},date:new Date().toISOString(),reps:[3,3],targets:[3,3],effort:"steady",recovery:"ready",pain:"no",lowerings:2,note:"Fictional controlled set",singles:false}];if(!valid(s))throw Error("Native Pull-Up test record invalid");localStorage.setItem("bfit-first-pullup-v1",JSON.stringify(s));});
 // Exact journal actions from pinned native test-journal.cjs, interrupted set and referral.
 await w.goto(legacy+"milestones/first-pistol-squat/index.html");
 await w.evaluate(()=>{
  const J=BFitPistolJournal,today="2026-12-07",leg={pain:false,unsure:false,safeSupported:true,safeBilateral:true,safeExit:true,fullSupported:true,easySupportedVerified:true,easyBilateralVerified:true},profile={id:"journal",frequency:2,mode:"complementary",load:"none",availableDays:[0,3],existingDays:[],existingSets:[],equipment:{support:true,seat:true,wedge:true,weight:true,wall:true},legs:{left:leg,right:leg}},normal={pain:false,unsure:false,recovery:"normal",safeExit:true,safeSupported:true},both={left:normal,right:normal};
  let q=J.create(profile,today);if(!q.ok)throw Error(q.error);
  const action=(m,args)=>{q=J.dispatch(q.journal,m,args,today);if(!q.ok)throw Error(q.error);};
  action("begin",[today,q.state.plan.sessions[0].id,both,{}]);const r=q.state.activeSession.sets[0];
  action("logSet",[{setId:r.id,attempted:r.target,controlled:r.target,quality:"controlled",pain:false,unsure:false,setup:{exercise:r.exercise,side:r.side,support:"light-touch",depth:"marker A",seatCm:null,wedgeCm:null,weightKg:null,freeLeg:"near-straight",tempoSeconds:r.tempoSeconds},readiness:{full:true,minimal:true,flat:true,clear:true,up:true,freeKneeStraight:true,safeExit:true}}]);
  action("reportSafety",[today,["left"],{pain:true}]);
  if(!q.state.activeSession.interrupted)throw Error("Pistol interruption absent");
  const raw=J.encode(q.journal,today).text;if(!J.decode(raw,today).ok)throw Error("Pistol replay failed");localStorage.setItem(J.KEY,raw);
 });
 // 5K: legacy form handlers create native record with an active attempt.
 await w.goto(legacy+"milestones/first-5k/index.html");
 await w.evaluate(()=>{const el=id=>document.getElementById(id);el("ready").checked=true;el("walk").value="30";el("days").value="2";el("goal").value="runwalk";el("intake").dispatchEvent(new Event("submit",{cancelable:true}));el("recovery").value="normal";el("symptoms").value="none";el("pre").dispatchEvent(new Event("submit",{cancelable:true}));if(!JSON.parse(localStorage.getItem("bfit-first-5k-dev-v1")||"null")?.active)throw Error("5K active attempt missing: "+el("status").textContent);});
  await w.goto(legacy+"guides/build-your-glutes/index.html");
  await w.getByLabel("Hip-thrust machine: Weight",{exact:true}).fill("20");await w.getByLabel("Hip-thrust machine: Set 1 reps",{exact:true}).fill("8");
  await w.goto(legacy+"guides/build-your-mobility/index.html");await w.getByRole("button",{name:"See my workout",exact:true}).click();
  await w.getByLabel("How did this movement feel?",{exact:true}).first().selectOption("comfortable");await w.getByRole("button",{name:"Save how this felt",exact:true}).first().click();
  await w.goto(legacy+"guides/build-your-conditioning/index.html");await w.locator("#setup-next").click();await w.locator('[data-step="1"]').waitFor();
  await w.locator('[name="setup"]').fill("Fictional walk");await w.locator('[name="comfortableMinutes"]').fill("10");await w.locator("#setup-next").click();await w.locator('[data-step="2"]').waitFor();
  await w.locator('[name="restricted"]').selectOption("false");await w.locator('[name="vigorousSuitable"]').selectOption("true");await w.locator("#setup-next").click();await w.locator('[data-step="3"]').waitFor();await w.locator("#setup-next").click();await w.locator('[data-step="4"]').waitFor();await w.locator("#setup-save").click();
  await w.goto(legacy+"guides/weekend-warrior/index.html");await w.locator("#card0 h2 button").click();await w.locator("#card0 textarea").fill("Fictional training: 8 reps.");
  await w.goto(legacy+"guides/50-plus/activities/index.html");
  const beforeConcern=await w.evaluate(keys=>keys.map(k=>[k,localStorage.getItem(k)]),keys);
  await w.locator("#confidence").selectOption("review");

 const originals=await w.evaluate(nine=>Object.fromEntries(nine.map(k=>[k,localStorage.getItem(k)])),nine);
 for(const k of nine)ck(typeof originals[k]==="string"&&originals[k].length>2,name+" populated "+k);
 await w.evaluate(()=>{localStorage.setItem("foundation-prototype-v1","fictional retained");localStorage.setItem("gamerGuideSkillTreeV2","fictional retained");localStorage.setItem("bfit-unknown-test","fictional retained");});
 const before=await w.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
 const exportFile=()=>w.evaluate(async()=>{const m=await import("/bfit/legacy-export-probe.mjs"),api=m.createLegacyExportReview(localStorage),review=await api.review();return {review,raw:await api.exportReviewed({confirmed:true,review})};});
 const first=await exportFile(),second=await exportFile();
 ck(first.review.trainingRows===9&&first.review.safetyRows>0&&first.review.legacyOnlyRows===2&&first.review.otherRows>=1,name+" complete observed review categories");
 ck(first.raw===second.raw,name+" matching explicit source exports");
 const snap=JSON.parse(first.raw).payload.snapshot;
 ck(snap.rows.every(([k,v])=>!nine.includes(k)||v===originals[k]),name+" original native rows exact");
 ck(!snap.rows.some(([k])=>k==="foundation-prototype-v1"||k==="gamerGuideSkillTreeV2"||k==="bfit-unknown-test"),name+" unsupported states stay on source");
 const p=await ctx.newPage();await p.clock.install({time:new Date("2026-12-07T23:00:00Z")});await p.goto(dst+prefix+"probe.html");
 const result=await p.evaluate(async({plan,raw,prefix})=>{
  const t=await import(prefix+"runtime/protected-transfer-rehearsal.mjs"),b=await import(prefix+"runtime/local-record-backup.fixture.mjs"),a=await import(prefix+"runtime/common-transaction.fixture.mjs");
  const f=new Blob([raw]),native=await b.reviewNativeBackup(indexedDB,f),r=await t.reviewProtectedTransfer(indexedDB,plan,f,f);
  const before=await a.inspectFixture(indexedDB);
  const s=await t.stageReviewedTransfer(indexedDB,plan,f,f,{confirmed:true,review:r}),stored=await a.inspectFixture(indexedDB);
  const repeat=await t.stageReviewedTransfer(indexedDB,plan,f,f,{confirmed:true,review:r});
  return {native,review:r.status,before:before.status,stage:s.status,stored,repeat:repeat.status};
 },{plan,raw:first.raw,prefix});
 ck(result.native.disposition==="archive-review-only",name+" native review "+JSON.stringify(result.native));
 ck(result.review==="protected-review-eligible"&&result.before==="missing",name+" no destination created by review");
 ck(result.stage==="protected-copy-confirmed"&&result.stored.status==="quarantined",name+" protected destination");
 ck(JSON.stringify(result.stored.snapshot.rows)===JSON.stringify(snap.rows)&&result.stored.snapshot.revision===1,name+" all exact rows and revision");
 ck(result.repeat==="review-required",name+" duplicate destination denied");
 ck(await w.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()))===before,name+" original source unchanged");
 await p.reload();ck(await p.evaluate(async prefix=>(await (await import(prefix+"runtime/common-transaction.fixture.mjs")).inspectFixture(indexedDB)).status==="quarantined",prefix),name+" reload quarantine");
 const syntheticResults=await p.evaluate(async({raw,prefix})=>{
  const m=await import(prefix+"runtime/synthetic-restoration-transaction.mjs"),a=await import(prefix+"runtime/common-transaction.fixture.mjs");
  const f=new Blob([raw]),source=JSON.parse(raw).payload.snapshot,protectedBefore=await a.inspectFixture(indexedDB),checks=[];
  const ck=(label,value)=>checks.push({label,value});
  const review=await m.reviewSyntheticRestore(indexedDB,f);
  ck("native review for all nine",review.status==="synthetic-review-ready"&&review.families.length===9&&review.routineReview.length===5&&review.routineReview.every(r=>r.semanticStatus==="semantic-checks-passed"));
  ck("held and interrupted evidence recognized",review.held.length>0&&review.interrupted.includes("first-pistol-squat")&&review.interrupted.includes("first-5k"));
  ck("review does not write",JSON.stringify(await m.inspectSynthetic(indexedDB))===JSON.stringify({archive:null,restored:null}));
  ck("restore before archive denied",(await m.restoreSynthetic(indexedDB,f,{confirmed:true,review})).status==="blocked");
  ck("changed file denied",(await m.reviewSyntheticRestore(indexedDB,new Blob([raw+" "]))).status==="blocked");
  ck("confirmation required",(await m.stageSyntheticArchive(indexedDB,f,{review})).status==="blocked");
  ck("stale review denied",(await m.stageSyntheticArchive(indexedDB,f,{confirmed:true,review:{...review,protectedRevision:0}})).status==="blocked");
  ck("archive staged",(await m.stageSyntheticArchive(indexedDB,f,{confirmed:true,review})).status==="synthetic-archive-staged");
  const archived=await m.inspectSynthetic(indexedDB);
  ck("archive exact",archived.archive.raw===raw&&JSON.stringify(archived.archive.protectedSnapshot)===JSON.stringify(protectedBefore.snapshot)&&archived.restored===null);
  ck("duplicate archive denied",(await m.stageSyntheticArchive(indexedDB,f,{confirmed:true,review})).status==="blocked");
  ck("injected precommit failure",(await m.restoreSynthetic(indexedDB,f,{confirmed:true,review,injectAbort:true})).status==="blocked");
  ck("aborted write atomic",JSON.stringify(await m.inspectSynthetic(indexedDB))===JSON.stringify(archived));
  ck("unconfirmed restore denied",(await m.restoreSynthetic(indexedDB,f,{review})).status==="blocked");
  const race=await Promise.all([m.restoreSynthetic(indexedDB,f,{confirmed:true,review}),m.restoreSynthetic(indexedDB,f,{confirmed:true,review})]);
  ck("one synthetic restore wins",race.filter(x=>x.status==="synthetic-restored").length===1&&race.filter(x=>x.status==="blocked").length===1);
  const after=await m.inspectSynthetic(indexedDB);
  ck("all nine exact native serialized rows",JSON.stringify(after.restored.rows)===JSON.stringify(source.rows)&&after.restored.revision===protectedBefore.snapshot.revision+1);
  ck("archive immutable",JSON.stringify(after.archive)===JSON.stringify(archived.archive));
  ck("no training or release admission",race.every(x=>x.trainingAuthorized===false&&x.restoreAuthorized===false&&x.releaseAdmission===false)&&after.restored.trainingAuthorized===false);
  ck("repeat blocked",(await m.restoreSynthetic(indexedDB,f,{confirmed:true,review})).status==="blocked");
  ck("protected store untouched",JSON.stringify(await a.inspectFixture(indexedDB))===JSON.stringify(protectedBefore));
  return {checks,after};
 },{raw:first.raw,prefix});
 for(const t of syntheticResults.checks)ck(t.value,name+" "+t.label);
 await p.reload();
 ck(JSON.stringify(await p.evaluate(async prefix=>(await import(prefix+"runtime/synthetic-restoration-transaction.mjs")).inspectSynthetic(indexedDB),prefix))===JSON.stringify(syntheticResults.after),name+" synthetic restore readback after reload");
 const reread=await p.evaluate(async prefix=>(await import(prefix+"runtime/synthetic-restoration-transaction.mjs")).reviewPersistedSynthetic(indexedDB),prefix);
 ck(reread.status==="synthetic-native-reread-passed",name+" native reread "+JSON.stringify(reread));
 ck(reread.milestones.length===4&&reread.milestones.every(g=>g.status==="native-valid"),name+" four milestone validators after restored readback");
 ck(reread.routines.length===5&&reread.routines.every(r=>r.semanticStatus==="semantic-checks-passed"),name+" five routine semantic reviewers after restored readback");
 ck(reread.safety.length===9&&reread.safety.every(s=>s.blocked&&s.active>0),name+" actual shared broad hold applies to all nine restored families");
 ck(reread.milestones.find(g=>g.guide==="first-pistol-squat").interrupted&&reread.milestones.find(g=>g.guide==="first-5k").interrupted,name+" actual milestone interruption reread");
 ck(!reread.trainingAuthorized&&!reread.restoreAuthorized&&!reread.releaseAdmission,name+" reread never authorizes training");
 const wrong=await ctx.newPage();await wrong.goto(dst+prefix+"wrong.html");
 ck(await wrong.evaluate(async prefix=>(await (await import(prefix+"runtime/synthetic-restoration-transaction.mjs")).inspectSynthetic(indexedDB))===null,prefix),name+" wrong path denied");
 ck(await w.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()))===before,name+" legacy source still unchanged after synthetic restore");

 await ctx.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"all-nine native-reviewed synthetic restore into separate fixture store; real protected copy remains quarantined; no native workout action or production restore",releaseAdmission:false}));
