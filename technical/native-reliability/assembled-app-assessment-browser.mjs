// Actual assembled strength assessment failures, retry stages and next-day return. Fictional records only.
import assert from "node:assert/strict";
import {chromium,firefox,webkit} from "playwright";
const base="http://127.0.0.1:8765",app=base+"/app-assembled/app/index.html";
const read=p=>p.evaluate(async()=>{const {exportFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");return exportFixture(indexedDB,true);});
const row=(e,k)=>JSON.parse(e.snapshot.rows.find(([id])=>id===k)?.[1]??"null"),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
let checks=0;const check=(v,n)=>{assert(v,n);checks++};
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{for(const guide of ["first-push-up","first-pull-up"]){
  const push=guide==="first-push-up",title=push?"Your First Push-Up":"Your First Pull-Up",key=push?"bfit-first-pushup-v1":"bfit-first-pullup-v1",label=engine+"/"+guide;
  const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/New_York"});await ctx.route("**/*",r=>r.request().url().startsWith(base+"/")?r.continue():r.abort());
  const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(String(e)));await p.clock.install({time:new Date("2026-12-07T23:00:00Z")});
  await p.goto(app);await p.getByRole("button",{name:"Initialize fictional app records",exact:true}).click();await p.getByRole("link",{name:"Open "+title,exact:true}).click();
  const radio=(form,name,value)=>p.locator(form+' input[name="'+name+'"][value="'+value+'"]').check();
  const saved=()=>p.getByText("Starting check saved. No workout completion counted.",{exact:true}).waitFor();
  const setup=async(i)=>{
   if(push){await p.locator("#pain").selectOption("no");await p.locator("#height").selectOption("Wall");}
   else{await radio("#setup","method","machine");await p.locator("#setting").fill((70+10*i)+" lb assistance");await radio("#setup","mode","solo");await radio("#setup","days","2");await radio("#setup","pain","no");}
   await p.getByRole("button",{name:"Continue to movement check",exact:true}).click();await saved();
  };
  for(let i=0;i<3;i++){
   await setup(i);await p.locator("#checkReps").fill(i===1?"1":"0");
   if(push)await p.locator("#checkResult").selectOption(i===1?"position":"hard");
   else{await radio("#check","effort",i===1?"form":"hard");await radio("#check","pain","no");}
   await p.getByRole("button",{name:push?"Record check":"Save my starting check",exact:true}).click();await saved();
   const e=await read(p),s=row(e,key),list=push?s.checkHistory:s.attempts;
   check(list.length===i+1&&s.history.length===0&&s.profile===null,label+" unsuccessful check "+i+" saved without enrollment or workout");
   check(push?s.checkProgress.recorded&&s.checkProgress.reps===(i===1?"1":"0"):s.appCheckRetry===true&&!!s.pending,label+" failed result stage retained");
   await p.reload();if(push)await p.locator("#checkAdvice").waitFor();else await p.getByRole("heading",{name:"Use a little more help",exact:true}).waitFor();
   check(same(e,await read(p)),label+" exact failed stage survives reload");
   const retry=p.getByRole("button",{name:push?"Rest and adjust surface":"Rest and choose more assistance",exact:true});
   if(i<2){await retry.click();await p.clock.runFor(120000);}else check(await retry.count()===0,label+" daily three-attempt cap");
  }
  await p.getByRole("button",{name:push?"Save today’s practice":"Finish practice for today",exact:true}).click();await p.getByRole("heading",{name:"Starting practice saved",exact:true}).waitFor();
  const rested=await read(p),s=row(rested,key);
  check(s.history.length===0&&s.profile===null&&(push?s.plan.recheck&&s.plan.practiceFinishedDay==="2026-12-07"&&!s.checkProgress:s.recheck&&s.recovery.done&&s.recovery.date==="2026-12-07"&&!s.pending&&!s.appCheckRetry),label+" explicit rest day preserves all attempts");
  await p.reload();await p.getByRole("heading",{name:"Starting practice saved",exact:true}).waitFor();check(same(rested,await read(p))&&await p.locator("#checkReps").count()===0,label+" same-day reload cannot reopen check");
  await p.clock.setSystemTime(new Date("2026-12-08T23:00:00Z"));await p.reload();await setup(3);
  await p.locator("#checkReps").fill(push?"2":"3");
  if(push)await p.locator("#checkResult").selectOption("manageable");else{await radio("#check","effort","steady");await radio("#check","pain","no");}
  await p.getByRole("button",{name:push?"Record check":"Save my starting check",exact:true}).click();await saved();
  if(push){await p.getByRole("button",{name:"Use this surface",exact:true}).click();await saved();}
  const e=await read(p),ready=row(e,key),previous=push?s.checkHistory:s.attempts,list=push?ready.checkHistory:ready.attempts;
  check(ready.profile!==null&&ready.history.length===0&&list.length===4&&same(list.slice(0,3),previous),label+" next day success preserves failed checks");
  check(push?same(ready.plan.targets,[2,2]):same(ready.targets,[3,3]),label+" native targets after earlier failures");
  const other=push?"bfit-first-pullup-v1":"bfit-first-pushup-v1";check(row(e,other).profile===null&&row(e,other).history.length===0,label+" no cross-guide enrollment");
  // Existing profile: complete a real workout, then fail a recheck after a longer break.
  if(push){
   await p.locator("#rep1").fill("2");await p.locator("#recovery").selectOption("ready");await radio("#logForm","effortChoice","manageable");await radio("#logForm","logPainChoice","no");
   await p.locator("#logForm").getByRole("button",{name:"Save session",exact:true}).click();
  }else{
   await p.locator("#r2").fill("3");
   if(await p.locator('#workout input[type="radio"][name="lowerings"][value="0"]').count())await radio("#workout","lowerings","0");
   await radio("#workout","effort","steady");await radio("#workout","recovery","ready");await radio("#workout","pain","no");await radio("#workout","changed","no");
   await p.locator("#workout").getByRole("button",{name:"Save session",exact:true}).click();
  }
  await p.getByText("Session saved. Saved on this device.",{exact:true}).waitFor();
  const established=row(await read(p),key);check(established.history.length===1,label+" actual workout established");
  await p.clock.setSystemTime(new Date("2027-01-08T23:00:00Z"));await p.reload();
  await p.getByRole("button",{name:"Recheck my starting point",exact:true}).click();await setup(4);
  await p.locator("#checkReps").fill("0");if(push)await p.locator("#checkResult").selectOption("hard");else{await radio("#check","effort","hard");await radio("#check","pain","no");}
  await p.getByRole("button",{name:push?"Record check":"Save my starting check",exact:true}).click();await saved();
  const failed=await read(p),old=row(failed,key);
  check(same(old.profile,established.profile)&&same(old.history,established.history),label+" failed recheck preserves existing profile and history");
  check((push?old.checkHistory:old.attempts).length===5&&(push?old.plan.recheck:old.recheck),label+" failed recheck records attempt and blocks stale progression");
  await p.reload();check(same(failed,await read(p)),label+" established failed stage survives reload");
  await p.getByRole("button",{name:"Finish practice for today",exact:true}).click();await p.getByRole("heading",{name:"Starting practice saved",exact:true}).waitFor();
  const done=await read(p),r=row(done,key);check(same(r.history,established.history)&&same(r.profile,established.profile),label+" finish does not count failed check as new workout");
  await p.reload();await p.getByRole("button",{name:"Recheck my starting point",exact:true}).waitFor();
  check(await p.getByRole("button",{name:"Recheck my starting point",exact:true}).isDisabled(),label+" established profile same-day retry blocked after explicit rest");
  check(await p.getByRole("button",{name:"Save session",exact:true}).count()===0,label+" stale workout cannot resume");
  check(same(done,await read(p)),label+" rest state preserved");
  check(await p.evaluate(()=>Object.keys(localStorage).length===0)&&errors.length===0,label+" no legacy writes or page errors "+errors.join(";"));
  await ctx.close();console.log("ASSESSMENT-RETRY "+label+" PASS");
 }}finally{await browser.close();}
}
console.log(JSON.stringify({checks,expected:144,releaseAdmission:false}));assert.equal(checks,144);
