// Actual public-candidate UI journeys, isolated contexts. No storage seeding,
// no production writes. Each family reports independently; all must pass.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {chromium,firefox,webkit} from "playwright";
import {reviewNineFamilySync} from "../app-integration/nine-family-sync-review.fixture.mjs";
import {nativeKeys} from "../app-integration/connected-family-coverage.mjs";
import {reviewFreshLocalSource} from "../app-integration/fresh-local-source-review.fixture.mjs";
import {createInitialNineLink} from "../app-integration/initial-nine-link.fixture.mjs";
import {createEmptyDeviceRestoreReview} from "../app-integration/empty-device-restore-review.fixture.mjs";
import {reviewMilestoneTransition} from "../app-integration/milestone-transition-review.fixture.mjs";
import {reviewRestoredIncrement} from "../app-integration/restored-increment-review.fixture.mjs";
import {createRestoredIncrementConsent} from "../app-integration/restored-increment-consent.fixture.mjs";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
const httpDurable=process.env.BFIT_COMBINED_DURABLE_HTTP==="1";
const subsetOnly=process.env.BFIT_CUSTOMER_SUBSET_SOURCE==="1";
if(subsetOnly)assert(process.env.CI==="true"&&process.env.BFIT_SERVER_NATIVE_REVIEW==="1");
const durable=process.env.BFIT_NATIVE_DURABLE_REHEARSAL==="1"&&!httpDurable;
const installed=process.env.BFIT_COMBINED_OFFLINE_CONSENT==="1";
assert(!(installed&&durable),"Installed consent and independent durable modes are distinct gates");
assert(!httpDurable||installed&&process.env.BFIT_NATIVE_DURABLE_REHEARSAL==="1"&&process.env.CI==="true","CI-only installed durable mode");
const prefix="/bfit/app/",digest=b=>createHash("sha256").update(b).digest("hex");
const local=installed?await (await import("../combined-qualification/installed-consent-server.mjs")).startInstalledConsentServer():null;
const root="account-release2-source",base=local?.base??"https://bfit-app.trainwithbfit.workers.dev/bfit/app/";
function publicFiles(){
 const rawManifest=readFileSync(root+"/app/package-inventory.json"),inv=JSON.parse(rawManifest);
 assert.equal(digest(rawManifest),"b2a083d0b52b1794d534d1e40021d163b26bf464d6e8736e0f13c435d20fa564");
 return new Map([...inv.entries.map(e=>{const b=readFileSync(root+"/"+e.path);assert.equal(digest(b),e.sha256);assert.equal(b.length,e.bytes);return [e.path,b];}),["app/package-inventory.json",rawManifest]]);
}
const files=local?.files??publicFiles();
const owner="fixture-release-two";
const getSnapshot=p=>p.evaluate(async()=>{const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs"),r=await a.inspectFixture(indexedDB);if(r.status!=="ready")throw Error("Unconfirmed native snapshot");return r.snapshot;});
const candidate=s=>({subject:owner,revision:s.revision,quarantined:s.quarantined,rows:s.rows});
const input=s=>({base:structuredClone(s),local:structuredClone(s),remote:structuredClone(s),expectedSubject:owner,consent:{subject:owner,explicit:true,scope:"self-training-records"}});
const reviewNative=p=>async s=>p.evaluate(async v=>{const n=await import("/bfit/app/app/native-recovery-review.mjs"),r=await import("/bfit/app/app/routine-record-review.mjs");const snapshot={schema:1,revision:v.revision,quarantined:v.quarantined,rows:v.rows};return {native:n.reviewNativeSnapshot(snapshot),routines:r.reviewRoutineSemantics(snapshot)};},s);
// Separate private UI page, no native records or review bindings passed to DOM.
// The test-only bridge calls trusted review adapters against the real training page.
async function nativeConsentThroughView(browser,client,{kind,expectedCount=9,verifyUnchanged}={}){
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block"});
 try{
  const page=await context.newPage();page.setDefaultTimeout(15000);
  const root="https://bfit-native-consent-fixture.invalid/",script=readFileSync("technical/app-integration/native-account-consent-view.fixture.mjs","utf8");
  let pending=null,confirmed=null,allow=true;
  await context.route("**/*",r=>{
   const u=r.request().url();
   if(u===root)return r.fulfill({contentType:"text/html",body:'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><main><h1 id="nativeHeading" tabindex="-1">Review training records</h1><button id="nativeReview">Review saved records</button><p id="nativeStatus" role="status" aria-live="polite"></p><label><input type="checkbox" id="nativeAgree">I choose to review these sample records</label><button id="nativeConfirm" disabled>Confirm review</button><button id="nativeCancel">Cancel review</button></main><script type="module" src="/view.mjs"></script></html>'});
   if(u===root+"view.mjs")return r.fulfill({contentType:"text/javascript",body:script+'\nmountNativeAccountConsent({root:document,requestReview:()=>window.fixtureReview(),confirmReview:v=>window.fixtureConfirm(v),cancelReview:()=>window.fixtureCancel()});'});
   return r.abort();
  });
  await page.exposeFunction("fixtureReview",async()=>{
   pending=null;const r=await client.review();
   if(!allow||r.status!==(kind==="initial"?"initial-consent-preview":"increment-consent-preview"))return {status:"held"};
   pending=r.preview;return {status:"preview-ready",recordCount:kind==="initial"?pending.recordCount:pending.binding.recordCount};
  });
  await page.exposeFunction("fixtureConfirm",async explicit=>{
   if(!pending||explicit!==true)return {status:"held"};
   const p=pending;pending=null;const r=await client.confirm({...p,explicit:true});
   if(r.status!==(kind==="initial"?"initial-link-evidence-reviewed":"increment-consent-reviewed"))return {status:"held"};
   confirmed=r;return {status:"reviewed"};
  });
  await page.exposeFunction("fixtureCancel",()=>{pending=null;client.reset();});
  await page.goto(root);
  const open=async()=>{await page.locator("#nativeReview").click();await page.locator("#nativeStatus").filter({hasText:expectedCount+" programs ready to review"}).waitFor();assert(await page.locator("#nativeConfirm").isDisabled());};
  await open();
  await page.locator("#nativeAgree").check();assert(!(await page.locator("#nativeConfirm").isDisabled()));
  await page.locator("#nativeCancel").click();await page.locator("#nativeStatus").filter({hasText:"Review cancelled"}).waitFor();
  assert(await page.locator("#nativeConfirm").isDisabled());assert.equal(confirmed,null);
  if(verifyUnchanged)await verifyUnchanged();
  await open();await page.locator("#nativeAgree").focus();await page.keyboard.press("Space");assert(!(await page.locator("#nativeConfirm").isDisabled()));
  await page.locator("#nativeConfirm").click();await page.locator("#nativeStatus").filter({hasText:"Review complete. No records were uploaded."}).waitFor();
  assert(confirmed&&!confirmed.uploadAuthorized&&!confirmed.applyAuthorized&&!confirmed.releaseAdmission);
  assert(await page.locator("#nativeConfirm").isDisabled());assert.equal(await page.locator("#nativeAgree").isChecked(),false);
  assert(await page.evaluate(()=>localStorage.length===0&&sessionStorage.length===0));
  if(verifyUnchanged)await verifyUnchanged();
  return confirmed;
 }finally{client.reset();await context.close();}
}
const mime=p=>p.endsWith(".html")?"text/html":/\.m?js$/.test(p)?"text/javascript":p.endsWith(".css")?"text/css":p.endsWith(".json")||p.endsWith(".webmanifest")?"application/json":"application/octet-stream";
const go=(p,path)=>p.goto(base+path);
const btn=(p,name)=>p.getByRole("button",{name,exact:true});
const waitRoutine=p=>p.locator("#bfit-routine-transaction-status").filter({hasText:"Records checked and saved on this device."}).waitFor();
async function row(p,key){return p.evaluate(async k=>{const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs"),r=await a.inspectFixture(indexedDB);return r.status==="ready"?JSON.parse(r.snapshot.rows.find(([id])=>id===k)?.[1]||"null"):null;},key);}
// Poll resolved IDB reads in Node, not an async browser predicate whose Promise can be truthy before resolution.
async function poll(fn,label){const end=Date.now()+12000;while(Date.now()<end){if(await fn())return;await new Promise(r=>setTimeout(r,50));}throw Error("Timed out waiting for "+label);}
async function waitRow(p,key,predicate){await poll(async()=>{const v=await row(p,key);return Boolean(v&&predicate.split(".").reduce((x,k)=>x?.[k],v));},key+" "+predicate);}
async function waitIdle(p){await poll(async()=>p.evaluate(()=>!Array.from(document.querySelectorAll('[role="status"],[role="alert"],#message,#msg')).some(x=>x.getClientRects().length&&/Saving(?: unfinished entries)?(?:…|\.\.\.|\s*[—–-]\s*not yet confirmed)/i.test(x.textContent))),"visible save confirmation");}
const setup=async p=>{await go(p,"app/index.html#today");await p.getByRole("checkbox",{name:/starting fresh/}).check();await btn(p,"Start saving workouts on this device").click();await p.getByRole("heading",{name:"Choose what to work on",exact:true}).waitFor();};
async function completePistolWorkout(p,expectedWorkouts){
  const status=async host=>{for(const side of ["Left side","Right side"]){const g=host.getByRole("group",{name:side,exact:true});await g.getByLabel("How does this side feel?",{exact:true}).selectOption("normal");await g.getByLabel("Recovery",{exact:true}).selectOption("normal");await g.getByLabel("Can you enter and leave the movement safely?",{exact:true}).selectOption("yes");await g.getByLabel("I can safely use a sturdy fixed hand support.",{exact:true}).check();await g.getByLabel("If the other leg is paused, I can enter and exit without relying on it.",{exact:true}).check();}};
  const start=p.locator("#screen .card").filter({has:btn(p,"Start today's workout")});await status(start);await btn(p,"Start today's workout").click();
  try{await btn(p,"Record set").first().waitFor();}catch(e){
   console.log(JSON.stringify({audit:"pistol-start-diagnostic",screen:await p.locator("#screen-title").textContent(),message:await p.locator("#message").textContent(),headings:await p.locator("#screen h3").allTextContents()}));
   throw e;
  }
  const remaining=await btn(p,"Record set").count();assert(remaining>0&&remaining<=20,"bounded native workout rows");
  for(let i=0;i<remaining;i++){const card=p.locator("#screen > .card").filter({has:btn(p,"Record set")}).first(),attempt=card.getByRole("spinbutton",{name:/Actual .* attempted/}),controlled=card.getByRole("spinbutton",{name:/Actual controlled/}),target=await attempt.getAttribute("max");await attempt.fill(target);await controlled.fill(target);await card.getByLabel("How did the movement feel?",{exact:true}).selectOption("controlled");await card.getByLabel("Hand help",{exact:true}).selectOption("two-hands");await card.getByLabel("Repeatable depth marker or comfortable range",{exact:true}).fill("Comfortable shallow range");const title=await card.locator(":scope > h3").innerText();await card.getByLabel("Free leg",{exact:true}).selectOption(/both/i.test(title)?"not-applicable":"bent");for(const [label,value] of [["Stable seat height (cm)","50"],["Wedge height (cm)","2"],["Weight (kg)","2"]]){const input=card.getByLabel(label,{exact:true});if(await input.count())await input.fill(value);}await card.getByLabel("No pain or uncertainty during this set.",{exact:true}).check();await card.getByRole("button",{name:"Record set",exact:true}).click();await poll(async()=>await btn(p,"Record set").count()===remaining-i-1,"recorded prescribed row "+(i+1));}
  const finish=p.locator("#screen .card").filter({has:btn(p,"Save Workout")});await status(finish);await btn(p,"Save Workout").click();await p.waitForURL(/#progress$/);
  await poll(async()=>p.evaluate(async expectedWorkouts=>{const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs"),r=await a.inspectFixture(indexedDB),raw=r.snapshot?.rows.find(([k])=>k==="bfit-first-pistol-squat-v1")?.[1],d=new Date(),date=[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");if(!raw)return false;const q=globalThis.BFitPistolJournal.decode(raw,date);return q.ok&&q.state.history.length===expectedWorkouts&&!q.state.activeSession&&q.state.history.at(-1).complete===true;},expectedWorkouts),"native completed pistol workout");
}
async function replay_first_push_up(p,snapshot,origin,name){
 const key="bfit-first-pushup-v1";
   // Capture the exact prior saved workout, then perform a second actual
   // native session on another civil day. Replay in the original page context.
   const prior=snapshot.rows.find(([k])=>k===key)[1];
   await p.clock.setFixedTime(new Date((await p.evaluate(()=>Date.now()))+3*86400000));
   await p.goto(origin+"milestones/first-push-up/index.html#workout");
   await p.locator("#logForm").waitFor();
   const previous=JSON.parse(prior);
   for(const [i,field] of (await p.locator('#logForm input[id^="rep"]').all()).entries())await field.fill(String(previous.plan.targets[i]));
   await p.locator("#recovery").selectOption("ready");
   await p.locator('#logForm input[name="effortChoice"][value="manageable"]').check();
   await p.locator('#logForm input[name="logPainChoice"][value="no"]').check();
   if(await p.locator('#logForm input[name="negativeChoice"][value="skipped"]').count())await p.locator('#logForm input[name="negativeChoice"][value="skipped"]').check();
   await waitIdle(p);
   // Wait for the actual form autosave transaction, not just visible idle text.
   const liveDraft=await p.evaluate(()=>({timestamp:state.entriesUpdatedAt,fields:structuredClone(state.resumeFields)}));
   await poll(async()=>{const saved=await row(p,key);return saved?.entriesUpdatedAt===liveDraft.timestamp&&JSON.stringify(saved.resumeFields)===JSON.stringify(liveDraft.fields);},"exact native autosave");
   const beforeSubmit=await getSnapshot(p),draft=JSON.parse(beforeSubmit.rows.find(([k])=>k===key)[1]);
   const withoutDraft=x=>{const q=structuredClone(x);delete q.resumeFields;delete q.entriesUpdatedAt;return q;};
   assert.deepEqual(withoutDraft(draft),withoutDraft(previous),"only native form autosave may change before submission");
   assert(typeof draft.entriesUpdatedAt==="string"&&Number.isFinite(Date.parse(draft.entriesUpdatedAt)),"independently observed draft timestamp");
   // A final blur/change can autosave when the button receives focus. Capture
   // native state at the click boundary, before the actual save handler runs.
   await p.evaluate(()=>{document.addEventListener("click",e=>{if(e.target.closest("#logForm button")?.textContent.trim()==="Save session")globalThis.__fixturePreSave=structuredClone(state);},{capture:true});});
   await p.locator("#logForm").getByRole("button",{name:"Save session",exact:true}).click();
   const atSubmit=await p.evaluate(()=>globalThis.__fixturePreSave);
   // Observe the fixed browser clock independently of the resulting record.
   const submitClock=await p.evaluate(()=>new Date().toISOString());
   assert.deepEqual(withoutDraft(atSubmit),withoutDraft(previous),"no unrelated native change at submit");
   assert(Number.isFinite(Date.parse(atSubmit.entriesUpdatedAt)));
   await waitRow(p,key,"history.1");await waitIdle(p);
   const after=await getSnapshot(p),next=after.rows.find(([k])=>k===key)[1];
   // Use the real global native decision function; no extracted duplicate.
   const replayNative=async ({prior,entry})=>p.evaluate(({prior,entry,draftTimestamp,submitClock})=>{
    const a=JSON.parse(prior);
    if(typeof decide!=="function"||typeof validState!=="function"||!validState(a))return null;
    const day=new Date(entry.date),d=[day.getFullYear(),String(day.getMonth()+1).padStart(2,"0"),String(day.getDate()).padStart(2,"0")].join("-");
    const nextPlan=decide(structuredClone(a.plan),structuredClone(entry));
    if(nextPlan.paused||nextPlan.recheck||entry.changed||entry.pain!=="no")return null;
    if(Date.parse(draftTimestamp)>Date.parse(entry.date)||entry.date!==submitClock)return null;
    a.entriesUpdatedAt=submitClock;
    delete a.resumeFields;a.history.push(entry);a.profile=entry.setup;a.plan=nextPlan;a.plan.practiceFinishedDay=d;a.draft=null;
    return validState(a)?JSON.stringify(a):null;
   },{prior,entry,draftTimestamp:atSubmit.entriesUpdatedAt,submitClock});
   const actualReplay=await replayNative({prior,entry:JSON.parse(next).history.at(-1)});
   const expectedRecord=JSON.parse(next),replayedRecord=actualReplay?JSON.parse(actualReplay):null;
   if(!replayedRecord||JSON.stringify(replayedRecord)!==JSON.stringify(expectedRecord)){
    const differences=(a,b,path="")=>{if(JSON.stringify(a)===JSON.stringify(b))return [];if(a&&b&&typeof a==="object"&&typeof b==="object")return [...new Set([...Object.keys(a),...Object.keys(b)])].flatMap(k=>differences(a[k],b[k],path+"."+k));return [path];};
    console.log(JSON.stringify({audit:"pushup-replay-diagnostic",browser:name,engine:await p.evaluate(()=>({decide:typeof decide,validState:typeof validState})),replayed:!!replayedRecord,differingPaths:differences(replayedRecord,expectedRecord).slice(0,40),timestampEvidence:{prior:previous.entriesUpdatedAt,draft:draft.entriesUpdatedAt,submit:atSubmit.entriesUpdatedAt,clock:submitClock,actual:expectedRecord.entriesUpdatedAt,replayed:replayedRecord?.entriesUpdatedAt,entry:expectedRecord.history.at(-1).date}}));
   }
   const review=await reviewMilestoneTransition({key:key,prior,next,replayNative,fictional:true});
   assert.equal(review.status,"milestone-transition-reviewed",review.reason);
   const tampered=JSON.parse(next);tampered.plan.targets[0]++;
   assert.equal((await reviewMilestoneTransition({key:key,prior,next:JSON.stringify(tampered),replayNative,fictional:true})).status,"review-required");
   const alteredTimestamp=JSON.parse(next);alteredTimestamp.entriesUpdatedAt="2000-01-01T00:00:00.000Z";
   assert.equal((await reviewMilestoneTransition({key:key,prior,next:JSON.stringify(alteredTimestamp),replayNative,fictional:true})).status,"review-required");
   assert.deepEqual(await getSnapshot(p),after);
   
   console.log(JSON.stringify({audit:"actual-pushup-native-replay",browser:name,historyPreserved:true,prescriptionTamperDenied:true,sourceUnchanged:true}));
   return async q=>{
    const reviewed=await reviewMilestoneTransition({...q,replayNative,fictional:true});
    if(reviewed.status!=="milestone-transition-reviewed")return reviewed;
    const a=JSON.parse(q.prior),b=JSON.parse(q.next);
    const derived=await replayNative({key:q.key,prior:q.prior,...(q.key==="bfit-first-pistol-squat-v1"?{actions:b.actions.slice(a.actions.length)}:{entry:b.history.at(-1)})});
    return {...reviewed,derived};
   };
}
async function replay_first_pull_up(p,snapshot,origin,name){
 const key="bfit-first-pullup-v1";
   const prior=snapshot.rows.find(([k])=>k===key)[1],previous=JSON.parse(prior);
   await p.clock.setFixedTime(new Date((await p.evaluate(()=>Date.now()))+3*86400000));
   await p.goto(origin+"milestones/first-pull-up/index.html#workout");
   await p.locator("#workout").waitFor();
   if(!await p.locator("#r1").evaluate(x=>x.readOnly))await p.locator("#r1").fill(String(previous.targets[0]));
   await p.locator("#r2").fill(String(previous.targets[1]));
   if(await p.locator('#workout input[name="lowerings"][value="0"][type="radio"]').count())await p.locator('#workout input[name="lowerings"][value="0"][type="radio"]').check();
   for(const [field,value] of [["effort","steady"],["recovery","ready"],["pain","no"],["changed","no"],["bridge","skip"]]){
    const input=p.locator('#workout input[name="'+field+'"][value="'+value+'"]');if(await input.count())await input.check();
   }
   await waitIdle(p);
   const draft=JSON.parse((await getSnapshot(p)).rows.find(([k])=>k===key)[1]);
   const withoutDraft=x=>{const q=structuredClone(x);delete q.drafts.workout;return q;};
   assert.deepEqual(withoutDraft(draft),withoutDraft(previous),"only native workout draft may change before submission");
   assert(await p.locator("#workout").evaluate(f=>f.checkValidity()));
   await btn(p,"Save session").click();await waitRow(p,key,"history.1");await waitIdle(p);
   const after=await getSnapshot(p),next=after.rows.find(([k])=>k===key)[1];
   const replayNative=async ({prior,entry:r})=>p.evaluate(({prior,r})=>{
    const a=JSON.parse(prior);
    if(typeof advance!=="function"||typeof valid!=="function"||!valid(a)||a.paused||a.recheck||r.changed||r.pain!=="no"||r.recovery!=="ready")return null;
    if(JSON.stringify(workoutPlan(a).targets)!==JSON.stringify(r.targets)||JSON.stringify(a.profile)!==JSON.stringify(r.profile))return null;
    if(r.bridge!=="skip")a.bridge=r.bridge;
    a.history.push(r);advance(a,r);delete a.drafts.workout;
    return valid(a)?JSON.stringify(a):null;
   },{prior,r});
   const review=await reviewMilestoneTransition({key:key,prior,next,replayNative,fictional:true});
   if(review.status!=="milestone-transition-reviewed"){
    const raw=await replayNative({prior,entry:JSON.parse(next).history.at(-1)}),actual=raw?JSON.parse(raw):null,expected=JSON.parse(next);
    console.log(JSON.stringify({audit:"pullup-replay-diagnostic",browser:name,replayed:!!actual,differingFields:actual?[...new Set([...Object.keys(actual),...Object.keys(expected)])].filter(k=>JSON.stringify(actual[k])!==JSON.stringify(expected[k])):[]}));
   }
   assert.equal(review.status,"milestone-transition-reviewed",review.reason);
   const tampered=JSON.parse(next);tampered.targets[0]++;
   assert.equal((await reviewMilestoneTransition({key:key,prior,next:JSON.stringify(tampered),replayNative,fictional:true})).status,"review-required");
   assert.deepEqual(await getSnapshot(p),after);
   console.log(JSON.stringify({audit:"actual-pullup-native-replay",browser:name,historyPreserved:true,prescriptionTamperDenied:true,sourceUnchanged:true}));
   return async q=>{
    const reviewed=await reviewMilestoneTransition({...q,replayNative,fictional:true});
    if(reviewed.status!=="milestone-transition-reviewed")return reviewed;
    const a=JSON.parse(q.prior),b=JSON.parse(q.next);
    const derived=await replayNative({key:q.key,prior:q.prior,...(q.key==="bfit-first-pistol-squat-v1"?{actions:b.actions.slice(a.actions.length)}:{entry:b.history.at(-1)})});
    return {...reviewed,derived};
   };
}
async function replay_first_pistol_squat(p,snapshot,origin,name){
 const key="bfit-first-pistol-squat-v1";
   const prior=snapshot.rows.find(([k])=>k===key)[1];
   // Other families have advanced the restored device's civil clock.
   // Find the next actual scheduled workout day without editing the plan.
   const start=await p.evaluate(()=>Date.now()),days=[];
   let scheduled=false;
   for(let offset=0;offset<=7;offset++){
    await p.clock.setFixedTime(new Date(start+offset*86400000));
    // A hash-only navigation would leave the old render and replay state
    // alive. Force the real boot path, which reloads the journal on this date.
    await p.goto(origin+"milestones/first-pistol-squat/index.html#workout");
    await p.reload();
    await p.locator("#screen .card").first().waitFor();
    const info=await p.evaluate(raw=>{
     const d=new Date(),day=[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
     const j=globalThis.BFitPistolJournal?.decode(raw,day);
     return {day,weekday:d.getDay(),decoded:j?.ok===true,scheduled:j?.state?.plan?.sessions?.map(s=>s.day),pending:j?.state?.dailyChecks?.filter(c=>c.status==="pending").length,active:!!j?.state?.activeSession,headings:[...document.querySelectorAll("#screen h2,#screen h3")].map(x=>x.textContent).slice(0,12),message:document.querySelector("#message")?.textContent};
    },prior);
    days.push(info);
    if(info.decoded&&await btn(p,"Start today's workout").isVisible()){
     const elapsed=await p.evaluate(raw=>{const d=new Date(),day=[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");const j=globalThis.BFitPistolJournal.decode(raw,day);return globalThis.BFitPistolJournal&&j.ok?(Date.parse(day)-Date.parse(j.state.history.at(-1).date))/86400000:-1;},prior);
     if(elapsed>=3){scheduled=true;break;}
    }
   }
   if(!scheduled)console.log(JSON.stringify({audit:"pistol-scheduling-diagnostic",days}));
   assert(scheduled,"scheduled native pistol workout available within seven-day window");
   await completePistolWorkout(p,2);
   const after=await getSnapshot(p),next=after.rows.find(([k])=>k===key)[1];
   const proof=await p.evaluate(({prior,next})=>{
    const j=globalThis.BFitPistolJournal,d=new Date(),day=[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
    const old=j.decode(prior,day),incoming=j.decode(next,day);
    if(!old.ok||!incoming.ok)return {ok:false};
    const preview=j.previewRestore(old.journal,next,day);
    const rollback=j.previewRestore(incoming.journal,prior,day);
    return {ok:preview.ok,rollbackDenied:!rollback.ok,historyPreserved:JSON.stringify(old.state.history)===JSON.stringify(incoming.state.history.slice(0,-1)),workouts:incoming.state.history.length,complete:incoming.state.history.at(-1)?.complete===true,active:!!incoming.state.activeSession,actionsAdded:incoming.journal.actions.length-old.journal.actions.length};
   },{prior,next});
   assert(proof.ok&&proof.rollbackDenied&&proof.historyPreserved&&proof.workouts===2&&proof.complete&&!proof.active&&proof.actionsAdded>0,"native journal replay and exact prior history");
   assert.deepEqual(await getSnapshot(p),after);
   console.log(JSON.stringify({audit:"actual-pistol-native-journal",browser:name,...proof,sourceUnchanged:true}));
   const replayNative=async ({prior,actions})=>p.evaluate(({prior,actions})=>{const j=globalThis.BFitPistolJournal,d=new Date(),day=[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");const old=j.decode(prior,day);if(!old.ok)return null;let journal=old.journal;for(const a of actions){const q=j.dispatch(journal,a.method,a.args,day);if(!q.ok)return null;journal=q.journal;}const q=j.encode(journal,day);return q.ok?q.text:null;},{prior,actions});
   assert.equal((await reviewMilestoneTransition({key,prior,next,replayNative,fictional:true})).status,"milestone-transition-reviewed");
   return async q=>{
    const reviewed=await reviewMilestoneTransition({...q,replayNative,fictional:true});
    if(reviewed.status!=="milestone-transition-reviewed")return reviewed;
    const a=JSON.parse(q.prior),b=JSON.parse(q.next);
    const derived=await replayNative({key:q.key,prior:q.prior,...(q.key==="bfit-first-pistol-squat-v1"?{actions:b.actions.slice(a.actions.length)}:{entry:b.history.at(-1)})});
    return {...reviewed,derived};
   };
}
async function completeRunningPractice(p,priorCount){
  await p.locator("#recovery").selectOption("normal");await p.locator("#symptoms").selectOption("none");await btn(p,"Show my workout").click();await waitRow(p,"bfit-first-5k-dev-v1","active");
  await p.locator("details.timer-options > summary").click();if(await p.locator("#sound").isChecked())await p.locator("#sound").uncheck();if(await p.locator("#awake").isChecked())await p.locator("#awake").uncheck();await p.locator("#start").click();
  await poll(async()=>{const v=await row(p,"bfit-first-5k-dev-v1");return v?.active?.actual?.some(n=>n>0);},"real timed practice");
  await p.locator("#finish").click();await p.locator("#logForm").waitFor();await p.locator("#effort").selectOption("incomplete");await p.locator("#postSymptoms").selectOption("none");await p.locator("#logForm").getByRole("button",{name:"Save workout",exact:true}).click();await waitRow(p,"bfit-first-5k-dev-v1","pending");
  const pending=await row(p,"bfit-first-5k-dev-v1");assert(pending.pending.record.completed===false&&pending.state.history.length===priorCount,"pending incomplete not a completed history entry");
  await p.locator("#nextRecovery").selectOption("normal");await p.locator("#nextSymptoms").selectOption("none");await btn(p,"Confirm recovery").click();await waitIdle(p);assert((await row(p,"bfit-first-5k-dev-v1")).pending,"same-day recovery cannot commit");
  // Advance only the browser's civil date; no storage seed or timer bypass.
  await p.clock.setFixedTime(new Date((await p.evaluate(()=>Date.now()))+86400000));await p.reload();await p.locator("#recoverForm").waitFor();await p.locator("#nextRecovery").selectOption("normal");await p.locator("#nextSymptoms").selectOption("none");
  const preRecovery=await row(p,"bfit-first-5k-dev-v1");
  // Independently replay the native recovery handler from the saved pending
  // workout and observed answers, before confirming in the real interface.
  const expected=await p.evaluate(saved=>{
   const s=structuredClone(saved),r=s.pending;
   if(typeof globalThis.BFit5K?.log!=="function"||!r||s.active||s.state.paused||s.state.returnEpoch!==undefined||r.details?.paceMeasurement||r.details?.partialAssessment)return null;
   const d=new Date(),today=Math.floor(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000);
   if(today<=r.record.day)return null;
   r.record.check.recovery=document.querySelector("#nextRecovery").value;
   r.record.check.symptoms=document.querySelector("#nextSymptoms").value;
   if(r.record.check.recovery!=="normal"||r.record.check.symptoms!=="none")return null;
   s.state=globalThis.BFit5K.log(s.state,r.record,r.decision,r.details);s.pending=null;return s;
  },preRecovery);
  assert(expected,"native next-day recovery replay available");
  await btn(p,"Confirm recovery").click();await waitRow(p,"bfit-first-5k-dev-v1","state.history."+priorCount);
  const finalized=await row(p,"bfit-first-5k-dev-v1");
  assert.deepEqual(finalized,expected,"exact native recovery transition");
  assert.deepEqual(finalized.state.history.slice(0,-1),preRecovery.state.history,"running history preserved");
  assert.equal(finalized.state.history.at(-1).completed,false,"incomplete session cannot gain completion");
  const altered=structuredClone(finalized);altered.state.history.at(-1).completed=true;
  assert.notDeepEqual(altered,expected,"altered completion fails exact replay");
  assert.deepEqual(await row(p,"bfit-first-5k-dev-v1"),finalized,"read-only replay preserves source");
  console.log(JSON.stringify({audit:"actual-5k-native-recovery-replay",historyPreserved:true,incompletePreserved:true,sourceUnchanged:true}));

 return {expected,preRecovery,finalized};
}
async function replay_first_5k(p,snapshot,origin){
 const key="bfit-first-5k-dev-v1",prior=snapshot.rows.find(([k])=>k===key)[1],old=JSON.parse(prior);
 await p.clock.setFixedTime(new Date((await p.evaluate(()=>Date.now()))+3*86400000));
 await p.goto(origin+"milestones/first-5k/index.html");
 const {expected,preRecovery,finalized}=await completeRunningPractice(p,old.state.history.length);
 assert.deepEqual(preRecovery.state.history,old.state.history,"restored running history preserved through pending practice");
 const next=(await getSnapshot(p)).rows.find(([k])=>k===key)[1];
 assert.deepEqual(JSON.parse(next),finalized);
 const replayNative=async ({prior:raw,entry})=>{
  if(raw!==prior||JSON.stringify(entry)!==JSON.stringify(expected.state.history.at(-1)))return null;
  return JSON.stringify(expected);
 };
 const review=await reviewMilestoneTransition({key,prior,next,replayNative,fictional:true});
 assert.equal(review.status,"milestone-transition-reviewed",review.reason);
 const altered=JSON.parse(next);altered.state.history.at(-1).completed=true;
 assert.equal((await reviewMilestoneTransition({key,prior,next:JSON.stringify(altered),replayNative,fictional:true})).status,"review-required");
 const transition=async q=>{const proof=await reviewMilestoneTransition({...q,replayNative,fictional:true});return proof.status==="milestone-transition-reviewed"?{...proof,derived:JSON.stringify(expected)}:proof;};
 // Raw pending observation only; no derived candidate or browser proof flag.
 transition.runningObservation={pendingSnapshot:preRecovery,answers:{recovery:"normal",symptoms:"none"}};
 return transition;
}
const cases=[
 {id:"first-push-up",key:"bfit-first-pushup-v1",status:["saved-training","review-next-step"],run:async p=>{
  await go(p,"milestones/first-push-up/index.html#setup");await p.locator("#pain").selectOption("no");await p.locator("#height").selectOption("Wall");await btn(p,"Continue to movement check").click();await p.locator("#checkReps").fill("2");await p.locator("#checkResult").selectOption("manageable");await btn(p,"Record check").click();await btn(p,"Use this surface").click();await waitRow(p,"bfit-first-pushup-v1","profile");
  await p.locator("#logForm").waitFor();for(const input of await p.locator('#logForm input[id^="rep"]').all())await input.fill("2");await p.locator("#recovery").selectOption("ready");await p.locator('#logForm input[name="effortChoice"][value="manageable"]').check();await p.locator('#logForm input[name="logPainChoice"][value="no"]').check();if(await p.locator('#logForm input[name="negativeChoice"][value="skipped"]').count())await p.locator('#logForm input[name="negativeChoice"][value="skipped"]').check();await waitIdle(p);assert(await p.locator("#logForm").evaluate(f=>f.checkValidity()),"complete actual required fields");await p.locator("#logForm").getByRole("button",{name:"Save session",exact:true}).click();await waitRow(p,"bfit-first-pushup-v1","history.0");await waitIdle(p);
 },verify:v=>!!v.profile&&v.history.length===1,metric:["saved-training-entries",1]},
 {id:"first-pull-up",key:"bfit-first-pullup-v1",status:["saved-training","review-next-step"],run:async p=>{
  await go(p,"milestones/first-pull-up/index.html#setup");await p.locator('#setup [name="method"][value="machine"]').check();await p.locator("#setting").fill("70 lb assistance");await p.locator('#setup [name="mode"][value="solo"]').check();await p.locator('#setup [name="days"][value="2"]').check();await p.locator('#setup [name="pain"][value="no"]').check();await btn(p,"Continue to movement check").click();
  await p.locator("#checkReps").fill("3");await p.locator('#check [name="effort"][value="steady"]').check();await p.locator('#check [name="pain"][value="no"]').check();await btn(p,"Save my starting check").click();await waitRow(p,"bfit-first-pullup-v1","profile");
  await p.locator("#workout").waitFor();if(!await p.locator("#r1").evaluate(x=>x.readOnly))await p.locator("#r1").fill("3");await p.locator("#r2").fill("3");if(await p.locator('#workout input[name="lowerings"][value="0"][type="radio"]').count())await p.locator('#workout input[name="lowerings"][value="0"][type="radio"]').check();
  for(const [field,value] of [["effort","steady"],["recovery","ready"],["pain","no"],["changed","no"],["bridge","skip"]]){const input=p.locator('#workout input[name="'+field+'"][value="'+value+'"]');if(await input.count())await input.check();}
  await waitIdle(p);assert(await p.locator("#workout").evaluate(f=>f.checkValidity()),"complete native pull-up form");await btn(p,"Save session").click();await waitRow(p,"bfit-first-pullup-v1","history.0");await waitIdle(p);
 },verify:v=>!!v.profile&&v.history.length===1,metric:["saved-training-entries",1]},
 {id:"first-pistol-squat",key:"bfit-first-pistol-squat-v1",status:["saved-training","review-next-step"],run:async p=>{
  await go(p,"milestones/first-pistol-squat/index.html#assessment");await p.getByLabel("Existing demanding leg training",{exact:true}).selectOption("none");
  const days=p.getByRole("group",{name:"Days you can train",exact:true});const today=await p.evaluate(()=>new Date().getDay());const weekdays=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];await days.getByLabel(weekdays[today],{exact:true}).check();await days.getByLabel(weekdays[(today+3)%7],{exact:true}).check();
  await p.getByLabel("A sturdy fixed rail or counter",{exact:true}).check();
  for(const side of ["Left leg","Right leg"]){const g=p.getByRole("group",{name:side,exact:true});await g.getByLabel("Pain or uncertainty?",{exact:true}).selectOption("no");for(const label of ["I can control a shallow single-leg squat holding a fixed support.","I can control a comfortable squat on both feet.","I know how to enter and exit the movement safely.","This supported shallow practice feels easy.","Two-foot practice feels easy."])await g.getByLabel(label,{exact:true}).check();}
  await btn(p,"Preview my routine").click();await btn(p,"Use This Routine").click();
  await poll(async()=>!!await row(p,"bfit-first-pistol-squat-v1"),"confirmed pistol journal");
  await go(p,"milestones/first-pistol-squat/index.html#workout");
  await completePistolWorkout(p,1);
 },verify:v=>!!v,metric:["saved-training-entries",1]},
 {id:"first-5k",key:"bfit-first-5k-dev-v1",status:["saved-training","review-next-step","open-guide"],run:async p=>{
  await go(p,"milestones/first-5k/index.html");await p.locator("#walk").selectOption("30");await p.locator("#days").selectOption("2");await p.locator("#ready").check();await btn(p,"Build my running plan").click();await waitRow(p,"bfit-first-5k-dev-v1","state");
  await completeRunningPractice(p,0);
 },verify:v=>!v.pending&&!v.active&&v.state.history.length===1&&v.state.history[0].completed===false,metric:["saved-training-entries",1]},
 {id:"build-glutes",key:"bfit-glutes-v1",status:["saved-training"],run:async p=>{
  await go(p,"guides/build-your-glutes/index.html");await waitRoutine(p);await p.locator("#week").selectOption("4");await waitRoutine(p);await p.locator("#day").selectOption("B");await waitRoutine(p);await p.locator("#reviewNote").waitFor();await p.locator("#note").fill("Fictional practice note");await waitRoutine(p);
  await p.waitForFunction(async()=>{const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs"),r=await a.inspectFixture(indexedDB),v=JSON.parse(r.snapshot.rows.find(([k])=>k==="bfit-glutes-v1")?.[1]||"null");return Object.values(v?.records||{}).some(x=>x.note==="Fictional practice note");});
 },verify:v=>Object.values(v.records).some(x=>x.note==="Fictional practice note"),metric:["completed-routine-visits",0]},
 {id:"build-mobility",key:"bfit-mobility-draft-v1",status:["saved-training"],run:async p=>{
  await go(p,"guides/build-your-mobility/index.html");await waitRoutine(p);await btn(p,"See my workout").click();await waitRoutine(p);await p.getByLabel("How did this movement feel?",{exact:true}).first().selectOption("comfortable");await waitRoutine(p);await btn(p,"Save how this felt").first().click();await waitRoutine(p);
  await p.waitForFunction(async()=>{const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs"),r=await a.inspectFixture(indexedDB),v=JSON.parse(r.snapshot.rows.find(([k])=>k==="bfit-mobility-draft-v1")?.[1]||"null");return v?.archive?.some(x=>x.history.length);});
 },verify:v=>v.archive.some(x=>x.history.length),metric:["movement-feedback-entries",1]},
 {id:"build-conditioning",key:"bfit.conditioning.public.v1",status:["saved-training","review-next-step"],run:async p=>{
  await go(p,"guides/build-your-conditioning/index.html");await waitRoutine(p);await p.locator("#setup-next").click();await waitRoutine(p);await p.locator('[data-step="1"]').waitFor();
  await p.locator('[name="setup"]').fill("Fictional walk");await waitRoutine(p);await p.locator('[name="comfortableMinutes"]').fill("10");await waitRoutine(p);await p.locator("#setup-next").click();await waitRoutine(p);await p.locator('[data-step="2"]').waitFor();
  await p.locator('[name="restricted"]').selectOption("false");await waitRoutine(p);await p.locator('[name="vigorousSuitable"]').selectOption("true");await waitRoutine(p);await p.locator("#setup-next").click();await waitRoutine(p);await p.locator('[data-step="3"]').waitFor();await p.locator("#setup-next").click();await waitRoutine(p);await p.locator('[data-step="4"]').waitFor();await p.locator("#setup-save").click();await waitRoutine(p);await waitRow(p,"bfit.conditioning.public.v1","app");
  await go(p,"guides/build-your-conditioning/index.html#progress");await waitRoutine(p);const outside=p.locator("#outside");await p.locator("details").filter({has:outside}).locator("summary").click();await outside.locator('[name="activity"]').fill("Fictional easy walk");await waitRoutine(p);await outside.locator('[name="minutes"]').fill("10");await waitRoutine(p);await outside.locator('[name="intensity"]').selectOption("easy");await waitRoutine(p);await outside.getByRole("button",{name:"Save outside activity",exact:true}).click();await waitRoutine(p);await waitRow(p,"bfit.conditioning.public.v1","app.history.external.0");
  await p.locator("#start-workout [name=recovery]").selectOption("normal");await waitRoutine(p);await p.locator("#start-workout [name=method]").selectOption("manual");await waitRoutine(p);await p.locator("#start-workout").getByRole("button",{name:/Check today.s workout/}).click();await waitRoutine(p);await p.locator("#feedback [name=completion]").selectOption("full");await waitRoutine(p);await p.locator("#feedback [name=effort]").fill("3");await waitRoutine(p);await p.locator("#feedback [name=quality]").selectOption("true");await waitRoutine(p);await p.locator("#feedback [name=confirmed]").check();await waitRoutine(p);await p.locator("#feedback").getByRole("button",{name:"Save workout",exact:true}).click();await waitRoutine(p);await waitRow(p,"bfit.conditioning.public.v1","app.history.logs.0");
 },verify:v=>v.app.history.external.length===1&&v.app.history.logs.length===1&&v.app.history.logs[0].status==="full",metric:["outside-activity-entries",1]},
 {id:"keep-moving",key:"bfit-50plus-v1",status:["saved-training"],run:async p=>{
  await go(p,"guides/50-plus/progress/index.html");await waitRoutine(p);await p.locator("#weekReview").selectOption("1");await waitRoutine(p);await p.locator("#confidenceRating").selectOption("3");await waitRoutine(p);await p.locator("#saveReview").click();await waitRoutine(p);await waitRow(p,"bfit-50plus-v1","reviews.1");
 },verify:v=>!!v.reviews["1"],metric:["weekly-reviews",1]},
 {id:"weekend-warrior",key:"bfit-weekend-warrior-v1",status:["saved-training"],run:async p=>{
  await go(p,"guides/weekend-warrior/index.html");await waitRoutine(p);await p.locator("#card0 h2 button").click();await waitRoutine(p);await p.locator("#card0 textarea").fill("Fictional practice: 8 reps.");await waitRoutine(p);
  await p.waitForFunction(async()=>{const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs"),r=await a.inspectFixture(indexedDB),v=JSON.parse(r.snapshot.rows.find(([k])=>k==="bfit-weekend-warrior-v1")?.[1]||"null");return Object.values(v?.logs||{}).some(x=>x.note==="Fictional practice: 8 reps.");});
   await p.locator("#card0").getByLabel("I finished this session",{exact:true}).check();await waitRoutine(p);await waitRow(p,"bfit-weekend-warrior-v1","logs.1-0.done");
 },verify:v=>Object.values(v.logs).some(x=>x.note==="Fictional practice: 8 reps."&&x.done===true),metric:["completed-routine-visits",1]}
];
// Aggregate actual guest records in a single browser context. Full native authority
// is preserved; no account upload and no authority metadata silently removed.
// Destination review never stages or activates the imported snapshot.
// Test a quarantined admission using the exact sealed native core, relocated
// to a private intercepted origin. Only an admission verifier branch and
// private test entry point are appended; active mutation engines unchanged.
async function rehearseNativeQuarantine(browser,sourcePage,accepted,record,stageDigest){
 const origin="https://bfit-restore-admission-fixture.invalid",privateBase=origin+prefix,corePath="runtime/common-transaction.fixture.mjs";
 const original=files.get(corePath).toString("utf8"),append=readFileSync("technical/app-integration/native-restore-quarantine-core.txt","utf8");
 const marker="function verifyAdmission(s,a,conflict){";
 const overlays=new Map([
  ["fixture-activation/quarantine-activation-preflight.fixture.mjs","technical/app-integration/quarantine-activation-preflight.fixture.mjs"],
  ["fixture-activation/connected-family-coverage.mjs","technical/app-integration/connected-family-coverage.mjs"],
  ["fixture-activation/active-authority-admission-policy.mjs","technical/app-integration/active-authority-admission-policy.mjs"],
  ["native-reliability/review-imported-5k-disposition.mjs","technical/native-reliability/review-imported-5k-disposition.mjs"]
 ].map(([url,path])=>[url,readFileSync(path)]));
 assert.equal(original.split(marker).length,2,"exact admission verifier anchor");
 for(const symbol of ["async function inspectAuthority(idb)","function watchLegacy(","async function capture(","function sameSource(","export async function inspectAdmissionFixture("])assert(original.includes(symbol),"sealed runtime anchor "+symbol);
 const relocate=text=>text.replaceAll(new URL(base).origin,origin).replaceAll("https://bfit-app.trainwithbfit.workers.dev",origin);
 const core=relocate(original.replace(marker,"function verifyFreshAdmissionUnchanged(s,a,conflict){"))+"\n"+append;
 async function context(){
  const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block",timezoneId:"America/New_York"});
  await c.route("**/*",r=>{const u=r.request().url();if(!u.startsWith(privateBase))return r.abort();const path=new URL(u).pathname.slice(prefix.length),raw=overlays.get(path)||files.get(path);if(!raw)return r.abort();const body=path===corePath?core:/\.(html|m?js|json|css|webmanifest)$/.test(path)?relocate(raw.toString("utf8")):raw;return r.fulfill({contentType:mime(path),body});});
  const p=await c.newPage();p.setDefaultTimeout(10000);await p.clock.setFixedTime(new Date(await sourcePage.evaluate(()=>Date.now())));await p.goto(privateBase+"app/index.html#today");
  return {c,p};
 }
 const inspect=p=>p.evaluate(async()=>(await import("/bfit/app/runtime/common-transaction.fixture.mjs")).inspectFixture(indexedDB));
 const admit=(p,hash=stageDigest)=>p.evaluate(async q=>(await import("/bfit/app/runtime/common-transaction.fixture.mjs")).admitRestoredQuarantineFixture(indexedDB,q),{review:accepted,record,stageDigest:hash,fictional:true});
 const one=await context();let rival=null;
 try{
  const initial=await inspect(one.p);assert.equal(initial.status,"missing");
  const initialLegacy=await one.p.evaluate(()=>Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)]));
  assert.equal(digest(Buffer.from(JSON.stringify({s:initial,legacy:initialLegacy}))),accepted.binding.destinationDigest,"private empty destination exact observation");
  assert.equal((await admit(one.p,"0".repeat(64))).status,"review-required");assert.equal((await inspect(one.p)).status,"missing");
  const pair=await Promise.all([admit(one.p),admit(one.p)]);
  console.log(JSON.stringify({audit:"native-quarantine-admission-checkpoints",outcomes:pair.map(x=>({status:x.status,checkpoint:x.checkpoint,errorKind:x.errorKind})),destinationStatus:(await inspect(one.p)).status}));
  assert.deepEqual(pair.map(x=>x.status).sort(),["fixture-native-quarantine-admitted","review-required"]);
  assert(pair.every(x=>!x.restoreAuthorized&&!x.trainingAuthorized&&!x.applyAuthorized));
  await one.p.reload();
  const saved=await inspect(one.p);assert.equal(saved.status,"quarantined");assert(saved.snapshot.quarantined);
  assert.deepEqual(new Map(saved.snapshot.rows.filter(([k])=>nativeKeys.includes(k))),new Map(record.payload));
  const blocked=await one.p.evaluate(async()=>{const m=await import("/bfit/app/runtime/common-transaction.fixture.mjs");let called=false;try{await m.mutateFixture(indexedDB,{expectedRevision:0,decide:()=>{called=true;return {ok:true};}});}catch{}return !called;});
  assert(blocked,"quarantined native mutation callback must not execute");assert.deepEqual(await inspect(one.p),saved);
  const activationAccount={subject:accepted.binding.subject,tenant:accepted.binding.tenant,epoch:accepted.binding.epoch,verified:true,fresh:true,sessionActive:true,controlState:"not-paused",controlRevision:0,exportDigest:record.digest,exportRevision:1};
  const activate=(account,explicit=true)=>one.p.evaluate(async q=>(await import("/bfit/app/runtime/common-transaction.fixture.mjs")).activateRestoredFixture(indexedDB,{confirmed:q.confirmed,record:q.record,observeAccount:()=>q.account,explicit:q.explicit,fictional:true}),{confirmed:accepted,record,account,explicit});
  assert.equal((await activate({...activationAccount,sessionActive:false})).status,"review-required");
  assert.equal((await activate({...activationAccount,controlState:"paused"})).status,"review-required");
  assert.equal((await activate(activationAccount,false)).status,"review-required");
  assert.deepEqual(await inspect(one.p),saved);
  const activated=await Promise.all([activate(activationAccount),activate(activationAccount)]);
  console.log(JSON.stringify({audit:"private-active-restore-checkpoints",outcomes:activated.map(x=>({status:x.status,checkpoint:x.checkpoint}))}));
  assert.deepEqual(activated.map(x=>x.status).sort(),["fixture-active-restoration-reviewed","review-required"]);
  await one.p.reload();const active=await inspect(one.p);
  assert.equal(active.status,"ready");assert.equal(active.snapshot.revision,1);assert.deepEqual(active.snapshot.rows,saved.snapshot.rows);
  await one.p.goto(privateBase+"app/index.html#progress");await one.p.locator("#progress-program-filter").waitFor();
  const dash=await one.p.evaluate(async()=>{const d=await import("/bfit/app/app/training-dashboard.mjs");return d.readDashboard(indexedDB);});
  assert.equal(dash.view.items.length,9);assert.deepEqual(await inspect(one.p),active);
  // Record a new outside activity using the actual native UI, not a seeded row.
  // This is independent of the scheduled workout and is never counted as one.
  await one.p.goto(privateBase+"guides/build-your-conditioning/index.html#progress");await waitRoutine(one.p);
  const outside=one.p.locator("#outside");await one.p.locator("details").filter({has:outside}).locator("summary").click();
  await outside.locator('[name="activity"]').fill("Fictional second-device walk");await waitRoutine(one.p);
  await outside.locator('[name="minutes"]').fill("10");await waitRoutine(one.p);
  await outside.locator('[name="intensity"]').selectOption("easy");await waitRoutine(one.p);
  await outside.getByRole("button",{name:"Save outside activity",exact:true}).click();await waitRoutine(one.p);
  await poll(async()=>{const v=await row(one.p,"bfit.conditioning.public.v1");return v?.app?.history?.external?.length===2;},"new outside activity after restore");
  const changed=await inspect(one.p),beforeMap=new Map(active.snapshot.rows),afterMap=new Map(changed.snapshot.rows);
  assert.equal(changed.status,"ready");
  for(const k of nativeKeys)if(k!=="bfit.conditioning.public.v1")assert.equal(afterMap.get(k),beforeMap.get(k),"unrelated native history preserved");
  const old=JSON.parse(beforeMap.get("bfit.conditioning.public.v1")),next=JSON.parse(afterMap.get("bfit.conditioning.public.v1"));
  assert.deepEqual(next.app.history.logs,old.app.history.logs);assert.deepEqual(next.app.history.external.slice(0,1),old.app.history.external);assert.equal(next.app.revision,old.app.revision+1,"native outside activity advances program revision once");
  await one.p.reload();assert.deepEqual(await inspect(one.p),changed);
  const admitted=await one.p.evaluate(async()=>(await import("/bfit/app/runtime/common-transaction.fixture.mjs")).inspectAdmissionFixture(indexedDB));
  const baseRecord={subject:accepted.binding.subject,revision:record.revision,quarantined:false,rows:record.payload};
  const increment=await reviewRestoredIncrement({observation:changed,admission:admitted.admission,base:baseRecord,remote:baseRecord,subject:accepted.binding.subject,reviewNative:reviewNative(one.p),fictional:true});
  if(increment.status!=="restored-increment-reviewed"){
   // Fictional fixture only. Report field names and array lengths, never values,
   // notes, IDs, timestamps, or raw records. Identify actual native shape drift.
   const differences=[];
   function diff(a,b,path=[],depth=0){
    if(JSON.stringify(a)===JSON.stringify(b)||differences.length>=40)return;
    if(path.join(".")==="app.history.external"){differences.push({path:"app.history.external",oldCount:Array.isArray(a)?a.length:null,newCount:Array.isArray(b)?b.length:null});return;}
    if(depth<6&&a&&b&&typeof a==="object"&&typeof b==="object"&&!Array.isArray(a)&&!Array.isArray(b)){
     for(const k of new Set([...Object.keys(a),...Object.keys(b)])){
      if(/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(k))diff(a[k],b[k],[...path,k],depth+1);
      else if(JSON.stringify(a[k])!==JSON.stringify(b[k]))differences.push({path:[...path,"[dynamic-key]"].join("."),changed:true});
     }
    }else differences.push({path:path.join("."),changed:true,oldType:Array.isArray(a)?"array":typeof a,newType:Array.isArray(b)?"array":typeof b});
   }
   diff(old,next);
   console.log(JSON.stringify({audit:"actual-increment-continuity-diagnostic",reason:increment.reason,changedNativeFamilies:nativeKeys.filter(k=>beforeMap.get(k)!==afterMap.get(k)),differences:differences.slice(0,40)}));
  }
  assert.equal(increment.status,"restored-increment-reviewed",increment.reason);assert.equal(increment.binding.baseRevision,1);assert.equal(increment.binding.sourceRevision,changed.snapshot.revision);assert.equal(increment.binding.recordCount,9);assert(!increment.uploadAuthorized&&!increment.applyAuthorized);
  assert.deepEqual(new Map(increment.rows),new Map(changed.snapshot.rows.filter(([k])=>nativeKeys.includes(k))));
  const stale=await reviewRestoredIncrement({observation:changed,admission:admitted.admission,base:baseRecord,remote:{...baseRecord,revision:2},subject:accepted.binding.subject,reviewNative:reviewNative(one.p),fictional:true});assert.equal(stale.status,"review-required");
  assert.deepEqual(await inspect(one.p),changed);
  // Repeat exact observed native review immediately before the explicit CI-only
  // commit; the existing source classifier binds every local receipt.
  const repeated=await reviewRestoredIncrement({observation:await inspect(one.p),admission:admitted.admission,base:baseRecord,remote:baseRecord,subject:accepted.binding.subject,reviewNative:reviewNative(one.p),fictional:true});
  assert.deepEqual(repeated,increment);
  const consent=createRestoredIncrementConsent({observe:async()=>({identity:{subject:accepted.binding.subject,tenant:accepted.binding.tenant,epoch:accepted.binding.epoch,intent:"fixture-native-increment-1",verified:true,fresh:true,sessionActive:true},observation:await inspect(one.p),admission:admitted.admission,base:baseRecord,remote:baseRecord}),reviewNative:reviewNative(one.p)});
  const confirmedIncrement=await nativeConsentThroughView(browser,consent,{kind:"increment",verifyUnchanged:async()=>assert.deepEqual(await inspect(one.p),changed)});
  assert.deepEqual(confirmedIncrement.binding,increment.binding);
  console.log(JSON.stringify({audit:"actual-native-increment-consent-view",records:9,explicitConsent:true,cancelRetained:true,sourceUnchanged:true,uploadAuthorized:false}));
  const bridgeScopes=new Set();let bridgeCount=0;
  const originTransportCases=[],portableMilestones=new Set(),requestClockCases=[];
  function qualifyAdmissionBridge(base,packet,fixtureNow,runningObservation=null){
   if(process.env.BFIT_NATIVE_ADMISSION_BRIDGE!=="1")return;
   assert.equal(process.env.BFIT_SERVER_NATIVE_REVIEW,"1");
   const result=JSON.parse(execFileSync("python",["-m","technical.backend.run_native_admission_bridge_qualification"],{input:JSON.stringify({base,packet,fixtureNow,runningObservation}),encoding:"utf8",timeout:90000,maxBuffer:4096}));
   const expected={status:"fixture-native-admission-bridge-reviewed",scope:packet.binding.scope,baseRevision:base.revision,denials:7,releaseAdmission:false,hostedWriteEnabled:false};
   if(process.env.BFIT_NATIVE_ADMISSION_WRITER==="1")expected.writer={writerDenials:8,exactRetryNoop:true,olderHistoryPreserved:true,rivalPreserved:true,rolledBack:true,hostedWriteEnabled:false};
   if(process.env.BFIT_SQL_NATIVE_ADMISSION_WRITER==="1"){
    assert.equal(process.env.BFIT_NATIVE_ADMISSION_WRITER,"1");expected.writer.sqlSignatureCompared=true;
   }
   if(process.env.BFIT_PRIVATE_NATIVE_SIGNED_WRITER==="1"){
    assert.equal(process.env.BFIT_NATIVE_ADMISSION_WRITER,"1");Object.assign(expected.writer,{privateNativeDenials:12,privateNativeAppend:true,privateNativeReceipt:true,privateNativeRollback:true});
   }
   if(process.env.BFIT_ROTATED_NATIVE_TRUSTED_SYNC==="1"){
    assert.equal(process.env.BFIT_NATIVE_ADMISSION_WRITER,"1");Object.assign(expected.writer,{rotatedNativeDenials:13,rotatedNativeAppend:true,rotatedNativeReceipt:true,rotatedNativeDatabaseClock:true,rotatedNativeRollback:true});
   }
   assert.deepEqual(result,expected);
   bridgeScopes.add(result.scope);bridgeCount++;
   if(process.env.BFIT_NATIVE_ORIGIN_TRANSPORT==="1"){
    originTransportCases.push(structuredClone({old:base.rows,next:packet.rows,revision:base.revision+1,scope:packet.binding.scope}));
    const changed=packet.rows.filter(([k,v])=>new Map(base.rows).get(k)!==v);assert.equal(changed.length,1);const key=changed[0][0];
    if(process.env.BFIT_REQUEST_CLOCK_NATIVE_ORIGIN==="1")requestClockCases.push(structuredClone({base,next:{subject:base.subject,revision:base.revision+1,quarantined:false,rows:packet.rows},key,fixtureNow,...(runningObservation==null?{}:{runningObservation})}));
    if(["bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1"].includes(key)){
     const next={subject:base.subject,revision:base.revision+1,quarantined:false,rows:packet.rows};
     const proof=JSON.parse(execFileSync("node",["technical/provider-sandbox/check-portable-native-increment-origin.fixture.mjs"],{input:JSON.stringify({base,next,key,fixtureNow,runningObservation}),encoding:"utf8",timeout:45000,maxBuffer:4096}));
     assert.deepEqual(proof,{status:"portable-native-origin-replayed",key,wrapperDenials:3,isolatedFixtureClock:true,concurrentRuntimeQualified:false,releaseAdmission:false});
     assert(!portableMilestones.has(key));portableMilestones.add(key);
    }
   }
  }
  const packet={kind:"fictional-native-increment-v1",binding:confirmedIncrement.binding,consentIdentity:confirmedIncrement.identity,snapshot:changed.snapshot,admission:admitted.admission,rows:increment.rows,explicit:true};
  qualifyAdmissionBridge(baseRecord,packet,await one.p.evaluate(()=>Date.now()));
  if(httpDurable){
   // Separate private destination with the same fictional account/base, not
   // a real second installed device or an automatic merge. Independently
   // admit, activate and record a different actual native workout.
   rival=await context();
   assert.equal((await inspect(rival.p)).status,"missing");
   assert.equal((await admit(rival.p)).status,"fixture-native-quarantine-admitted");
   const restored=await rival.p.evaluate(async q=>(await import("/bfit/app/runtime/common-transaction.fixture.mjs")).activateRestoredFixture(indexedDB,{confirmed:q.confirmed,record:q.record,observeAccount:()=>q.account,explicit:true,fictional:true}),{confirmed:accepted,record,account:activationAccount});
   assert.equal(restored.status,"fixture-active-restoration-reviewed");
   await rival.p.reload();const prior=await inspect(rival.p);assert.equal(prior.status,"ready");
   assert.deepEqual(new Map(prior.snapshot.rows.filter(([k])=>nativeKeys.includes(k))),new Map(record.payload));
   await rival.p.goto(privateBase+"guides/build-your-conditioning/index.html#progress");await waitRoutine(rival.p);
   const field=rival.p.locator("#outside");await rival.p.locator("details").filter({has:field}).locator("summary").click();
   await field.locator('[name="activity"]').fill("Fictional divergent walk");await waitRoutine(rival.p);
   await field.locator('[name="minutes"]').fill("17");await waitRoutine(rival.p);
   await field.locator('[name="intensity"]').selectOption("easy");await waitRoutine(rival.p);
   await field.getByRole("button",{name:"Save outside activity",exact:true}).click();await waitRoutine(rival.p);
   await poll(async()=>{const v=await row(rival.p,"bfit.conditioning.public.v1");return v?.app?.history?.external?.length===2;},"distinct restored native activity");
   const snapshot=await inspect(rival.p),admission=(await rival.p.evaluate(async()=>(await import("/bfit/app/runtime/common-transaction.fixture.mjs")).inspectAdmissionFixture(indexedDB))).admission;
   const reviewArgs={observation:snapshot,admission,base:baseRecord,remote:baseRecord,subject:accepted.binding.subject,reviewNative:reviewNative(rival.p),fictional:true};
   const reviewed=await reviewRestoredIncrement(reviewArgs);assert.equal(reviewed.status,"restored-increment-reviewed",reviewed.reason);
   assert.notEqual(reviewed.binding.candidateDigest,packet.binding.candidateDigest);
   const consent=createRestoredIncrementConsent({observe:async()=>({identity:confirmedIncrement.identity,observation:await inspect(rival.p),admission,base:baseRecord,remote:baseRecord}),reviewNative:reviewNative(rival.p)});
   const confirmed=await nativeConsentThroughView(browser,consent,{kind:"increment",verifyUnchanged:async()=>assert.deepEqual(await inspect(rival.p),snapshot)});
   assert.deepEqual(confirmed.binding,reviewed.binding);
   rival.packet={kind:"fictional-native-increment-v1",binding:confirmed.binding,consentIdentity:confirmed.identity,snapshot:snapshot.snapshot,admission,rows:reviewed.rows,explicit:true};
   rival.verify=async latest=>{
    await rival.p.reload();assert.deepEqual(await inspect(rival.p),snapshot,"divergent local records retained");
    const staleReview=await reviewRestoredIncrement({...reviewArgs,remote:{subject:accepted.binding.subject,revision:latest.revision,quarantined:false,rows:latest.payload}});
    assert.equal(staleReview.status,"review-required","newer account revision requires review");
    assert.deepEqual(await inspect(rival.p),snapshot);
   };
  }
  const committed=httpDurable?await (await import("../combined-qualification/durable-increment-http-fixture.mjs")).qualifyDurableIncrementHttp({local,context:one.c,packet,verify:async()=>assert.deepEqual(await inspect(one.p),changed),rival:{context:rival.c,packet:rival.packet,verify:rival.verify}}):JSON.parse(execFileSync("python",["-m","technical.backend.run_actual_native_increment_roundtrip"],{input:JSON.stringify(packet),encoding:"utf8",timeout:30000,maxBuffer:10*1024*1024}));
  assert.equal(committed.status,"fictional-native-increment-roundtrip");assert.equal(committed.latest.latestRevision,2);assert.equal(committed.additionalBlobs,1);
  assert.deepEqual(committed.latest.record.payload,increment.rows);assert.deepEqual(committed.older.record.payload,record.payload);
  const latestProof=await reviewNative(one.p)({revision:2,quarantined:false,rows:committed.latest.record.payload});
  assert(latestProof.native.guides.every(g=>g.status==="native-valid"&&!g.interrupted&&g.safety==="no-recorded-hold")&&latestProof.native.attempt==="absent"&&latestProof.routines.records.every(g=>g.semanticStatus==="semantic-checks-passed"&&!g.recoveryRequired&&!g.interrupted));
  assert.deepEqual(await inspect(one.p),changed);
  console.log(JSON.stringify({audit:"actual-native-increment-durable",latestRevision:2,records:9,additionalBlobs:1,exactOriginalRevision:true,staleIntentDenied:true,retryNoop:true,nativeReadbackVerified:true,sourceUnchanged:true,scope:"fictional private browser and local PostgreSQL only"}));
  // Second actual UI save, bound to the first durable receipt rather than
  // the original restore snapshot. The review adapter is CI-only.
  const parent={subject:accepted.binding.subject,revision:2,quarantined:false,rows:committed.latest.record.payload};
  assert.equal(committed.checkpoint.revision,2);
  assert.equal(committed.checkpoint.snapshotDigest,increment.binding.localDigest);
  // Advance the fictional clock to avoid duplicate-day identity assumptions.
  await one.p.clock.setFixedTime(new Date((await one.p.evaluate(()=>Date.now()))+86400000));
  await one.p.goto(privateBase+"guides/build-your-conditioning/index.html#progress");await waitRoutine(one.p);
  const secondOutside=one.p.locator("#outside");
  await one.p.locator("details").filter({has:secondOutside}).locator("summary").click();
  await secondOutside.locator('[name="activity"]').fill("Fictional third-device walk");await waitRoutine(one.p);
  await secondOutside.locator('[name="minutes"]').fill("12");await waitRoutine(one.p);
  await secondOutside.locator('[name="intensity"]').selectOption("easy");await waitRoutine(one.p);
  await secondOutside.getByRole("button",{name:"Save outside activity",exact:true}).click();await waitRoutine(one.p);
  await poll(async()=>{const v=await row(one.p,"bfit.conditioning.public.v1");return v?.app?.history?.external?.length===3;},"second outside activity after restore");
  const secondSource=await inspect(one.p);
  const secondArgs={observation:secondSource,admission:admitted.admission,base:parent,remote:parent,subject:accepted.binding.subject,reviewNative:reviewNative(one.p),fictional:true};
  assert.equal((await reviewRestoredIncrement(secondArgs)).status,"review-required");
  const second=await reviewRestoredIncrement({...secondArgs,resolveCheckpoint:()=>committed.checkpoint});
  assert.equal(second.status,"restored-increment-reviewed",second.reason);
  assert.equal(second.binding.baseRevision,2);assert.equal(second.binding.sourceRevision,secondSource.snapshot.revision);
  assert.deepEqual(new Map(second.rows),new Map(secondSource.snapshot.rows.filter(([k])=>nativeKeys.includes(k))));
  const secondConsent=createRestoredIncrementConsent({observe:async()=>({identity:{subject:accepted.binding.subject,tenant:accepted.binding.tenant,epoch:accepted.binding.epoch,intent:"fixture-native-increment-2",verified:true,fresh:true,sessionActive:true},observation:await inspect(one.p),admission:admitted.admission,base:parent,remote:parent}),reviewNative:reviewNative(one.p),resolveCheckpoint:()=>committed.checkpoint});
  const secondConfirmed=await nativeConsentThroughView(browser,secondConsent,{kind:"increment",verifyUnchanged:async()=>assert.deepEqual(await inspect(one.p),secondSource)});
  assert.deepEqual(secondConfirmed.binding,second.binding);
  const secondPacket={kind:"fictional-native-increment-v1",binding:secondConfirmed.binding,consentIdentity:secondConfirmed.identity,snapshot:secondSource.snapshot,admission:admitted.admission,rows:second.rows,explicit:true};
  qualifyAdmissionBridge(parent,secondPacket,await one.p.evaluate(()=>Date.now()));
  const third=JSON.parse(execFileSync("python",["-m","technical.backend.run_actual_native_increment_roundtrip"],{input:JSON.stringify(secondPacket),encoding:"utf8",timeout:30000,maxBuffer:10*1024*1024}));
  assert.equal(third.latest.latestRevision,3);assert.equal(third.checkpoint.revision,3);assert.equal(third.additionalBlobs,1);
  assert.deepEqual(third.latest.record.payload,second.rows);assert.deepEqual(third.parent.record.payload,committed.latest.record.payload);assert.deepEqual(third.older.record.payload,record.payload);
  const finalProof=await reviewNative(one.p)({revision:3,quarantined:false,rows:third.latest.record.payload});
  assert(finalProof.native.guides.every(g=>g.status==="native-valid"&&!g.interrupted&&g.safety==="no-recorded-hold")&&finalProof.native.attempt==="absent"&&finalProof.routines.records.every(g=>g.semanticStatus==="semantic-checks-passed"&&!g.recoveryRequired&&!g.interrupted));
  await one.p.reload();assert.deepEqual(await inspect(one.p),secondSource);
  // Reuse the same durable chain for two additional native families.
  let head=third;
  async function commitNextFamily(key,scope,edit){
   const previous=await inspect(one.p);
   const transition=await edit(previous.snapshot);
   const observed=await inspect(one.p);
   assert.equal(observed.status,"ready");
   const oldRows=new Map(previous.snapshot.rows),newRows=new Map(observed.snapshot.rows);
   for(const k of nativeKeys)if(k!==key)assert.equal(newRows.get(k),oldRows.get(k),"unrelated family unchanged");
   const base={subject:accepted.binding.subject,revision:head.latest.latestRevision,quarantined:false,rows:head.latest.record.payload};
   let milestoneReplay;
   const reviewTransition=typeof transition==="function"?async q=>{
    const proof=await transition(q);
    if(proof.status==="milestone-transition-reviewed"&&typeof proof.derived==="string")milestoneReplay={key:q.key,prior:q.prior,derived:proof.derived};
    return proof;
   }:undefined;
   const reviewed=await reviewRestoredIncrement({observation:observed,admission:admitted.admission,base,remote:base,subject:base.subject,reviewNative:reviewNative(one.p),resolveCheckpoint:()=>head.checkpoint,reviewTransition,fictional:true});
   if(reviewed.status!=="restored-increment-reviewed"){
    const old=JSON.parse(new Map(base.rows).get(key)),next=JSON.parse(newRows.get(key));
    const diff=(a,b,path="")=>JSON.stringify(a)===JSON.stringify(b)?[]:a&&b&&typeof a==="object"&&typeof b==="object"?[...new Set([...Object.keys(a),...Object.keys(b)])].flatMap(k=>diff(a[k],b[k],path+"."+k)):[path];
    console.log(JSON.stringify({audit:"durable-family-diagnostic",key,baseRevision:base.revision,reason:reviewed.reason,changedPaths:diff(old,next).slice(0,40)}));
   }
   assert.equal(reviewed.status,"restored-increment-reviewed",key+": "+reviewed.reason);
   assert.equal(reviewed.binding.scope,scope);
   const consent=createRestoredIncrementConsent({observe:async()=>({identity:{subject:base.subject,tenant:accepted.binding.tenant,epoch:accepted.binding.epoch,intent:"fixture-native-increment-"+base.revision,verified:true,fresh:true,sessionActive:true},observation:await inspect(one.p),admission:admitted.admission,base,remote:base}),reviewNative:reviewNative(one.p),resolveCheckpoint:()=>head.checkpoint,reviewTransition});
   const confirmed=await nativeConsentThroughView(browser,consent,{kind:"increment",verifyUnchanged:async()=>assert.deepEqual(await inspect(one.p),observed)});
   assert.deepEqual(confirmed.binding,reviewed.binding);
   console.log(JSON.stringify({audit:"actual-native-family-consent-view",key,baseRevision:base.revision,records:9,explicitConsent:true,sourceUnchanged:true,uploadAuthorized:false}));
   const packet={kind:"fictional-native-increment-v1",binding:confirmed.binding,consentIdentity:confirmed.identity,snapshot:observed.snapshot,admission:admitted.admission,rows:reviewed.rows,explicit:true,...(milestoneReplay?{milestoneReplay}:{})};
   qualifyAdmissionBridge(base,packet,await one.p.evaluate(()=>Date.now()),transition?.runningObservation??null);
   // Exercise the existing native validators independently in a separate Node
   // process before the durable transaction. No caller-supplied proof flag.
   if(process.env.BFIT_SERVER_NATIVE_REVIEW==="1"){
    const independent=JSON.parse(execFileSync("node",["technical/provider-sandbox/hosted-native-increment-review.mjs"],{input:JSON.stringify({base,packet,fixtureNow:await one.p.evaluate(()=>Date.now()),...(transition?.runningObservation?{runningObservation:transition.runningObservation}:{})}),encoding:"utf8",timeout:30000,maxBuffer:1024*1024}));
    assert.equal(independent.status,"server-increment-reviewed");assert.equal(independent.baseDigest,reviewed.binding.baseDigest);assert.equal(independent.candidateDigest,reviewed.binding.candidateDigest);assert.equal(independent.scope,scope);
    packet.independentReview=independent;
   }
   const saved=JSON.parse(execFileSync("python",["-m","technical.backend.run_actual_native_increment_roundtrip"],{input:JSON.stringify(packet),encoding:"utf8",timeout:30000,maxBuffer:10*1024*1024}));
   assert.equal(saved.latest.latestRevision,base.revision+1);assert.equal(saved.additionalBlobs,1);
   assert.deepEqual(saved.parent.record.payload,head.latest.record.payload);assert.deepEqual(saved.older.record.payload,record.payload);
   assert.deepEqual(saved.latest.record.payload,reviewed.rows);
   await one.p.reload();assert.deepEqual(await inspect(one.p),observed);
   head=saved;
  }
  await commitNextFamily("bfit-50plus-v1","restored-50plus-review-append-v1",async()=>{
   await one.p.goto(privateBase+"guides/50-plus/progress/index.html");await waitRoutine(one.p);
   await one.p.locator("#weekReview").selectOption("2");await waitRoutine(one.p);
   await one.p.locator("#confidenceRating").selectOption("4");await waitRoutine(one.p);
   await one.p.locator("#saveReview").click();await waitRoutine(one.p);await waitRow(one.p,"bfit-50plus-v1","reviews.2");
  });
  await commitNextFamily("bfit-glutes-v1","restored-glutes-review-append-v1",async()=>{
   await one.p.goto(privateBase+"guides/build-your-glutes/index.html");await waitRoutine(one.p);
   assert.equal(await one.p.locator("#week").inputValue(),"4");assert.equal(await one.p.locator("#day").inputValue(),"B");
   const prior=await row(one.p,"bfit-glutes-v1"),count=Object.keys(prior.reviews).length;
   await one.p.locator("#reviewNote").fill("Fictional restored week four check-in");await waitRoutine(one.p);
   await poll(async()=>Object.keys((await row(one.p,"bfit-glutes-v1"))?.reviews||{}).length===count+1,"new native Glutes check-in");
  });
  await commitNextFamily("bfit-weekend-warrior-v1","restored-weekend-completed-append-v1",async()=>{
   await one.p.goto(privateBase+"guides/weekend-warrior/index.html");await waitRoutine(one.p);
   const prior=await row(one.p,"bfit-weekend-warrior-v1");
   const card=one.p.locator("#card1");
   assert.equal(prior.logs["1-1"]?.done,false,"initialized unfinished session");
   assert.equal(prior.logs["1-1"]?.note,"","blank session only");
   const toggle=card.locator("h2 button");
   const check=card.getByLabel("I finished this session",{exact:true});
   if(!await check.isVisible()){await toggle.click();await waitRoutine(one.p);}
   await check.check();await waitRoutine(one.p);
   await waitRow(one.p,"bfit-weekend-warrior-v1","logs.1-1.done");
  });
  await commitNextFamily("bfit-mobility-draft-v1","restored-mobility-stable-practice-v1",async()=>{
   await one.p.goto(privateBase+"guides/build-your-mobility/index.html");await waitRoutine(one.p);
   const prior=await row(one.p,"bfit-mobility-draft-v1");
   const buttons=one.p.getByRole("button",{name:"Save how this felt",exact:true});
   if(!await buttons.count()){await btn(one.p,"See my workout").click();await waitRoutine(one.p);}
   // Choose a previously unlogged movement to avoid triggering progression.
   const index=prior.plan.findIndex(x=>x.history.length===0&&x.paused===false);
   assert(index>=0,"unused stable movement required");
   await one.p.getByLabel("How did this movement feel?",{exact:true}).nth(index).selectOption("comfortable");await waitRoutine(one.p);
   await buttons.nth(index).click();await waitRoutine(one.p);
   await poll(async()=>{const v=await row(one.p,"bfit-mobility-draft-v1");return v?.plan?.[index]?.history.length===1;},"new stable mobility practice");
  });
  assert.equal(head.latest.latestRevision,7);
  for(const [key,scope,replay] of [
   ["bfit-first-pistol-squat-v1","restored-pistol-journal-v1",replay_first_pistol_squat],
   ["bfit-first-pushup-v1","restored-pushup-session-v1",replay_first_push_up],
   ["bfit-first-pullup-v1","restored-pullup-session-v1",replay_first_pull_up]
  ])await commitNextFamily(key,scope,snapshot=>replay(one.p,snapshot,privateBase,"restored-chromium"));
  await commitNextFamily("bfit-first-5k-dev-v1","restored-5k-finalized-session-v1",snapshot=>replay_first_5k(one.p,snapshot,privateBase));
  assert.equal(head.latest.latestRevision,11);
  if(process.env.BFIT_NATIVE_ADMISSION_BRIDGE==="1"){
   assert.equal(bridgeCount,10);assert.equal(bridgeScopes.size,9);
   if(process.env.BFIT_ROTATED_NATIVE_TRUSTED_SYNC==="1")console.log(JSON.stringify({audit:"rotated-native-trusted-sync-all-nine",scopes:bridgeScopes.size,transitions:bridgeCount,denials:13*bridgeCount,databaseClock:true,separateReadWriteKeys:true,recoveryAfterWriteRevoked:true,duplicateEffects:0,rolledBack:true,hostedWriteEnabled:false,releaseAdmission:false}));
   if(process.env.BFIT_PRIVATE_NATIVE_SIGNED_WRITER==="1")console.log(JSON.stringify({audit:"private-native-signed-writer-all-nine",scopes:bridgeScopes.size,transitions:bridgeCount,denials:12*bridgeCount,readbackAfterWriteExpiry:true,duplicateEffects:0,rolledBack:true,hostedWriteEnabled:false,releaseAdmission:false}));
   if(process.env.BFIT_SQL_NATIVE_ADMISSION_WRITER==="1")console.log(JSON.stringify({audit:"native-sql-writer-fence-all-nine",scopes:bridgeScopes.size,transitions:bridgeCount,denials:8*bridgeCount,sqlPythonAgreement:true,finalExpiryFence:true,rolledBack:true,hostedWriteEnabled:false,releaseAdmission:false}));
   if(process.env.BFIT_NATIVE_ORIGIN_TRANSPORT==="1"){
    assert.equal(portableMilestones.size,4);assert.equal(originTransportCases.length,10);
    const proof=JSON.parse(execFileSync("python",["-m","technical.backend.run_native_origin_transport_parity"],{input:JSON.stringify(originTransportCases),encoding:"utf8",timeout:90000,maxBuffer:4096}));
    assert.deepEqual(proof,{status:"native-origin-transport-parity",scopes:9,transitions:10,recoveredRevisions:11,denials:34,rolledBack:true,hostedWriteEnabled:false,releaseAdmission:false});
    console.log(JSON.stringify({audit:"native-origin-transport-and-portable-milestones",...proof,portableMilestones:portableMilestones.size,portableWrapperDenials:12,concurrentRuntimeQualified:false}));
    if(process.env.BFIT_REQUEST_CLOCK_NATIVE_ORIGIN==="1"){
     assert.equal(requestClockCases.length,10);
     const clockProof=JSON.parse(execFileSync("node",["technical/provider-sandbox/check-shared-request-clock-native-origin.fixture.mjs"],{input:JSON.stringify(requestClockCases),encoding:"utf8",timeout:90000,maxBuffer:4096}));
     assert.deepEqual(clockProof,{status:"shared-request-clock-native-origin-parity",transitions:10,scopes:9,milestones:4,denials:14,sharedClockUnchanged:true,distinctClocks:true,hostedRuntimeQualified:false,releaseAdmission:false});
     console.log(JSON.stringify({audit:"shared-request-clock-native-origin-parity",...clockProof}));
    }
   }
   console.log(JSON.stringify({audit:"native-admission-bridge-all-nine",scopes:bridgeScopes.size,transitions:bridgeCount,denialsPerTransition:7,writerRehearsal:process.env.BFIT_NATIVE_ADMISSION_WRITER==="1",writerDenialsPerTransition:process.env.BFIT_NATIVE_ADMISSION_WRITER==="1"?8:0,hostedWriteEnabled:false,releaseAdmission:false}));
  }
  if(rival){await rival.verify(head.latest.record);console.log(JSON.stringify({audit:"divergent-native-device-history-retained",accountRevision:11,localRivalPreserved:true,autoMerge:false,scope:"isolated private contexts"}));}
  const allProof=await reviewNative(one.p)({revision:11,quarantined:false,rows:head.latest.record.payload});
  assert(allProof.native.guides.every(g=>g.status==="native-valid"&&!g.interrupted&&g.safety==="no-recorded-hold")&&allProof.native.attempt==="absent"&&allProof.routines.records.every(g=>g.semanticStatus==="semantic-checks-passed"&&!g.recoveryRequired&&!g.interrupted));
  console.log(JSON.stringify({audit:"actual-native-cross-family-increment",latestRevision:head.latest.latestRevision,records:9,additionalBlobs:10,originalPreserved:true,scope:"fictional private browser and local PostgreSQL only"}));
  console.log(JSON.stringify({audit:"actual-native-repeated-increment",latestRevision:3,additionalBlobs:2,originalAndParentPreserved:true,nativeReadbackVerified:true,scope:"fictional private browser and local PostgreSQL only"}));
  console.log(JSON.stringify({audit:"actual-restored-increment-review",records:increment.binding.recordCount,sourceRevision:increment.binding.sourceRevision,cloudRevision:increment.binding.baseRevision,changedFamilies:1,staleRemoteDenied:true,sourceUnchanged:true,uploadAuthorized:false}));
  console.log(JSON.stringify({audit:"private-active-restoration",records:9,concurrentActivations:1,existingHistoryPreserved:true,newOutsideActivitySaved:true,scheduledWorkoutCountUnchanged:true,reloadVerified:true,scope:"private intercepted fictional activation; no live restore or provider authority"}));
 }finally{await rival?.c.close();await one.c.close();}
 const occupied=await context();
 try{
  await occupied.p.getByRole("checkbox",{name:/starting fresh/}).check();await btn(occupied.p,"Start saving workouts on this device").click();
  await occupied.p.getByRole("heading",{name:"Choose what to work on",exact:true}).waitFor();
  const existing=await inspect(occupied.p);assert.equal(existing.status,"ready");
  assert.equal((await admit(occupied.p)).status,"review-required");assert.deepEqual(await inspect(occupied.p),existing);
 }finally{await occupied.c.close();}
 console.log(JSON.stringify({audit:"native-authority-quarantine-admission",records:record.payload.length,exactReadback:true,concurrentAdmissions:1,existingDestinationDenied:true,nativeMutationBlocked:true,restoreAuthorized:false,trainingAuthorized:false,scope:"private relocated exact Release 2 native transaction; no activation"}));
}
async function reviewDestination(browser,sourcePage,exported,subject){
 const scratchOrigin="https://bfit-account-restore-stage.invalid",scratchModule=readFileSync("technical/app-integration/private-restore-staging.fixture.mjs","utf8");
 const second=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block",timezoneId:"America/New_York"});
 try{
  await second.route("**/*",r=>{const u=r.request().url();if(u===scratchOrigin+"/")return r.fulfill({contentType:"text/html",body:"<!doctype html><title>Private fictional restore scratch</title>"});if(u===scratchOrigin+"/stage.mjs")return r.fulfill({contentType:"text/javascript",body:scratchModule});if(!u.startsWith(base))return r.abort();const f=files.get(new URL(u).pathname.slice(prefix.length));return f?r.fulfill({contentType:mime(new URL(u).pathname),body:f}):r.abort();});
  const p=await second.newPage();p.setDefaultTimeout(10000);
  await p.clock.setFixedTime(new Date(await sourcePage.evaluate(()=>Date.now())));
  await go(p,"app/index.html#today");
  const inspect=()=>p.evaluate(async()=>{const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs");return a.inspectFixture(indexedDB);});
  const before=await inspect();assert.equal(before.status,"missing","second device must have no local authority");
  const record=exported.record;
  assert.equal(exported.status,"fictional-initial-export");assert.equal(record.revision,1);assert(!exported.restoreAuthorized&&!exported.trainingAuthorized);
  assert.equal(digest(Buffer.from(JSON.stringify(record.payload))),record.digest,"exact backend export bytes");
  const remote={subject,revision:record.revision,quarantined:false,rows:record.payload};
  const review=await reviewNineFamilySync(input(remote),reviewNative(p));
  assert.equal(review.status,"nine-family-candidate-reviewed");assert.equal(review.recordCount,9);assert.deepEqual(new Map(review.rows),new Map(record.payload));assert(!review.restoreAuthorized&&!review.trainingAuthorized);
  assert.deepEqual(await inspect(),before,"destination review has no writes");
  const restore=createEmptyDeviceRestoreReview({resolveExport:async()=>({subject,tenant:"fixture-aggregate-tenant",epoch:2,verified:true,fresh:true,sessionActive:true,export:exported}),inspectDestination:async()=>{
   const s=await inspect(),legacy=await p.evaluate(()=>Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)]));
   // Strict fresh-browser fixture only. No actual legacy migration or account
   // admission. Declaration is fictional, not a default for real users.
   return {device:"fixture-second-browser",authority:s.status,legacy:legacy.length?"review-required":"verified-empty",existingRecordsDeclaration:"no-known-earlier-records",observationDigest:digest(Buffer.from(JSON.stringify({s,legacy})))};
  },reviewNative:reviewNative(p)});
  const preview=await restore.review();assert.equal(preview.status,"restore-consent-preview");assert.equal(preview.preview.recordCount,9);
  const accepted=await restore.confirm({...preview.preview,explicit:true});assert.equal(accepted.status,"restore-evidence-reviewed");assert(!accepted.restoreAuthorized&&!accepted.applyAuthorized);
  assert.deepEqual(await inspect(),before);
  // Private intercepted origin only; no active app storage imports or writes.
  const scratch=await second.newPage();await scratch.goto(scratchOrigin+"/");
  const stageCandidate=(review,record)=>scratch.evaluate(async q=>(await import("/stage.mjs")).stageReviewedFixture(q),{review,record,fictional:true});
  const pair=await Promise.all([stageCandidate(accepted,record),stageCandidate(accepted,record)]);
  assert.deepEqual(pair.map(x=>x.status).sort(),["already-staged-quarantined","staged-quarantined"]);
  assert(pair.every(x=>!x.restoreAuthorized&&!x.trainingAuthorized&&!x.applyAuthorized&&x.recordCount===9));
  assert.equal(pair[0].stageDigest,pair[1].stageDigest);
  await scratch.reload();
  const staged=await scratch.evaluate(async()=>(await import("/stage.mjs")).inspectStagedFixture({fictional:true}));
  assert.equal(staged.status,"staged-quarantined");assert.equal(staged.stageDigest,pair[0].stageDigest);
  const invalid=structuredClone(record);invalid.payload[0][1]="{}";
  assert.equal((await stageCandidate(accepted,invalid)).status,"review-required");
  const other=structuredClone(accepted);other.binding.device="fixture-another-device";
  assert.equal((await stageCandidate(other,record)).status,"review-required","scratch slot cannot be replaced");
  assert.deepEqual(await inspect(),before,"quarantine staging cannot alter active app authority");
  await scratch.close();
  await rehearseNativeQuarantine(browser,sourcePage,accepted,record,staged.stageDigest);
  console.log(JSON.stringify({audit:"private-quarantine-stage",records:staged.recordCount,concurrentWrites:1,replays:1,reloadVerified:true,replacementDenied:true,activeAuthorityUnchanged:true,restoreAuthorized:false,trainingAuthorized:false}));
  const again=await restore.review();assert.equal(again.status,"restore-consent-preview");
  // Existing destination must invalidate a previously reviewed restore.
  await setup(p);const existing=await inspect();assert.equal(existing.status,"ready");
  assert.equal((await restore.confirm({...again.preview,explicit:true})).status,"review-required");
  assert.deepEqual(await inspect(),existing);
  console.log(JSON.stringify({audit:"bound-second-device-restore-review",recordCount:accepted.binding.recordCount,existingDestinationDenied:true,restoreAuthorized:false,source:"local PG export; fictional owner session"}));
  return {candidateReviewed:true,localAuthorityUnchanged:true,existingDestinationRequiresReview:true,restoreAuthorized:false};
 }finally{await second.close();}
}
// Installed-only dashboard preference regression: display choices remain on the
// device and never become part of the reviewed native workout payload.
async function qualifyInstalledFocus(p,expected){
 const read=()=>p.evaluate(async()=>(await import("/bfit/app/app/training-focus-store.mjs")).readFocus(indexedDB));
 const first=await read();assert.equal(first.status,"missing");assert.equal(first.value.revision,0);
 async function select(id,role,expectedRevision){
  await go(p,"app/index.html#today");
  const details=p.locator("details.training-management");await details.waitFor();
  if(!await details.evaluate(el=>el.open))await details.locator("summary").click();
  await details.locator("#training-guide-choice").selectOption(id);
  await details.locator("#training-guide-role").selectOption(role);
  await details.getByRole("button",{name:"Save training choice",exact:true}).click();
  await poll(async()=>{const r=await read();return r.status==="ready"&&r.value.revision===expectedRevision;},"offline training choice saved");
  assert.deepEqual(await getSnapshot(p),expected,"display preference never modifies native authority");
 }
 await select("build-glutes","main",1);
 await p.reload();await p.getByRole("heading",{name:"Main program",exact:true}).waitFor();
 assert.equal((await read()).value.main,"build-glutes");
 await select("first-5k","hidden",2);
 await p.reload();await p.getByRole("heading",{name:"Hidden from Today",exact:true}).waitFor();
 assert.deepEqual((await read()).value.hidden,["first-5k"]);
 await go(p,"app/index.html#progress");
 const filter=p.locator("#progress-program-filter");await filter.waitFor();await filter.selectOption("first-5k");
 assert.equal(await p.locator(".training-progress-results h2").count(),1);
 await p.locator(".training-progress-results h2").waitFor();
 assert.match(await p.locator(".training-progress-results h2").innerText(),/5K/i);
 await select("build-conditioning","main",3);
 const prefs=(await read()).value;assert.equal(prefs.main,"build-conditioning");assert(prefs.other.includes("build-glutes"));assert(prefs.hidden.includes("first-5k"));
 await go(p,"app/index.html#home");await p.getByRole("heading",{name:"Welcome back to BFit",exact:true}).waitFor();
 assert.deepEqual(await getSnapshot(p),expected);
 await go(p,"app/index.html#progress");await p.locator("#progress-program-filter").waitFor();
 return prefs;
}
async function aggregate(name,kind){
 const browser=await kind.launch(),c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:installed?"allow":"block",timezoneId:"America/New_York"});
 try{
  if(!installed)await c.route("**/*",r=>{const u=r.request().url();if(!u.startsWith(base))return r.abort();const f=files.get(new URL(u).pathname.slice(prefix.length));return f?r.fulfill({contentType:mime(new URL(u).pathname),body:f}):r.abort();});
  const p=await c.newPage();p.setDefaultTimeout(10000);
  let cacheBefore=null,requestBefore=0;
  if(installed){
   await local.install(p);
   cacheBefore=await local.cacheFingerprint(p);requestBefore=local.requestCount();
   local.beginOfflineWindow();await c.setOffline(true);
  }else await setup(p);
  let previous=await getSnapshot(p),count=0;
  // Run 5K last: its next-day recovery test advances the civil clock.
  const order=[...cases.filter(x=>x.id!=="first-5k"),...cases.filter(x=>x.id==="first-5k")];
  for(const family of order){
   await family.run(p);await waitIdle(p);
   assert(family.verify(await row(p,family.key)),family.id+" actual native outcome");
   const current=await getSnapshot(p),map=new Map(current.rows);
   for(const [k,raw] of previous.rows)if(nativeKeys.includes(k)&&k!==family.key)assert.equal(map.get(k),raw,"Prior program changed: "+k);
   assert(current.revision>=previous.revision);previous=current;count++;
  }
  await go(p,"app/index.html#progress");await p.locator("#progress-program-filter").waitFor();
  if(installed){
   await p.reload();await p.locator("#progress-program-filter").waitFor();
   assert.deepEqual(await getSnapshot(p),previous,"offline reload preserves all nine exact records");
   const focus=await qualifyInstalledFocus(p,previous);
   console.log(JSON.stringify({audit:"installed-offline-display-preferences",browser:name,explicitMain:true,priorMainRetainedAsOther:true,hiddenProgressAvailable:true,revision:focus.revision,nativeAuthorityUnchanged:true,preferencesDeviceOnly:true}));
   assert.deepEqual(await local.cacheFingerprint(p),cacheBefore,"training does not modify static cache");
   const offlineEvidence=local.finishOfflineWindow();
   const workerOnly=offlineEvidence.attempts.every(x=>x.method==="GET"&&x.path===prefix+"install-worker.js"&&!x.query&&(x.destination==="serviceworker"||x.worker==="script")&&x.blocked);
   console.log(JSON.stringify({audit:"installed-offline-network-boundary",browser:name,observed:local.requestCount()-requestBefore,...offlineEvidence,workerOnly}));
   assert.equal(local.requestCount()-requestBefore,offlineEvidence.attempts.length,"every network attempt accounted for");
   assert.equal(offlineEvidence.served,0,"no network responses while disconnected");
   assert(workerOnly,"unexpected application network attempt during all-nine offline training");
   await c.setOffline(false);local.disconnect(false);
   assert.deepEqual(await getSnapshot(p),previous,"reconnect does not change local authority");
  }
  const snapshot=await getSnapshot(p),native=snapshot.rows.filter(([k])=>nativeKeys.includes(k)),metadata=snapshot.rows.filter(([k])=>!nativeKeys.includes(k));
  assert.equal(native.length,9);assert.deepEqual(new Set(native.map(([k])=>k)),new Set(nativeKeys));
  const proof=await reviewNative(p)(candidate(snapshot));
  const decision=await reviewNineFamilySync(input(candidate(snapshot)),reviewNative(p));
  // Full admitted snapshots can contain local receipts or baseline metadata.
  // Report exact categories, never raw records or receipt IDs. Do not claim an
  // account-review success if the current conservative contract blocks them.
  const categories={baseline:0,receipts:0,safety:0,attempt:0,other:0};
  for(const [k] of metadata){
   if(k==="bfit-fixture-cutover-baseline-v1")categories.baseline++;
   else if(k.startsWith("bfit-fixture-receipt:"))categories.receipts++;
   else if(k.startsWith("bfit-safety-v1:"))categories.safety++;
   else if(k==="bfit-fixture-5k-attempt")categories.attempt++;
   else categories.other++;
  }
  assert(!decision.uploadAuthorized&&!decision.restoreAuthorized&&!decision.trainingAuthorized);
  if(metadata.length)assert.equal(decision.status,"review-required","metadata not silently ignored");
  const localReview=await reviewFreshLocalSource({observation:{status:"ready",snapshot},subject:owner,reviewNative:async s=>reviewNative(p)(candidate(s))});
  assert(!localReview.uploadAuthorized&&!localReview.restoreAuthorized&&!localReview.trainingAuthorized);
  if(installed)assert.equal(localReview.status,"local-candidate-reviewed",localReview.reason||"installed native review must qualify");
  if(localReview.status==="local-candidate-reviewed"){
   assert.equal(localReview.candidate.rows.length,9);assert.deepEqual(new Map(localReview.candidate.rows),new Map(native));
   assert.equal(localReview.retainedLocal.baseline,categories.baseline);assert.equal(localReview.retainedLocal.receipts,categories.receipts);
   const admitted=await reviewNineFamilySync(input(localReview.candidate),reviewNative(p));assert.equal(admitted.status,"nine-family-candidate-reviewed");assert.equal(admitted.recordCount,9);
   let account={subject:owner,tenant:"fixture-aggregate-tenant",epoch:1,verified:true,fresh:true,sessionActive:true,intent:"fixture-first-link",destination:{subject:owner,revision:0,quarantined:false,rows:[]}};
   const link=createInitialNineLink({inspectLocal:async()=>({status:"ready",snapshot:await getSnapshot(p)}),resolveAccount:async()=>account,reviewNative:async s=>reviewNative(p)(candidate(s))});
   const preview=await link.review();assert.equal(preview.status,"initial-consent-preview");assert.equal(preview.preview.recordCount,9);assert.equal(preview.preview.sourceDigest,localReview.sourceDigest);
   const confirmed=await link.confirm({...preview.preview,explicit:true});assert.equal(confirmed.status,"initial-link-evidence-reviewed");assert(!confirmed.uploadAuthorized&&!confirmed.restoreAuthorized);
   const retry=await link.confirm({...preview.preview,explicit:true});assert.equal(retry.status,"review-required");
   const next=await link.review();assert.equal(next.status,"initial-consent-preview");account.destination={subject:owner,revision:1,quarantined:false,rows:localReview.candidate.rows};
   assert.equal((await link.confirm({...next.preview,explicit:true})).status,"review-required");
   assert.deepEqual(await getSnapshot(p),snapshot);
   if(installed){
    account.destination={subject:owner,revision:0,quarantined:false,rows:[]};
    const stale=await link.review();assert.equal(stale.status,"initial-consent-preview");account.sessionActive=false;assert.equal((await link.confirm({...stale.preview,explicit:true})).status,"review-required");account.sessionActive=true;
    const switchPreview=await link.review();assert.equal(switchPreview.status,"initial-consent-preview");account.epoch++;assert.equal((await link.confirm({...switchPreview.preview,explicit:true})).status,"review-required");account.epoch--;
    const explicit=await nativeConsentThroughView(browser,link,{kind:"initial",verifyUnchanged:async()=>assert.deepEqual(await getSnapshot(p),snapshot)});
    assert.deepEqual(explicit.binding,confirmed.binding);assert.deepEqual(await local.cacheFingerprint(p),cacheBefore);
    if(httpDurable){
     const {qualifyDurableInitialHttp}=await import("../combined-qualification/durable-initial-http-fixture.mjs");
     const exported=await qualifyDurableInitialHttp({local,browser,c,p,confirmed:explicit,snapshot,rows:localReview.candidate.rows,cacheBefore,getSnapshot});
     assert.equal(exported.status,"fictional-initial-export");
     assert.deepEqual(new Map(exported.record.payload),new Map(native),"exact HTTP readback feeds second-device review");
     // Do not create a second initial record or use an independently seeded
     // snapshot. Reuse the real first-link HTTP readback as the sole source.
     // The existing private restore and increment adapters remain explicitly
     // fictional, not production network endpoints or active provider policy.
     const destination=await reviewDestination(browser,p,exported,owner);
     assert.deepEqual(await getSnapshot(p),snapshot,"source device unchanged after second-device revision chain");
     assert.deepEqual(await local.cacheFingerprint(p),cacheBefore);
     const lifecycle=JSON.parse(execFileSync("python",["-m","technical.backend.run_combined_native_lifecycle"],{input:JSON.stringify({kind:"fictional-combined-native-lifecycle-v1",initial:exported.record}),encoding:"utf8",timeout:30000,maxBuffer:10*1024*1024}));
     assert.equal(lifecycle.revisions,11);assert.equal(lifecycle.records,9);assert(lifecycle.pausedExportExact&&lifecycle.deletionReviewBlocked&&lifecycle.cloudHistoryPreserved);
     assert.deepEqual(await getSnapshot(p),snapshot,"account lifecycle does not erase local guest records");
     assert.deepEqual(await local.cacheFingerprint(p),cacheBefore);
     if(process.env.BFIT_HOSTED_NATIVE_CAPTURE==="1"){
      assert(httpDurable&&process.env.CI==="true"&&process.env.RUNNER_TEMP&&name==="chromium");
      const payload=JSON.stringify(exported.record.payload);assert(Buffer.byteLength(payload)<=262144);
      writeFileSync(process.env.RUNNER_TEMP+"/bfit-native-qa-rows.json",payload,{flag:"wx",mode:0o600});
      if(process.env.BFIT_SERVER_NATIVE_REVIEW==="1")writeFileSync(process.env.RUNNER_TEMP+"/bfit-native-qa-source.json",JSON.stringify({snapshot,binding:explicit.binding,fixtureNow:await p.evaluate(()=>Date.now())}),{flag:"wx",mode:0o600});
      console.log(JSON.stringify({audit:"native-provider-input-captured",records:9,bytes:Buffer.byteLength(payload),sha256:digest(payload),fictional:true}));
     }
     console.log(JSON.stringify({audit:"combined-native-account-lifecycle",...lifecycle,originalDeviceAndCacheExact:true}));
     console.log(JSON.stringify({audit:"combined-http-to-restored-increment-chain",initialRevision:1,finalRevision:11,records:9,additionalBlobs:10,sourceAuthorityAndCacheExact:true,...destination,scope:"HTTP first link; private intercepted restore and CI-only PostgreSQL increments; no live provider"}));
    }
    console.log(JSON.stringify({audit:"installed-offline-nine-native-consent",browser:name,programs:count,records:native.length,offlineReload:true,reconnectUnchanged:true,expiredSessionDenied:true,changedEpochDenied:true,explicitConsent:true,cacheUnchanged:true,uploadAuthorized:false,releaseAdmission:false}));
   }
   if(durable){
    account.destination={subject:owner,revision:0,quarantined:false,rows:[]};
    const viewConfirmed=await nativeConsentThroughView(browser,link,{kind:"initial",verifyUnchanged:async()=>assert.deepEqual(await getSnapshot(p),snapshot)});
    assert.deepEqual(viewConfirmed.binding,confirmed.binding);
    console.log(JSON.stringify({audit:"actual-native-initial-consent-view",records:9,explicitConsent:true,cancelRetained:true,sourceUnchanged:true,uploadAuthorized:false}));
    const exported=JSON.parse(execFileSync("python",["-m","technical.backend.run_actual_native_initial_roundtrip"],{input:JSON.stringify({kind:"fictional-native-roundtrip-v1",binding:confirmed.binding,snapshot,rows:localReview.candidate.rows}),encoding:"utf8",timeout:30000,maxBuffer:10*1024*1024}));
    assert.deepEqual(new Map(exported.record.payload),new Map(native),"durable readback exact all-nine records");
    const destination=await reviewDestination(browser,p,exported,owner);
    assert.deepEqual(await getSnapshot(p),snapshot,"original device unchanged");
    console.log(JSON.stringify({audit:"native-durable-roundtrip",browser:name,records:exported.record.payload.length,revision:exported.record.revision,...destination,scope:"fictional native UI to local PostgreSQL to isolated second-browser candidate review"}));
   }
   console.log(JSON.stringify({audit:"aggregate-initial-link",browser:name,records:confirmed.binding.recordCount,retainedLocal:confirmed.binding.retainedLocal,status:confirmed.status,nonemptyDestinationDenied:true,sourceUnchanged:true,uploadAuthorized:false}));

  }
  console.log(JSON.stringify({audit:"aggregate-local-source-classification",browser:name,status:localReview.status,reason:localReview.reason,retainedLocal:localReview.retainedLocal,scope:"local review only"}));
  const before=await getSnapshot(p);
  const dashboard=await p.evaluate(async()=>{const d=await import("/bfit/app/app/training-dashboard.mjs");return d.readDashboard(indexedDB);});
  assert.equal(dashboard.view.items.length,9);assert.deepEqual(await getSnapshot(p),before);
  console.log(JSON.stringify({audit:"single-context-nine-native-programs",browser:name,programs:count,nativeRows:native.length,metadata:categories,revision:snapshot.revision,bytes:Buffer.byteLength(JSON.stringify(snapshot)),native:proof.native.guides.map(g=>({guide:g.guide,status:g.status,safety:g.safety,interrupted:g.interrupted})),routines:proof.routines.records.map(g=>({key:g.key,status:g.semanticStatus,interrupted:g.interrupted,recoveryRequired:g.recoveryRequired})),decision:decision.status,scope:"actual local guest aggregate; no upload or restore"}));
 }finally{await c.close();await browser.close();}
}
let checks=0,accountChecks=0,failures=[],passed=[];
// Full individual replay remains in the independent three-browser job.
// Durable roundtrip covers all nine together, without repeating the 9 isolated runs.
if(!durable&&!installed)for(const [name,kind] of Object.entries(subsetOnly?{chromium}:{chromium,firefox,webkit})){
 const browser=await kind.launch();
 try{for(const family of subsetOnly?cases.filter(c=>c.id==="first-push-up"):cases){
  const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block",timezoneId:"America/New_York"});
  try{await c.route("**/*",r=>{const u=r.request().url();if(!u.startsWith(base))return r.abort();const f=files.get(new URL(u).pathname.slice(prefix.length));return f?r.fulfill({contentType:mime(new URL(u).pathname),body:f}):r.abort();});
  const p=await c.newPage();p.setDefaultTimeout(8000);
  await setup(p);await family.run(p);
  const observed=await row(p,family.key);
  if(!family.verify(observed)){
   console.log(JSON.stringify({browser:name,family:family.id,debug:{exists:!!observed,historyLength:observed?.history?.length,profile:!!observed?.profile,planPaused:observed?.plan?.paused,paused:observed?.paused,recheck:observed?.recheck,firstSet:!!observed?.firstSet,reason:observed?.reason||observed?.plan?.reason,location:new URL(p.url()).hash,visibleStatus:(await p.locator('[role="status"],[role="alert"],#message,#msg').allTextContents()).slice(0,8)}}));
   throw Error("Native save outcome did not match expected recorded session");
  }checks++;
  await go(p,"app/index.html#progress");await p.locator("#progress-program-filter").waitFor();await p.locator("#progress-program-filter").selectOption(family.id);
  const read=await p.evaluate(async id=>{const a=await import("/bfit/app/runtime/common-transaction.fixture.mjs"),d=await import("/bfit/app/app/training-dashboard.mjs"),before=await a.inspectFixture(indexedDB),v=await d.readDashboard(indexedDB),after=await a.inspectFixture(indexedDB);return {item:v.view.items.find(x=>x.id===id),unchanged:JSON.stringify(before.snapshot)===JSON.stringify(after.snapshot)};},family.id);
  assert(family.status.includes(read.item.status),"native classification: "+read.item.status);checks++;
  if(family.metric){assert.equal(read.item.metrics.find(x=>x.unit===family.metric[0])?.value||0,family.metric[1],"typed metric");checks++;}
  assert(read.unchanged,"dashboard read preserves bytes");checks++;
  if(family.id==="first-pistol-squat"){assert(read.item.history.entries.some(x=>x.label==="Completed workout"),"pistol completed history");checks++;}
  if(family.id==="first-5k"){assert(read.item.history.entries.some(x=>x.label==="Saved running or walking entry")&&!read.item.history.entries.some(x=>x.label==="Completed running or walking session"),"shortened running record not promoted");checks++;}
  if(family.id==="build-conditioning"){assert.equal(read.item.metrics.find(x=>x.unit==="scheduled-session-entries")?.value,1,"scheduled record independent of outside activity");checks++;assert(read.item.history.entries.some(x=>x.label==="Outside activity")&&read.item.history.entries.some(x=>x.label==="Recorded session"),"two distinct history records");checks++;}
  if(family.id==="first-push-up"){assert(read.item.history.entries.some(x=>x.label==="Starting check")&&read.item.history.entries.some(x=>x.label==="Saved practice"),"starting check and completed record separate");checks++;}
  if(family.id==="weekend-warrior"){assert(read.item.history.entries.some(x=>x.label==="Completed session"),"native completed session displayed");checks++;}
  assert(read.item.started===true||read.item.status==="review-next-step","saved training recognized");checks++;
  assert.equal(await p.locator(".training-progress-results section").count(),1);checks++;
  assert.equal(await p.locator(".training-progress-results h2").innerText(),read.item.title);checks++;
  // Native authority only, never project away unknown or safety records.
  const snapshot=await getSnapshot(p),s=candidate(snapshot),verify=reviewNative(p),proof=await verify(s);
  if(subsetOnly){
   const {reviewCustomerNativeSource}=await import("../provider-sandbox/customer-native-source-subset-review.mjs");
   const {pathToFileURL}=await import("node:url");
   const {join}=await import("node:path");
   const {createRequestSnapshotReview}=await import(pathToFileURL(join(process.env.RUNNER_TEMP,"bfit-request-clock-native-review-candidate","review.mjs")).href);
   const subject="11111111-1111-4111-8111-111111111111";
   const clock=await p.evaluate(()=>Date.now());
   const review=createRequestSnapshotReview(clock).reviewNative;
   const inspect=source=>reviewCustomerNativeSource({subject,snapshot:source,reviewNative:review});
   const result=await inspect(snapshot);
   assert.equal(result.status,"source-subset-reviewed","actual single-program source must qualify");
   const expected=snapshot.rows.filter(([k])=>nativeKeys.includes(k)).sort(([a],[b])=>a<b?-1:a>b?1:0);
   assert.equal(result.recordCount,expected.length);assert(expected.length>=1&&expected.length<9);assert(expected.some(([k])=>k===family.key));
   assert.equal(result.releaseAdmission,false);assert.equal(result.uploadAuthorized,false);
   // The actual guest app may initialize a second record as part of its
   // navigation. Never discard it from the full source. Test a separate
   // explicitly constructed one-row semantic fixture, not a device export.
   const one={...snapshot,rows:snapshot.rows.filter(([k])=>!nativeKeys.includes(k)||k===family.key)};
   const oneResult=await inspect(one);
   assert.equal(oneResult.status,"source-subset-reviewed");assert.equal(oneResult.recordCount,1);
   assert.deepEqual(JSON.parse(oneResult.nextRaw),expected.filter(([k])=>k===family.key));
   console.log(JSON.stringify({audit:"single-program-actual-source-inventory",observedKeys:expected.map(([k])=>k),oneRowSemanticFixture:true}));
   assert.deepEqual(JSON.parse(result.nextRaw),expected);
   assert.equal(result.nextDigest,digest(result.nextRaw));
   assert.equal(result.sourceDigest,digest(JSON.stringify({schema:1,revision:snapshot.revision,quarantined:false,rows:snapshot.rows.slice().sort(([a],[b])=>a<b?-1:a>b?1:0)})));
   const bad=structuredClone(snapshot);bad.rows.find(([k])=>k===family.key)[1]="null";
   for(const x of [bad,{...snapshot,quarantined:true},{...snapshot,rows:[...snapshot.rows,["bfit-safety-v1:build-mobility","{}"]]},{...snapshot,rows:[...snapshot.rows,["unknown-record","{}"]]},{...snapshot,rows:[...snapshot.rows,expected[0]]},{...snapshot,rows:snapshot.rows.filter(([k])=>!nativeKeys.includes(k))},{...snapshot,rows:snapshot.rows.filter(([k])=>k!=="bfit-fixture-cutover-baseline-v1")}])assert.equal((await inspect(x)).status,"review-required");
   assert.deepEqual(await getSnapshot(p),snapshot);
   // Actual second push-up workout, then independent replay from sealed
   // extracted native strength functions (not a caller-provided verdict).
   await replay_first_push_up(p,snapshot,base,name);
   const nextSnapshot=await getSnapshot(p),nextClock=await p.evaluate(()=>Date.now());
   const nextReview=createRequestSnapshotReview(nextClock).reviewNative;
   const nextProof=await reviewCustomerNativeSource({subject,snapshot:nextSnapshot,reviewNative:nextReview});
   assert.equal(nextProof.status,"source-subset-reviewed");
   const oldRows=new Map(JSON.parse(result.nextRaw)),newRows=new Map(JSON.parse(nextProof.nextRaw));
   assert.equal(newRows.size,oldRows.size);
   assert.deepEqual([...newRows.keys()].filter(k=>newRows.get(k)!==oldRows.get(k)),[family.key]);
   const {replayStrength}=await import(pathToFileURL(join(process.env.RUNNER_TEMP,"bfit-portable-increment-replay-candidate","strength-replay.mjs")).href);
   const prior=oldRows.get(family.key),next=newRows.get(family.key);
   const independent=({prior,entry})=>replayStrength(family.key,prior,entry,nextClock);
   const checkTransition=v=>reviewMilestoneTransition({key:family.key,prior,next:v,replayNative:independent,fictional:true});
   assert.equal((await checkTransition(next)).status,"milestone-transition-reviewed");
   const tampered=JSON.parse(next);tampered.plan.targets[0]++;
   assert.equal((await checkTransition(JSON.stringify(tampered))).status,"review-required");
   assert.deepEqual(await getSnapshot(p),nextSnapshot);
   const transition={key:family.key,priorRaw:result.nextRaw,nextRaw:nextProof.nextRaw,sourceDigest:nextProof.sourceDigest};
   console.log("BFIT_CUSTOMER_ACTUAL_STRENGTH_TRANSITION_PASS; independent_replay=true; hosted=false");
   // Start an additional program on the same actual guest device. Preserve
   // both already-observed strength rows; no fabricated initialization.
   const additional=cases.find(c=>c.id==="weekend-warrior");
   assert(additional&&!newRows.has(additional.key));
   await additional.run(p);
   const additionSnapshot=await getSnapshot(p),additionClock=await p.evaluate(()=>Date.now());
   const additionProof=await reviewCustomerNativeSource({subject,snapshot:additionSnapshot,reviewNative:createRequestSnapshotReview(additionClock).reviewNative});
   assert.equal(additionProof.status,"source-subset-reviewed");
   const addedRows=new Map(JSON.parse(additionProof.nextRaw));
   assert.equal(addedRows.size,newRows.size+1);
   assert([...newRows].every(([k,v])=>addedRows.get(k)===v));
   assert.deepEqual([...addedRows.keys()].filter(k=>!newRows.has(k)),[additional.key]);
   assert(additional.verify(JSON.parse(addedRows.get(additional.key))));
   const addedRecord=JSON.parse(addedRows.get(additional.key));
   assert.equal(Object.values(addedRecord.logs).filter(x=>x.done===true).length,1);
   // Actual native source + semantic validator, not general proof of
   // arbitrary new-family history or provenance.
   const corruptAddition=structuredClone(additionSnapshot);
   corruptAddition.rows.find(([k])=>k===additional.key)[1]="null";
   assert.equal((await reviewCustomerNativeSource({subject,snapshot:corruptAddition,reviewNative:createRequestSnapshotReview(additionClock).reviewNative})).status,"review-required");
   assert.deepEqual(await getSnapshot(p),additionSnapshot);
   const addition={snapshot:additionSnapshot,proof:additionProof,transition:{key:additional.key,priorRaw:nextProof.nextRaw,nextRaw:additionProof.nextRaw,sourceDigest:additionProof.sourceDigest}};
   console.log("BFIT_CUSTOMER_ACTUAL_ADDITIONAL_PROGRAM_SOURCE_PASS; existing_rows_exact=true; native_source=weekend_warrior; hosted=false");
   const {prepareInitialLink,prepareIncrement}=await import("../provider-sandbox/customer-edge-review-binder.mjs");
   const t=1797010000,claims={sub:subject,session_id:"44444444-4444-4444-8444-444444444444",iss:"https://plymigufepnnlzgybpuh.supabase.co/auth/v1",aud:"authenticated",role:"authenticated",is_anonymous:false,iat:t-1,exp:t+240};
   const consentFor=proof=>({subject,session:claims.session_id,account:"33333333-3333-4333-8333-333333333333",request:"55555555-5555-4555-8555-555555555555",identityRevision:2,consentRevision:1,epoch:2,sourceRevision:proof.sourceRevision,sourceDigest:proof.sourceDigest,nextDigest:proof.nextDigest,explicit:true});
   const sourceWorker=at=>async (who,source)=>reviewCustomerNativeSource({subject:who,snapshot:JSON.parse(source),reviewNative:createRequestSnapshotReview(at).reviewNative});
   let now=t;
   const initialArgs={claims,consent:consentFor(result),sourceJson:JSON.stringify(snapshot),reviewNative:sourceWorker(clock),clock:()=>now};
   const linked=await prepareInitialLink(initialArgs);
   const ev=command=>JSON.stringify({subject,session:claims.session_id,review:command.review});
   assert(linked.reviewExact(ev(linked.command)));assert.equal(linked.command.review.nextRaw,result.nextRaw);
   assert(!linked.reviewExact(ev({...linked.command,review:{...linked.command.review,explicit:false}})));
   for(const bad of [{...initialArgs,consent:{...initialArgs.consent,sourceDigest:"0".repeat(64)}},{...initialArgs,sourceJson:JSON.stringify(snapshot).replace('"schema":1','"schema":1,"schema":1')},{...initialArgs,reviewNative:async()=>({...result,uploadAuthorized:true})}])await assert.rejects(()=>prepareInitialLink(bad));
   const history={status:"history-integrity-verified",revision:1,digest:result.nextDigest,rows:JSON.parse(result.nextRaw),semanticVerified:false,restoreAuthorized:false,releaseAdmission:false};
   const transitionWorker=async (e,source)=>{
    const v=JSON.parse(e),reviewed=await sourceWorker(nextClock)(subject,source);
    if(v.key!==family.key||v.priorRaw!==result.nextRaw||v.nextRaw!==reviewed.nextRaw||v.sourceDigest!==reviewed.sourceDigest)return false;
    return (await checkTransition(new Map(JSON.parse(v.nextRaw)).get(v.key))).status==="milestone-transition-reviewed";
   };
   const incArgs={claims,consent:{...consentFor(nextProof),operation:"increment",baseRevision:1,baseDigest:result.nextDigest},sourceJson:JSON.stringify(nextSnapshot),readHistory:async()=>history,reviewNative:sourceWorker(nextClock),reviewTransition:transitionWorker,clock:()=>now};
   const incBound=await prepareIncrement(incArgs);
   assert(incBound.reviewExact(ev(incBound.command)));assert.equal(incBound.command.review.nextRaw,nextProof.nextRaw);
   for(const bad of [{...incArgs,readHistory:async()=>({...history,revision:2})},{...incArgs,reviewTransition:async()=>false},{...incArgs,consent:{...incArgs.consent,operation:"add-family"}}])await assert.rejects(()=>prepareIncrement(bad));
   now=t+60;assert(!linked.reviewExact(ev(linked.command)));assert(!incBound.reviewExact(ev(incBound.command)));
   console.log("BFIT_CUSTOMER_EDGE_REVIEW_BINDER_PASS; actual_browser_source=true; independent_strength_replay=true; denials=9; hosted=false");
   for(const packet of [{snapshot,proof:result,fixtureClock:clock,increment:{snapshot:nextSnapshot,proof:nextProof,transition,fixtureClock:nextClock},addition:{...addition,fixtureClock:additionClock}},{snapshot:one,proof:oneResult,fixtureClock:clock}]){
    const out=execFileSync("python3",["-m","technical.backend.check_customer_initial_link_review"],{input:JSON.stringify(packet),encoding:"utf8",timeout:15000,maxBuffer:65536});
    assert(out.includes("BFIT_CUSTOMER_INITIAL_LINK_BINDING_PASS;"));console.log(out.trim());
   }
   if(process.env.BFIT_CUSTOMER_SUBSET_SQL==="1"){
    const packet={snapshot,proof:result,fixtureClock:clock,increment:{snapshot:nextSnapshot,proof:nextProof,transition,fixtureClock:nextClock},addition:{...addition,fixtureClock:additionClock}};
    const out=execFileSync("python3",["-m","technical.backend.check_customer_service_dedicated_lanes"],{input:JSON.stringify(packet),encoding:"utf8",timeout:210000,maxBuffer:65536});
    assert(out.includes("BFIT_CUSTOMER_SERVICE_DEDICATED_LANES_PASS;"));console.log(out.trim());
   }
   console.log("BFIT_CUSTOMER_SINGLE_PROGRAM_SOURCE_PASS; browser=chromium; actual_native=true; one_row_fixture=true; denials=7; releaseAdmission=false");
   passed.push(name+":"+family.id);continue;
  }
  const actual=await reviewNineFamilySync(input(s),verify);
  const needsReview=s.rows.some(([k])=>!nativeKeys.includes(k))||proof.native.attempt!=="absent"||proof.native.guides.some(g=>g.safety!=="no-recorded-hold"||g.interrupted||!["native-valid","absent"].includes(g.status))||proof.routines.records.some(g=>g.recoveryRequired||g.interrupted||!["semantic-checks-passed","absent"].includes(g.semanticStatus));
  assert.equal(actual.status,needsReview?"review-required":"nine-family-candidate-reviewed","actual native proof parity");accountChecks++;
  assert(!actual.uploadAuthorized&&!actual.restoreAuthorized&&!actual.applyAuthorized&&!actual.trainingAuthorized,"no authority granted");accountChecks++;
  if(!needsReview){assert.deepEqual(new Map(actual.rows),new Map(s.rows),"unchanged native rows");assert.equal(actual.validatorCalls,1,"identical snapshot validated once");accountChecks+=2;}
  const foreign=input(s);foreign.remote.subject="fixture-different";let invoked=0;
  const denied=await reviewNineFamilySync(foreign,async x=>{invoked++;return verify(x);});assert.equal(denied.status,"review-required");assert.equal(invoked,0,"wrong subject denied before validation");accountChecks+=2;
  // Real preference save in the guest app must not alter native snapshot or review candidate.
  await go(p,"app/index.html#today");await p.locator(".training-management summary").click();await p.getByRole("combobox",{name:"Training guide",exact:true}).selectOption(family.id);await p.getByRole("combobox",{name:"Show this guide as",exact:true}).selectOption("hidden");await btn(p,"Save training choice").click();await p.getByRole("heading",{name:"Hidden from Today",exact:true}).waitFor();
  assert.deepEqual(await getSnapshot(p),snapshot,"display preferences are not native training rows");accountChecks++;
  const prefs=await p.evaluate(async()=>{const d=await import("/bfit/app/app/training-focus-store.mjs");return d.readFocus(indexedDB);});assert(prefs.value.hidden.includes(family.id),"real preference saved separately");accountChecks++;
  const second=await reviewNineFamilySync(input(candidate(await getSnapshot(p))),verify);assert.deepEqual(second,actual,"preference cannot change sync review");accountChecks++;
  if(family.id==="first-push-up"){await replay_first_push_up(p,snapshot,base,name);accountChecks+=6;}
  if(family.id==="first-pull-up"){await replay_first_pull_up(p,snapshot,base,name);accountChecks+=5;}
  if(family.id==="first-pistol-squat"){await replay_first_pistol_squat(p,snapshot,base,name);accountChecks+=2;}
  passed.push(name+":"+family.id);console.log(JSON.stringify({browser:name,family:family.id,status:"pass",classification:read.item.status,metrics:read.item.metrics}));
  }catch(e){failures.push({browser:name,family:family.id,error:String(e).slice(0,600)});console.log(JSON.stringify({browser:name,family:family.id,status:"fail",error:String(e).slice(0,600)}));}
  finally{await c.close();}
 }}finally{await browser.close();}
}
console.log(JSON.stringify({checks,accountChecks,passed,failures,scope:"exact Release 2 native UI and account review boundary; no provider, upload or restore"}));assert.equal(failures.length,0);
if(subsetOnly)assert.deepEqual(passed,["chromium:first-push-up"]);
else try{for(const [name,kind] of Object.entries(durable||httpDurable?{chromium}:{chromium,firefox,webkit}))await aggregate(name,kind);}finally{if(local)await local.close();}
