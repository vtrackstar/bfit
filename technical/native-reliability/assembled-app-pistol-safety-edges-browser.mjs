// Pre-enrollment and foreign-hold recovery, actual assembled controls. Synthetic records only.
import assert from "node:assert/strict";
import {chromium,firefox,webkit} from "playwright";
const base="http://127.0.0.1:8765",app=base+"/app-assembled/app/index.html";
const read=p=>p.evaluate(async()=>{const {createPistolFixture}=await import("/technical/native-reliability/common-pistol-adapter.fixture.mjs");return createPistolFixture({idb:indexedDB,J:BFitPistolJournal,L:BFitSafetyLedger,confirmed:true,calendar:true}).inspect();});
const evidence=p=>p.evaluate(async()=>{const {exportFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");return exportFixture(indexedDB,true);});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
let checks=0;const check=(v,n)=>{assert(v,n);checks++};
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:"UTC"});
  await ctx.route("**/*",r=>r.request().url().startsWith(base+"/")?r.continue():r.abort());
  const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(String(e)));
  await p.clock.install({time:new Date("2026-12-07T12:00:00Z")});
  await p.goto(app);await p.getByRole("button",{name:"Initialize fictional app records",exact:true}).click();
  await p.getByRole("link",{name:"Open Your First Pistol Squat",exact:true}).click();await p.locator("#screen").getByRole("link",{name:"Start My Training",exact:true}).click();
  await p.getByRole("group",{name:"Left leg",exact:true}).getByLabel("Pain or uncertainty?",{exact:true}).selectOption("pain");
  await p.getByRole("button",{name:"Preview my routine",exact:true}).click();
  const returnBtn=p.getByRole("button",{name:"Confirm return before assessment",exact:true});await returnBtn.waitFor();
  const initial=await read(p),held=await evidence(p);check(initial.state===null&&initial.journal===null&&initial.safety.blocked,engine+" pre-enrollment concern retained with no routine");
  await returnBtn.click();await p.getByText("Confirm both return statements.",{exact:true}).waitFor();
  check(same(held,await evidence(p)),engine+" missing confirmation leaves record unchanged");
  const confirm=async()=>{for(const name of ["I consulted a qualified healthcare professional and returning is consistent with their advice.","I have no concerning symptoms now."])await p.getByLabel(name,{exact:true}).check();};
  await confirm();await returnBtn.click();await p.getByText("Keep training stopped today. Confirm return on a later day.",{exact:true}).waitFor();
  check(same(held,await evidence(p)),engine+" same-day return refused");
  await p.clock.setSystemTime(new Date("2026-12-10T12:00:00Z"));await p.reload();await returnBtn.waitFor();await confirm();await returnBtn.click();
  await p.getByRole("button",{name:"Preview my routine",exact:true}).waitFor();
  const returned=await read(p);check(!returned.safety.blocked&&returned.state===null&&returned.journal===null,engine+" later return no enrollment or workout");
  check((await evidence(p)).snapshot.rows.some(([k])=>k.startsWith("bfit-safety-v1:return:")),engine+" canonical return evidence");
  await p.getByLabel("Days available for this guide",{exact:true}).selectOption("2");
  await p.getByLabel("Training approach",{exact:true}).selectOption("complementary");await p.getByLabel("Existing demanding leg training",{exact:true}).selectOption("none");
  const days=p.getByRole("group",{name:"Days you can train",exact:true});
  await days.getByLabel("Monday",{exact:true}).check();await days.getByLabel("Thursday",{exact:true}).check();
  for(const name of ["A sturdy fixed rail or counter","Stable chair or purpose-built seat","Secure nonslip wedge","Light weight you can safely hold","Wall for ankle practice"])await p.getByLabel(name,{exact:true}).check();
  for(const side of ["Left leg","Right leg"]){
   const group=p.getByRole("group",{name:side,exact:true});await group.getByLabel("Pain or uncertainty?",{exact:true}).selectOption("no");await group.getByLabel("Which best describes your current ability?",{exact:true}).selectOption("full");
   for(const name of ["I can control a shallow single-leg squat holding a fixed support.","I can control a comfortable squat on both feet.","I know how to enter and exit the movement safely.","This supported shallow practice feels easy.","Two-foot practice feels easy."])await group.getByLabel(name,{exact:true}).check();
  }
  await p.getByRole("button",{name:"Preview my routine",exact:true}).click();await p.getByRole("button",{name:"Use This Routine",exact:true}).click();await p.getByRole("button",{name:"Start today's workout",exact:true}).waitFor();
  const status=async()=>{for(const l of await p.getByLabel("How does this side feel?",{exact:true}).all())await l.selectOption("normal");for(const l of await p.getByLabel("Recovery",{exact:true}).all())await l.selectOption("normal");for(const l of await p.getByLabel("Can you enter and leave the movement safely?",{exact:true}).all())await l.selectOption("yes");for(const l of await p.getByLabel("I can safely use a sturdy fixed hand support.",{exact:true}).all())await l.check();};
  await status();await p.getByLabel("If a reduced return check is required, I choose the reduced supported workout.",{exact:true}).check();await p.getByRole("button",{name:"Start today's workout",exact:true}).click();
  await p.getByRole("button",{name:"Record set",exact:true}).first().waitFor();
  const active=await read(p),r=active.state.activeSession.sets[0];const card=p.getByRole("button",{name:"Record set",exact:true}).first().locator("xpath=ancestor::div[contains(concat(' ', normalize-space(@class), ' '), ' card ')][1]");
  await card.getByLabel("Actual "+r.unit+" attempted",{exact:true}).fill(String(r.target));await card.getByLabel("Actual controlled "+r.unit,{exact:true}).fill(String(r.target));
  await card.getByLabel("How did the movement feel?",{exact:true}).selectOption("controlled");await card.getByLabel("Hand help",{exact:true}).selectOption("two-hands");await card.getByLabel("Repeatable depth marker or comfortable range",{exact:true}).fill("fictional range");await card.getByLabel("Free leg",{exact:true}).selectOption("near-straight");
  for(const [name,value] of [["Stable seat height (cm)","40"],["Wedge height (cm)","2"],["Weight (kg)","2"]])if(await card.getByLabel(name,{exact:true}).count())await card.getByLabel(name,{exact:true}).fill(value);
  await card.getByLabel("No pain or uncertainty during this set.",{exact:true}).check();await card.getByRole("button",{name:"Record set",exact:true}).click();await p.getByText(/1 of .* prescribed rows recorded/).waitFor();
  const prior=await read(p);
  await p.evaluate(async()=>{const {mutateFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");const r=await mutateFixture(indexedDB,{allowStaleSafety:true,decide:s=>BFitSafetyLedger.createStore(s).report("first-5k","broad")});if(!r.ok)throw Error("Foreign hold fixture failed");});
  await p.reload();await p.getByRole("button",{name:"Save interrupted workout",exact:true}).waitFor();
  check(await p.getByRole("button",{name:"Record set",exact:true}).count()===0,engine+" no editable workout under foreign hold");
  await status();await p.getByRole("button",{name:"Save interrupted workout",exact:true}).click();await p.getByText("Interrupted workout saved without completion credit. Saved on this device.",{exact:true}).waitFor();
  const closed=await read(p);
  check(closed.safety.blocked&&closed.safety.active.some(x=>x.source==="first-5k")&&closed.state.activeSession===null,engine+" save incomplete retains foreign hold");
  check(!closed.state.history[0].complete&&!closed.state.history[0].qualified&&same(closed.state.history[0].records,prior.state.activeSession.records),engine+" confirmed set preserved exactly without credit");
  check(!closed.state.legProgress.left.referralRequired&&!closed.state.legProgress.right.referralRequired,engine+" no fabricated native symptom");
  check(await p.evaluate(()=>Object.keys(localStorage).length===0)&&errors.length===0,engine+" no legacy writes or page errors");
  await ctx.close();console.log("PISTOL-SAFETY-EDGES "+engine+" PASS");
 }finally{await browser.close();}
}
console.log(JSON.stringify({checks,expected:30,releaseAdmission:false}));assert.equal(checks,30);
