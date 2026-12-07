// Advanced native journal decisions through the consolidated fictional transaction authority.
import {chromium,firefox,webkit} from "playwright";
import assert from "node:assert/strict";
const root="http://127.0.0.1:8765",day="2026-12-07";let groups=0;
const check=(v,label)=>{assert(v,label);groups++};
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext(),a=await ctx.newPage(),b=await ctx.newPage();
  for(const p of [a,b]){
   await p.goto(root+"/free-source/technical/offline/native/transaction-fixture.html");
   await p.evaluate(async()=>{
    const load=async url=>{const script=document.createElement("script");script.src=url;await new Promise((resolve,reject)=>{script.onload=resolve;script.onerror=reject;document.head.append(script);});};
    for(const path of ["engine.js","adaptive-state.js","journal.js"])await load("/free-source/milestones/first-pistol-squat/"+path);
    await load("/paid-source/shared/safety-ledger.js");
    const {createPistolFixture}=await import("/technical/native-reliability/common-pistol-adapter.fixture.mjs");
    window.f=createPistolFixture({idb:indexedDB,J:BFitPistolJournal,L:BFitSafetyLedger,confirmed:true});
    window.call=async(method,args)=>{try{return await f[method](...args)}catch(e){return {ok:false,error:String(e)}}};
   });
  }
  const call=(p,method,...args)=>p.evaluate(({method,args})=>window.call(method,args),{method,args});
  await call(a,"initialize");
  const leg={pain:false,unsure:false,safeSupported:true,safeBilateral:true,safeExit:true,fullSupported:true,easySupportedVerified:true,easyBilateralVerified:true};
  const profile={id:"synthetic-pistol",frequency:2,mode:"complementary",load:"none",availableDays:[0,3],existingDays:[],existingSets:[],equipment:{support:true,seat:true,wedge:true,weight:true,wall:true},legs:{left:leg,right:leg}};
  const cr=await call(a,"create",profile,0);check(cr.ok,engine+" initial journal");
  const request={availableDays:[1,4]};
  const preview=await a.evaluate(({state,day,request})=>BFitPistolState.previewSchedule(state,day,request),{state:cr.state,day,request});
  check(preview.ok,engine+" native preview");
  const original=await call(a,"exportEvidence",true);
  check(!(await call(a,"act","applySchedule",[day,request,{explicitChoice:true,token:"invalid"}],cr.revision)).ok,engine+" wrong native token denied");
  check(JSON.stringify(original)===JSON.stringify(await call(b,"exportEvidence",true)),engine+" invalid preview no mutation");
  const valid=[day,request,{explicitChoice:true,token:preview.token}];
  const changed=await Promise.all([call(a,"act","applySchedule",valid,cr.revision),call(b,"act","applySchedule",valid,cr.revision)]);
  check(changed.filter(x=>x.ok).length===1,engine+" competing schedule commits");
  const latest=changed.find(x=>x.ok);
  check(latest.state.planChanges.length===1&&JSON.stringify(latest.state.profile.availableDays)===JSON.stringify(request.availableDays),engine+" native schedule change");
  check(!(await call(a,"act","applySchedule",valid,latest.revision)).ok,engine+" obsolete native confirmation denied at current revision");
  const review=await call(a,"act","acknowledgeReview",[day,"primary","repeat",true],latest.revision);
  check(review.ok&&review.state.reviewEvents.length===1&&review.state.history.length===0,engine+" review independent of completion");
  const pause=await call(b,"act","acknowledgeReview",[day,"primary","pause",true],review.revision);
  check(pause.ok&&Object.values(pause.state.legProgress).every(x=>x.voluntaryPause),engine+" native voluntary pause");
  const status={left:{pain:false,unsure:false,recovery:"normal",safeExit:true,safeSupported:true},right:{pain:false,unsure:false,recovery:"normal",safeExit:true,safeSupported:true}};
  const resume=await call(a,"act","resumeVoluntary",[day,status,true],pause.revision);
  check(resume.ok&&Object.values(resume.state.legProgress).every(x=>!x.voluntaryPause),engine+" native voluntary return");
  check(!(await call(a,"act","resumeAfterReferral",[day,"left",{},status.left],resume.revision)).ok,engine+" clinical return not admitted by fixture");
  const held=await call(b,"report",{unsure:true},["left"]);
  check(held.ok&&held.safety.blocked,engine+" canonical report");
  check(!(await call(a,"act","acknowledgeReview",[day,"primary","repeat",true],held.revision)).ok,engine+" review cannot bypass safety");
  const last=await call(a,"inspect");
  check(last.ok&&last.state.history.length===0&&!last.state.achievements.left&&!last.state.achievements.right,engine+" no synthetic completion or achievement");
  await ctx.close();
  console.log("ADVANCED-NATIVE "+engine+" PASS");
 }finally{await browser.close();}
}
console.log(JSON.stringify({groups,expected:42,releaseAdmission:false}));assert.equal(groups,42);
