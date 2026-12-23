// Actual assembled strength achievement and post-achievement training. Fictional profiles only.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {chromium,firefox,webkit} from "playwright";
const base="http://127.0.0.1:8765",app=base+"/app-assembled/app/index.html";
const read=p=>p.evaluate(async()=>{const {exportFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");return exportFixture(indexedDB,true);});
const row=(e,k)=>JSON.parse(e.snapshot.rows.find(([id])=>id===k)?.[1]??"null"),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
let checks=0;const check=(v,n)=>{assert(v,n);checks++};
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{for(const guide of ["first-push-up","first-pull-up"]){
  const push=guide==="first-push-up",title=push?"Your First Push-Up":"Your First Pull-Up",key=push?"bfit-first-pushup-v1":"bfit-first-pullup-v1",label=engine+"/"+guide;
  const ctx=await browser.newContext({acceptDownloads:true,viewport:{width:390,height:844},timezoneId:"UTC"});await ctx.route("**/*",r=>r.request().url().startsWith(base+"/")?r.continue():r.abort());
  const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(String(e)));await p.clock.install({time:new Date("2026-12-07T12:00:00Z")});await p.goto(app);
  await p.getByRole("button",{name:"Initialize fictional app records",exact:true}).click();await p.getByRole("link",{name:"Open "+title,exact:true}).click();
  const radio=(form,name,value)=>p.locator(form+' input[name="'+name+'"][value="'+value+'"]').check();
  const saved=()=>p.getByText("Starting check saved. No workout completion counted.",{exact:true}).waitFor();
  if(push){await p.locator("#pain").selectOption("no");await p.locator("#height").selectOption("Wall");}
  else{await radio("#setup","method","machine");await p.locator("#setting").fill("70 lb assistance");await radio("#setup","mode","solo");await radio("#setup","days","2");await radio("#setup","pain","no");}
  await p.getByRole("button",{name:"Continue to movement check",exact:true}).click();await saved();
  await p.locator("#checkReps").fill(push?"2":"3");if(push)await p.locator("#checkResult").selectOption("manageable");else{await radio("#check","effort","steady");await radio("#check","pain","no");}
  await p.getByRole("button",{name:push?"Record check":"Save my starting check",exact:true}).click();await saved();
  if(push){await p.getByRole("button",{name:"Use this surface",exact:true}).click();await saved();}
  if(push){await p.locator("#rep1").fill("2");await p.locator("#recovery").selectOption("ready");await radio("#logForm","effortChoice","manageable");await radio("#logForm","logPainChoice","no");}
  else{await p.locator("#r2").fill("3");if(await p.locator('#workout input[type="radio"][name="lowerings"][value="0"]').count())await radio("#workout","lowerings","0");await radio("#workout","effort","steady");await radio("#workout","recovery","ready");await radio("#workout","pain","no");await radio("#workout","changed","no");}
  await p.getByRole("button",{name:"Save session",exact:true}).click();await p.getByText("Session saved. Saved on this device.",{exact:true}).waitFor();
  await p.clock.setSystemTime(new Date("2026-12-09T12:00:00Z"));await p.reload();
  const before=await read(p),s=row(before,key),award=()=>p.getByRole("button",{name:"Record my first repetition",exact:true});
  await award().click();await p.getByText("Confirm the achievement or practice choice and review unfinished entries first.",{exact:true}).waitFor();check(same(before,await read(p)),label+" no implicit achievement");
  await p.getByLabel(push?"I already completed a floor push-up: knees off the floor, chest lowered to the floor, then straight arms with chest and hips moving together.":"I already completed an unassisted pull-up on a regular bar, with no foot, band or machine assistance.",{exact:true}).check();
  await award().click();await p.getByText("Achievement recorded. No workout completion counted.",{exact:true}).waitFor();
  const marked=await read(p),m=row(marked,key);
  check((push?m.plan.milestone:m.milestone)&&same(m.history,s.history),label+" recorded achievement without workout credit");
  check(push?same(m.plan.floorTargets,[1,1,1])&&same(m.plan.targets,[5,5]):m.milestoneDate==="2026-12-09"&&!m.singles,label+" native post-achievement starting state");
  await p.reload();check(same(marked,await read(p)),label+" achievement persists");
  check(await award().count()===0,label+" cannot double award");
  const certificate=p.getByRole("button",{name:"Download my certificate",exact:true});
  await certificate.click();await p.getByText("Enter the name you want on your certificate.",{exact:true}).waitFor();
  check(same(marked,await read(p)),label+" empty certificate name no record mutation");
  await p.getByLabel("Name on your certificate",{exact:true}).fill("Fictional Test Recipient");
  const [file]=await Promise.all([p.waitForEvent("download"),certificate.click()]);
  const bytes=readFileSync(await file.path());
  check(bytes.subarray(0,5).toString()==="%PDF-"&&bytes.length>1000&&file.suggestedFilename().endsWith(".pdf"),label+" actual native certificate PDF downloaded");
  check(same(marked,await read(p)),label+" certificate export never persists recipient name or awards");
  await p.reload();await p.getByLabel("Name on your certificate",{exact:true}).waitFor();
  check(await p.getByLabel("Name on your certificate",{exact:true}).inputValue()==="",label+" name not retained after reload");

  if(!push)check(await p.getByRole("button",{name:"Start single-repetition practice",exact:true}).isDisabled(),label+" same-day single practice refused");
  await p.getByRole("link",{name:"Back to BFit app",exact:true}).click();await p.getByRole("link",{name:"Open "+title,exact:true}).click();
  check(await p.getByRole("button",{name:"Save session",exact:true}).count()===0,label+" no same-day training after achievement");
  await p.clock.setSystemTime(new Date("2026-12-11T12:00:00Z"));await p.reload();
  if(!push){await p.getByLabel("I choose to begin controlled unassisted single-repetition practice.",{exact:true}).check();await p.getByRole("button",{name:"Start single-repetition practice",exact:true}).click();await p.getByText("Practice choice saved. No workout counted.",{exact:true}).waitFor();}
  const start=row(await read(p),key);
  check(same(start.history,s.history)&&(push?same(start.plan.floorTargets,[1,1,1]):start.singles&&same(start.targets,[1,1])),label+" actual post-achievement prescription");
  if(push){
   for(let i=0;i<3;i++)await p.locator("#floor"+i).fill("1");await radio("#logForm","floorEffortChoice","manageable");
   for(let i=0;i<2;i++)await p.locator("#rep"+i).fill("5");await p.locator("#recovery").selectOption("ready");await radio("#logForm","effortChoice","manageable");await radio("#logForm","logPainChoice","no");
  }else{
   await p.locator("#r1").fill("1");await p.locator("#r2").fill("1");await radio("#workout","effort","steady");await radio("#workout","recovery","ready");await radio("#workout","pain","no");await radio("#workout","changed","no");
  }
  await p.getByRole("button",{name:"Save session",exact:true}).click();await p.getByText("Session saved. Saved on this device.",{exact:true}).waitFor();
  const done=await read(p),d=row(done,key),last=d.history.at(-1);
  check(d.history.length===2&&same(d.history.slice(0,1),s.history)&&d.milestoneDate===m.milestoneDate,label+" real post-achievement workout retains previous history");
  check(push?same(last.floorReps,[1,1,1])&&last.negative==="replaced":last.singles&&same(last.reps,[1,1])&&last.lowerings===0&&same(d.targets,[2,1]),label+" native progression and no extra lowerings");
  // A concern after earning the milestone must not permanently block assisted rechecks.
  await p.clock.setSystemTime(new Date("2026-12-14T12:00:00Z"));await p.getByRole("link",{name:"Back to BFit app",exact:true}).click();await p.getByRole("link",{name:"Open "+title,exact:true}).click();
  if(push)await radio("#logForm","logPainChoice","yes");else await p.locator('#workout input[name="pain"][value="yes"]').click();
  await p.getByRole("heading",{name:"Training paused for safety",exact:true}).waitFor();
  const held=row(await read(p),key);check(held.milestoneDate===m.milestoneDate&&same(held.history,d.history),label+" concern does not erase award or history");
  await p.clock.setSystemTime(new Date("2026-12-15T12:00:00Z"));await p.reload();
  for(const t of ["I have reviewed the safety guidance.","A qualified healthcare professional has advised that I can return to the affected exercise.","I have no concerning symptoms now."])await p.getByLabel(t,{exact:true}).check();
  await p.getByRole("button",{name:"Record return and reassess",exact:true}).click();
  await p.getByRole("button",{name:"Recheck my starting point",exact:true}).waitFor();
  const returned=row(await read(p),key);
  check(returned.milestoneDate===m.milestoneDate&&same(returned.history,d.history)&&(push?returned.plan.milestone&&returned.plan.recheck&&same(returned.plan.floorTargets,[1,0,0]):returned.milestone&&returned.recheck&&!returned.singles),label+" conservative return preserves earned award");
  await p.getByRole("button",{name:"Recheck my starting point",exact:true}).click();
  if(push){await p.locator("#pain").selectOption("no");await p.locator("#height").selectOption("Wall");}
  else{await radio("#setup","method","machine");await p.locator("#setting").fill("90 lb assistance");await radio("#setup","mode","solo");await radio("#setup","days","2");await radio("#setup","pain","no");}
  await p.getByRole("button",{name:"Continue to movement check",exact:true}).click();await saved();
  await p.locator("#checkReps").fill(push?"2":"3");if(push)await p.locator("#checkResult").selectOption("manageable");else{await radio("#check","effort","steady");await radio("#check","pain","no");}
  await p.getByRole("button",{name:push?"Record check":"Save my starting check",exact:true}).click();await saved();
  if(push){await p.getByRole("button",{name:"Use this surface",exact:true}).click();await saved();}
  const rechecked=row(await read(p),key);
  check(rechecked.milestoneDate===m.milestoneDate&&same(rechecked.history,d.history)&&(push?rechecked.plan.milestone&&!rechecked.plan.recheck&&same(rechecked.plan.targets,[2,2])&&same(rechecked.plan.floorTargets,[1,0,0]):rechecked.milestone&&!rechecked.recheck&&!rechecked.singles&&same(rechecked.targets,[3,3])),label+" actual assisted recheck retains award and completed sessions");
  check(await p.getByRole("button",{name:"Record my first repetition",exact:true}).count()===0,label+" no duplicate achievement after return");
  check(await p.evaluate(()=>Object.keys(localStorage).length===0)&&errors.length===0,label+" no legacy writes or errors "+errors.join(";"));
  await ctx.close();console.log("STRENGTH-MILESTONE "+label+" PASS");
 }}finally{await browser.close();}
}
console.log(JSON.stringify({checks,expected:111,releaseAdmission:false}));assert.equal(checks,111);
