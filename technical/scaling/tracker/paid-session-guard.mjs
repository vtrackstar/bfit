import {freezePrescription,evaluatePrescription} from "./private-plan-adapter.mjs";
// Staging-only adapter for the existing safety ledger and tracker. No customer delivery,
// provider calls, diagnosis, automatic clearance or coupon authority.
import {validatePlan,loadLog,saveLog,editEntry,restoreJSON,progress,storageKey,preserveInterruptions,ensureCanClear,classifyWorkingSets,safetySourceForPlan,appendReviewRecord} from "./workout-tracker.mjs";

const SOURCE_MAP=Object.freeze({
  "bfit-premade-hypertrophy-3d":"paid-hypertrophy",
  "bfit-premade-hypertrophy-4d":"paid-hypertrophy",
  "bfit-premade-body-recomposition-3d":"paid-body-recomposition",
  "bfit-premade-body-recomposition-4d":"paid-body-recomposition"
});
const complete=e=>["completed","adapted","partial"].includes(e.status);
const idOK=s=>typeof s==="string"&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(s);
export function paidSafetySource(planId){
  if(!Object.hasOwn(SOURCE_MAP,planId))throw Error("Unknown paid program.");
  return SOURCE_MAP[planId];
}

// One active attempt per product in a browser; changing splits cannot clear it.
// An interruption marker is independent of the workout backup, not a second safety ledger.
// Interrupted attempts are not eligible for new completion credit; coach review is required.
// Local storage cannot supply an atomic cross-tab transaction or cross-device guarantee.
export function createPaidSessionGuard({plan,storage,ledger,clock=()=>new Date()}){
  validatePlan(plan);
  const source=paidSafetySource(plan.plan_id);
  if(safetySourceForPlan(plan)!==source)throw Error("Safety source mismatch.");
  const fixture=plan.plan_instance_id==="fixture"&&plan.plan_version==="v1";
  if(!fixture&&plan.private_manifest_bound!==true)throw Error("Bind the actual delivered private manifest first.");
  const activeKey="bfit-paid-attempt-v1:active:"+source;
  const planFields=["plan_id","plan_version","plan_instance_id"];
  const identity=Object.fromEntries(planFields.map(k=>[k,plan[k]]));
  const matches=a=>a&&planFields.every(k=>a[k]===identity[k]);
  const keyFor=a=>"bfit-paid-attempt-v1:interrupted:"+planFields.map(k=>a[k]).concat(a.session_id).join(":");
  let failed=false;
  function fail(message){failed=true;throw Error(message);}
  function assertUsable(){
    if(failed)throw Error("Safety or workout records could not be saved. Stop training and review your records.");
    const q=ledger.inspect(source);
    if(!q?.ok||q.blocked)throw Error("Training is paused. Review the existing BFit safety concern before continuing.");
  }
  function active(){
    const raw=storage.getItem(activeKey);
    if(raw===null)return null;
    const a=JSON.parse(raw);
    if(!a||Object.keys(a).length!==6||!Array.isArray(a.prescription)||!Array.isArray(a.holdHistory)||a.holdHistory.some(x=>typeof x!=="string")||!planFields.every(k=>idOK(a[k]))||!idOK(a.session_id)||paidSafetySource(a.plan_id)!==source)fail("Invalid active workout record. Stop training.");
    return a;
  }
  function writeVerified(key,value){
    try{storage.setItem(key,value);if(storage.getItem(key)!==value)fail("Could not confirm workout record.");}
    catch(e){failed=true;throw e;}
  }
  function clearActive(a){
    if(JSON.stringify(active())!==JSON.stringify(a))fail("Workout record changed. Stop and review.");
    try{storage.removeItem(activeKey);if(storage.getItem(activeKey)!==null)fail("Could not close workout record.");}catch(e){failed=true;throw e;}
  }
  function markInterrupted(a){if(a)writeVerified(keyFor(a),"interrupted");}
  function interrupted(id){return storage.getItem(keyFor({...identity,session_id:id}))!==null;}
  function session(id){const s=plan.sessions.find(x=>x.session_id===id);if(!s)throw Error("Unknown workout.");return s;}
  function getLog(){return loadLog(plan,storage);}
  function writeLog(next){saveLog(plan,next,storage);if(storage.getItem(storageKey(plan))!==JSON.stringify(next))fail("Could not confirm saved workout log.");}
  function ensureCurrent(raw){if(storage.getItem(storageKey(plan))!==raw)throw Error("Workout log changed. Reopen before editing.");}
  function ensureActive(a){if(JSON.stringify(active())!==JSON.stringify(a))throw Error("Active workout changed. Reopen before editing.");}
  function inspect(){
    const q=ledger.inspect(source);
    let a=null,log=null,blocked=true;
    try{
      a=active();log=getLog();
      // A broad/related hold observed during an active attempt also interrupts it.
      if(a&&(!q?.ok||q.blocked||JSON.stringify(q.history)!==JSON.stringify(a.holdHistory)))markInterrupted(a);
      blocked=failed||!q?.ok||q.blocked||(a!==null&&!matches(a));
      const conflicts=log.entries.filter(e=>complete(e)&&interrupted(e.session_id)).map(e=>e.session_id);
      // Preserve raw records and fail review closed rather than hiding historical conflicts.
      const interruptedActive=!!a&&matches(a)&&interrupted(a.session_id);
      return {blocked:blocked||conflicts.length>0||interruptedActive,interruptedActive,active:a,log,conflicts,progress:conflicts.length?null:progress(plan,log,clock())};
    }catch(e){failed=true;return {blocked:true,active:a,log,conflicts:[],progress:null,error:"Records unavailable. Stop training."};}
  }
  function begin(id,choices={}){
    session(id);assertUsable();if(inspect().blocked)throw Error("Review conflicting workout records first.");
    const a=active(),log=getLog();
    if(a||interrupted(id)||log.review_history?.some(r=>r.session_id===id)||["interrupted","incomplete"].includes(log.entries.find(e=>e.session_id===id).status)||complete(log.entries.find(e=>e.session_id===id)))throw Error("Finish or review the previous workout record first.");
    const q=ledger.inspect(source);if(!q.ok||q.blocked||!Array.isArray(q.history))throw Error("Safety record unavailable.");
    const prescription=fixture&&!session(id).working_sets?[]:freezePrescription(session(id),choices);
    const next={...identity,session_id:id,holdHistory:q.history,prescription};
    assertUsable();if(active())throw Error("Another workout is already active.");
    writeVerified(activeKey,JSON.stringify(next));
    return inspect();
  }
  function finish(id,{status="completed",notes="",work}={}){
    session(id);assertUsable();const inspected=inspect();if(inspected.blocked)throw Error("Review conflicting workout records before completing.");
    const a=active();if(!matches(a)||a.session_id!==id||interrupted(id))throw Error("This workout cannot be marked complete. Review the interrupted or active attempt.");
    if(a.prescription.length){
      const result=evaluatePrescription(a.prescription,work);
      status=result.credit===1?(result.adapted?"adapted":"completed"):result.credit===0.5?"partial":"incomplete";work=result.work;
    }else if(!fixture&&session(id).required)throw Error("Prescribed working sets are unavailable.");
    if(!["completed","adapted","partial","incomplete"].includes(status))throw Error("Invalid completion status.");
    const raw=storage.getItem(storageKey(plan)),log=getLog();
    if(complete(log.entries.find(e=>e.session_id===id)))throw Error("Workout is already recorded.");
    if(status==="partial"&&classifyWorkingSets(work).credit!==0.5)throw Error("Partial credit requires 75–99% of prescribed work.");
    const next=editEntry(plan,log,id,{status,notes,work,entry_source:"native"},clock());
    assertUsable();ensureActive(a);ensureCurrent(raw);
    try{writeLog(next);}catch(e){failed=true;throw e;}
    // If a hold appears while saving, quarantine the attempt; do not issue a completion claim.
    const q=ledger.inspect(source);
    if(!q?.ok||q.blocked||JSON.stringify(q.history)!==JSON.stringify(a.holdHistory)){markInterrupted(a);return inspect();}
    clearActive(a);return inspect();
  }
  function report(answer){
    if(!["pain","unsure","urgent"].includes(answer))throw Error("Unknown safety concern.");
    // Stop immediately. Record the canonical hold before any workout credit operation.
    let q;try{q=ledger.report(source,answer==="pain"?"local":"broad");if(!q?.ok)failed=true;}catch(e){failed=true;}
    try{markInterrupted(active());}catch(e){failed=true;}
    return inspect();
  }
  function abandon(notes="",work){
    inspect();const a=active();if(!matches(a))throw Error("Review the active workout in its original schedule.");
    // Keep actual work as notes, not as a completed or adapted workout.
    const raw=storage.getItem(storageKey(plan)),log=getLog(),old=log.entries.find(e=>e.session_id===a.session_id);
    if(!old||complete(old))throw Error("Existing completion requires review; nothing has been overwritten.");
    const stopped=interrupted(a.session_id);if(!stopped&&work!==undefined)throw Error("Use Finish and log actual work when stopping for ordinary schedule reasons.");
    if(work!==undefined&&a.prescription.length)work=evaluatePrescription(a.prescription,work).work;
    const next=editEntry(plan,log,a.session_id,{status:stopped?"interrupted":"not_started",work:stopped?work:undefined,notes:[old.notes,notes].filter(Boolean).join("\n").slice(0,1000),entry_source:"native"},clock());
    ensureActive(a);ensureCurrent(raw);
    try{writeLog(next);}catch(e){failed=true;throw e;}
    clearActive(a);return inspect();
  }
  function requestReview(id,details){
    session(id);
    // Recording a retrospective report is not training. Do not clear or
    // resolve safety holds. Never edit or replace an active attempt.
    const inspected=inspect();
    if(failed||!inspected.log||!inspected.progress||active())throw Error("Close or review the active workout before recording history.");
    const raw=storage.getItem(storageKey(plan)),log=getLog();
    const next=appendReviewRecord(plan,log,id,details,clock());
    if(active())throw Error("A workout started before review was recorded.");
    ensureCurrent(raw);
    try{writeLog(next);}catch(e){failed=true;throw e;}
    return inspect();
  }
  function restore(raw){
    assertUsable();if(active())throw Error("Close or review the active workout before restoring.");
    const previous=storage.getItem(storageKey(plan));
    const current=getLog();
    const next=preserveInterruptions(plan,current,restoreJSON(plan,raw,clock()));
    if(next.entries.some(e=>complete(e)&&interrupted(e.session_id)))throw Error("Backup includes an interrupted workout. Keep the current log for review.");
    assertUsable();if(active())throw Error("Workout started before restore.");ensureCurrent(previous);
    // Candidate: no replacement of an existing record. Identical validated backup is a no-op.
    if(previous!==null){
      if(JSON.stringify(current)!==JSON.stringify(next))throw Error("Your current workout record has not been replaced. Keep both backups for review.");
      return inspect();
    }
    try{writeLog(next);}catch(e){failed=true;throw e;}
    return inspect();
  }
  function clear(){
    assertUsable();if(active())throw Error("Review the active workout before clearing.");
    const raw=storage.getItem(storageKey(plan)),log=getLog();ensureCanClear(plan,log);
    if(plan.sessions.some(s=>interrupted(s.session_id)))throw Error("Keep interrupted workout records for review.");
    ensureCurrent(raw);storage.removeItem(storageKey(plan));
    if(storage.getItem(storageKey(plan))!==null)fail("Could not confirm clear.");
    return inspect();
  }
  return Object.freeze({source,inspect,begin,finish,report,abandon,requestReview,restore,clear});
}
