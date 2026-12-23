// Timer-specific native 5K transaction diagnostic. Fictional clock/owner only; no production authorization.
// Native engine, structural validator, phase/totals and commitRecord are injected from pinned source.
import {initializeFixture,mutateFixture,exportFixture} from "./common-transaction.fixture.mjs";
const KEY="bfit-first-5k-dev-v1",ATTEMPT="bfit-fixture-5k-attempt",SOURCE="first-5k";
const fail=error=>({ok:false,error});
export function createNative5KFixture({idb,E,L,validate,phases,totals,commitRecord,advance,day,confirmed,measurementRecord=null}){
 if(confirmed!==true||location.hostname!=="127.0.0.1"||![validate,phases,totals,commitRecord,advance,day].every(f=>typeof f==="function"))throw Error("Fictional native timer diagnostic only");
 const read=s=>{const raw=s.getItem(KEY);return raw===null?null:validate(JSON.parse(raw),day());};
 const owner=s=>{const raw=s.getItem(ATTEMPT);if(raw===null)return null;const m=JSON.parse(raw);if(!/^synthetic-[a-z0-9-]{1,80}$/.test(m.owner)||typeof m.running!=="boolean"||!Number.isSafeInteger(m.sequence)||m.sequence<0)throw Error("Attempt marker invalid");return m;};
 const ledger=s=>L.createStore(s,{today:()=>new Date(day()*86400000).toISOString().slice(0,10)});
 const inspect=()=>mutateFixture(idb,{allowStaleSafety:true,decide:s=>({ok:true,data:read(s),attempt:owner(s),safety:ledger(s).inspect(SOURCE)})});
 const report=(answer)=>mutateFixture(idb,{allowStaleSafety:true,decide:s=>{
  if(!["localized","sharp","unsure","urgent"].includes(answer))return fail("Invalid safety report");
  const q=ledger(s).report(SOURCE,["unsure","urgent"].includes(answer)?"broad":"local");if(!q.ok)return {ok:false,quarantine:true,error:"Safety report not confirmed"};
  try{
   const x=read(s),m=owner(s);if(m)s.setItem(ATTEMPT,JSON.stringify({...m,running:false}));
   if(x&&!x.state.paused){
    // Keep exact native active/pending evidence without converting it into a completed workout.
    const previous=x.state.symptomUnfinished;
    x.state={...x.state,paused:true,pauseReason:answer==="urgent"?"urgent":"symptoms",safetyAcknowledged:false,symptomUnfinished:{active:x.active,pending:x.pending,symptoms:answer,...(previous?{previous}:{})}};
    x.active=null;x.pending=null;validate(x,day());s.setItem(KEY,JSON.stringify(x));
   }
   return {ok:true,safety:ledger(s).inspect(SOURCE),nativePreserved:true};
  }catch(e){return {ok:true,safety:ledger(s).inspect(SOURCE),nativePreserved:false};}
 }});
 async function act(method,args,revision,receiptId=null){
  if(!["intake","plan","start","checkpoint","pause","finish","log","recover","reviewAttempt","reentry","acknowledgeSafety","returnAfterConcern"].includes(method)||!args||typeof args!=="object")throw Error("Unknown fictional native action");
  const receipt=receiptId===null?null:{id:receiptId,action:JSON.stringify({method,args})};
  if(method==="checkpoint"&&receipt)throw Error("Timer checkpoints do not accumulate per-tick receipts");
  return mutateFixture(idb,{expectedRevision:revision,receipt,decide:s=>{
   const health=ledger(s).inspect(SOURCE);if(!health.ok||health.blocked&&!["acknowledgeSafety","returnAfterConcern"].includes(method))return fail("Safety hold");
   const x=read(s),m=owner(s),today=day();
   const save=(d,attempt=m)=>{validate(d,today);s.setItem(KEY,JSON.stringify(d));if(attempt)s.setItem(ATTEMPT,JSON.stringify(attempt));else s.removeItem(ATTEMPT);return {ok:true,data:d,attempt};};
   if(method==="intake"){
    if(x||m||args.healthHold!==false||!["runwalk","continuous"].includes(args.goal)||![2,3].includes(args.days)||!Number.isInteger(args.walkMin)||args.walkMin<5||args.walkMin>30)return fail("Initial fictional intake not admitted");
    const state=E.start({goal:args.goal,days:args.days,walkMin:args.walkMin,goalTimeSec:null,healthHold:false},[],today);if(state.action!=="start")return fail(state.reason);
    return save({version:1,state,active:null,pending:null},null);
   }
   if(!x)return fail("No available native plan");
   if(method==="acknowledgeSafety"){
    if(!receipt||!x.state.paused||x.active||x.pending||args.understood!==true||x.state.safetyAcknowledged===true)return fail("Explicit safety acknowledgement required");
    x.state.safetyAcknowledged=true;return save(x,m);
   }
   if(method==="returnAfterConcern"||method==="reentry"){
    const old=x.state,clinical=method==="returnAfterConcern";
    if(!receipt||x.active||x.pending||m?.running||!Number.isInteger(args.walkMin)||args.walkMin<5||args.walkMin>30||args.walkMin%5!==0)return fail("Starting point not available");
    if(clinical){
     if(!old.paused||old.safetyAcknowledged!==true||args.advice!==true||args.safeNow!==true||!health.active.length||health.active.some(h=>h.source!==SOURCE||h.day>=new Date(today*86400000).toISOString().slice(0,10)))return fail("Keep training stopped. Return later, consistent with healthcare advice.");
    }else if(old.paused||health.blocked||m||!old.reentryNeeded||old.completed||args.ready!==true)return fail("Ordinary restart not available");
    const fresh=E.start({goal:old.goal,days:old.requestedDays,walkMin:args.walkMin,goalTimeSec:old.goalTimeSec},[],today);
    if(fresh.action!=="start")return fail(fresh.reason);
    // Same native reentry/return fields; preserve prior history, epoch boundary and symptom evidence.
    x.state={...fresh,history:old.history,lastDay:old.lastDay,returnEpoch:today,goalRevision:old.goalRevision+1,ack:null,
     ...(clinical?{clearanceSelfReported:true,clearanceDay:today,recoveryRemaining:0}:{reentrySelfReported:true,reentryDay:today}),
     ...(old.symptomUnfinished?{symptomUnfinished:old.symptomUnfinished}:{}),
     ...(clinical&&old.completed&&old.completion?{completed:true,completion:old.completion}:{})};
    validate(x,today);
    if(clinical){
     // Stage every canonical return in a private copy. A refused return must not partially resolve holds.
     const rows=new Map(Array.from({length:s.length},(_,i)=>s.key(i)).map(k=>[k,s.getItem(k)]));
     const shadow={get length(){return rows.size},key:i=>[...rows.keys()][i]??null,getItem:k=>rows.get(k)??null,setItem:(k,v)=>rows.set(k,String(v))};
     const copy=ledger(shadow);
     for(const h of health.active){const r=copy.resolve(SOURCE,h.id,{advice:args.advice,safeNow:args.safeNow});if(!r.ok)return fail("Canonical return refused");}
     const q=copy.inspect(SOURCE);if(!q.ok||q.blocked)return fail("Safety hold remains");
     for(const [k,v] of rows)if(k.startsWith("bfit-safety-v1:return:")&&s.getItem(k)!==v)s.setItem(k,v);
    }
    return save(x,null);
   }
   if(x.state.paused)return fail("No available native plan");
   if(method==="plan"){
    if(x.active||x.pending||m||args.symptoms!=="none"||!["normal","mild","heavy"].includes(args.recovery)||x.state.lastDay!==null&&today-x.state.lastDay<2)return fail("Native plan not available");
    const d=E.next(x.state,x.state.returnEpoch===undefined?x.state.history:x.state.history.filter(r=>r.day>=x.state.returnEpoch),today,{recovery:args.recovery,symptoms:"none",hardActivityToday:args.hardActivityToday===true,assessmentRequested:false,paceRequested:false});
    if(!d.workout){if(d.action==="reassess"){x.state={...d.state,reentryNeeded:true};return save(x,null);}return fail(d.reason);}
    const {state,...decision}=d;x.state=state;x.active={decision,day:today,phases:phases(d),index:0,actual:[],finished:false};return save(x,null);
   }
   if(method==="reviewAttempt"){
    // Only called by the loopback controller while it holds the exclusive cooperating-page lock.
    // Explicit review fences the old owner and never credits time or resumes automatically.
    if(!receipt||args.confirmed!==true||!m||!x.active||x.pending||args.previousOwner!==m.owner||args.sequence!==m.sequence||!/^synthetic-[a-z0-9-]{1,80}$/.test(args.owner)||args.owner===m.owner)return fail("Exact reviewed attempt required");
    if(x.active.day!==today&&!x.active.finished)return fail("Prior-day unfinished attempt requires separate review");
    return save(x,{owner:args.owner,running:false,sequence:m.sequence+1});
   }
   if(method==="start"){
    if(!x.active||x.active.finished||x.active.day!==today||!/^synthetic-[a-z0-9-]{1,80}$/.test(args.owner)||m&&(m.running||m.owner!==args.owner))return fail("Active timer owned elsewhere or unavailable");
    return save(x,{owner:args.owner,running:true,sequence:m?.sequence??0});
   }
   if(method==="checkpoint"||method==="pause"||method==="finish"){
    if(!m||args.owner!==m.owner||!x.active||x.active.finished||args.sequence!==m.sequence)return fail("Timer ownership or checkpoint changed");
    if(method==="checkpoint"){
     if(!m.running||typeof args.delta!=="number"||!Number.isFinite(args.delta)||args.delta<0||typeof args.visible!=="boolean")return fail("Invalid observed checkpoint");
     if(!args.visible||args.delta>5)return save(x,{...m,running:false,sequence:m.sequence+1});
     advance(x.active,args.delta);const finished=x.active.index>=x.active.phases.length;
     if(finished)x.active.finished=true;
     return save(x,{...m,running:!finished,sequence:m.sequence+1});
    }
    if(method==="pause")return save(x,{...m,running:false,sequence:m.sequence+1});
    if(m.running)return fail("Confirm pause before finishing");
    if(totals(x.active).totalSec===0){x.active=null;return save(x,null);}
    x.active.finished=true;return save(x,{...m,running:false,sequence:m.sequence+1});
   }
   if(method==="log"){
    if(!m||args.owner!==m.owner||m.running||!x.active?.finished||x.pending||args.symptoms!=="none")return fail("Native log unavailable");
    if(measurementRecord){
     try{const result=measurementRecord(x.active,args);x.pending={record:result.record,decision:x.active.decision,details:result.details};x.active=null;return save(x,null);}catch(e){return fail(String(e));}
    }
    if(args.effort!=="incomplete")return fail("Only native unmeasured partial log admitted");
    const a=x.active,t=totals(a);if(t.totalSec<=0)return fail("No observed work");
    // Match the native logForm shape for a partial unmeasured session, no milestone or distance claim.
    const record={...t,day:a.day,lane:a.decision.workout.lane,prescriptionId:a.decision.workout.id,fasterSec:0,mainDistanceM:null,runningDistanceM:null,continuousDistanceM:null,completed:false,check:{effort:"incomplete",recovery:"unknown",symptoms:"none"},comparable:false};
    x.pending={record,decision:a.decision,details:{measurement:null,representative:false,pacePracticeSec:0}};x.active=null;return save(x,null);
   }
   if(method==="recover"){
    if(!x.pending||x.active||m||today<=x.pending.record.day||args.symptoms!=="none"||!["normal","mild","heavy"].includes(args.recovery))return fail("Recovery not eligible");
    const p=x.pending,old=x.state.history.slice();p.record.check.recovery=args.recovery;p.record.check.symptoms="none";x.state=commitRecord(x.state,p.record,p.decision,p.details);x.pending=null;
    if(x.state.history.length!==old.length+1||!old.every((r,i)=>JSON.stringify(r)===JSON.stringify(x.state.history[i]))||(!measurementRecord&&(x.state.history.at(-1).completed||x.state.completed)))return fail("Native recovery outcome inconsistent");
    return save(x,null);
   }
   return fail("Unsupported action");
  }});
 }
 return Object.freeze({initialize:()=>initializeFixture(idb,true),inspect,act,report,exportEvidence:choice=>exportFixture(idb,choice)});
}
