// Actual assembled app Pistol enrollment, logging and navigation; no direct fixture seeding.
import assert from "node:assert/strict";
import {chromium,firefox,webkit} from "playwright";
const base="http://127.0.0.1:8765",app=base+"/app-assembled/app/index.html";
let checks=0;const check=(v,n)=>{assert(v,n);checks++};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const exportState=p=>p.evaluate(async()=>{const {exportFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");return exportFixture(indexedDB,true);});
const read=p=>p.evaluate(async()=>{const {createPistolFixture}=await import("/technical/native-reliability/common-pistol-adapter.fixture.mjs");return createPistolFixture({idb:indexedDB,J:BFitPistolJournal,L:BFitSafetyLedger,confirmed:true,calendar:true}).inspect();});
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:"UTC"});await ctx.route("**/*",r=>r.request().url().startsWith(base+"/")?r.continue():r.abort());
  const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(String(e)));await p.clock.install({time:new Date("2026-12-07T12:00:00Z")});
  await p.goto(app);await p.getByRole("button",{name:"Initialize fictional app records",exact:true}).click();await p.getByRole("link",{name:"Open Your First Pistol Squat",exact:true}).click();
  await p.getByText("You have no confirmed personal routine yet.",{exact:true}).waitFor();
  const empty=await exportState(p);
  await p.locator("#screen").getByRole("link",{name:"Start My Training",exact:true}).click();
  await p.getByLabel("Days available for this guide",{exact:true}).selectOption("2");await p.getByLabel("Training approach",{exact:true}).selectOption("complementary");await p.getByLabel("Existing demanding leg training",{exact:true}).selectOption("none");
  const days=p.getByRole("group",{name:"Days you can train",exact:true});
  await days.getByLabel("Monday",{exact:true}).check();await days.getByLabel("Thursday",{exact:true}).check();
  for(const name of ["A sturdy fixed rail or counter","Stable chair or purpose-built seat","Secure nonslip wedge","Light weight you can safely hold","Wall for ankle practice"])await p.getByLabel(name,{exact:true}).check();
  for(const side of ["Left leg","Right leg"]){
   const group=p.getByRole("group",{name:side,exact:true});await group.getByLabel("Pain or uncertainty?",{exact:true}).selectOption("no");await group.getByLabel("Which best describes your current ability?",{exact:true}).selectOption("full");
   for(const name of ["I can control a shallow single-leg squat holding a fixed support.","I can control a comfortable squat on both feet.","I know how to enter and exit the movement safely.","This supported shallow practice feels easy.","Two-foot practice feels easy."])await group.getByLabel(name,{exact:true}).check();
  }
  await p.getByRole("button",{name:"Preview my routine",exact:true}).click();await p.getByRole("button",{name:"Use This Routine",exact:true}).waitFor();
  check(same(empty,await exportState(p)),engine+" preview is read-only");
  await p.getByRole("button",{name:"Use This Routine",exact:true}).click();await p.getByRole("button",{name:"Start today's workout",exact:true}).waitFor();
  const created=await read(p);
  check(created.state.profile.id==="synthetic-pistol"&&created.state.history.length===0&&!created.state.activeSession,engine+" actual intake confirmed once");
  async function status(){
   for(const l of await p.getByLabel("How does this side feel?",{exact:true}).all())await l.selectOption("normal");
   for(const l of await p.getByLabel("Recovery",{exact:true}).all())await l.selectOption("normal");
   for(const l of await p.getByLabel("Can you enter and leave the movement safely?",{exact:true}).all())await l.selectOption("yes");
   for(const l of await p.getByLabel("I can safely use a sturdy fixed hand support.",{exact:true}).all())await l.check();
  }
  await status();await p.getByLabel("If a reduced return check is required, I choose the reduced supported workout.",{exact:true}).check();await p.getByRole("button",{name:"Start today's workout",exact:true}).click();await p.getByRole("button",{name:"Record set",exact:true}).first().waitFor();
  const begun=await read(p);check(!!begun.state.activeSession&&begun.state.history.length===0,engine+" actual session started");
  let n=0;
  for(;;){
   const a=(await read(p)).state.activeSession,row=a.sets.find(r=>!a.records.some(x=>x.setId===r.id));if(!row)break;
   if(++n>80)throw Error("Native row bound exceeded");
   const card=p.getByRole("button",{name:"Record set",exact:true}).first().locator("xpath=ancestor::div[contains(concat(' ', normalize-space(@class), ' '), ' card ')][1]");
   await card.getByLabel("Actual "+row.unit+" attempted",{exact:true}).fill(String(row.target));await card.getByLabel("Actual controlled "+row.unit,{exact:true}).fill(String(row.target));
   await card.getByLabel("How did the movement feel?",{exact:true}).selectOption("controlled");await card.getByLabel("Hand help",{exact:true}).selectOption("two-hands");await card.getByLabel("Repeatable depth marker or comfortable range",{exact:true}).fill("fictional range");await card.getByLabel("Free leg",{exact:true}).selectOption("near-straight");
   for(const [name,value] of [["Stable seat height (cm)","40"],["Wedge height (cm)","2"],["Weight (kg)","2"]])if(await card.getByLabel(name,{exact:true}).count())await card.getByLabel(name,{exact:true}).fill(value);
   await card.getByLabel("No pain or uncertainty during this set.",{exact:true}).check();await card.getByRole("button",{name:"Record set",exact:true}).click();await p.getByText(new RegExp(n+" of .* prescribed rows recorded")).waitFor();
   if(n===1){
    const partial=await exportState(p);await p.getByRole("link",{name:"Back to BFit app",exact:true}).click();await p.getByRole("link",{name:"Open Your First Pistol Squat",exact:true}).click();await p.getByText(new RegExp(n+" of .* prescribed rows recorded")).waitFor();
    check(same(partial,await exportState(p)),engine+" confirmed set survives app exit and reopen");
   }
  }
  check(n>0&&(await read(p)).state.activeSession.records.length===n,engine+" all prescribed rows confirmed");
  await status();await p.getByRole("button",{name:"Save Workout",exact:true}).click();await p.locator("#screen-title").filter({hasText:"5. Track Your Progress"}).waitFor();
  const final=await read(p);check(final.state.activeSession===null&&final.state.history.length===1&&final.state.history[0].complete&&final.state.history[0].records.length===n,engine+" actual native session closed once");
  if(process.env.BFIT_PISTOL_CAPTURE&&engine==="chromium"){
   const {writeFileSync}=await import("node:fs");
   const e=await exportState(p);
   writeFileSync(process.env.BFIT_PISTOL_CAPTURE,JSON.stringify(e.snapshot.rows.filter(([k])=>k==="bfit-first-pistol-squat-v1")));
   if(process.env.BFIT_SYNC_CAPTURE_ONLY==="1"){await ctx.close();console.log("Native capture complete");break;}
  }
  const confirmed=await exportState(p);await p.getByRole("link",{name:"Back to BFit app",exact:true}).click();await p.getByRole("button",{name:"Progress",exact:true}).click();await p.getByRole("heading",{name:"Your First Pistol Squat",exact:true}).waitFor();
  check(same(confirmed,await exportState(p)),engine+" progress read-only");
  check(empty.snapshot.rows.every(([k,v])=>confirmed.snapshot.rows.some(([a,b])=>a===k&&b===v)),engine+" unrelated guides unchanged");
  // Actual native routine reassessment with an explicit preview/commit boundary.
  await p.clock.setSystemTime(new Date("2026-12-08T12:00:00Z"));
  await p.getByRole("button",{name:"Train",exact:true}).click();await p.getByRole("link",{name:"Open Your First Pistol Squat",exact:true}).click();
  await p.locator("#screen").getByRole("link",{name:"Adjust schedule or starting point",exact:true}).click();
  const schedule=p.getByRole("group",{name:"Days you can train",exact:true});await schedule.getByLabel("Thursday",{exact:true}).uncheck();await schedule.getByLabel("Friday",{exact:true}).check();
  for(const side of ["Left leg","Right leg"])await p.getByRole("group",{name:side,exact:true}).getByLabel("Pain or uncertainty?",{exact:true}).selectOption("no");
  const beforeChange=await exportState(p);await p.getByRole("button",{name:"Preview my routine",exact:true}).click();await p.getByRole("button",{name:"Preview updated starting point",exact:true}).waitFor();await status();
  await p.getByRole("button",{name:"Preview updated starting point",exact:true}).click();await p.getByRole("button",{name:"Confirm updated routine",exact:true}).waitFor();
  check(same(beforeChange,await exportState(p)),engine+" reassessment preview does not mutate records");
  await p.getByRole("button",{name:"Confirm updated routine",exact:true}).click();await p.getByText("Routine updated. Saved on this device.",{exact:true}).waitFor();
  const changed=await read(p);check(same(changed.state.history,final.state.history)&&changed.state.profile.availableDays.includes(4)&&!changed.state.profile.availableDays.includes(3),engine+" confirmed native schedule reassessment preserves history");
  await p.getByRole("link",{name:"Back to BFit app",exact:true}).click();
  // New scheduled day uses the local calendar, not the original fixture's fixed date.
  await p.clock.setSystemTime(new Date("2026-12-11T12:00:00Z"));await p.getByRole("button",{name:"Train",exact:true}).click();await p.getByRole("link",{name:"Open Your First Pistol Squat",exact:true}).click();
  await p.getByRole("button",{name:"Start today's workout",exact:true}).waitFor();
  const beforeNext=await read(p);check(beforeNext.state.activeSession===null&&same(beforeNext.state.history,final.state.history),engine+" no silent new workout on next scheduled day");
  await status();await p.getByLabel("If a reduced return check is required, I choose the reduced supported workout.",{exact:true}).check();
  await p.getByRole("button",{name:"Start today's workout",exact:true}).click();await p.getByRole("button",{name:"Record set",exact:true}).first().waitFor();
  const next=await read(p);check(next.state.activeSession.date==="2026-12-11"&&same(next.state.history,final.state.history),engine+" actual new scheduled date retains previous workout");
  // Both affected sides must be confirmed separately; incomplete practice stays incomplete.
  await p.getByLabel("Affected side",{exact:true}).selectOption("both");await p.getByLabel("Symptoms",{exact:true}).selectOption("unsure");await p.getByRole("button",{name:"Stop and record safety concern",exact:true}).click();
  await p.getByRole("button",{name:"Save Workout",exact:true}).waitFor();
  const paused=await read(p);check(paused.state.activeSession.interrupted&&["left","right"].every(x=>paused.state.legProgress[x].referralRequired),engine+" both sides stopped");
  await status();await p.getByRole("button",{name:"Save Workout",exact:true}).click();await p.locator("#screen-title").filter({hasText:"5. Track Your Progress"}).waitFor();
  const interrupted=await read(p);check(interrupted.state.history.length===2&&!interrupted.state.history.at(-1).complete&&!interrupted.state.history.at(-1).qualified&&same(interrupted.state.history[0],final.state.history[0]),engine+" interrupted workout saved incomplete");
  await p.getByRole("link",{name:"Back to BFit app",exact:true}).click();await p.getByRole("link",{name:"Open Your First Pistol Squat",exact:true}).click();await p.locator("#screen").getByRole("link",{name:"Review your healthcare referral",exact:true}).click();
  const confirmSide=async(side)=>{
   const card=p.getByRole("heading",{name:side+" healthcare referral",exact:true}).locator("xpath=..");
   await card.getByLabel("I consulted an appropriate healthcare professional.",{exact:true}).check();await card.getByLabel("Returning to this exercise is consistent with their advice.",{exact:true}).check();
   for(const l of await card.getByLabel("How does this side feel?",{exact:true}).all())await l.selectOption("normal");
   for(const l of await card.getByLabel("Recovery",{exact:true}).all())await l.selectOption("normal");
   for(const l of await card.getByLabel("Can you enter and leave the movement safely?",{exact:true}).all())await l.selectOption("yes");
   for(const l of await card.getByLabel("I can safely use a sturdy fixed hand support.",{exact:true}).all())await l.check();
   await card.getByRole("button",{name:"Confirm appropriate return",exact:true}).click();
  };
  const sameDay=await exportState(p);await confirmSide("Left");await p.getByText("Finish interrupted work and return on a later day from the recorded concern.",{exact:true}).waitFor();
  check(same(sameDay,await exportState(p)),engine+" same-day clinical return refused");
  await p.clock.setSystemTime(new Date("2026-12-12T12:00:00Z"));await p.reload();
  await confirmSide("Left");await p.getByText("Return status recorded. A reduced check or updated routine is required. Saved on this device.",{exact:true}).waitFor();
  const one=await read(p);check(one.safety.blocked&&!one.state.legProgress.left.referralRequired&&one.state.legProgress.right.referralRequired&&one.state.legProgress.left.needsCheck,engine+" first side confirmation retains canonical hold");
  // The native return cannot release a different guide's broad hold.
  await p.evaluate(async()=>{const {mutateFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");const r=await mutateFixture(indexedDB,{allowStaleSafety:true,decide:s=>BFitSafetyLedger.createStore(s).report("first-5k","broad")});if(!r.ok)throw Error("Foreign hold fixture failed");});await p.reload();
  await p.locator("#screen").getByRole("link",{name:"Review your healthcare referral",exact:true}).click();await confirmSide("Right");await p.getByText("Return status recorded. A reduced check or updated routine is required. Saved on this device.",{exact:true}).waitFor();
  const both=await read(p);check(both.safety.blocked&&!both.safety.active.some(h=>h.source==="first-pistol-squat")&&both.safety.active.some(h=>h.source==="first-5k")&&["left","right"].every(x=>!both.state.legProgress[x].referralRequired&&both.state.legProgress[x].needsCheck)&&same(both.state.history,interrupted.state.history),engine+" both confirmed sides require reduced check and preserve history and foreign hold");
  check(await p.getByRole("button",{name:"Start today\'s workout",exact:true}).count()===0,engine+" foreign hold prevents fresh training");
  if(process.env.BFIT_LOCAL_FIRST==="1"){
   const result=await p.evaluate(async()=>{
    const {reviewNativeSnapshot}=await import("/app-assembled/app/native-recovery-review.mjs");
    const {makeBackup,reviewBackup}=await import("/app-assembled/runtime/local-record-backup.fixture.mjs");
    const {inspectFixture}=await import("/app-assembled/runtime/common-transaction.fixture.mjs");
    const before=await inspectFixture(indexedDB),raw=await makeBackup(indexedDB),review=await reviewBackup(indexedDB,new Blob([raw]));
    const native=reviewNativeSnapshot(before.snapshot),changed=structuredClone(before.snapshot),i=changed.rows.findIndex(([k])=>k==="bfit-first-pistol-squat-v1");
    changed.rows[i][1]="{}";
    return {review,native,damaged:reviewNativeSnapshot(changed),unchanged:JSON.stringify(before)===JSON.stringify(await inspectFixture(indexedDB))};
   });
   const pistol=result.native.guides.find(g=>g.guide==="first-pistol-squat");
   check(pistol.status==="native-valid"&&pistol.historyCount===2&&pistol.safety==="held"&&result.review.status==="identical"&&result.unchanged,engine+" actual Pistol replay validates and preserves foreign hold");
   check(result.damaged.guides.find(g=>g.guide==="first-pistol-squat").status==="native-invalid"&&!result.native.restoreAuthorized&&!result.native.trainingAuthorized,engine+" malformed Pistol journal refused without clearance");
  }
  check(await p.evaluate(()=>Object.keys(localStorage).length===0)&&errors.length===0,engine+" no legacy writes or errors "+errors.join(";"));
  await ctx.close();console.log("ASSEMBLED-PISTOL "+engine+" PASS");
 }finally{await browser.close();}
}
const expected=process.env.BFIT_LOCAL_FIRST==="1"?63:57;
console.log(JSON.stringify({checks,expected,releaseAdmission:false}));if(process.env.BFIT_SYNC_CAPTURE_ONLY!=="1")assert.equal(checks,expected);
