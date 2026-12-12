// Actual assembled return from interrupted assessment, with atomic failure and foreign-hold tests.
import assert from "node:assert/strict";
import {chromium,firefox,webkit} from "playwright";
const base="http://127.0.0.1:8765",app=base+"/app-assembled/app/index.html";
const read=p=>p.evaluate(async()=>{const {exportFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");return exportFixture(indexedDB,true);});
const row=(e,k)=>JSON.parse(e.snapshot.rows.find(([id])=>id===k)?.[1]??"null"),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
let checks=0;const check=(v,n)=>{assert(v,n);checks++};
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{for(const guide of ["first-push-up","first-pull-up"]){for(const scenario of ["return","abort","foreign"]){
  const push=guide==="first-push-up",title=push?"Your First Push-Up":"Your First Pull-Up",key=push?"bfit-first-pushup-v1":"bfit-first-pullup-v1",label=engine+"/"+guide+"/"+scenario;
  const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:"America/New_York"});await ctx.route("**/*",r=>r.request().url().startsWith(base+"/")?r.continue():r.abort());
  const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(String(e)));await p.clock.install({time:new Date("2026-12-07T23:00:00Z")});
  await p.goto(app);await p.getByRole("button",{name:"Initialize fictional app records",exact:true}).click();await p.getByRole("link",{name:"Open "+title,exact:true}).click();
  const radio=(form,name,value)=>p.locator(form+' input[name="'+name+'"][value="'+value+'"]').check();
  if(push){await p.locator("#pain").selectOption("no");await p.locator("#height").selectOption("Wall");}
  else{await radio("#setup","method","machine");await p.locator("#setting").fill("70 lb assistance");await radio("#setup","mode","solo");await radio("#setup","days","2");await radio("#setup","pain","no");}
  await p.getByRole("button",{name:"Continue to movement check",exact:true}).click();await p.getByText("Starting check saved. No workout completion counted.",{exact:true}).waitFor();
  await p.locator("#checkReps").fill("1");
  if(push)await p.locator("#checkResult").selectOption("pain");
  else await p.locator('#check input[name="pain"][value="unsure"]').click();
  await p.getByRole("heading",{name:"Training paused for safety",exact:true}).waitFor();
  const held=await read(p),old=row(held,key),reports=old.appSafetyReports;
  check(old.history.length===0&&old.profile===null&&reports?.length===1,label+" interrupted assessment does not award workout");
  check(reports[0].stage==="check"&&reports[0].entries.some(e=>e[0]==="checkReps"&&e.includes("1")),label+" visible rep entry preserved");
  check(held.snapshot.rows.some(([k])=>k.startsWith("bfit-safety-v1:hold:")),label+" originating hold persisted");
  const btn=()=>p.getByRole("button",{name:"Record return and reassess",exact:true});
  const confirmations=async()=>{await p.getByLabel("I have reviewed the safety guidance.",{exact:true}).check();await p.getByLabel("A qualified healthcare professional has advised that I can return to the affected exercise.",{exact:true}).check();await p.getByLabel("I have no concerning symptoms now.",{exact:true}).check();};
  await btn().click();await p.getByText("Confirm the originating concern and both return statements.",{exact:true}).waitFor();check(same(held,await read(p)),label+" absent confirmations no mutation");
  await confirmations();await btn().click();await p.getByText("Keep training stopped today. Confirm return on a later day, consistent with professional advice.",{exact:true}).waitFor();check(same(held,await read(p)),label+" same-day return refused");
  await p.clock.setSystemTime(new Date("2026-12-08T23:00:00Z"));await p.reload();await btn().waitFor();
  if(scenario==="foreign"){
   await p.evaluate(async()=>{const {mutateFixture}=await import("/technical/native-reliability/common-transaction.fixture.mjs");await mutateFixture(indexedDB,{allowStaleSafety:true,decide:s=>BFitSafetyLedger.createStore(s).report("first-5k","broad")});});await p.reload();await btn().waitFor();
  }
  await confirmations();const before=await read(p);
  if(scenario==="abort")await p.evaluate(()=>{const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){const r=put.apply(this,args);if(this.name==="authority")this.transaction.abort();return r;};});
  await btn().click();
  if(scenario==="abort"){
   await p.getByText("Save outcome needs review. Stop practice and reopen the confirmed record.",{exact:true}).waitFor();
   check(same(before,await read(p)),label+" native and ledger return abort atomically");
   await p.reload();await p.getByRole("button",{name:"Review saved receipt",exact:true}).click();await p.getByText("No verified matching receipt. Keep the draft and do not replay it.",{exact:true}).waitFor();
   check(await btn().count()===0,label+" unresolved receipt prevents return replay");
   check(await p.locator("#checkReps").count()===0,label+" interrupted check not resumed");
  }else{
   if(scenario==="foreign")await p.getByText("Return recorded for this concern only. Other safety concerns still apply.",{exact:true}).waitFor();
   else await p.locator(push?"#setupForm":"#setup").waitFor();
   const returned=await read(p),s=row(returned,key);
   check(s.history.length===0&&s.profile===null&&same(s.appSafetyReports,old.appSafetyReports),label+" history and exact report preserved");
   check(s.appSafetyInterruptions.length===1&&(push?s.plan.recheck&&!s.checkProgress:s.recheck&&!s.pending),label+" interruption archived and fresh reassessment required");
   check(returned.snapshot.rows.filter(([k])=>k.startsWith("bfit-safety-v1:return:")).length===1&&await p.locator("#checkReps").count()===0,label+" only originating hold returned; no workout");
  }
  check(await p.evaluate(()=>Object.keys(localStorage).length===0)&&errors.length===0,label+" no legacy writes or errors "+errors.join(";"));
  await ctx.close();console.log("STRENGTH-RETURN "+label+" PASS");
 }}}finally{await browser.close();}
}
console.log(JSON.stringify({checks,expected:162,releaseAdmission:false}));assert.equal(checks,162);
