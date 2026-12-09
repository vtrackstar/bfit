// New cross-origin legacy-export qualification. Existing native controllers produce
// fictional rows; no production URL is contacted. No active restore.
import assert from "node:assert/strict";
import {describeConnectedNativeEvidence} from "../app-integration/connected-native-family-report.mjs";
import {reviewObservedRoutineContinuity} from "../app-integration/connected-routine-continuity.mjs";
import {reviewNineFamilySync} from "../app-integration/nine-family-sync-review.fixture.mjs";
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
 const preserved=reviewObservedRoutineContinuity(snap,structuredClone(snap));
 ck(preserved.status==="observed-continuity-only"&&preserved.families.every(x=>x.status==="exact-observed-bytes"),name+" identical actual routine observations");
 for(const key of keys){
  const missing={...snap,rows:snap.rows.filter(([k])=>k!==key)};
  ck(reviewObservedRoutineContinuity(snap,missing).status==="manual-review-required",name+" actual routine missing "+key);
  const changed=structuredClone(snap);changed.rows.find(([k])=>k===key)[1]="{}";
  ck(reviewObservedRoutineContinuity(snap,changed).status==="manual-review-required",name+" actual routine replaced "+key);
 }
 const withoutSafety={...snap,rows:snap.rows.filter(([k])=>!k.startsWith("bfit-safety-v1:"))};
 ck(reviewObservedRoutineContinuity(snap,withoutSafety).status==="manual-review-required",name+" actual shared safety row removal");
 ck(!preserved.uploadAuthorized&&!preserved.restoreAuthorized&&!preserved.trainingAuthorized,name+" evidence never enables writes");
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
 const coverage=describeConnectedNativeEvidence(snap,result.native.native,result.native.routines);
 ck(coverage.families.length===9&&coverage.families.every(f=>f.present&&f.bytes>0),name+" actual nine-family byte inventory");
 ck(coverage.families.filter(f=>f.validator==="native-recovery").every(f=>f.status==="native-valid"),name+" four existing native validators");
 ck(coverage.families.filter(f=>f.validator==="routine-semantics").every(f=>f.status==="semantic-checks-passed"&&f.admission==="additional-family-blocked"),name+" five existing routine semantics; no sync admission");
 ck(coverage.safetyRows>0&&coverage.families.some(f=>f.recoveryRequired)&&!coverage.restoreAuthorized&&!coverage.uploadAuthorized&&!coverage.trainingAuthorized,name+" recovery and safety evidence retained");
 // Actual generated native data includes safety and interrupted workouts: it must not become a sync candidate.
 const observed={subject:"fixture-native-nine",revision:1,quarantined:false,rows:snap.rows};
 const proof={native:result.native.native,routines:result.native.routines};
 const candidate=await reviewNineFamilySync({base:observed,local:observed,remote:observed,expectedSubject:observed.subject,consent:{subject:observed.subject,explicit:true,scope:"self-training-records"}},()=>proof);
 ck(candidate.status==="review-required"&&!candidate.uploadAuthorized&&!candidate.restoreAuthorized,name+" real native safety/interruption blocks nine-family synchronization");

 console.log(JSON.stringify({browser:name,scope:"fictional all-nine native record profile; raw UTF-8 payload only",...coverage}));
 ck(result.review==="protected-review-eligible"&&result.before==="missing",name+" no destination created by review");
 ck(result.stage==="protected-copy-confirmed"&&result.stored.status==="quarantined",name+" protected destination");
 ck(JSON.stringify(result.stored.snapshot.rows)===JSON.stringify(snap.rows)&&result.stored.snapshot.revision===1,name+" all exact rows and revision");
 ck(result.repeat==="review-required",name+" duplicate destination denied");
 ck(await w.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()))===before,name+" original source unchanged");
 await p.reload();ck(await p.evaluate(async prefix=>(await (await import(prefix+"runtime/common-transaction.fixture.mjs")).inspectFixture(indexedDB)).status==="quarantined",prefix),name+" reload quarantine");
 await ctx.close();

 // Fresh contexts; never clear or bypass the held source records above.
 const left=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/New_York",serviceWorkers:"block"});
 const right=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/New_York",serviceWorkers:"block"});
 try{
  await left.route("**/*",route);await right.route("**/*",route);
  const a=await left.newPage(),b=await right.newPage();
  for(const page of [a,b])await page.clock.install({time:new Date("2026-12-07T23:00:00Z")});
  const records=page=>page.evaluate(keys=>keys.map(k=>[k,localStorage.getItem(k)]),keys);
  await a.goto(legacy+"guides/build-your-glutes/index.html");
  await a.locator("#week").selectOption("4");await a.locator("#day").selectOption("B");
  await a.locator("#reviewNote").waitFor({timeout:5000});
  // A saved in-progress visit is required for the native controller to resume week 4B on reload.
  await a.locator("#note").fill("Fictional starting visit note");
  await a.goto(legacy+"guides/build-your-mobility/index.html");
  await a.getByRole("button",{name:"See my workout",exact:true}).click();
  await a.goto(legacy+"guides/build-your-conditioning/index.html");
  await a.locator("#setup-next").click();await a.locator('[data-step="1"]').waitFor();
  await a.locator('[name="setup"]').fill("Fictional walk");await a.locator('[name="comfortableMinutes"]').fill("10");await a.locator("#setup-next").click();await a.locator('[data-step="2"]').waitFor();
  await a.locator('[name="restricted"]').selectOption("false");await a.locator('[name="vigorousSuitable"]').selectOption("true");await a.locator("#setup-next").click();await a.locator('[data-step="3"]').waitFor();await a.locator("#setup-next").click();await a.locator('[data-step="4"]').waitFor();await a.locator("#setup-save").click();
  await a.goto(legacy+"guides/weekend-warrior/index.html");await a.locator("#card0 h2 button").click();await a.locator("#card0 textarea").fill("Fictional starting log");
  await a.goto(legacy+"guides/50-plus/progress/index.html");await a.locator("#weekReview").selectOption("1");await a.locator("#confidenceRating").selectOption("3");await a.locator("#saveReview").click();
  const initial=await records(a);
  ck(initial.every(([k,v])=>typeof v==="string"&&v.length>2),name+" five clean native routine baselines");
  // Test-only seeding of second context; not an application restore.
  await b.goto(legacy+"guides/50-plus/progress/index.html");
  await b.evaluate(rows=>{for(const [k,v] of rows)localStorage.setItem(k,v);},initial);
  ck(JSON.stringify(await records(b))===JSON.stringify(initial),name+" second browser baseline exact");
  const first={subject:"fixture-positive-nine",revision:1,quarantined:false,rows:initial};
  const reviewPage=await left.newPage();await reviewPage.clock.install({time:new Date("2026-12-07T23:00:00Z")});await reviewPage.goto(dst+prefix+"probe.html");
  const nativeReview=async s=>reviewPage.evaluate(async({s,prefix})=>{
   const m=await import(prefix+"app/routine-record-review.mjs");
   const routines=m.reviewRoutineSemantics(s);
   // Four milestone records are absent in this clean routine-only fixture.
   const native={guides:["first-push-up","first-pull-up","first-pistol-squat","first-5k"].map(guide=>({guide,status:"absent",safety:"no-recorded-hold",interrupted:false})),attempt:"absent"};
   return {native,routines};
  },{s,prefix});
  const baselineReview=await nativeReview(first);
  ck(baselineReview.routines.records.every(q=>q.semanticStatus==="semantic-checks-passed"&&!q.recoveryRequired&&!q.interrupted),name+" clean routine baseline native semantics "+JSON.stringify(baselineReview.routines.records));
  const input=(local,remote=first)=>({base:first,local,remote,expectedSubject:first.subject,consent:{subject:first.subject,explicit:true,scope:"self-training-records"}});
  const next=async page=>({...first,revision:2,rows:await records(page)});
  await a.locator("#weekReview").selectOption("2");await a.locator("#confidenceRating").selectOption("4");await a.locator("#saveReview").click();
  const olderAdult=await next(a);
  const accepted=await reviewNineFamilySync(input(olderAdult),nativeReview);
  ck(accepted.status==="nine-family-candidate-reviewed"&&!accepted.uploadAuthorized,name+" real 50+ append accepted "+JSON.stringify(accepted));
  await b.goto(legacy+"guides/build-your-glutes/index.html");
  ck(await b.locator("#week").inputValue()==="4"&&await b.locator("#day").inputValue()==="B",name+" resumes saved in-progress visit");
  await b.locator("#reviewNote").waitFor({timeout:5000});await b.locator("#reviewNote").fill("Fictional week four check-in");
  const glutes=await next(b);
  const combined=await reviewNineFamilySync(input(olderAdult,glutes),nativeReview);
  ck(combined.status==="nine-family-candidate-reviewed"&&!combined.restoreAuthorized,name+" real independent glutes and 50+ check-ins "+JSON.stringify(combined));
  for(const key of [keys[0],keys[3]])ck(combined.rows.find(([k])=>k===key)?.[1]===(key===keys[0]?glutes:olderAdult).rows.find(([k])=>k===key)?.[1],name+" selected actual exact bytes "+key);
  // Confirm the actual native check-in changes match the narrower server
  // scope: exactly one new review, no other semantic change.
  for(const [key,source] of [[keys[3],olderAdult],[keys[0],glutes]]){
   const old=JSON.parse(first.rows.find(([k])=>k===key)[1]),updated=JSON.parse(source.rows.find(([k])=>k===key)[1]);
   ck(old.reviews&&updated.reviews&&Object.keys(updated.reviews).length===Object.keys(old.reviews).length+1,name+" single native check-in addition");
   ck(Object.entries(old.reviews).every(([k,v])=>JSON.stringify(updated.reviews[k])===JSON.stringify(v)),name+" old native check-ins exact");
   ck(JSON.stringify({...updated,reviews:old.reviews})===JSON.stringify(old),name+" other native check-in state unchanged");
  }
  // A fresh review on the new base can retain the already accepted family
  // and add the independent held family; never last-writer-wins.
  const acceptedHead={...first,revision:2,rows:accepted.rows};
  const rebased={...first,revision:3,rows:combined.rows};
  const rebase=await reviewNineFamilySync({base:acceptedHead,local:rebased,remote:acceptedHead,expectedSubject:first.subject,consent:{subject:first.subject,explicit:true,scope:"self-training-records"}},nativeReview);
  ck(rebase.status==="nine-family-candidate-reviewed"&&!rebase.uploadAuthorized,name+" independent native check-in rebase reviewed");
  await b.goto(legacy+"guides/weekend-warrior/index.html");await b.locator("#card0 h2 button").click();await b.locator("#card0 textarea").fill("Fictional edited starting log");
  const weekend=await next(b),held=await reviewNineFamilySync(input(olderAdult,weekend),nativeReview);
  ck(held.status==="review-required"&&!held.uploadAuthorized,name+" native existing weekend log edit held");
  await a.goto(legacy+"guides/build-your-mobility/index.html");
  await a.getByLabel("How did this movement feel?",{exact:true}).first().selectOption("comfortable");await a.getByRole("button",{name:"Save how this felt",exact:true}).first().click();
  const mobility=await next(a);ck(mobility.rows.find(([k])=>k===keys[1])[1]!==first.rows.find(([k])=>k===keys[1])[1],name+" native mobility practice recorded");
  const mobilityResult=await reviewNineFamilySync(input(mobility),nativeReview);
  ck(["nine-family-candidate-reviewed","review-required"].includes(mobilityResult.status)&&!mobilityResult.uploadAuthorized,name+" native mobility change diagnostic only");
  ck(JSON.stringify(await records(a))===JSON.stringify(mobility.rows),name+" review never changes original device");
  // Native outside-activity record: no claim of completed scheduled training.
  await a.goto(legacy+"guides/build-your-conditioning/index.html#progress");
  await a.getByText("Record an outside activity already completed",{exact:true}).click();
  await a.locator('#outside [name="activity"]').fill("Fictional completed easy walk");
  await a.locator('#outside [name="minutes"]').fill("10");
  await a.locator('#outside [name="intensity"]').selectOption("easy");
  await a.locator("#outside").getByRole("button",{name:"Save outside activity",exact:true}).click();
  const conditioning=await next(a);
  const originalCondition=JSON.parse(first.rows.find(([k])=>k===keys[2])[1]),newCondition=JSON.parse(conditioning.rows.find(([k])=>k===keys[2])[1]);
  ck(newCondition.app.history.external.length===originalCondition.app.history.external.length+1,name+" native outside activity appended");
  ck(JSON.stringify(originalCondition.app.history.logs)===JSON.stringify(newCondition.app.history.logs),name+" scheduled history unchanged");
  ck(originalCondition.app.history.external.every((v,i)=>JSON.stringify(v)===JSON.stringify(newCondition.app.history.external[i])),name+" conditioning prior outside history preserved");
  ck(newCondition.app.revision===originalCondition.app.revision+1,name+" native revision advances once");
  const conditionProof=await nativeReview(conditioning);
  ck(conditionProof.routines.records.find(r=>r.key===keys[2]).semanticStatus==="semantic-checks-passed",name+" conditioning updated native semantics");
  // Exact one-entry outside append with one native revision increase is now qualified.
  const isolatedCondition={...first,revision:2,rows:first.rows.map(([k,v])=>[k,k===keys[2]?conditioning.rows.find(([x])=>x===k)[1]:v])};
  const conditionResult=await reviewNineFamilySync(input(isolatedCondition),nativeReview);
  ck(conditionResult.status==="nine-family-candidate-reviewed"&&!conditionResult.uploadAuthorized,name+" exact outside append reviewed");
  ck(JSON.stringify(await records(a))===JSON.stringify(conditioning.rows),name+" native source retained after conditioning review");
  console.log(JSON.stringify({browser:name,scope:"real native-controller fictional routine updates; no cloud writes",olderAdult:accepted.status,disjoint:combined.status,weekend:held.status,mobility:mobilityResult.status,conditioning:conditionResult.status}));
 }finally{await left.close();await right.close();}
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"all-nine legacy source records including native history, interrupted journal, active 5K, shared safety; intercepted origins; no active restore",releaseAdmission:false}));
