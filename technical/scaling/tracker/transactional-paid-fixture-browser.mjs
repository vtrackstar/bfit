// Actual native guard and ledger inside a fictional single-snapshot IDB transaction.
import {chromium,firefox,webkit} from "playwright";
import assert from "node:assert/strict";
const root="http://127.0.0.1:8765";let checks=0;
const check=(v,label)=>{assert(v,label);checks++;};
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
  const ctx=await browser.newContext(),a=await ctx.newPage(),b=await ctx.newPage();
  async function setup(p){
   await p.goto(root+"/technical/scaling/tracker/preview.html");
   await p.evaluate(async()=>{
    const {initializeSyntheticAuthority,openSyntheticPaidAuthority}=await import("./transactional-paid-fixture.mjs");
    const {bindPrivatePlan}=await import("./private-plan-adapter.mjs");
    const id="bfit-premade-hypertrophy-3d";
    const plan=bindPrivatePlan({plans:[{plan_id:id,plan_version:"synthetic-tx-v1",duration_weeks:12,days_per_week:3,required_sessions:36,sessions:Array.from({length:36},(_,i)=>({session_id:"synthetic-"+i,planned_week:Math.floor(i/3)+1,planned_day:i%3+1,required:true,title:"Fictional workout",exercises:[{exercise_id:"example-a",sets_default:2,sets_entry_option:1,sets_min_recovery_option:1,sets_cap:2}]}))}]},{planId:id,planVersion:"synthetic-tx-v1",planInstanceId:"synthetic-tx-demo",coachVerified:true});
    window.init=()=>initializeSyntheticAuthority(indexedDB,true);
    window.attach=async()=>{window.authority=await openSyntheticPaidAuthority({indexedDB,plan,createLedger:s=>BFitSafetyLedger.createStore(s),fixtureConfirmed:true});};
    window.run=async(m,args=[])=>{try{return await authority[m](...args)}catch(e){return {ok:false,error:String(e)}}};
    window.raw=()=>new Promise((resolve,reject)=>{const r=indexedDB.open("bfit-synthetic-paid-transaction-v1",1);r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,t=db.transaction("snapshot","readonly"),g=t.objectStore("snapshot").get("authority");g.onsuccess=()=>resolve(g.result);t.oncomplete=()=>db.close();};});
   });
  }
  await setup(a);await setup(b);
  await a.evaluate(()=>attach());
  check(!(await a.evaluate(()=>run("inspect"))).ok,engine+" no implicit initialization");
  await a.evaluate(()=>authority.close());await a.evaluate(()=>init());
  await Promise.all([a.evaluate(()=>attach()),b.evaluate(()=>attach())]);
  check(await b.evaluate(async()=>{try{await init();return false}catch{return true}}),engine+" no reinitialize");
  const call=(p,m,...args)=>p.evaluate(({m,args})=>run(m,args),{m,args});
  const begins=await Promise.all([call(a,"begin","synthetic-0"),call(b,"begin","synthetic-0")]);
  check(begins.filter(x=>x.ok).length===1,engine+" one begin");
  const work={work:[{id:"example-a",planned:2,done:2}]};
  const finishes=await Promise.all([call(a,"finish","synthetic-0",work),call(b,"finish","synthetic-0",work)]);
  check(finishes.filter(x=>x.ok).length===1,engine+" one finish");
  check((await call(a,"inspect")).value.progress.completed===1,engine+" one completion");
  const before=await a.evaluate(()=>raw());
  check(!before.rows.some(([k])=>k.startsWith("bfit-paid-attempt-v1:active:")),engine+" atomic close");
  check(await a.evaluate(()=>!Object.keys(localStorage).some(k=>k.includes("synthetic-tx-demo"))),engine+" no legacy workout write");
  check((await call(a,"begin","synthetic-1")).ok,engine+" next begin");
  const held=await call(b,"report","unsure");
  check(held.ok&&held.value.blocked,engine+" hold committed");
  check(!(await call(a,"finish","synthetic-1",work)).ok,engine+" hold stops completion");
  const heldRaw=await b.evaluate(()=>raw());
  check(heldRaw.rows.some(([k])=>k.startsWith("bfit-safety-v1:hold:"))&&heldRaw.rows.some(([k])=>k.startsWith("bfit-paid-attempt-v1:interrupted:")),engine+" hold and interruption in same snapshot");
  await a.evaluate(()=>authority.close());await a.reload();await setup(a);await a.evaluate(()=>attach());
  const resumed=await call(a,"inspect");check(resumed.ok&&resumed.value.blocked&&resumed.value.progress.completed===1,engine+" reopen preserves hold and completion");
  // Explicit aborted transaction must leave committed bytes untouched. Does not simulate physical power loss.
  const prior=await a.evaluate(()=>raw());
  const aborted=await a.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open("bfit-synthetic-paid-transaction-v1",1);r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,t=db.transaction("snapshot","readwrite");t.onabort=()=>{db.close();resolve(true)};t.objectStore("snapshot").put({invalid:true},"authority");t.abort();};}));
  check(aborted&&JSON.stringify(prior)===JSON.stringify(await b.evaluate(()=>raw())),engine+" abort retains committed evidence");
  check(await a.evaluate(()=>typeof authority.clear==="undefined"),engine+" no destructive clear");
  await ctx.close();
 }finally{await browser.close()}
}
console.log(JSON.stringify({checks,expected:42,releaseAdmission:false,scope:"fictional actual native guard/ledger on isolated same-origin IndexedDB transaction; no production migration"}));assert.equal(checks,42);
