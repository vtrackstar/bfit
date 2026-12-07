// Fast direct native safety mapping and journal decision regression, before browser install.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {pistolActionConcern as concern} from "./common-pistol-adapter.fixture.mjs";
let checks=0;const check=(v,name)=>{assert(v,name);checks++};
const normal={pain:false,unsure:false,urgent:false,emergency:false,recovery:"normal",safeExit:true,safeSupported:true};
const left={...normal,pain:true},right={...normal,emergency:true},both={left,right};
for(const [method,args] of [["begin",["date","id",both]],["finish",[both]],["startAttempt",["date","left",both]],["recordAttempt",["id",{status:both}]],["resumeVoluntary",["date",both]],["startComparison",["date","left",both]],["recordComparison",["id",normal,both]],["applyReassessment",["date",{},both]],["startMicro",["date",both]]]){
 const q=concern(method,args);check(q?.sides.join()==="left,right"&&q.status.pain&&q.status.emergency,method);
}
for(const [method,args] of [["chooseEasierAfterAttempt",["left","id",left]],["applyAdjustment",["date","left",{},left]],["applyTransition",["date","left","id",left]],["applySupportDose",["date","left",{},left]],["resumeAfterReferral",["date","left",{},left]]]){
 const q=concern(method,args);check(q?.sides.join()==="left"&&q.status.pain,method);
}
for(const [method,args] of [["logSet",[right]],["recordComparison",["id",right,{left:normal,right:normal}]]]){
 const q=concern(method,args);check(q?.sides.join()==="left,right"&&q.status.emergency,method);
}
for(const method of ["applySchedule","acknowledgeReview","abandonCheck"])check(concern(method,[])===null,method);
check(concern("recordComparison",["id",normal,{left:normal,right:normal}])===null,"normal comparison");
check(concern("recordAttempt",["id",{outcome:"unsure",status:{left:normal,right:normal}}])===null,"technique uncertainty distinct from symptom response");
const modules={};
for(const name of ["engine.js","adaptive-state.js","journal.js"]){
 const m={exports:{}};new Function("module","exports","require",readFileSync("main-source/milestones/first-pistol-squat/"+name,"utf8"))(m,m.exports,id=>modules[id]);modules["./"+name]=m.exports;
}
const J=modules["./journal.js"],S=modules["./adaptive-state.js"],day="2026-12-07";
const leg={pain:false,unsure:false,safeSupported:true,safeBilateral:true,safeExit:true,fullSupported:true,easySupportedVerified:true,easyBilateralVerified:true};
const profile={id:"synthetic-pistol",frequency:2,mode:"complementary",load:"none",availableDays:[0,3],existingDays:[],existingSets:[],equipment:{support:true,seat:true,wedge:true,weight:true,wall:true},legs:{left:leg,right:leg}};
const status={left:normal,right:normal},options={mode:"existing-ability",explicitChoice:true,prepared:true,fixedSupportNearby:true,currentIndependentControl:true};
let q=J.create(profile,day);check(q.ok,"valid native profile");
const step=(method,args)=>{const result=J.dispatch(q.journal,method,args,day);check(result.ok,method+": "+result.error);q=result;return result;};
let a=step("startAttempt",[day,"left",status,options]),id=a.state.dailyChecks.at(-1).id;
check(!a.state.achievements.left&&a.state.history.length===0,"reservation not achievement");
const unchanged=JSON.stringify(q.journal);
check(!J.dispatch(q.journal,"recordAttempt",[id,{outcome:"met",status,criteria:{}}],day).ok&&unchanged===JSON.stringify(q.journal),"missing criteria refused and preflight pure");
step("recordAttempt",[id,{outcome:"cancelled",status,criteria:{}}]);
check(!q.state.achievements.left&&q.state.dailyChecks.at(-1).outcome==="cancelled","cancel no award");
let b=step("startAttempt",[day,"right",status,options]);step("abandonCheck",[day,b.state.dailyChecks.at(-1).id,true]);
check(q.state.dailyChecks.at(-1).outcome==="incomplete"&&!q.state.achievements.right,"abandon no award");
step("acknowledgeReview",[day,"primary","pause",true]);
check(Object.values(q.state.legProgress).every(x=>x.voluntaryPause),"voluntary pause both sides");
step("resumeVoluntary",[day,status,true]);
check(Object.values(q.state.legProgress).every(x=>!x.voluntaryPause&&x.needsCheck),"voluntary return requires reduced check");
const request={availableDays:[1,4]},p=S.previewSchedule(q.state,day,request);check(p.ok,"native schedule preview");
const before=JSON.stringify(q.journal);
check(!J.dispatch(q.journal,"applySchedule",[day,request,{explicitChoice:true,token:"wrong"}],day).ok&&before===JSON.stringify(q.journal),"invalid token leaves history untouched");
step("applySchedule",[day,request,{explicitChoice:true,token:p.token}]);
check(q.state.history.length===0&&q.state.achievements.left===null&&q.state.achievements.right===null&&q.state.profile.availableDays.join()==="1,4","no synthetic completion or award");
check(J.encode(q.journal,day).ok,"journal replay verified");
console.log(JSON.stringify({checks,scope:"direct-native-no-browser",releaseAdmission:false}));
assert.equal(checks,39);
