import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {chromium,firefox,webkit} from "playwright";
const root="consolidated-app-audit",origin="https://vtrackstar.github.io",base=origin+"/bfit/app-rehearsal/",legacy=origin+"/bfit/";
const paths=new Set(JSON.parse(readFileSync(root+"/app/package-inventory.json","utf8")).entries.map(e=>e.path));
const main=new Set(execFileSync("git",["ls-files","-z"],{cwd:"main-source",encoding:"utf8"}).split("\0"));
const keys=["bfit-glutes-v1","bfit-mobility-draft-v1","bfit.conditioning.public.v1","bfit-50plus-v1","bfit-weekend-warrior-v1"];
let checks=0;const ck=(v,m)=>{assert(v,m);checks++};
for(const [name,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/New_York"});
  const route=r=>{const u=new URL(r.request().url());if(u.origin!==origin)return r.abort();let p,dir;if(u.pathname.startsWith("/bfit/app-rehearsal/")){p=u.pathname.slice("/bfit/app-rehearsal/".length);dir=paths.has(p)?root:null;}else if(u.pathname.startsWith("/bfit/")){p=u.pathname.slice("/bfit/".length);dir=main.has(p)?"main-source":null;}if(!dir)return r.abort();return r.fulfill({contentType:p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")?"application/json":"application/octet-stream",body:readFileSync(join(dir,p))});};
  await ctx.route("**/*",route);
  const w=await ctx.newPage(),p=await ctx.newPage();
  for(const page of [w,p])await page.clock.install({time:new Date("2026-12-07T23:00:00Z")});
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
  const originals=await w.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])),keys);
  for(const k of keys)ck(typeof originals[k]==="string"&&originals[k].length>2,name+" real website record "+k);
  await w.evaluate(()=>localStorage.setItem("bfit-unclassified-test-v1","keep this original"));
  const all=await w.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
  await p.goto(base+"app/migration.html");
  const status=p.getByRole("status");await p.getByRole("button",{name:"Check existing records"}).click();await status.filter({hasText:"Records reviewed"}).waitFor();
  ck(await p.getByText("protected copy only; separate routine review required.",{exact:false}).count()===5,name+" every routine clearly requires review");
  await p.getByRole("checkbox").check();await p.getByRole("button",{name:"Stage protected copy"}).click();await status.filter({hasText:"Protected copy staged. Your original records are unchanged."}).waitFor();
  const staged=await p.evaluate(async()=>{const m=await import("../runtime/common-transaction.fixture.mjs");return m.inspectFixture(indexedDB);});
  ck(staged.status==="quarantined",name+" no activation");
  const reviewed=await p.evaluate(async snapshot=>{const m=await import("./routine-record-review.mjs");return m.reviewRoutineRecords(snapshot);},staged.snapshot);
  ck(reviewed.records.every(r=>r.status==="structural-review-passed"),name+" all five real records pass conservative review: "+JSON.stringify(reviewed.records));
  ck(reviewed.trainingAuthorized===false&&reviewed.quarantineRequired===true,name+" review never activates training");
  const malformed=await p.evaluate(async snapshot=>{const m=await import("./routine-record-review.mjs");return m.reviewRoutineRecords({...snapshot,rows:snapshot.rows.map(([k,v])=>[k,k.startsWith("bfit-safety-v1:")||k.includes("baseline")?v:"{}"])});},staged.snapshot);
  ck(malformed.records.every(r=>r.status==="manual-review-required"),name+" malformed routine records require manual review");
  for(const key of keys)ck(staged.snapshot.rows.find(([k])=>k===key)?.[1]===originals[key],name+" byte-exact "+key);
  ck(staged.snapshot.rows.some(([k])=>k.startsWith("bfit-safety-v1:hold:")),name+" safety event retained");
  ck(!staged.snapshot.rows.some(([k])=>k==="bfit-unclassified-test-v1"),name+" unknown source retained only");
  ck(await w.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()))===all,name+" all originals intact");
  await p.reload();await p.getByRole("button",{name:"Check existing records"}).click();await status.filter({hasText:"Records need review"}).waitFor();
  ck(await p.getByRole("button",{name:"Stage protected copy"}).isDisabled(),name+" cannot overwrite staged copy");
  // Verify the actual app-wide evidence download after all five routine rows exist.
  await p.goto(base+"app/index.html#more");
  const btn=p.getByRole("button",{name:"Download a copy of your saved records",exact:true});
  const [download]=await Promise.all([p.waitForEvent("download"),btn.click()]);
  const raw=readFileSync(await download.path(),"utf8"),file=JSON.parse(raw);
  ck(file.payload.snapshot.rows.every(([k,v])=>staged.snapshot.rows.some(([a,b])=>a===k&&b===v))&&file.payload.snapshot.rows.length===staged.snapshot.rows.length,name+" all evidence rows preserved in actual download");
  ck(file.payload.trainingAuthorized===false&&file.payload.restoreAuthorized===false,name+" download never authorizes training");
  const result=await p.evaluate(async raw=>{
   const m=await import("../runtime/local-record-backup.fixture.mjs"),f=new Blob([raw],{type:"application/json"}),basic=await m.reviewBackup(indexedDB,f),native=await m.reviewNativeBackup(indexedDB,f);
   let refused=false;try{await m.stageBackup(indexedDB,f,{confirmed:true,reviewDigest:basic.digest});}catch(e){refused=String(e).includes("Routine evidence requires separate native restore qualification");}
   return {basic,native,refused};
  },raw);
  ck(result.basic.routineRecordCount===5&&result.basic.status==="identical",name+" all five routines in backup review");
  ck(result.native.routines.records.every(r=>r.status==="structural-review-passed")&&result.native.restoreAuthorized===false,name+" separate routine review without restore admission");
  ck(result.refused,name+" routine backup staging explicitly gated");
  ck(result.native.routines.records.every(r=>r.semanticStatus==="semantic-checks-passed"),name+" five actual legacy rows pass preliminary semantic checks "+JSON.stringify(result.native.routines.records));
  ck(result.native.routines.records.find(r=>r.key==="bfit-50plus-v1").recoveryRequired===true,name+" local older-adult safety restriction retained");
  const altered=await p.evaluate(async raw=>{
   const {reviewRoutineSemantics}=await import("./routine-record-review.mjs"),backup=await import("../runtime/local-record-backup.fixture.mjs");
   const original=JSON.parse(raw),cases=[
    ["bfit-glutes-v1","glutes-exercise",v=>{v.records["1A"].moves.unknown=structuredClone(v.records["1A"].moves.thrust);}],
    ["bfit-glutes-v1","glutes-completion-evidence",v=>{v.records["1A"].done=true;v.records["1A"].outcome="normal";}],
    ["bfit-glutes-v1","glutes-selection",v=>{v.records["1A"].selected[0]="press";}],
    ["bfit-mobility-draft-v1","mobility-duplicate-identity",v=>{v.plan.push(structuredClone(v.plan[0]));}],
    ["bfit-mobility-draft-v1","mobility-history-result",v=>{v.plan.find(x=>x.history.length).history[0].result="invented";}],
    ["bfit.conditioning.public.v1","conditioning-envelope",v=>{v.settings.extra="unknown";}],
    ["bfit-50plus-v1","keep-moving-selections",v=>{v.activities=["invented"]; }],
    ["bfit-50plus-v1","keep-moving-review-rating",v=>{v.reviews["1"]={sessions:["strength"],rating:"6"};}],
    ["bfit-weekend-warrior-v1","weekend-optional-overlap",v=>{v.o=v.a;}],
    ["bfit-weekend-warrior-v1","weekend-timer-attempt",v=>{v.logs["1-1"]={note:"",done:false,mode:"Cardio"};v.timerAttempt={week:"1",seconds:4};}]
   ],results=[];
   for(const [key,reason,mutate] of cases){
    const envelope=structuredClone(original),row=envelope.payload.snapshot.rows.find(x=>x[0]===key),v=JSON.parse(row[1]);mutate(v);row[1]=JSON.stringify(v);
    const review=reviewRoutineSemantics(envelope.payload.snapshot),item=review.records.find(r=>r.key===key);
    // The checksum can be recomputed by anyone; it must not override native review.
    envelope.sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(envelope.payload)))),x=>x.toString(16).padStart(2,"0")).join("");
    const parsed=await backup.reviewNativeBackup(indexedDB,new Blob([JSON.stringify(envelope)],{type:"application/json"}));
    results.push({reason,matched:item.semanticStatus==="manual-review-required"&&item.reasons.includes(reason),rejected:parsed.disposition==="invalid-native-evidence"&&!parsed.restoreAuthorized&&!parsed.trainingAuthorized});
   }
   return results;
  },raw);
  for(const q of altered){ck(q.matched,name+" reasoned semantic rejection "+q.reason);ck(q.rejected,name+" rehashed invalid evidence remains blocked "+q.reason);}
  // Independently review the exact exported file in a fresh browser context.
  const independent=await browser.newContext({timezoneId:"America/New_York"});
  await independent.route("**/*",route);
  const dest=await independent.newPage();await dest.clock.install({time:new Date("2026-12-07T23:00:00Z")});await dest.goto(base+"app/index.html#more");
  const roundtrip=await dest.evaluate(async raw=>{const m=await import("../runtime/local-record-backup.fixture.mjs"),a=await import("../runtime/common-transaction.fixture.mjs"),f=new Blob([raw],{type:"application/json"});const before=await a.inspectFixture(indexedDB),review=await m.reviewNativeBackup(indexedDB,f),after=await a.inspectFixture(indexedDB);return {before,review,after};},raw);
  ck(roundtrip.before.status==="missing"&&roundtrip.after.status==="missing",name+" independent file review does not initialize destination");
  ck(roundtrip.review.routines.records.every(r=>r.semanticStatus==="semantic-checks-passed")&&!roundtrip.review.restoreAuthorized,name+" independent native review of original file without restoration");
  const archive=await dest.evaluate(async raw=>{
   const m=await import("../runtime/local-record-backup.fixture.mjs"),a=await import("../runtime/common-transaction.fixture.mjs"),f=new Blob([raw],{type:"application/json"}),r=await m.reviewNativeBackup(indexedDB,f);
   const rejects=async fn=>{try{await fn();return false;}catch{return true;}};
   const noConsent=await rejects(()=>m.stageProtectedBackup(indexedDB,f,{reviewDigest:r.digest}));
   const wrongDigest=await rejects(()=>m.stageProtectedBackup(indexedDB,f,{confirmed:true,reviewDigest:"0".repeat(64)}));
   const before=await a.inspectFixture(indexedDB);
   const result=await m.stageProtectedBackup(indexedDB,f,{confirmed:true,reviewDigest:r.digest});
   const state=await a.inspectFixture(indexedDB);
   const repeat=await rejects(()=>m.stageProtectedBackup(indexedDB,f,{confirmed:true,reviewDigest:r.digest}));
   const write=await rejects(()=>a.mutateFixture(indexedDB,{expectedRevision:state.snapshot.revision,decide:()=>({ok:true})}));
   const reset=await rejects(()=>a.initializeFixture(indexedDB,true,[]));
   const exported=await a.exportFixture(indexedDB,true);
   return {noConsent,wrongDigest,before,result,state,repeat,write,reset,exported,unchanged:JSON.stringify(state)===JSON.stringify(await a.inspectFixture(indexedDB))};
  },raw);
  ck(archive.noConsent&&archive.wrongDigest&&archive.before.status==="missing",name+" protected copy needs matching review and consent");
  ck(archive.result.status==="staged-protected-copy"&&!archive.result.restoreAuthorized&&!archive.result.trainingAuthorized,name+" protected copy no activation");
  ck(archive.state.status==="quarantined"&&archive.state.snapshot.revision===file.payload.snapshot.revision+1,name+" protected cross-device quarantine");
  ck(JSON.stringify(archive.state.snapshot.rows)===JSON.stringify(file.payload.snapshot.rows),name+" original source baseline, all routine and safety rows exact");
  ck(archive.repeat&&archive.write&&archive.reset&&archive.unchanged,name+" no repeat, active mutation or reset over archive");
  ck(JSON.stringify(archive.exported.snapshot.rows)===JSON.stringify(file.payload.snapshot.rows),name+" archive remains exportable");
  await dest.goto(base+"app/index.html#train");
  await dest.getByRole("button",{name:"Check records again",exact:true}).waitFor();
  ck(await dest.getByRole("link",{name:"Open Your First Push-Up",exact:true}).count()===0,name+" no active training from archived copy");
  await dest.reload();await dest.getByRole("button",{name:"Check records again",exact:true}).waitFor();
  ck(await dest.evaluate(async()=>{const a=await import("../runtime/common-transaction.fixture.mjs");return (await a.inspectFixture(indexedDB)).status==="quarantined";}),name+" archive quarantine durable");
  await independent.close();
  // Exercise the actual private user-facing protected-copy controls.
  const ui=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/New_York"});await ui.route("**/*",route);
  const copy=await ui.newPage();await copy.clock.install({time:new Date("2026-12-07T23:00:00Z")});await copy.goto(base+"app/index.html#more");
  const input=copy.locator('input[type=file]'),panel=copy.getByRole("group",{name:"Keep a protected copy"}),save=copy.getByRole("button",{name:"Save protected copy on this device",exact:true});
  const reviewStatus=copy.getByRole("status").filter({hasText:"No records changed. Restore and training authorization are unavailable."});
  const readCopy=()=>copy.evaluate(async()=>{const a=await import("../runtime/common-transaction.fixture.mjs");return a.inspectFixture(indexedDB);});
  await input.setInputFiles({name:"recovery.json",mimeType:"application/json",buffer:Buffer.from(raw)});
  await reviewStatus.waitFor();await panel.waitFor();
  ck(await save.isDisabled()&&(await readCopy()).status==="missing",name+" UI review cannot write or bypass consent");
  await panel.getByRole("checkbox").check();
  ck(!await save.isDisabled(),name+" explicit protected-copy choice");
  await input.setInputFiles({name:"bad.json",mimeType:"application/json",buffer:Buffer.from("{}")});
  await copy.getByRole("status").filter({hasText:"Evidence could not be verified"}).waitFor();
  ck(!await panel.isVisible()&&(await readCopy()).status==="missing",name+" changed file invalidates previous consent");
  await input.setInputFiles({name:"recovery.json",mimeType:"application/json",buffer:Buffer.from(raw)});
  await reviewStatus.waitFor();await panel.waitFor();
  ck(await save.isDisabled(),name+" new file requires fresh consent");
  await panel.getByRole("checkbox").check();await save.click();
  await copy.getByRole("status").filter({hasText:"Protected copy saved. Keep your original file. Training is still unavailable."}).waitFor();
  const uiState=await readCopy();
  ck(uiState.status==="quarantined"&&JSON.stringify(uiState.snapshot.rows)===JSON.stringify(file.payload.snapshot.rows),name+" actual UI stores exact protected records");
  await input.setInputFiles({name:"recovery.json",mimeType:"application/json",buffer:Buffer.from(raw)});
  await reviewStatus.waitFor();
  ck(!await panel.isVisible()&&JSON.stringify(await readCopy())===JSON.stringify(uiState),name+" existing protected destination offers no second copy");
  await copy.getByRole("button",{name:"Train",exact:true}).click();await copy.getByRole("button",{name:"Check records again",exact:true}).waitFor();
  ck(await copy.getByRole("link",{name:"Open Your First Push-Up",exact:true}).count()===0,name+" actual user journey does not activate training");
  await ui.close();
  const legacyDest=await browser.newContext({timezoneId:"America/New_York"});await legacyDest.route("**/*",route);
  const oldDest=await legacyDest.newPage();await oldDest.goto(legacy+"guides/build-your-glutes/index.html");
  await oldDest.getByLabel("Hip-thrust machine: Weight",{exact:true}).fill("15");
  const oldBytes=await oldDest.evaluate(()=>localStorage.getItem("bfit-glutes-v1"));
  await oldDest.goto(base+"app/index.html#more");
  const conflict=await oldDest.evaluate(async raw=>{const m=await import("../runtime/local-record-backup.fixture.mjs"),a=await import("../runtime/common-transaction.fixture.mjs"),f=new Blob([raw]),r=await m.reviewNativeBackup(indexedDB,f);let refused=false;try{await m.stageProtectedBackup(indexedDB,f,{confirmed:true,reviewDigest:r.digest});}catch(e){refused=String(e).includes("Existing website records");}return {refused,state:await a.inspectFixture(indexedDB),bytes:localStorage.getItem("bfit-glutes-v1")};},raw);
  ck(conflict.refused&&conflict.state.status==="missing"&&oldBytes===conflict.bytes,name+" existing legacy destination refuses protected copy with original bytes intact");
  await legacyDest.close();
  // Behavioral roundtrip only: disposable fictional authority initialized via
  // the existing private test UI, then seeded through the trusted test
  // transaction. Not a backup import or archive activation path.
  for(const held of [false,true]){
   const model=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/New_York"});
   await model.route("**/*",route);
   const q=await model.newPage();await q.clock.install({time:new Date("2026-12-07T23:00:00Z")});
   await q.goto(base+"app/index.html");
   await q.getByRole("button",{name:"Start saving workouts on this device",exact:true}).click();
   await q.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
   const seed=held?file.payload.snapshot.rows.filter(([k])=>keys.includes(k)||k.startsWith("bfit-safety-v1:")):beforeConcern;
   const before=await q.evaluate(async rows=>{
    const a=await import("../runtime/common-transaction.fixture.mjs"),s=await a.inspectFixture(indexedDB);
    const m=await a.mutateFixture(indexedDB,{expectedRevision:s.snapshot.revision,decide:storage=>{for(const [k,v] of rows){if(typeof v!=="string")throw Error("Missing fictional native row");storage.setItem(k,v);}return {ok:true};}});
    if(!m.ok)throw Error("Fictional model seed refused");return a.inspectFixture(indexedDB);
   },seed);
   ck(before.status==="ready"&&seed.every(([k,v])=>before.snapshot.rows.some(([a,b])=>a===k&&b===v)),name+" isolated fictional behavioral seed, held="+held);
   const ready=()=>q.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved"}).waitFor();
   const rows=()=>q.evaluate(async()=>{const a=await import("/bfit/app-rehearsal/runtime/common-transaction.fixture.mjs");return Object.fromEntries((await a.inspectFixture(indexedDB)).snapshot.rows.map(([k,v])=>[k,JSON.parse(v)]));});
   await q.goto(base+"guides/build-your-glutes/index.html");await ready();
   const g=(await rows())["bfit-glutes-v1"];
   ck(g.records["1A"].moves.thrust.reps[0]==="8"&&g.records["1A"].moves.thrust.weight==="20",name+" actual Glutes controller retains prior sets, held="+held);
   ck(held?await q.locator("#gluteSharedStatus").isVisible():await q.getByLabel("Hip-thrust machine: Set 1 reps",{exact:true}).inputValue()==="8",name+" Glutes native safety or saved input, held="+held);
   await q.goto(base+"guides/build-your-mobility/index.html");await ready();
   const m=(await rows())["bfit-mobility-draft-v1"],original=JSON.parse(seed.find(([k])=>k==="bfit-mobility-draft-v1")[1]);
   const history=x=>x.archive.flatMap(i=>i.history.map(h=>[i.key,i.side,h.date,h.result,h.level,h.reps,h.recovered]));
   ck(JSON.stringify(history(m))===JSON.stringify(history(original)),name+" Mobility native load retains actual dated practice, held="+held);
   ck(held?!!m.safetyHold:await q.getByText("Practice recorded today. Return another day to record again.",{exact:true}).count()>0,name+" Mobility hold or same-day history rule, held="+held);
   await q.goto(base+"guides/build-your-conditioning/index.html");await ready();
   const c=(await rows())["bfit.conditioning.public.v1"],prior=JSON.parse(seed.find(([k])=>k==="bfit.conditioning.public.v1")[1]);
   ck(JSON.stringify(c)===JSON.stringify(prior),name+" Conditioning plan unchanged on native load, held="+held);
   ck(held?(await q.locator("#next-title").textContent())==="Training paused for safety":(await q.locator("#next-title").textContent())!=="Training paused for safety",name+" Conditioning native hold behavior, held="+held);
   await q.goto(base+"guides/50-plus/activities/index.html");await ready();
   ck(await q.locator("#confidence").inputValue()===(held?"review":"steady")&&(await rows())["bfit-50plus-v1"].reviewRequired===held,name+" Keep Moving native steadiness and review state, held="+held);
   await q.goto(base+"guides/weekend-warrior/index.html");await ready();
   await q.locator("#card0 h2 button").click();await ready();
   ck(await q.locator("#card0 textarea").inputValue()==="Fictional training: 8 reps.",name+" Weekend Warrior native log retained, held="+held);
   ck(await q.locator("#card0 .panel").getByRole("checkbox",{name:"I finished this session"}).isDisabled()===held,name+" Weekend Warrior native completion safety, held="+held);
   const final=await rows();
   ck(await q.evaluate(()=>localStorage.length===0)&&(!held||Object.entries(final).some(([k])=>k.startsWith("bfit-safety-v1:hold:"))),name+" native roundtrip has no independent writer and retains safety, held="+held);
   await model.close();
  }
  await p.locator('input[type=file]').setInputFiles({name:"review.json",mimeType:"application/json",buffer:Buffer.from(raw)});
  await p.getByRole("status").filter({hasText:"No records changed. Restore and training authorization are unavailable."}).waitFor();
  ck(JSON.stringify(await p.evaluate(async()=>{const m=await import("../runtime/common-transaction.fixture.mjs");return m.inspectFixture(indexedDB);}))===JSON.stringify(staged),name+" actual UI review never changes quarantined history");
  await ctx.close();
  // A real old website routine writes after every app page is closed. No
  // live storage listener can witness that event. Reopen the actual shell.
  const late=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/New_York"});
  await late.route("**/*",route);
  const a=await late.newPage();await a.goto(base+"app/index.html");
  await a.getByRole("button",{name:"Start saving workouts on this device",exact:true}).click();
  await a.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  const inspect=page=>page.evaluate(async()=>{const m=await import("/bfit/app-rehearsal/runtime/common-transaction.fixture.mjs");return m.inspectFixture(indexedDB);});
  const beforeLate=await inspect(a);ck(beforeLate.status==="ready",name+" initialized independent rehearsal");
  await a.close();
  const old=await late.newPage();await old.goto(legacy+"guides/build-your-glutes/index.html");
  await old.getByLabel("Hip-thrust machine: Weight",{exact:true}).fill("20");
  await old.getByLabel("Hip-thrust machine: Set 1 reps",{exact:true}).fill("8");
  const lateRaw=await old.evaluate(()=>localStorage.getItem("bfit-glutes-v1"));
  ck(!!lateRaw&&JSON.parse(lateRaw).records["1A"].moves.thrust.reps[0]==="8",name+" genuine late legacy write succeeds; exclusion not proven");
  await old.close();
  const reopened=await late.newPage();await reopened.goto(base+"app/index.html#progress");
  await reopened.getByRole("button",{name:"Check records again",exact:true}).waitFor();
  const afterLate=await inspect(reopened);
  ck(afterLate.status==="quarantined"&&JSON.stringify(afterLate.snapshot.rows)===JSON.stringify(beforeLate.snapshot.rows),name+" reopened shell detects late conflict and preserves canonical rows");
  ck(await reopened.evaluate(()=>localStorage.getItem("bfit-glutes-v1"))===lateRaw,name+" late legacy record preserved");
  ck(await reopened.getByRole("link",{name:"Open Your First Push-Up",exact:true}).count()===0,name+" no ready training route advertised after late conflict");
  await reopened.reload();await reopened.getByRole("button",{name:"Check records again",exact:true}).waitFor();
  ck((await inspect(reopened)).status==="quarantined",name+" conflict quarantine persists across reload");
  await late.close();
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,scope:"routine preservation, protected copy, adversarial files, synthetic behavioral roundtrip of five native controllers with/without hold, late legacy detection; active restore and exclusion still gated",releaseAdmission:false}));assert.equal(checks,279);
