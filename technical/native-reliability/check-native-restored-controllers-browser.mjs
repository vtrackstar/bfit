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
const disposition5k=readFileSync("technical/native-reliability/review-imported-5k-disposition.mjs");
const destinationHtml=readFileSync("technical/native-reliability/destination-record-review.html"),destinationJs=readFileSync("technical/native-reliability/destination-record-review.mjs");
const controllerOrigin="https://bfit-native-restore-fixture.invalid",seedCode=readFileSync("technical/native-reliability/native-restored-controller-seed.txt","utf8");
const keys=["bfit-glutes-v1","bfit-mobility-draft-v1","bfit.conditioning.public.v1","bfit-50plus-v1","bfit-weekend-warrior-v1"];
const nine=[...keys,"bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1"];
const plan={version:1,source:{origin:site,basePath:"/bfit/",authority:"bfit-legacy-v1",schema:1},destination:{origin:dst,basePath:prefix,authority:"bfit-destination-review-v1",schema:1},candidate:"a42e2e092541920dbe3a2ac65f27c77dc4f125b3",inventory:seal,adapterDigest:hash(Buffer.concat([adapter,contract,exporter]))};
let checks=0;const ck=(v,m)=>{assert(v,m);checks++;console.log("PASS "+m);};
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
  }else if([dst,controllerOrigin].includes(u.origin)&&u.pathname.startsWith(prefix)){
   p=u.pathname.slice(prefix.length);
   if(p==="probe.html")b=Buffer.from("<!doctype html><title>Protected transfer probe</title>");
   else if(p==="runtime/synthetic-restoration-transaction.mjs")b=synthetic;
   else if(p==="runtime/review-imported-5k-disposition.mjs")b=disposition5k;
   else if(p==="destination-record-review.html")b=destinationHtml;
   else if(p==="destination-record-review.mjs")b=destinationJs;
   else if(p==="wrong.html")b=Buffer.from("<!doctype html><title>Wrong path</title>");
   else if(p==="runtime/protected-transfer-rehearsal.mjs")b=adapter;
   else if(p==="runtime/portable-transfer-contract.mjs")b=contract;
   else {b=files.get(p);if(b&&/\.m?js$/.test(p)&&!p.startsWith("offline/")){
    let s=b.toString().replaceAll('"'+site+'"','"'+u.origin+'"').replaceAll("'"+site+"'","'"+u.origin+"'");
    if(u.origin===controllerOrigin&&p==="runtime/common-transaction.fixture.mjs"){assert(s.includes('const BASELINE=')&&s.includes('async function capture()'));s+="\n"+seedCode;}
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
  const eligibleRaw=await w.evaluate(async()=>{const m=await import("/bfit/legacy-export-probe.mjs"),api=m.createLegacyExportReview(localStorage),review=await api.review();return api.exportReviewed({confirmed:true,review});});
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

 // Native controller integration with a separate authority on an intercepted origin.
 const readNative=page=>page.evaluate(async prefix=>(await import(prefix+"runtime/common-transaction.fixture.mjs")).inspectFixture(indexedDB),prefix);
 const seedNative=async(context,raw,restored)=>{
  const page=await context.newPage();await page.clock.install({time:new Date("2026-12-07T23:00:00Z")});
  await page.goto(controllerOrigin+prefix+"probe.html");
  const blocked=await page.evaluate(async({prefix,raw,restored})=>{
   const a=await import(prefix+"runtime/common-transaction.fixture.mjs");
   const before=await a.inspectFixture(indexedDB),result=await a.seedMigrationGuardedFixture(indexedDB,raw,restored,{confirmed:true}),after=await a.inspectFixture(indexedDB);
   return {result,unchanged:JSON.stringify(before)===JSON.stringify(after),before:before.status};
  },{prefix,raw,restored});
  ck(blocked.result.status==="blocked"&&blocked.unchanged&&blocked.before==="missing",name+" guarded mixed-file migration rejects archived 5K before destination write");
  // This bypass is confined to existing controller behavior tests, not an admitted migration.
  const s=await page.evaluate(async({prefix,raw,restored})=>(await import(prefix+"runtime/common-transaction.fixture.mjs")).seedNativeRestoredFixture(indexedDB,raw,restored,{confirmed:true}),{prefix,raw,restored});
  ck(s.status==="fictional-controller-seeded"&&!s.trainingAuthorized,name+" new fictional authority");
  const q=await readNative(page);
  ck(q.status==="ready"&&JSON.stringify(q.snapshot.rows.filter(([k])=>k!=="bfit-fixture-cutover-baseline-v1"))===JSON.stringify(restored.rows),name+" destination baseline separate, exact original rows");
  return page;
 };
 const heldPage=await seedNative(ctx,first.raw,syntheticResults.after.restored);
 const ready=page=>page.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved"}).waitFor();
 await heldPage.goto(controllerOrigin+prefix+"app/index.html");
 await heldPage.getByText("Training paused — review the originating safety concern.",{exact:true}).first().waitFor();
 ck(await heldPage.getByText("Training paused — review the originating safety concern.",{exact:true}).count()===4,name+" four milestone summaries see restored hold");
 // Open the actual held milestone controllers, not just the app summary.
 for(const guide of ["first-push-up","first-pull-up"]){
  await heldPage.goto(controllerOrigin+prefix+"milestones/"+guide+"/index.html");
  await heldPage.getByRole("heading",{name:"Training paused for safety",exact:true}).waitFor();
  ck(await heldPage.getByRole("button",{name:"Save session",exact:true}).count()===0,name+" restored hold blocks "+guide+" save");
 }
 await heldPage.goto(controllerOrigin+prefix+"milestones/first-pistol-squat/index.html#workout");
 await heldPage.getByRole("button",{name:"Save interrupted workout",exact:true}).waitFor();
 const pistolInspect=p=>p.evaluate(async prefix=>{
  const a=await import(prefix+"runtime/common-pistol-adapter.fixture.mjs");
  return a.createPistolFixture({idb:indexedDB,J:BFitPistolJournal,L:BFitSafetyLedger,confirmed:true,calendar:true}).inspect();
 },prefix);
 const pistolBefore=await pistolInspect(heldPage);
 ck(pistolBefore.ok&&pistolBefore.safety.blocked&&pistolBefore.state.activeSession.interrupted&&pistolBefore.state.activeSession.records.length>0,name+" restored Pistol journal contains held partial work");
 ck(await heldPage.getByRole("button",{name:"Record set",exact:true}).count()===0,name+" restored held Pistol cannot record new sets");
 for(const label of await heldPage.getByLabel("How does this side feel?",{exact:true}).all())await label.selectOption("normal");
 for(const label of await heldPage.getByLabel("Recovery",{exact:true}).all())await label.selectOption("normal");
 for(const label of await heldPage.getByLabel("Can you enter and leave the movement safely?",{exact:true}).all())await label.selectOption("yes");
 for(const label of await heldPage.getByLabel("I can safely use a sturdy fixed hand support.",{exact:true}).all())await label.check();
 await heldPage.getByRole("button",{name:"Save interrupted workout",exact:true}).click();
 await heldPage.getByText("Interrupted workout saved without completion credit. Saved on this device.",{exact:true}).waitFor();
 const pistolAfter=await pistolInspect(heldPage),partial=pistolAfter.state.history.at(-1);
 ck(pistolAfter.ok&&pistolAfter.safety.blocked&&!pistolAfter.state.activeSession&&pistolAfter.state.history.length===pistolBefore.state.history.length+1&&!partial.complete&&!partial.qualified&&JSON.stringify(partial.records)===JSON.stringify(pistolBefore.state.activeSession.records),name+" actual Pistol interrupted close retains exact sets without completion");
 await heldPage.reload();
 ck(JSON.stringify((await pistolInspect(heldPage)).state.history)===JSON.stringify(pistolAfter.state.history),name+" restored interrupted Pistol history survives reload");
 await heldPage.goto(controllerOrigin+prefix+"milestones/first-5k/index.html");
 await heldPage.locator("#backupReview").waitFor();
 ck(!await heldPage.locator("#dashboard").isVisible(),name+" restored hold blocks 5K dashboard");
 ck(!await heldPage.locator("#start").isVisible(),name+" restored hold blocks 5K timer");
 const runHeld=await readNative(heldPage),runRaw=runHeld.snapshot.rows.find(([k])=>k==="bfit-first-5k-dev-v1")[1];
 ck(runRaw===syntheticResults.after.restored.rows.find(([k])=>k==="bfit-first-5k-dev-v1")[1],name+" blocked 5K leaves restored active attempt byte-exact for review");
 await heldPage.reload();await heldPage.locator("#backupReview").waitFor();
 ck((await readNative(heldPage)).snapshot.rows.find(([k])=>k==="bfit-first-5k-dev-v1")[1]===runRaw,name+" 5K held reload never auto-resumes or credits attempt");
 const heldChecks=[
 ["guides/build-your-glutes/index.html",async p=>p.locator("#gluteSharedStatus").isVisible()],
 ["guides/build-your-mobility/index.html",async p=>p.getByRole("button",{name:"Save how this felt",exact:true}).count().then(n=>n===0)],
 ["guides/build-your-conditioning/index.html",async p=>(await p.locator("#next-title").textContent())==="Training paused for safety"],
 ["guides/50-plus/plan/index.html",async p=>/training paused for safety|discuss a safe starting plan/i.test(await p.locator("#planSummary h3").innerText())&&!/Your starting week/i.test(await p.locator("#planSummary").innerText())],
 ["guides/weekend-warrior/index.html",async p=>p.locator("#start").isDisabled()]
 ];
 for(const [path,check] of heldChecks){await heldPage.goto(controllerOrigin+prefix+path);await ready(heldPage);ck(await check(heldPage),name+" restored held "+path);}
 const heldAfter=await readNative(heldPage),originalHoldRows=syntheticResults.after.restored.rows.filter(([k])=>k.startsWith("bfit-safety-v1:"));
 ck(originalHoldRows.every(([k,v])=>heldAfter.snapshot.rows.some(([a,b])=>a===k&&b===v)),name+" native held initialization retains immutable safety rows");
 ck(await heldPage.evaluate(()=>localStorage.length===0),name+" held controllers no competing local storage");
 ck(JSON.stringify(await p.evaluate(async prefix=>(await import(prefix+"runtime/synthetic-restoration-transaction.mjs")).inspectSynthetic(indexedDB),prefix))===JSON.stringify(syntheticResults.after),name+" held native controller does not alter original archive");
 await ctx.close();
 // Separate genuine pre-hold export, not a modified held file. No clearing of evidence.
 const eligible=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/New_York",serviceWorkers:"block"});await eligible.route("**/*",route);
 const q=await eligible.newPage();await q.clock.install({time:new Date("2026-12-07T23:00:00Z")});await q.goto(dst+prefix+"probe.html");
 const restored=await q.evaluate(async({raw,prefix,plan})=>{
  const t=await import(prefix+"runtime/protected-transfer-rehearsal.mjs"),m=await import(prefix+"runtime/synthetic-restoration-transaction.mjs"),f=new Blob([raw]);
  const r=await t.reviewProtectedTransfer(indexedDB,plan,f,f);
  if((await t.stageReviewedTransfer(indexedDB,plan,f,f,{confirmed:true,review:r})).status!=="protected-copy-confirmed")throw Error("Pre-hold protected staging failed");
  const review=await m.reviewSyntheticRestore(indexedDB,f);
  if((await m.stageSyntheticArchive(indexedDB,f,{confirmed:true,review})).status!=="synthetic-archive-staged"||(await m.restoreSynthetic(indexedDB,f,{confirmed:true,review})).status!=="synthetic-restored")throw Error("Pre-hold synthetic restoration failed");
  return (await m.inspectSynthetic(indexedDB)).restored;
 },{raw:eligibleRaw,prefix,plan});

 const disposition=await q.evaluate(async({prefix,raw})=>{
  const {reviewImported5K}=await import(prefix+"runtime/review-imported-5k-disposition.mjs"),backup=await import(prefix+"runtime/local-record-backup.fixture.mjs");
  const f=new Blob([raw]),parsed=await backup.parseBackup(f),native=await backup.reviewNativeBackup(indexedDB,f);
  const before=JSON.stringify(parsed.snapshot),out=reviewImported5K(parsed.snapshot,native.native),rows=new Map(parsed.snapshot.rows);
  return {out,unheld:native.native.guides.find(g=>g.guide==="first-5k").safety==="no-recorded-hold",active:!!JSON.parse(rows.get("bfit-first-5k-dev-v1")).active,owner:rows.has("bfit-fixture-5k-attempt"),unchanged:before===JSON.stringify(parsed.snapshot)};
 },{prefix,raw:eligibleRaw});
 ck(disposition.unheld&&disposition.active&&!disposition.owner&&disposition.unchanged,name+" actual pre-hold legacy 5K ownerless active evidence");
 ck(disposition.out.status==="archive-only"&&disposition.out.reason==="imported-attempt-or-pending-recovery"&&!disposition.out.trainingAuthorized&&!disposition.out.restoreAuthorized,name+" imported ownerless 5K remains archive-only in disposition review");

 // Beginner-facing file review is read-only, including invalid files and reset.
 const ui=await eligible.newPage();await ui.clock.install({time:new Date("2026-12-07T23:00:00Z")});
 const uiErrors=[];ui.on("pageerror",e=>uiErrors.push(e.message));
 const unchanged=await q.evaluate(async prefix=>({store:await (await import(prefix+"runtime/synthetic-restoration-transaction.mjs")).inspectSynthetic(indexedDB),protected:await (await import(prefix+"runtime/common-transaction.fixture.mjs")).inspectFixture(indexedDB),local:localStorage.length}),prefix);
 await ui.goto(dst+prefix+"destination-record-review.html");
 const checkBtn=ui.getByRole("button",{name:"Check this copy",exact:true}),input=ui.getByLabel("Choose your saved BFit record file",{exact:true}),reviewStatus=ui.getByRole("status"),clear=ui.getByRole("button",{name:"Clear file selection",exact:true});
 await input.waitFor();ck(await checkBtn.isDisabled(),name+" destination review requires explicit file");
 const select=async raw=>{await input.setInputFiles({name:"fictional.json",mimeType:"application/json",buffer:Buffer.from(raw)});await checkBtn.click();};
 await select(eligibleRaw);
 await reviewStatus.filter({hasText:"File checked. No records were changed."}).waitFor();
 ck(await ui.getByText("Your First 5K: unfinished work or a safety pause needs separate review. Keep this copy; do not restart a saved timer.",{exact:true}).isVisible(),name+" ownerless legacy attempt explains no restart");
 ck(await ui.getByText("4 milestone training record types passed initial checks.",{exact:true}).isVisible()&&await ui.getByText("5 other training record types passed initial checks.",{exact:true}).isVisible(),name+" beginner review distinguishes record types from workouts");
 ck(await ui.locator("button").count()===2&&await ui.locator("form").count()===0,name+" review has no activation or upload action");
 await ui.setViewportSize({width:320,height:700});ck(await ui.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+" review 320px mobile width");
 await select(first.raw);
 await reviewStatus.filter({hasText:"File checked. No records were changed."}).waitFor();
 ck(await ui.getByText("A recorded safety concern affects 4 milestone guides.",{exact:true}).isVisible(),name+" held file displays safety caution");
 await select(first.raw+" ");
 await reviewStatus.filter({hasText:"This copy could not be verified."}).waitFor();
 ck(!await ui.locator("#result").isVisible(),name+" invalid replacement clears previous results");
 await clear.click();ck(await checkBtn.isDisabled()&&!await ui.locator("#result").isVisible(),name+" clear only file selection");
 await select(eligibleRaw);await reviewStatus.filter({hasText:"File checked. No records were changed."}).waitFor();
 await ui.reload();ck(await checkBtn.isDisabled()&&!await ui.locator("#result").isVisible(),name+" reload requires fresh file selection");
 ck(uiErrors.length===0,name+" review no page errors");
 const after=await q.evaluate(async prefix=>({store:await (await import(prefix+"runtime/synthetic-restoration-transaction.mjs")).inspectSynthetic(indexedDB),protected:await (await import(prefix+"runtime/common-transaction.fixture.mjs")).inspectFixture(indexedDB),local:localStorage.length}),prefix);
 ck(JSON.stringify(after)===JSON.stringify(unchanged),name+" destination review leaves protected archive and browser records exact");
 await ui.close();
 const page=await seedNative(eligible,eligibleRaw,restored);
 const row=async key=>JSON.parse((await readNative(page)).snapshot.rows.find(([k])=>k===key)[1]);
 const initial=Object.fromEntries(restored.rows.map(([k,v])=>[k,JSON.parse(v)]));
 await page.goto(controllerOrigin+prefix+"guides/build-your-glutes/index.html");await ready(page);
 ck(await page.getByLabel("Hip-thrust machine: Set 1 reps",{exact:true}).inputValue()==="8",name+" restored Glutes actual reps visible");
 await page.getByLabel("Hip-thrust machine: Set 2 reps",{exact:true}).fill("7");await ready(page);
 const glutes=await row("bfit-glutes-v1");ck(glutes.records["1A"].moves.thrust.reps[0]==="8"&&glutes.records["1A"].moves.thrust.reps[1]==="7"&&!glutes.records["1A"].done,name+" new actual Glutes entry retains restored set");
 await page.goto(controllerOrigin+prefix+"guides/weekend-warrior/index.html");await ready(page);await page.locator("#card0 h2 button").click();await ready(page);
 ck(await page.locator("#card0 textarea").inputValue()==="Fictional training: 8 reps.",name+" restored Weekend note visible");
 await page.locator("#card0 .panel").getByRole("checkbox",{name:"I finished this session"}).check();await ready(page);
 const weekend=await row("bfit-weekend-warrior-v1");ck(weekend.logs["1-0"].done&&weekend.logs["1-0"].note==="Fictional training: 8 reps.",name+" native Weekend completion retains note");
 await page.goto(controllerOrigin+prefix+"guides/build-your-conditioning/index.html");await ready(page);
 const conditioningBefore=await row("bfit.conditioning.public.v1");
 ck(JSON.stringify(conditioningBefore.settings)===JSON.stringify(initial["bfit.conditioning.public.v1"].settings)&&conditioningBefore.app.history.logs.length===0,name+" restored Conditioning plan and no invented history");
 await page.locator('#start-workout [name="recovery"]').selectOption("normal");
 await page.locator('#start-workout [name="method"]').selectOption("timer");
 await page.locator('#start-workout button[type="submit"]').click();await ready(page);
 const ticket=await row("bfit.conditioning.public.v1");
 ck(!!ticket.app.active?.ticket.id&&ticket.app.active.timer.state==="ready"&&ticket.app.history.logs.length===0,name+" restored Conditioning creates native timer ticket without workout credit");
 await page.reload();await ready(page);
 const ticketReadback=await row("bfit.conditioning.public.v1");
 ck(ticketReadback.app.active.ticket.id===ticket.app.active.ticket.id&&ticketReadback.app.active.timer.state==="ready"&&ticketReadback.app.history.logs.length===0,name+" restored Conditioning ticket persists without timer auto-start");
 // Actual restored Conditioning workout: confirm elapsed time, recover an
 // interrupted checkpoint, and save one shortened workout, not full credit.
 const native=async()=>(await row("bfit.conditioning.public.v1")).app;
 const command=async cmd=>{await page.locator('[data-timer="'+cmd+'"]').click();await ready(page);};
 await page.clock.pauseAt(new Date("2026-12-07T23:01:00Z"));
 await command("start");
 ck((await native()).active.timer.state==="running",name+" restored Conditioning actual timer starts explicitly");
 const tick=async()=>{const before=await native();await page.clock.runFor(1000);for(let i=0;i<100;i++){const after=await native();if(after.active.timer.elapsedMs>before.active.timer.elapsedMs){await ready(page);return after;}await new Promise(r=>setTimeout(r,25));}throw Error(name+" no confirmed restored timer tick");};
 await tick();await tick();await command("pause");
 const paused=await native();
 ck(paused.active.timer.state==="paused"&&paused.active.timer.elapsedMs>0&&paused.history.logs.length===0,name+" restored timer pause keeps measured partial time");
 await page.clock.runFor(4000);await ready(page);
 ck(JSON.stringify(await native())===JSON.stringify(paused),name+" restored timer does not credit paused time");
 await command("start");await tick();await tick();
 const checkpoint=await native();
 await page.evaluate(()=>{const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){IDBObjectStore.prototype.put=put;const request=put.apply(this,args);this.transaction.abort();return request;};});
 await page.clock.runFor(1000);
 await page.locator("#bfit-routine-transaction-status").filter({hasText:"Records could not be confirmed. Stop training and reload to review."}).waitFor();
 ck(JSON.stringify(await native())===JSON.stringify(checkpoint)&&await page.locator("main").evaluate(el=>el.inert),name+" restored timer write failure retains exact confirmed checkpoint");
 await page.reload();await ready(page);
 const recovered=await native();
 ck(recovered.active.ticket.id===ticket.app.active.ticket.id&&recovered.active.timer.state==="interrupted"&&recovered.active.timer.lastMs===null&&recovered.active.timer.elapsedMs===checkpoint.active.timer.elapsedMs&&recovered.history.logs.length===0,name+" restored timer interruption reload credits no waiting time");
 await page.locator("#end-reason").selectOption("time");await command("end");
 const finished=await native();
 ck(finished.active.timer.state==="finished"&&finished.active.timer.actual.reduce((n,x)=>n+x.seconds,0)===Math.floor(recovered.active.timer.elapsedMs/1000),name+" restored timer early finish actual seconds only");
 const feedback=page.locator("#feedback");await feedback.locator('[name="effort"]').fill("3");await feedback.locator('[name="quality"]').selectOption("true");await feedback.locator('[name="confirmed"]').check();await feedback.locator('button[type="submit"]').click();await ready(page);
 const recordedConditioning=await native();
 ck(recordedConditioning.active===null&&recordedConditioning.history.logs.length===1&&recordedConditioning.history.logs[0].id===ticket.app.active.ticket.id&&recordedConditioning.history.logs[0].status==="shortened"&&recordedConditioning.history.logs[0].timingInterrupted===true,name+" restored Conditioning saves exactly one interrupted partial workout");
 await page.reload();await ready(page);
 ck(JSON.stringify(await native())===JSON.stringify(recordedConditioning),name+" restored Conditioning history reload no duplication");
 await page.clock.resume();

 await page.goto(controllerOrigin+prefix+"guides/build-your-mobility/index.html");await ready(page);
 const old=initial["bfit-mobility-draft-v1"].plan.find(x=>x.history.length>0),identity=x=>x.key===old.key&&x.side===old.side;
 const firstDay=await row("bfit-mobility-draft-v1");ck(JSON.stringify(firstDay.plan.find(identity).history)===JSON.stringify(old.history),name+" restored Mobility history");
 await page.clock.setSystemTime(new Date("2026-12-08T23:00:00Z"));await page.reload();await ready(page);
 const current=await row("bfit-mobility-draft-v1"),card=page.locator("#cards article").nth(current.plan.findIndex(identity));
 await card.getByLabel("How did this movement feel?",{exact:true}).selectOption("comfortable");await ready(page);await card.getByRole("button",{name:"Save how this felt",exact:true}).click();await ready(page);
 const mobility=await row("bfit-mobility-draft-v1"),history=mobility.plan.find(identity).history;
 ck(history.length===old.history.length+1&&JSON.stringify(history.slice(0,-1))===JSON.stringify(old.history)&&JSON.stringify(mobility.archive.find(identity).history)===JSON.stringify(history),name+" next-day native Mobility practice appends");
 await page.goto(controllerOrigin+prefix+"guides/50-plus/progress/index.html");await ready(page);
 await page.locator('#sessionChecks input[value="strength"]').check();await ready(page);await page.locator('#reviewChecks input[value="schedule"]').check();await ready(page);
 await page.locator("#confidenceRating").selectOption("4");await page.locator("#movementRating").selectOption("same");await page.locator("#saveReview").click();await ready(page);
 const older=await row("bfit-50plus-v1");ck(older.reviews["1"].sessions.includes("strength")&&older.reviews["1"].checks.includes("schedule"),name+" native Keep Moving review persisted");
 ck(JSON.stringify(older.activities)===JSON.stringify(initial["bfit-50plus-v1"].activities),name+" prior activity selection preserved");
 await page.goto(controllerOrigin+prefix+"guides/build-your-conditioning/index.html");await ready(page);
 const conditioning=await row("bfit.conditioning.public.v1");ck(JSON.stringify(conditioning.settings)===JSON.stringify(initial["bfit.conditioning.public.v1"].settings)&&JSON.stringify(conditioning.app.history.logs)===JSON.stringify(recordedConditioning.history.logs)&&conditioning.app.active===null,name+" Conditioning restored plan and partial history retained after other routines");
 await page.goto(controllerOrigin+prefix+"app/index.html");await page.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
 for(const [key] of restored.rows.filter(([k])=>k.startsWith("bfit-first"))){ck(JSON.stringify(await row(key))===JSON.stringify(initial[key]),name+" untouched milestone history "+key);}
 // Genuine pre-hold restore: use native next-action screens, never edit the held backup.
 await page.clock.setSystemTime(new Date("2026-12-10T23:00:00Z"));
 for(const guide of ["first-push-up","first-pull-up"]){
  const push=guide==="first-push-up",key=push?"bfit-first-pushup-v1":"bfit-first-pullup-v1";
  await page.goto(controllerOrigin+prefix+"milestones/"+guide+"/index.html");
  await page.getByRole("button",{name:"Record my first repetition",exact:true}).waitFor();
  const beforeAction=await row(key);
  await page.getByRole("button",{name:"Record my first repetition",exact:true}).click();
  await page.getByText("Confirm the achievement or practice choice and review unfinished entries first.",{exact:true}).waitFor();
  ck(JSON.stringify(await row(key))===JSON.stringify(beforeAction),name+" restored "+guide+" refuses unconfirmed achievement");
  // Native control requires explicit fictional achievement confirmation.
  await page.getByLabel(push?"I already completed a floor push-up: knees off the floor, chest lowered to the floor, then straight arms with chest and hips moving together.":"I already completed an unassisted pull-up on a regular bar, with no foot, band or machine assistance.",{exact:true}).check();
  await page.getByRole("button",{name:"Record my first repetition",exact:true}).click();
  await page.getByText("Achievement recorded. No workout completion counted.",{exact:true}).waitFor();
  const awarded=await row(key);
  ck((push?awarded.plan.milestone:awarded.milestone)&&JSON.stringify(awarded.history)===JSON.stringify(beforeAction.history),name+" actual restored "+guide+" achievement preserves history without workout credit");
  await page.reload();
  ck(JSON.stringify(await row(key))===JSON.stringify(awarded),name+" restored "+guide+" achievement persists");
  ck(await page.getByRole("button",{name:"Record my first repetition",exact:true}).count()===0,name+" restored "+guide+" cannot double award");
  ck(await page.getByRole("button",{name:"Save session",exact:true}).count()===0,name+" restored "+guide+" no same-day workout after achievement");
  await page.clock.setSystemTime(new Date(push?"2026-12-12T23:00:00Z":"2026-12-15T23:00:00Z"));
  // Achievement changes the native screen; reenter through the canonical app link.
  await page.goto(controllerOrigin+prefix+"app/index.html");
  await page.getByRole("link",{name:push?"Open Your First Push-Up":"Open Your First Pull-Up",exact:true}).click();
  const radio=(form,n,v)=>page.locator(form+' input[name="'+n+'"][value="'+v+'"]').check();
  if(!push){await page.getByLabel("I choose to begin controlled unassisted single-repetition practice.",{exact:true}).check();await page.getByRole("button",{name:"Start single-repetition practice",exact:true}).click();await page.getByText("Practice choice saved. No workout counted.",{exact:true}).waitFor();}
  const start=await row(key);
  ck(JSON.stringify(start.history)===JSON.stringify(beforeAction.history)&&(push?JSON.stringify(start.plan.floorTargets)===JSON.stringify([1,1,1]):start.singles&&JSON.stringify(start.targets)===JSON.stringify([1,1])),name+" restored "+guide+" native next prescription");
  if(push){
   for(let i=0;i<3;i++)await page.locator("#floor"+i).fill("1");
   await radio("#logForm","floorEffortChoice","manageable");
   for(let i=0;i<2;i++)await page.locator("#rep"+i).fill("5");
   await page.locator("#recovery").selectOption("ready");await radio("#logForm","effortChoice","manageable");await radio("#logForm","logPainChoice","no");
  }else{
   await page.locator("#r1").fill("1");await page.locator("#r2").fill("1");await radio("#workout","effort","steady");await radio("#workout","recovery","ready");await radio("#workout","pain","no");await radio("#workout","changed","no");
  }
  await page.getByRole("button",{name:"Save session",exact:true}).click();await page.getByText("Session saved. Saved on this device.",{exact:true}).waitFor();
  const done=await row(key),last=done.history.at(-1);
  ck(done.history.length===beforeAction.history.length+1&&JSON.stringify(done.history.slice(0,-1))===JSON.stringify(beforeAction.history)&&done.milestoneDate===awarded.milestoneDate,name+" restored "+guide+" actual subsequent workout appends once");
  ck(push?JSON.stringify(last.floorReps)===JSON.stringify([1,1,1])&&last.negative==="replaced":last.singles&&JSON.stringify(last.reps)===JSON.stringify([1,1])&&last.lowerings===0&&JSON.stringify(done.targets)===JSON.stringify([2,1]),name+" restored "+guide+" native progression and volume rules");
  await page.reload();
  ck(JSON.stringify(await row(key))===JSON.stringify(done),name+" restored "+guide+" next workout durable");
  if(push)await page.clock.setSystemTime(new Date("2026-12-13T23:00:00Z"));

 }

 ck(await page.evaluate(()=>localStorage.length===0),name+" eligible controllers no competing legacy storage");
 await page.goto(controllerOrigin+prefix+"app/index.html");await page.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
 await page.reload();await page.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
 ck((await row("bfit-weekend-warrior-v1")).logs["1-0"].done===true,name+" post-restore native action survives reload");
 ck(JSON.stringify(await q.evaluate(async prefix=>(await import(prefix+"runtime/synthetic-restoration-transaction.mjs")).inspectSynthetic(indexedDB),prefix).then(x=>x.restored))===JSON.stringify(restored),name+" eligible original restore remains unchanged");
 await eligible.close();
 // Independent clean Pistol history from pinned journal actions. Never remove a
 // hold or change the source file used for the preceding mixed-record tests.
 const clean=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/New_York",serviceWorkers:"block"});await clean.route("**/*",route);
 const sourcePage=await clean.newPage();await sourcePage.clock.install({time:new Date("2026-12-07T23:00:00Z")});await sourcePage.goto(legacy+"milestones/first-pistol-squat/index.html");
 const cleanEvidence=await sourcePage.evaluate(async()=>{
  const J=BFitPistolJournal,today="2026-12-07",leg={pain:false,unsure:false,safeSupported:true,safeBilateral:true,safeExit:true,fullSupported:true,easySupportedVerified:true,easyBilateralVerified:true},profile={id:"journal",frequency:2,mode:"complementary",load:"none",availableDays:[0,3],existingDays:[],existingSets:[],equipment:{support:true,seat:true,wedge:true,weight:true,wall:true},legs:{left:leg,right:leg}},normal={pain:false,unsure:false,recovery:"normal",safeExit:true,safeSupported:true},both={left:normal,right:normal};
  let q=J.create(profile,today);if(!q.ok)throw Error(q.error);
  const action=(m,args)=>{q=J.dispatch(q.journal,m,args,today);if(!q.ok)throw Error(q.error);};
  action("begin",[today,q.state.plan.sessions[0].id,both,{}]);
  for(const r of q.state.activeSession.sets)action("logSet",[{setId:r.id,attempted:r.target,controlled:r.target,quality:"controlled",pain:false,unsure:false,setup:{exercise:r.exercise,side:r.side,support:"light-touch",depth:"marker A",seatCm:null,wedgeCm:null,weightKg:null,freeLeg:"near-straight",tempoSeconds:r.tempoSeconds},readiness:{full:true,minimal:true,flat:true,clear:true,up:true,freeKneeStraight:true,safeExit:true}}]);
  action("finish",[both,{}]);
  const text=J.encode(q.journal,today).text;
  if(!J.decode(text,today).ok||q.state.activeSession||q.state.history.length!==1||!q.state.history[0].qualified)throw Error("Clean native history missing");
  localStorage.setItem(J.KEY,text);
  const m=await import("/bfit/legacy-export-probe.mjs"),api=m.createLegacyExportReview(localStorage),review=await api.review();
  return {raw:await api.exportReviewed({confirmed:true,review}),history:q.state.history,source:JSON.stringify(Object.entries(localStorage).sort())};
 });
 const cleanReview=await clean.newPage();await cleanReview.clock.install({time:new Date("2026-12-07T23:00:00Z")});await cleanReview.goto(dst+prefix+"probe.html");
 const cleanRestored=await cleanReview.evaluate(async({prefix,raw,plan})=>{
  const t=await import(prefix+"runtime/protected-transfer-rehearsal.mjs"),m=await import(prefix+"runtime/synthetic-restoration-transaction.mjs"),f=new Blob([raw]);
  const review=await t.reviewProtectedTransfer(indexedDB,plan,f,f);
  if((await t.stageReviewedTransfer(indexedDB,plan,f,f,{confirmed:true,review})).status!=="protected-copy-confirmed")throw Error("Clean staging failed");
  const r=await m.reviewSyntheticRestore(indexedDB,f);
  if((await m.stageSyntheticArchive(indexedDB,f,{confirmed:true,review:r})).status!=="synthetic-archive-staged"||(await m.restoreSynthetic(indexedDB,f,{confirmed:true,review:r})).status!=="synthetic-restored")throw Error("Clean restore failed");
  return await m.inspectSynthetic(indexedDB);
 },{prefix,raw:cleanEvidence.raw,plan});
 const cleanPage=await clean.newPage();await cleanPage.clock.install({time:new Date("2026-12-10T23:00:00Z")});await cleanPage.goto(controllerOrigin+prefix+"probe.html");
 const guardRace=await cleanPage.evaluate(async({prefix,raw,restored})=>{
  const a=await import(prefix+"runtime/common-transaction.fixture.mjs");
  return Promise.all([a.seedMigrationGuardedFixture(indexedDB,raw,restored,{confirmed:true}),a.seedMigrationGuardedFixture(indexedDB,raw,restored,{confirmed:true})]);
 },{prefix,raw:cleanEvidence.raw,restored:cleanRestored.restored});
 ck(guardRace.filter(x=>x.status==="fictional-controller-seeded").length===1&&guardRace.filter(x=>x.status==="blocked").length===1&&guardRace.every(x=>!x.trainingAuthorized&&!x.releaseAdmission),name+" clean isolated migration admits exactly one synthetic authority");
 await cleanPage.goto(controllerOrigin+prefix+"app/index.html");
 await cleanPage.getByRole("link",{name:"Open Your First Pistol Squat",exact:true}).click();
 await cleanPage.getByRole("button",{name:"Start today's workout",exact:true}).waitFor();
 const prior=await pistolInspect(cleanPage);
 ck(prior.ok&&!prior.safety.blocked&&!prior.state.activeSession&&JSON.stringify(prior.state.history)===JSON.stringify(cleanEvidence.history),name+" restored clean Pistol history exact before next workout");
 const status=async()=>{
  for(const l of await cleanPage.getByLabel("How does this side feel?",{exact:true}).all())await l.selectOption("normal");
  for(const l of await cleanPage.getByLabel("Recovery",{exact:true}).all())await l.selectOption("normal");
  for(const l of await cleanPage.getByLabel("Can you enter and leave the movement safely?",{exact:true}).all())await l.selectOption("yes");
  for(const l of await cleanPage.getByLabel("I can safely use a sturdy fixed hand support.",{exact:true}).all())await l.check();
 };
 await status();await cleanPage.getByLabel("If a reduced return check is required, I choose the reduced supported workout.",{exact:true}).check();
 await cleanPage.getByRole("button",{name:"Start today's workout",exact:true}).click();await cleanPage.getByRole("button",{name:"Record set",exact:true}).first().waitFor();
 const begun=await pistolInspect(cleanPage);
 ck(begun.state.activeSession.date==="2026-12-10"&&JSON.stringify(begun.state.history)===JSON.stringify(prior.state.history),name+" restored Pistol scheduled next workout starts without changing prior history");
 let count=0;
 for(;;){
  const a=(await pistolInspect(cleanPage)).state.activeSession,r=a.sets.find(r=>!a.records.some(x=>x.setId===r.id));if(!r)break;
  if(++count>80)throw Error("Native row bound");
  const card=cleanPage.getByRole("button",{name:"Record set",exact:true}).first().locator("xpath=ancestor::div[contains(concat(' ', normalize-space(@class), ' '), ' card ')][1]");
  await card.getByLabel("Actual "+r.unit+" attempted",{exact:true}).fill(String(r.target));await card.getByLabel("Actual controlled "+r.unit,{exact:true}).fill(String(r.target));
  await card.getByLabel("How did the movement feel?",{exact:true}).selectOption("controlled");await card.getByLabel("Hand help",{exact:true}).selectOption("two-hands");await card.getByLabel("Repeatable depth marker or comfortable range",{exact:true}).fill("fictional range");await card.getByLabel("Free leg",{exact:true}).selectOption("near-straight");
  for(const [label,value] of [["Stable seat height (cm)","40"],["Wedge height (cm)","2"],["Weight (kg)","2"]])if(await card.getByLabel(label,{exact:true}).count())await card.getByLabel(label,{exact:true}).fill(value);
  await card.getByLabel("No pain or uncertainty during this set.",{exact:true}).check();await card.getByRole("button",{name:"Record set",exact:true}).click();await cleanPage.getByText(new RegExp(count+" of .* prescribed rows recorded")).waitFor();
 }
 await status();await cleanPage.getByRole("button",{name:"Save Workout",exact:true}).click();await cleanPage.locator("#screen-title").filter({hasText:"5. Track Your Progress"}).waitFor();
 const completed=await pistolInspect(cleanPage);
 ck(count>0&&!completed.state.activeSession&&completed.state.history.length===2&&JSON.stringify(completed.state.history[0])===JSON.stringify(prior.state.history[0])&&completed.state.history[1].complete&&completed.state.history[1].records.length===count,name+" clean restored Pistol actual next workout appended exactly once");
 await cleanPage.reload();ck(JSON.stringify((await pistolInspect(cleanPage)).state.history)===JSON.stringify(completed.state.history),name+" restored Pistol subsequent workout durable");
 ck(await sourcePage.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()))===cleanEvidence.source,name+" clean source retained");
 ck(JSON.stringify(await cleanReview.evaluate(async prefix=>(await import(prefix+"runtime/synthetic-restoration-transaction.mjs")).inspectSynthetic(indexedDB),prefix))===JSON.stringify(cleanRestored),name+" clean protected archive untouched");
 await clean.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"intercepted synthetic native controller reentry; held and genuine pre-hold exports; no production activation",releaseAdmission:false}));
