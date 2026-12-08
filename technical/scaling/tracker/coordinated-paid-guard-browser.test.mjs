// Actual candidate native guard + real same-origin Web Locks and localStorage, synthetic plan only.
import {chromium,firefox,webkit} from "playwright";
import assert from "node:assert/strict";
const root="http://127.0.0.1:8765";
let checks=0;const check=(v,label)=>{assert(v,label);checks++};
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const context=await browser.newContext();
  const a=await context.newPage(),b=await context.newPage();
  const setup=async(page)=>{
   await page.goto(root+"/technical/scaling/tracker/preview.html");
   await page.evaluate(async()=>{
    const {createCoordinatedPaidGuard}=await import("./coordinated-paid-guard.mjs");
    const {bindPrivatePlan}=await import("./private-plan-adapter.mjs");
    const id="bfit-premade-hypertrophy-3d";
    const plan=bindPrivatePlan({plans:[{plan_id:id,plan_version:"synthetic-coordination-v1",duration_weeks:12,days_per_week:3,required_sessions:36,sessions:Array.from({length:36},(_,i)=>({session_id:"synthetic-"+i,planned_week:Math.floor(i/3)+1,planned_day:i%3+1,required:true,title:"Fictional workout",exercises:[{exercise_id:"example-a",sets_default:2,sets_entry_option:1,sets_min_recovery_option:1,sets_cap:2}]}))}]},{planId:id,planVersion:"synthetic-coordination-v1",planInstanceId:"synthetic-lock-demo",coachVerified:true});
    const ledger=BFitSafetyLedger.createStore(localStorage);
    window.guard=createCoordinatedPaidGuard({plan,storage:localStorage,ledger,locks:navigator.locks,admitted:true});
    window.nativeCall=async(method,args)=>{try{return {ok:true,value:await guard[method](...args)}}catch(e){return {ok:false,error:String(e)}}};
    window.guardPlan=plan;
   });
  };
  await setup(a);await setup(b);
  const call=(page,method,...args)=>page.evaluate(({method,args})=>window.nativeCall(method,args),{method,args});
  const [one,two]=await Promise.all([call(a,"begin","synthetic-0"),call(b,"begin","synthetic-0")]);
  const startEvidence=await Promise.all([a,b].map(p=>p.evaluate(()=>({active:localStorage.getItem("bfit-paid-attempt-v1:active:paid-hypertrophy"),lockAPI:typeof navigator.locks?.request}))));
  console.log("NATIVE-COORDINATION "+JSON.stringify({engine,begin:[one.ok?{ok:true}:{ok:false,error:one.error},two.ok?{ok:true}:{ok:false,error:two.error}],startEvidence}));
  check(Number(one.ok)+Number(two.ok)===1,engine+" simultaneous begin");
  const [first,second]=await Promise.all([call(a,"finish","synthetic-0",{work:[{id:"example-a",planned:2,done:2}]}),call(b,"finish","synthetic-0",{work:[{id:"example-a",planned:2,done:2}]})]);
  check(Number(first.ok)+Number(second.ok)===1,engine+" duplicate finish");
  check((await call(a,"inspect")).value.progress.completed===1,engine+" preserved credit");
  check((await call(a,"begin","synthetic-1")).ok,engine+" second begin");
  check((await call(b,"report","pain")).ok,engine+" report");
  check(!(await call(a,"finish","synthetic-1",{work:[{id:"example-a",planned:2,done:2}]})).ok,engine+" hold blocks finish");
  check((await call(a,"inspect")).value.blocked===true,engine+" hold visible");
  check(await b.evaluate(async()=>{const {createCoordinatedPaidGuard}=await import("./coordinated-paid-guard.mjs");try{createCoordinatedPaidGuard({plan:guardPlan,storage:localStorage,ledger:BFitSafetyLedger.createStore(localStorage),locks:null,admitted:true});return false}catch{return true}}),engine+" absent locks rejected");
  check(await a.evaluate(()=>typeof guard.clear==="undefined"),engine+" no destructive clear");
  await a.evaluate(()=>guard.markUnavailable());
  check(!(await call(a,"inspect")).ok,engine+" unavailable boundary");
  await context.close();
 }finally{await browser.close()}
}
console.log(JSON.stringify({checks,expected:30,releaseAdmission:false,scope:"same-origin participating native paid guard only"}));assert.equal(checks,30);
