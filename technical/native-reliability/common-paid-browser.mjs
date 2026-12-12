// Synthetic v2, actual native guard and canonical ledger, no customer records.
import {chromium,firefox,webkit} from "playwright";
import assert from "node:assert/strict";
const root="http://127.0.0.1:8765";
let groups=0;
const check=(v,label)=>{assert(v,label);groups++};
const work={work:[{id:"example-a",planned:2,done:2}]};
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch();
 try{
 for(const family of ["hypertrophy","body-recomposition"])for(const days of [3,4]){
  const label=engine+"/"+family+"/"+days;
  const context=await browser.newContext(),a=await context.newPage(),b=await context.newPage();
  async function setup(page){
   await page.goto(root+"/free-source/technical/offline/native/transaction-fixture.html");
   await page.evaluate(async({family,days})=>{
    const script=document.createElement("script");script.src="/paid-source/shared/safety-ledger.js";await new Promise((resolve,reject)=>{script.onload=resolve;script.onerror=reject;document.head.append(script);});
    const {initializeSyntheticAuthority,openSyntheticPaidAuthority}=await import("/technical/native-reliability/common-paid-adapter.fixture.mjs");
    const {createPaidSessionGuard}=await import("/paid-source/technical/scaling/tracker/paid-session-guard.mjs");
    const {bindPrivatePlan}=await import("/paid-source/technical/scaling/tracker/private-plan-adapter.mjs");
    const {emptyLog,backupJSON}=await import("/paid-source/technical/scaling/tracker/workout-tracker.mjs");
    function makePlan(f,d){
     const id="bfit-premade-"+f+"-"+d+"d";
     return bindPrivatePlan({plans:[{plan_id:id,plan_version:"synthetic-tx-v2",duration_weeks:12,days_per_week:d,required_sessions:12*d,sessions:Array.from({length:12*d},(_,i)=>({session_id:"synthetic-"+i,planned_week:Math.floor(i/d)+1,planned_day:i%d+1,required:true,title:"Fictional workout",exercises:[{exercise_id:"example-a",sets_default:2,sets_entry_option:1,sets_min_recovery_option:1,sets_cap:2}]}))}]},{planId:id,planVersion:"synthetic-tx-v2",planInstanceId:"synthetic-tx-demo",coachVerified:true});
    }
    const plan=makePlan(family,days);
    const other=makePlan(family==="hypertrophy"?"body-recomposition":"hypertrophy",days);
    window.oldBackup=backupJSON(plan,emptyLog(plan));
    window.initialize=()=>initializeSyntheticAuthority(indexedDB,true);
    window.attach=async(fault=false,foreign=false)=>{window.authority=await openSyntheticPaidAuthority({indexedDB,plan:foreign?other:plan,createLedger:s=>{const ledger=BFitSafetyLedger.createStore(s);return fault?{...ledger,report:()=>({ok:false,blocked:true})}:ledger;},createGuard:createPaidSessionGuard,fixtureConfirmed:true});};
    window.call=async(method,args=[],rev)=>{try{return await authority.perform(method,args,rev)}catch(e){return {ok:false,error:String(e)}}};
    window.exportFixture=async(confirmed=true)=>{try{return await authority.exportEvidence(confirmed)}catch(e){return {error:String(e)}}};
   },{family,days});
  }
  await setup(a);await setup(b);
  await a.evaluate(()=>initialize());
  await Promise.all([a.evaluate(()=>attach()),b.evaluate(()=>attach())]);
  const call=(p,method,args=[],rev)=>p.evaluate(({method,args,rev})=>window.call(method,args,rev),{method,args,rev});
  const exp=p=>p.evaluate(()=>exportFixture());
  const initial=await call(a,"inspect");check(initial.ok&&initial.revision===0,label+" initial revision");
  check(!(await call(a,"begin",["synthetic-0"])).ok,label+" missing revision denied");
  const begins=await Promise.all([call(a,"begin",["synthetic-0"],0),call(b,"begin",["synthetic-0"],0)]);
  check(begins.filter(x=>x.ok).length===1,label+" concurrent begin");
  const rev=begins.find(x=>x.ok).revision;
  const ends=await Promise.all([call(a,"finish",["synthetic-0",work],rev),call(b,"finish",["synthetic-0",work],rev)]);
  check(ends.filter(x=>x.ok).length===1,label+" concurrent finish");
  const done=await call(a,"inspect");
  check(done.ok&&done.value.progress.completed===1,label+" exactly one completion");
  const beforeRestore=await exp(a);
  check(!(await call(a,"restore",[await a.evaluate(()=>oldBackup)],done.revision)).ok,label+" older backup refused");
  check(JSON.stringify(await exp(b))===JSON.stringify(beforeRestore),label+" rejected backup preserved bytes");
  const begun=await call(a,"begin",["synthetic-1"],done.revision);
  check(begun.ok,label+" second begin");
  const abandoned=await call(a,"abandon",["Fictional ordinary stop"],begun.revision);
  check(abandoned.ok,label+" ordinary stop");
  const again=await call(b,"begin",["synthetic-1"],abandoned.revision);
  check(again.ok,label+" new attempt");
  check(!(await call(a,"finish",["synthetic-1",work],begun.revision)).ok,label+" stale old attempt denied");
  await b.evaluate(()=>{authority.close();return attach(false,true)});
  const held=await call(b,"report",["unsure"],0);
  check(held.ok&&held.value.blocked,label+" foreign broad report accepted despite stale revision");
  check(!(await call(a,"finish",["synthetic-1",work],held.revision)).ok,label+" cross-program safety blocks finish");
  const observed=await call(a,"inspect");
  check(observed.ok&&observed.value.blocked&&observed.value.interruptedActive&&observed.value.progress.completed===1,label+" interrupted attempt and credit preserved");
  check((await exp(a)).snapshot.rows.some(([k])=>k.startsWith("bfit-paid-attempt-v1:interrupted:")),label+" committed interruption marker");
  await a.evaluate(()=>authority.close());await setup(a);await a.evaluate(()=>attach());
  const resumed=await call(a,"inspect");check(resumed.ok&&resumed.value.blocked,label+" reload retains hold");
  check(!!(await a.evaluate(()=>exportFixture(false))).error,label+" explicit export required");
  const prior=await exp(a);
  const aborted=await a.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open("bfit-common-native-fixture-v1",1);r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,t=db.transaction("authority","readwrite");t.onabort=()=>{db.close();resolve(true)};t.objectStore("authority").put({invalid:true},"snapshot");t.abort();};}));
  check(aborted&&JSON.stringify(prior)===JSON.stringify(await exp(b)),label+" abort preserves evidence");
  check(await a.evaluate(()=>!Object.keys(localStorage).some(k=>k.includes("synthetic-tx-v2"))),label+" no legacy writes");
  await a.evaluate(()=>{authority.close();return attach(true)});
  check(!(await call(a,"report",["pain"])).ok,label+" unconfirmed native report fails closed");
  const evidence=await exp(a);
  check(evidence.snapshot.quarantined===true,label+" quarantine retained and exportable");
  check(!(await call(b,"inspect")).ok,label+" other handle refuses quarantined state");
  await context.close();
  console.log("TX-V2 "+label+" PASS");
 }
 }finally{await browser.close()}
}
console.log(JSON.stringify({groups,expected:264,releaseAdmission:false,scope:"common native transaction paid regression; no production migration"}));assert.equal(groups,264);
