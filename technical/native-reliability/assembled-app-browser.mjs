// One assembled app, actual native controllers and one shared fictional database.
import assert from "node:assert/strict";
import {chromium,firefox,webkit} from "playwright";
const base="http://127.0.0.1:8765",app=base+"/app-assembled/app/index.html";
const read=p=>p.evaluate(async()=>{const {exportFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");return exportFixture(indexedDB,true);});
const row=(e,k)=>JSON.parse(e.snapshot.rows.find(([id])=>id===k)?.[1]??"null");
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
let checks=0;const check=(v,n)=>{assert(v,n);checks++};
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:"UTC"});
  await ctx.route("**/*",r=>r.request().url().startsWith(base+"/")?r.continue():r.abort());
  const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(String(e)));
  await p.clock.install({time:new Date("2026-12-07T12:00:00Z")});await p.goto(app);
  await p.getByRole("button",{name:"Initialize fictional app records",exact:true}).click();
  await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  let empty=await read(p);check(empty.snapshot.revision===0&&empty.snapshot.rows.length===2,engine+" atomic empty initialization");
  check(row(empty,"bfit-first-pushup-v1").profile===null&&row(empty,"bfit-first-pullup-v1").profile===null,engine+" no automatic enrollment");
  for(const tab of ["Train","Progress","Learn","More","Today"]){await p.getByRole("button",{name:tab,exact:true}).click();await p.getByRole("heading",{name:tab,exact:true}).waitFor();}
  check(same(empty,await read(p)),engine+" shell tabs read-only");
  await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).click();
  await p.locator("#setupForm").waitFor();
  check(await p.locator('script[src="../../shared/guide-navigation.js"]').count()===1,engine+" current main navigation retained");
  await p.locator("#pain").selectOption("no");await p.locator("#height").selectOption("Wall");
  await p.getByRole("button",{name:"Continue to movement check",exact:true}).click();
  await p.getByText("Starting check saved. No workout completion counted.",{exact:true}).waitFor();
  await p.locator("#checkReps").fill("2");await p.locator("#checkResult").selectOption("manageable");
  await p.getByRole("button",{name:"Record check",exact:true}).click();await p.getByText("Starting check saved. No workout completion counted.",{exact:true}).waitFor();
  await p.getByRole("button",{name:"Use this surface",exact:true}).click();await p.getByText("Starting check saved. No workout completion counted.",{exact:true}).waitFor();
  await p.locator("#logForm").getByRole("button",{name:"Save session",exact:true}).waitFor();
  let e=await read(p);check(row(e,"bfit-first-pushup-v1").history.length===0&&same(row(e,"bfit-first-pushup-v1").plan.targets,[2,2]),engine+" actual native starting targets");
  await p.locator("#rep1").fill("1");await p.locator("#sessionNote").fill("Fictional app draft");
  await p.clock.runFor(900);await p.locator("#automaticDraftStatus").filter({hasText:"Unfinished entries saved."}).waitFor();
  await p.getByRole("link",{name:"Back to BFit app",exact:true}).click();
  await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).click();await p.locator("#logForm").waitFor();
  check(await p.locator("#sessionNote").inputValue()==="Fictional app draft"&&await p.locator("#rep1").inputValue()==="1",engine+" draft persists across actual app navigation");
  await p.locator("#rep1").fill("2");await p.locator("#recovery").selectOption("ready");
  await p.locator('#logForm input[name="effortChoice"][value="manageable"]').check();await p.locator('#logForm input[name="logPainChoice"][value="no"]').check();
  await p.locator("#logForm").getByRole("button",{name:"Save session",exact:true}).click();await p.getByText("Session saved. Saved on this device.",{exact:true}).waitFor();
  e=await read(p);check(row(e,"bfit-first-pushup-v1").history.length===1,engine+" one native workout");
  check(row(e,"bfit-first-pullup-v1").history.length===0,engine+" no unrelated history mutation");
  check(await p.getByRole("button",{name:"Recheck my starting point",exact:true}).isDisabled(),engine+" same-day push-up reassessment refused");
  await p.getByRole("link",{name:"Back to BFit app",exact:true}).click();
  await p.getByRole("button",{name:"Progress",exact:true}).click();await p.getByRole("heading",{name:"Progress",exact:true}).waitFor();
  check(await p.getByText("1 recorded session · Native training record available",{exact:true}).count()===1,engine+" shell reflects confirmed record");
  await p.getByRole("button",{name:"Train",exact:true}).click();
  await p.getByRole("link",{name:"Open Your First Pull-Up",exact:true}).click();await p.locator("#setup").waitFor();
  check(row(await read(p),"bfit-first-pullup-v1").profile===null,engine+" pull-up setup available without enrollment");
  // Exercise the second strength guide in the same assembled app, not a separate authority.
  const radio=(form,name,value)=>p.locator(form+' input[name="'+name+'"][value="'+value+'"]').check();
  await radio("#setup","method","machine");await p.locator("#setting").fill("70 lb assistance");await radio("#setup","mode","solo");await radio("#setup","days","2");await radio("#setup","pain","no");
  await p.getByRole("button",{name:"Continue to movement check",exact:true}).click();
  await p.getByText("Starting check saved. No workout completion counted.",{exact:true}).waitFor();
  await p.locator("#checkReps").fill("3");await radio("#check","effort","steady");await radio("#check","pain","no");
  await p.getByRole("button",{name:"Save my starting check",exact:true}).click();
  await p.getByText("Starting check saved. No workout completion counted.",{exact:true}).waitFor();
  await p.locator("#workout").waitFor();
  const pullStart=row(await read(p),"bfit-first-pullup-v1");
  check(pullStart.profile!==null&&pullStart.history.length===0&&same(pullStart.targets,[3,3]),engine+" actual pull-up starting profile without workout credit");
  await p.locator("#r2").fill("1");await p.locator("#note").fill("Fictional pull-up app draft");
  await p.clock.runFor(900);await p.locator("#automaticDraftStatus").filter({hasText:"Unfinished entries saved."}).waitFor();
  await p.getByRole("link",{name:"Back to BFit app",exact:true}).click();
  await p.getByRole("link",{name:"Open Your First Pull-Up",exact:true}).click();await p.locator("#workout").waitFor();
  check(await p.locator("#r2").inputValue()==="1"&&await p.locator("#note").inputValue()==="Fictional pull-up app draft",engine+" pull-up draft survives app navigation");
  check(row(await read(p),"bfit-first-pullup-v1").history.length===0,engine+" draft never counts as completed session");
  await p.locator("#r2").fill("3");
  if(await p.locator('#workout input[type="radio"][name="lowerings"][value="0"]').count())await radio("#workout","lowerings","0");
  await radio("#workout","effort","steady");await radio("#workout","recovery","ready");await radio("#workout","pain","no");await radio("#workout","changed","no");
  await p.locator("#workout").getByRole("button",{name:"Save session",exact:true}).click();
  await p.getByText("Session saved. Saved on this device.",{exact:true}).waitFor();
  const pullDone=await read(p);
  check(row(pullDone,"bfit-first-pullup-v1").history.length===1,engine+" one confirmed pull-up workout");
  check(row(pullDone,"bfit-first-pushup-v1").history.length===1,engine+" pull-up workout preserves push-up history");
  check(await p.getByRole("button",{name:"Recheck my starting point",exact:true}).isDisabled(),engine+" same-day pull-up reassessment refused");
  await p.getByRole("link",{name:"Back to BFit app",exact:true}).click();await p.getByRole("button",{name:"Progress",exact:true}).click();
  await p.getByRole("heading",{name:"Progress",exact:true}).waitFor();
  check(await p.getByText("1 recorded session · Native training record available",{exact:true}).count()===2,engine+" progress reflects both confirmed strength records");
  await p.getByRole("button",{name:"Train",exact:true}).click();
  await p.getByRole("link",{name:"Open Your First Pull-Up",exact:true}).click();
  await p.getByRole("link",{name:"Back to BFit app",exact:true}).waitFor();
  await p.getByRole("link",{name:"Back to BFit app",exact:true}).click();
  await p.getByRole("link",{name:"Open Your First Pistol Squat",exact:true}).click();
  await p.getByText("You have no confirmed personal routine yet.",{exact:true}).waitFor();check(row(await read(p),"bfit-first-pistol-squat-v1")===null,engine+" Pistol shared authority empty");
  await p.getByRole("link",{name:"Back to BFit app",exact:true}).click();await p.getByRole("link",{name:"Open Your First 5K",exact:true}).click();
  await p.locator("#walk").selectOption("5");await p.locator("#days").selectOption("2");await p.locator("#ready").check();await p.locator("#intake button").click();
  await p.locator("#pre").waitFor();await p.getByText("Saved on this device.",{exact:true}).waitFor();
  check(row(await read(p),"bfit-first-5k-dev-v1").state.history.length===0,engine+" native 5K intake on same authority");
  // Ordinary return from an actual recorded workout and a 28+ day break, no seeded history.
  const runKey="bfit-first-5k-dev-v1";
  await p.locator("#recovery").selectOption("normal");await p.locator("#symptoms").selectOption("none");
  await p.getByRole("button",{name:"Show my workout",exact:true}).click();await p.locator("#workout").waitFor();await p.getByText("Saved on this device.",{exact:true}).waitFor();
  await p.getByText("Sound and screen options",{exact:true}).click();
  await p.locator("#sound").uncheck();await p.locator("#awake").uncheck();
  await p.locator("#start").click();await p.locator("#timerState").filter({hasText:"Timer running"}).waitFor();
  await p.clock.runFor(1200);
  let observed;for(let i=0;i<50;i++){observed=row(await read(p),runKey);if(observed.active.actual.reduce((a,b)=>a+b,0)>0)break;await p.waitForTimeout(20);}
  check(observed.active.actual.reduce((a,b)=>a+b,0)>0,engine+" actual elapsed checkpoint");
  await p.locator("#pause").click();await p.getByText("Timer paused. Confirmed elapsed time is kept.",{exact:true}).waitFor();
  await p.locator("#finish").click();await p.locator("#logging").waitFor();await p.getByText("Saved on this device.",{exact:true}).waitFor();
  await p.locator("#effort").selectOption("incomplete");await p.locator("#postSymptoms").selectOption("none");
  await p.getByRole("button",{name:"Save workout",exact:true}).click();await p.locator("#pending").waitFor();await p.getByText("Saved on this device.",{exact:true}).waitFor();
  check(row(await read(p),runKey).state.history.length===0,engine+" pending partial workout not credited early");
  await p.clock.setSystemTime(new Date("2026-12-08T12:00:00Z"));await p.reload();await p.locator("#pending").waitFor();
  await p.locator("#nextRecovery").selectOption("normal");await p.locator("#nextSymptoms").selectOption("none");
  await p.getByRole("button",{name:"Confirm recovery",exact:true}).click();await p.getByText("Saved on this device.",{exact:true}).waitFor();
  if(process.env.BFIT_STRENGTH_RUN_CAPTURE&&engine==="chromium"){
   const {writeFileSync}=await import("node:fs");
   const e=await read(p);
   const keys=new Set(["bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-5k-dev-v1"]);
   writeFileSync(process.env.BFIT_STRENGTH_RUN_CAPTURE,JSON.stringify(e.snapshot.rows.filter(([k])=>keys.has(k))));
   if(process.env.BFIT_SYNC_CAPTURE_ONLY==="1"){await ctx.close();console.log("Native capture complete");break;}
  }
  const beforeBreak=row(await read(p),runKey);
  check(beforeBreak.state.history.length===1&&!beforeBreak.state.history[0].completed&&!beforeBreak.pending,engine+" confirmed partial history retained");
  await p.getByRole("link",{name:"Back to BFit app",exact:true}).click();
  await p.clock.setSystemTime(new Date("2027-01-08T12:00:00Z"));
  await p.getByRole("link",{name:"Open Your First 5K",exact:true}).click();await p.locator("#pre").waitFor();
  await p.locator("#recovery").selectOption("normal");await p.locator("#symptoms").selectOption("none");
  await p.getByRole("button",{name:"Show my workout",exact:true}).click();await p.locator("#reentryPanel").waitFor();
  const needs=row(await read(p),runKey);
  check(needs.state.reentryNeeded&&!needs.active&&!needs.pending,engine+" actual break requires reassessment instead of workout");
  check(same(needs.state.history,beforeBreak.state.history),engine+" break does not erase history");
  await p.locator("#reentryWalk").selectOption("5");
  const heldBefore=await read(p);
  await p.getByRole("button",{name:"Rebuild my starting plan",exact:true}).click();
  check(same(heldBefore,await read(p)),engine+" no readiness confirmation no change");
  await p.locator("#reentryReady").check();await p.getByRole("button",{name:"Rebuild my starting plan",exact:true}).click();
  await p.getByText("Your starting plan is ready. Your previous training remains saved.",{exact:true}).waitFor();
  const rebuilt=row(await read(p),runKey);
  check(!rebuilt.state.reentryNeeded&&rebuilt.state.reentrySelfReported&&!rebuilt.state.clearanceSelfReported,engine+" ordinary restart is not clinical return");
  check(same(rebuilt.state.history,beforeBreak.state.history)&&!rebuilt.active&&!rebuilt.pending,engine+" reassessment preserves history without automatic workout");
  await p.reload();await p.locator("#pre").waitFor();
  check(same(rebuilt,row(await read(p),runKey)),engine+" reassessed native state survives reload");
  await p.locator("#symptoms").selectOption("unsure");await p.locator("#painConfirm").waitFor();
  await p.getByText("Safety concern and interrupted work recorded. Training remains stopped.",{exact:true}).waitFor();
  await p.getByRole("link",{name:"Back to BFit app",exact:true}).click();
  await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).waitFor();
  check(await p.getByText("Training paused — review the originating safety concern.",{exact:true}).count()===4,engine+" broad hold reflected across all four guides");
  e=await read(p);check(row(e,"bfit-first-pushup-v1").history.length===1&&row(e,"bfit-first-5k-dev-v1").state.history.length===1,engine+" hold preserves unrelated history");
  await p.getByRole("link",{name:"Open Your First Push-Up",exact:true}).click();await p.getByRole("heading",{name:"Training paused for safety",exact:true}).waitFor();
  check(await p.getByRole("button",{name:"Save session",exact:true}).count()===0,engine+" native strength cannot bypass shared hold");
  // Resolve the original hold through its own native route, not through a global bypass.
  const held=await read(p);
  await p.getByRole("link",{name:"Back to BFit app",exact:true}).click();
  await p.getByRole("link",{name:"Open Your First 5K",exact:true}).click();await p.locator("#painConfirm").waitFor();
  await p.locator("#ackPain").click();await p.locator("#returnPanel").waitFor();
  const acknowledged=await read(p);
  check(row(acknowledged,runKey).state.paused&&row(acknowledged,runKey).state.safetyAcknowledged,engine+" acknowledgement does not clear hold");
  await p.locator("#cleared").check();await p.locator("#symptomFree").check();await p.locator("#returnWalk").selectOption("5");
  await p.getByRole("button",{name:"Find my new starting point",exact:true}).click();
  await p.getByText("Keep training stopped today. Confirm return on a later day, consistent with professional advice.",{exact:true}).waitFor();
  check(same(acknowledged,await read(p)),engine+" same-day clinical return refused atomically");
  await p.clock.setSystemTime(new Date("2027-01-09T12:00:00Z"));await p.reload();await p.locator("#returnPanel").waitFor();
  await p.locator("#cleared").check();await p.locator("#symptomFree").check();await p.locator("#returnWalk").selectOption("5");
  await p.getByRole("button",{name:"Find my new starting point",exact:true}).click();
  await p.getByText("Your starting plan has been reassessed. Follow your healthcare professional’s advice.",{exact:true}).waitFor();
  const returned=await read(p),running=row(returned,runKey);
  check(!running.state.paused&&running.state.clearanceSelfReported===true&&!running.active&&!running.pending,engine+" explicit later-day return no automatic workout");
  check(same(running.state.history,row(held,runKey).state.history)&&same(running.state.symptomUnfinished,row(held,runKey).state.symptomUnfinished),engine+" interrupted running evidence and history preserved");
  check(same(row(returned,"bfit-first-pushup-v1"),row(held,"bfit-first-pushup-v1")),engine+" return never rewrites unrelated strength record");
  check(returned.snapshot.rows.some(([k])=>k.startsWith("bfit-safety-v1:return:")),engine+" canonical return committed");
  await p.getByRole("link",{name:"Back to BFit app",exact:true}).click();await p.getByRole("link",{name:"Open Your First 5K",exact:true}).waitFor();
  check(await p.getByText("Training paused — review the originating safety concern.",{exact:true}).count()===0,engine+" shell reflects resolved originating hold");
  check(same(returned,await read(p)),engine+" app navigation cannot change recovered records");
  // Both established strength profiles can reassess after the long absence, without resetting history.
  for(const guide of ["first-push-up","first-pull-up"]){
   const push=guide==="first-push-up",key=push?"bfit-first-pushup-v1":"bfit-first-pullup-v1",title=push?"Your First Push-Up":"Your First Pull-Up";
   const prior=await read(p),old=row(prior,key),checksBefore=push?(old.checkHistory||[]):old.attempts;
   await p.getByRole("link",{name:"Open "+title,exact:true}).click();
   await p.getByRole("button",{name:"Recheck my starting point",exact:true}).click();
   if(push){await p.locator("#pain").selectOption("no");await p.locator("#height").selectOption("Wall");}
   else{await radio("#setup","method","machine");await p.locator("#setting").fill("80 lb assistance");await radio("#setup","mode","solo");await radio("#setup","days","2");await radio("#setup","pain","no");}
   await p.getByRole("button",{name:"Continue to movement check",exact:true}).click();
   await p.getByText("Starting check saved. No workout completion counted.",{exact:true}).waitFor();
   const staged=row(await read(p),key);
   check(same(staged.history,old.history)&&same(staged.profile,old.profile),engine+"/"+guide+" stage preserves established record");
   check(push?!!staged.checkProgress&&staged.plan.recheck:!!staged.pending&&staged.recheck,engine+"/"+guide+" staged reassessment held");
   await p.getByRole("link",{name:"Back to BFit app",exact:true}).click();
   await p.getByRole("link",{name:"Open "+title,exact:true}).click();await p.locator("#checkReps").waitFor();
   check(same(row(await read(p),key),staged),engine+"/"+guide+" reopens exact confirmed check stage");
   await p.locator("#checkReps").fill(push?"1":"3");
   if(push)await p.locator("#checkResult").selectOption("manageable");
   else{await radio("#check","effort","steady");await radio("#check","pain","no");}
   await p.getByRole("button",{name:push?"Record check":"Save my starting check",exact:true}).click();
   await p.getByText("Starting check saved. No workout completion counted.",{exact:true}).waitFor();
   const recorded=row(await read(p),key);
   check((push?recorded.checkHistory:recorded.attempts).length===checksBefore.length+1,engine+"/"+guide+" exactly one new check");
   if(push){await p.reload();await p.getByRole("button",{name:"Use this surface",exact:true}).click();await p.getByText("Starting check saved. No workout completion counted.",{exact:true}).waitFor();}
   const accepted=await read(p),fresh=row(accepted,key);
   check(same(fresh.history,old.history),engine+"/"+guide+" prior completed history preserved byte for byte");
   check(push?same(fresh.plan.targets,[1,1])&&!fresh.plan.recheck:same(fresh.targets,[3,3])&&!fresh.recheck&&fresh.profile.setting==="80 lb assistance",engine+"/"+guide+" actual native conservative targets");
   check(push?!fresh.checkProgress:!fresh.pending,engine+"/"+guide+" reassessment stage finished");
   check(await p.getByRole("button",{name:"Recheck my starting point",exact:true}).isDisabled(),engine+"/"+guide+" check counts as practice; unfinished set protected");
   const other=push?"bfit-first-pullup-v1":"bfit-first-pushup-v1";
   check(same(row(accepted,other),row(prior,other)),engine+"/"+guide+" no unrelated strength mutation");
   await p.getByRole("link",{name:"Back to BFit app",exact:true}).click();await p.getByRole("link",{name:"Open "+title,exact:true}).waitFor();
   check(same(accepted,await read(p)),engine+"/"+guide+" completed check survives navigation without workout credit");
  }
  if(await p.evaluate(()=>document.documentElement.dataset.bfitLaunch==="local-first")){
   const result=await p.evaluate(async()=>{
    const {makeBackup,reviewBackup}=await import("/app-assembled/runtime/local-record-backup.fixture.mjs");
    const {inspectFixture}=await import("/app-assembled/runtime/common-transaction.fixture.mjs");
    const before=await inspectFixture(indexedDB),raw=await makeBackup(indexedDB),review=await reviewBackup(indexedDB,new Blob([raw]));
    const {reviewNativeSnapshot}=await import("/app-assembled/app/native-recovery-review.mjs");
    const native=reviewNativeSnapshot(before.snapshot);
    const damaged=structuredClone(before.snapshot),key="bfit-first-pushup-v1",index=damaged.rows.findIndex(([k])=>k===key);
    damaged.rows[index]=[key,JSON.stringify({version:1,history:[]})];
    const rejected=reviewNativeSnapshot(damaged);
    return {review,native,rejected,exact:JSON.stringify(JSON.parse(raw).payload.snapshot)===JSON.stringify(before.snapshot),unchanged:JSON.stringify(await inspectFixture(indexedDB))===JSON.stringify(before)};
   });
   check(result.exact&&result.unchanged,engine+" actual native histories exported exactly without mutation");
   check(result.review.nativeRecordCount===3&&result.review.containsSafetyRecords&&result.review.receiptCount>0&&result.review.status==="identical"&&!result.review.trainingAuthorized&&!result.review.restoreAuthorized,engine+" native histories and safety evidence scoped; no recovery clearance");
   check(result.native.guides.length===4&&result.native.guides.every(g=>g.status===(g.guide==="first-pistol-squat"?"absent":"native-valid")&&g.safety!=="invalid"),engine+" actual three saved native records pass original source validators and unstarted Pistol stays absent");
   check(result.rejected.guides.find(g=>g.guide==="first-push-up").status==="native-invalid"&&!result.native.restoreAuthorized&&!result.native.trainingAuthorized&&!result.native.completeHistoryProven,engine+" native invalid shape rejected and no clearance inferred");
  }
  check(await p.evaluate(()=>Object.keys(localStorage).length===0),engine+" no legacy writes");
  check(errors.length===0,engine+" no page errors "+errors.join(";"));
  await ctx.close();console.log("ASSEMBLED-APP "+engine+" PASS");
 }finally{await browser.close();}
}
const expected=process.env.BFIT_LOCAL_FIRST==="1"?198:186;
console.log(JSON.stringify({checks,expected,releaseAdmission:false}));if(process.env.BFIT_SYNC_CAPTURE_ONLY!=="1")assert.equal(checks,expected);
