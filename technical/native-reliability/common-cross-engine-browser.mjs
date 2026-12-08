// Same-origin cross-engine integration, fictional native records only.
import {chromium,firefox,webkit} from "playwright";
import assert from "node:assert/strict";
const root="http://127.0.0.1:8765",day="2026-12-07";let groups=0;
const check=(v,label)=>{assert(v,label);groups++};
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{for(const origin of ["paid","pistol"]){
  const ctx=await browser.newContext(),a=await ctx.newPage(),b=await ctx.newPage(),label=engine+"/"+origin;
  for(const p of [a,b]){
   await p.goto(root+"/free-source/technical/offline/native/transaction-fixture.html");
   await p.evaluate(async()=>{
    const load=async url=>{const script=document.createElement("script");script.src=url;await new Promise((resolve,reject)=>{script.onload=resolve;script.onerror=reject;document.head.append(script);});};
    for(const path of ["engine.js","adaptive-state.js","journal.js"])await load("/free-source/milestones/first-pistol-squat/"+path);
    await load("/paid-source/shared/safety-ledger.js");
    const {createPistolFixture}=await import("/technical/native-reliability/common-pistol-adapter.fixture.mjs");
    const {openSyntheticPaidAuthority}=await import("/technical/native-reliability/common-paid-adapter.fixture.mjs");
    const {createPaidSessionGuard}=await import("/paid-source/technical/scaling/tracker/paid-session-guard.mjs");
    const {bindPrivatePlan}=await import("/paid-source/technical/scaling/tracker/private-plan-adapter.mjs");
    const id="bfit-premade-hypertrophy-3d";
    const plan=bindPrivatePlan({plans:[{plan_id:id,plan_version:"synthetic-common-v1",duration_weeks:12,days_per_week:3,required_sessions:36,sessions:Array.from({length:36},(_,i)=>({session_id:"synthetic-"+i,planned_week:Math.floor(i/3)+1,planned_day:i%3+1,required:true,title:"Fictional workout",exercises:[{exercise_id:"example-a",sets_default:2,sets_entry_option:1,sets_min_recovery_option:1,sets_cap:2}]}))}]},{planId:id,planVersion:"synthetic-common-v1",planInstanceId:"synthetic-common-demo",coachVerified:true});
    window.pistol=createPistolFixture({idb:indexedDB,J:BFitPistolJournal,L:BFitSafetyLedger,confirmed:true});
    window.paid=await openSyntheticPaidAuthority({indexedDB,plan,createLedger:s=>BFitSafetyLedger.createStore(s),createGuard:createPaidSessionGuard,fixtureConfirmed:true});
    window.call=async(which,method,args)=>{try{return await window[which][method](...args)}catch(e){return {ok:false,error:String(e)}}};
   });
  }
  const call=(p,which,method,...args)=>p.evaluate(({which,method,args})=>window.call(which,method,args),{which,method,args});
  const pi=(p,m,...args)=>call(p,"pistol",m,...args),pa=(p,m,args=[],rev)=>call(p,"paid","perform",m,args,rev);
  check(await pi(a,"initialize")===true,label+" one authority");
  const leg={pain:false,unsure:false,safeSupported:true,safeBilateral:true,safeExit:true,fullSupported:true,easySupportedVerified:true,easyBilateralVerified:true};
  const profile={id:"synthetic-pistol",frequency:2,mode:"complementary",load:"none",availableDays:[0,3],existingDays:[],existingSets:[],equipment:{support:true,seat:true,wedge:true,weight:true,wall:true},legs:{left:leg,right:leg}};
  const cr=await pi(a,"create",profile,0);check(cr.ok,label+" native journal");
  const paidInitial=await pa(b,"inspect");check(paidInitial.ok&&paidInitial.revision===cr.revision,label+" shared revision");
  const start=await pa(b,"begin",["synthetic-0"],cr.revision);check(start.ok,label+" paid start");
  const status={left:{pain:false,unsure:false,recovery:"normal",safeExit:true,safeSupported:true},right:{pain:false,unsure:false,recovery:"normal",safeExit:true,safeSupported:true}};
  const session=cr.state.plan.sessions.find(s=>s.day===0);
  check(!(await pi(a,"act","begin",[day,session.id,status,{confirmReduced:true}],cr.revision)).ok,label+" cross-engine stale revision");
  const ps=await pi(a,"act","begin",[day,session.id,status,{confirmReduced:true}],start.revision);check(ps.ok&&ps.state.activeSession,label+" pistol active");
  const h=origin==="paid"?await pa(b,"report",["unsure"],0):await pi(a,"report",{unsure:true},["left"]);
  check(h.ok,label+" broad hold recorded");
  const p=await pi(a,"inspect"),q=await pa(b,"inspect");
  check(p.ok&&p.safety.blocked&&q.ok&&q.value.blocked&&q.value.interruptedActive,label+" both engines see same hold");
  const exp=await pi(a,"exportEvidence",true);
  check(exp.snapshot.rows.filter(([k])=>k.startsWith("bfit-safety-v1:hold:")).length===1,label+" one canonical hold");
  check(exp.snapshot.rows.some(([k])=>k==="bfit-first-pistol-squat-v1")&&exp.snapshot.rows.some(([k])=>k.startsWith("bfit-paid-attempt-v1:interrupted:")),label+" evidence from both engines");
  check(!(await pa(b,"finish",["synthetic-0",{work:[{id:"example-a",planned:2,done:2}]}],q.revision)).ok,label+" paid finish blocked");
  check(!(await pi(a,"act","finish",[status,{savePartial:true}],q.revision)).ok,label+" pistol completion blocked");
  const end=await pi(a,"act","finish",[status,{forceIncomplete:true}],q.revision);
  check(end.ok&&end.state.history.length===1&&!end.state.history[0].complete&&!end.state.history[0].qualified,label+" preserve incomplete workout only");
  const current=await pa(b,"inspect");check(current.ok&&current.value.progress.completed===0&&current.value.blocked,label+" no paid completion credit");
  check(JSON.stringify(await pi(a,"exportEvidence",true))===JSON.stringify(await call(b,"paid","exportEvidence",true)),label+" same recovery evidence");
  check(await a.evaluate(()=>Object.keys(localStorage).length===0),label+" no legacy records");
  await ctx.close();
  console.log("CROSS-NATIVE "+label+" PASS");
 }}finally{await browser.close()}
}
console.log(JSON.stringify({groups,expected:96,releaseAdmission:false}));assert.equal(groups,96);
