// Loopback-only final native workout action bridge. No live records, migration or training admission.
import {mutateFixture,exportFixture} from "./common-transaction.fixture.mjs";
import {createRecoveryFixture} from "./pistol-action-recovery.fixture.mjs";
const keys={"first-push-up":"bfit-first-pushup-v1","first-pull-up":"bfit-first-pullup-v1"};
export async function createSnapshotRuntime({idb,guide,L}){
 if(location.hostname!=="127.0.0.1"||!Object.hasOwn(keys,guide)||!L?.createStore)throw Error("Fictional diagnostic only");
 const key=keys[guide],recovery=createRecoveryFixture(idb,guide),ledger=s=>L.createStore(s);
 const rt={guide,current:null,draft:null,held:false,busy:false};
 rt.refresh=async()=>{const r=await mutateFixture(idb,{allowStaleSafety:true,decide:s=>({ok:true,raw:s.getItem(key),safety:ledger(s).inspect(guide)})});if(!r.ok||!r.raw||!r.safety.ok)throw Error("Confirmed records unavailable");rt.current=r;return r;};
 rt.evidence=()=>exportFixture(idb,true);
 rt.report=async (answer,native=null,interruption=null)=>{
  if(!["yes","unsure"].includes(answer))throw Error("Unsupported report");
  rt.held=true;
  const r=await mutateFixture(idb,{allowStaleSafety:true,decide:s=>{const q=ledger(s).report(guide,answer==="unsure"?"broad":"local");
   if(!q.ok)return {ok:false,quarantine:true,error:"Concern not confirmed"};
   let formPreserved=false;
   // Retain the exact submitted form as a separate, bounded safety report; never count it as practice.
   if(interruption&&typeof interruption==="object"&&typeof interruption.validate==="function"){
    try{
     const raw=s.getItem(key),state=JSON.parse(raw),entries=interruption.entries,prior=state.appSafetyReports||[];
     if(raw===interruption.expected&&interruption.validate(state)&&Array.isArray(entries)&&entries.length<=80&&JSON.stringify(entries).length<=16000&&Array.isArray(prior)&&prior.length<100){
      state.appSafetyReports=[...prior,{hold:q.hold.id,answer,stage:interruption.stage,entries:structuredClone(entries)}];
      if(interruption.validate(state)){
       // Update the native expected record and merge this evidence into its decision if possible.
       if(native&&native.expected===raw){const original=native.decide;native={...native,expected:JSON.stringify(state),decide:()=>{const out=original(raw);if(!out.ok)return out;const after=JSON.parse(out.raw);after.appSafetyReports=state.appSafetyReports;return {...out,raw:JSON.stringify(after)};}};}
       s.setItem(key,JSON.stringify(state));formPreserved=true;
      }
     }
    }catch{} // The canonical stop takes priority even if a form cannot be retained.
   }
   // Record the hold even if the native unfinished form can no longer be safely applied.
   if(native){
    try{
     const raw=s.getItem(key);if(raw!==native.expected)return {ok:true,safety:ledger(s).inspect(guide),nativePreserved:false,formPreserved};
     const before=JSON.parse(raw),out=native.decide(raw),after=JSON.parse(out.raw);
     if(!out.ok||!native.validate(before)||!native.validate(after)||JSON.stringify(before.history)!==JSON.stringify(after.history)||!(guide==="first-push-up"?after.plan.paused:after.paused))throw Error("Native unfinished record refused");
     s.setItem(key,out.raw);
     return {ok:true,safety:ledger(s).inspect(guide),nativePreserved:true,formPreserved};
    }catch(e){return {ok:true,safety:ledger(s).inspect(guide),nativePreserved:false,formPreserved};}
   }
   return {ok:true,safety:ledger(s).inspect(guide),nativePreserved:false,formPreserved};}});
  if(!r.ok)throw Error("Concern not confirmed");
  await rt.refresh();return r;
 };
 rt.commit=async({action,validate,decide})=>{
  if(rt.busy||rt.held||rt.draft||rt.current.safety.blocked)throw Error("Review records before training");
  if(action?.guide!==guide||!["snapshot-workout","snapshot-draft","snapshot-assessment","snapshot-reassessment","snapshot-milestone","snapshot-singles"].includes(action?.method))throw Error("Unsupported native action");
  rt.busy=true;
  try{
   const expected=rt.current.raw,revision=rt.current.revision;
   rt.draft=await recovery.prepare(action,revision);
   const receipt={id:rt.draft.id,action:JSON.stringify(rt.draft.action)};
   const r=await mutateFixture(idb,{expectedRevision:revision,receipt,decide:s=>{
    const raw=s.getItem(key),health=ledger(s).inspect(guide);
    if(raw!==expected||!health.ok||health.blocked)return {ok:false,error:"Record or safety changed"};
    const before=JSON.parse(raw);
    if(!validate(before))return {ok:false,quarantine:true,error:"Native record invalid"};
    const result=decide(raw);if(!result.ok)return result;
    const after=JSON.parse(result.raw);
    if(JSON.stringify(before.appSafetyReports)!==JSON.stringify(after.appSafetyReports)||JSON.stringify(before.appSafetyInterruptions)!==JSON.stringify(after.appSafetyInterruptions)||!validate(after)||(guide==="first-push-up"?after.plan.paused:after.paused))return {ok:false,error:"Native outcome not admitted"};
    if(action.method==="snapshot-draft"){
     // Only the native unfinished-form fields may change. Never advance history, assessment, plan or award.
     const omit=x=>{const q=structuredClone(x);if(guide==="first-push-up"){delete q.resumeFields;delete q.entriesUpdatedAt;}else{delete q.drafts.workout;}return JSON.stringify(q);};
     const form=guide==="first-push-up"?after.resumeFields:after.drafts?.workout;
     if(!form||typeof form!=="object"||Array.isArray(form)||omit(before)!==omit(after)||["yes","unsure"].includes(guide==="first-push-up"?form.logPain:form.pain))return {ok:false,error:"Native draft changed protected records or requires safety review"};
    }else if(["snapshot-assessment","snapshot-reassessment"].includes(action.method)){
     const push=guide==="first-push-up",step=action.step,initial=action.method==="snapshot-assessment",same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
     const oldChecks=push?before.checkHistory||[]:before.attempts,newChecks=push?after.checkHistory||[]:after.attempts;
     const oldPlan=push?before.plan:before,nextPlan=push?after.plan:after;
     const priorStage=push?before.checkProgress:before.pending,stage=push?after.checkProgress:after.pending;
     const now=new Date(),localDate=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"),day=localDate(now);
     const isToday=x=>typeof x==="string"&&(/^\d{4}-\d{2}-\d{2}$/.test(x)?x===day:localDate(new Date(x))===day);
     const todayChecks=oldChecks.filter(x=>isToday(x.date)).length;
     const hadWorkoutToday=before.history.some(x=>isToday(x.date))||(push?oldPlan.practiceFinishedDay===day:before.recovery?.date===day&&before.recovery.done);
     const unfinished=push?!!before.resumeFields||!!before.draft:!!before.firstSet||Object.keys(before.drafts.workout||{}).length>0;
     const retry=push?priorStage?.recorded===true:before.appCheckRetry===true&&!!priorStage;
     const adds=step==="record"?1:0;
     if(!["start","record","accept","finish"].includes(step)||initial!==(before.profile===null)||(!initial&&!after.profile)||oldPlan.paused||oldPlan.milestone!==nextPlan.milestone||(initial&&oldPlan.milestone)||hadWorkoutToday||unfinished||
        !same(before.history,after.history)||!same(before.milestoneDate,after.milestoneDate)||(push&&oldPlan.floorComplete===true&&nextPlan.floorComplete!==true)||!same(before.certificate,after.certificate)||!same(before.unfinishedWorkouts,after.unfinishedWorkouts)||!same(before.unfinishedCheck,after.unfinishedCheck)||!same(before.pauseRecord,after.pauseRecord)||!same(before.archivedDrafts,after.archivedDrafts)||
        newChecks.length!==oldChecks.length+adds||!oldChecks.every((v,i)=>same(v,newChecks[i]))||(["start","record"].includes(step)&&todayChecks>=3)||
        (step==="start"&&((priorStage&&!retry)||!stage||(!initial&&!nextPlan.recheck)||!same(before.profile,after.profile)||(push?stage.recorded!==false:after.appCheckRetry===true)))||
        (step==="record"&&(!priorStage||retry||(!initial&&!oldPlan.recheck)))||
        (step==="accept"&&(!push||!retry||!after.profile||stage!==undefined||nextPlan.recheck))||
        (step==="finish"&&(!retry||stage||!nextPlan.recheck||!same(before.profile,after.profile)||(push?nextPlan.practiceFinishedDay!==day:after.recovery?.date!==day||after.recovery.done!==true||after.appCheckRetry===true))))return {ok:false,error:"Native assessment transition not admitted"};
     if(step==="record"){
      const check=newChecks.at(-1);
      if(!check||!isToday(check.date)||!Number.isInteger(check.reps)||check.reps<0||check.reps>(push?5:3))return {ok:false,error:"Invalid assessment result"};
      if(push){
       if(!stage?.recorded||!same(before.profile,after.profile)||!["manageable","easy","hard","position"].includes(check.result)||stage.result!==check.result||Number(stage.reps)!==check.reps)return {ok:false,error:"Native push-up result not admitted"};
      }else{
       const success=check.reps>=1&&["easy","steady"].includes(check.effort)&&!stage;
       const failure=!!stage&&after.appCheckRetry===true&&nextPlan.recheck&&same(before.profile,after.profile);
       if(check.pain!=="no"||(!success&&!failure)||(success&&(nextPlan.recheck||!after.profile||after.appCheckRetry===true)))return {ok:false,error:"Native pull-up result not admitted"};
      }
     }
    }else if(["snapshot-milestone","snapshot-singles"].includes(action.method)){
     const push=guide==="first-push-up",oldPlan=push?before.plan:before,nextPlan=push?after.plan:after,same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
     const now=new Date(),day=now.getFullYear()+"-"+String(now.getMonth()+1).padStart(2,"0")+"-"+String(now.getDate()).padStart(2,"0");
     const pending=push?before.checkProgress||before.resumeFields||before.draft:before.pending||before.firstSet||Object.keys(before.drafts.workout||{}).length;
     if(!before.profile||!same(before.profile,after.profile)||pending||oldPlan.paused||oldPlan.recheck||!same(before.history,after.history)||!same(push?before.checkHistory:before.attempts,push?after.checkHistory:after.attempts)||!same(before.certificate,after.certificate)||!same(before.unfinishedWorkouts,after.unfinishedWorkouts)||!same(before.archivedDrafts,after.archivedDrafts)||!same(before.pauseRecord,after.pauseRecord))return {ok:false,error:"Review your saved practice before recording an achievement."};
     if(action.method==="snapshot-milestone"){
      if(action.confirmed!==true||action.day!==day||oldPlan.milestone||nextPlan.milestone!==true||(push?nextPlan.practiceFinishedDay!==day||!same(nextPlan.floorTargets,[1,1,1])||!same(nextPlan.targets,[5,5]):after.milestoneDate!==day||after.recovery?.date!==day||after.recovery.done!==true))return {ok:false,error:"Achievement was not admitted"};
     }else if(push||action.confirmed!==true||action.day!==day||before.milestone!==true||before.singles||before.milestoneDate>=day||before.recovery?.date===day&&before.recovery.done||before.history.some(r=>new Date(r.date).toDateString()===now.toDateString())||after.singles!==true||!same(after.targets,[1,1])||!same(before.milestoneDate,after.milestoneDate))return {ok:false,error:"Post-achievement practice not admitted"};
    }else if(after.history.length!==before.history.length+1||!before.history.every((x,i)=>JSON.stringify(x)===JSON.stringify(after.history[i]))||after.history.at(-1).pain!=="no")return {ok:false,error:"Native workout outcome not admitted"};
    s.setItem(key,result.raw);return {ok:true,route:result.route};
   }});
   if(!r.ok)throw Error(r.error||"Native action not confirmed");
   await rt.refresh();const e=await rt.evidence();
   if(recovery.classify(rt.draft,e).status!=="committed-receipt")throw Error("Receipt unavailable");
   await recovery.acknowledge(rt.draft,e,true);rt.draft=null;return r;
  }catch(e){rt.held=true;throw e;}finally{rt.busy=false;}
 };
 // Return only from the originating recorded concern. No clinical clearance or workout credit.
 rt.returnAfterConcern=async({acknowledged,advice,safeNow,validate})=>{
  if(rt.busy||rt.draft||!rt.current?.safety?.ok||!rt.current.safety.active.some(h=>h.source===guide)||acknowledged!==true||advice!==true||safeNow!==true)return {ok:false,error:"Confirm the originating concern and both return statements."};
  const date=new Date(),day=date.getFullYear()+"-"+String(date.getMonth()+1).padStart(2,"0")+"-"+String(date.getDate()).padStart(2,"0");
  if(rt.current.safety.active.some(h=>h.source===guide&&h.day>=day))return {ok:false,error:"Keep training stopped today. Confirm return on a later day, consistent with professional advice."};
  rt.busy=true;
  try{
   const expected=rt.current.raw,revision=rt.current.revision,ids=rt.current.safety.active.filter(h=>h.source===guide).map(h=>h.id).sort();
   const action={method:"snapshot-safety-return",guide,acknowledged:true,advice:true,safeNow:true,ids,day};
   rt.draft=await recovery.prepare(action,revision);
   const receipt={id:rt.draft.id,action:JSON.stringify(rt.draft.action)};
   const r=await mutateFixture(idb,{expectedRevision:revision,receipt,decide:s=>{
    const raw=s.getItem(key),L=ledger(s),health=L.inspect(guide),own=health.active?.filter(h=>h.source===guide)||[];
    if(raw!==expected||!health.ok||JSON.stringify(own.map(h=>h.id).sort())!==JSON.stringify(ids)||own.some(h=>h.day>=day))return {ok:false,error:"Concern or saved record changed; review again."};
    const before=JSON.parse(raw),after=structuredClone(before),push=guide==="first-push-up";
    if(!validate(before))return {ok:false,quarantine:true,error:"Native record invalid"};
    const archive=after.appSafetyInterruptions||[];
    if(!Array.isArray(archive)||archive.length>=100||JSON.stringify(archive).length>1000000)return {ok:false,error:"Interrupted records need review before returning."};
    // Retain every affected unfinished entry without turning it into a completed session.
    const interrupted=push?{checkProgress:before.checkProgress??null,draft:before.draft??null,resumeFields:before.resumeFields??null,pauseContext:before.pauseContext??null,pauseRecord:before.pauseRecord??null,unfinishedCheck:before.unfinishedCheck??null,previousPlan:before.plan}:{pending:before.pending??null,firstSet:before.firstSet??null,previous:before.previous??null,drafts:before.drafts,appCheckRetry:before.appCheckRetry??null,previousTargets:before.targets};
    const captured={day,ids,interrupted};
    if(JSON.stringify(captured).length>100000)return {ok:false,error:"Interrupted records need review before returning."};
    after.appSafetyInterruptions=[...archive,captured];
    if(push){
     after.plan={...after.plan,...(after.plan.milestone?{floorTargets:[1,0,0],floorStreak:0}:{}),paused:false,recheck:true,check:false,top:0,loweringStreak:0,skipLowering:true,reason:"Repeat a conservative starting check before training. Follow professional advice."};
     delete after.pauseContext;delete after.safetyAcknowledged;delete after.checkProgress;delete after.resumeFields;delete after.entriesUpdatedAt;after.draft=null;
    }else{
     after.paused=false;after.recheck=true;after.singles=false;after.firstSet=null;after.pending=null;after.bridge="help";after.skipLowering=true;after.topCount=0;after.suggest=false;
     delete after.pauseReason;delete after.safetyAcknowledged;delete after.previous;delete after.appCheckRetry;
     after.drafts={...after.drafts};delete after.drafts.workout;delete after.drafts.check;delete after.drafts.setup;
     after.reason="Repeat a conservative starting check before training. Follow professional advice.";
    }
    if(!validate(after)||JSON.stringify(before.history)!==JSON.stringify(after.history))return {ok:false,error:"Native return not admitted"};
    // Stage ledger changes in a shadow store; no partial canonical returns can escape.
    const shadow=new Map();for(let i=0;i<s.length;i++){const k=s.key(i);shadow.set(k,s.getItem(k));}
    const store={get length(){return shadow.size},key:i=>[...shadow.keys()][i]??null,getItem:k=>shadow.get(k)??null,setItem:(k,v)=>shadow.set(k,v),removeItem:k=>shadow.delete(k)};
    const resolved=ledger(store).resolveOwn(guide,{advice:true,safeNow:true});
    if(!resolved.ok||resolved.active.some(h=>h.source===guide))return {ok:false,error:"Return could not be confirmed"};
    for(const [k,v] of shadow)if(s.getItem(k)!==v)s.setItem(k,v);
    s.setItem(key,JSON.stringify(after));return {ok:true,blocked:resolved.blocked};
   }});
   if(!r.ok)throw Error(r.error||"Return not confirmed");
   await rt.refresh();const e=await rt.evidence();
   if(recovery.classify(rt.draft,e).status!=="committed-receipt")throw Error("Receipt unavailable");
   await recovery.acknowledge(rt.draft,e,true);rt.draft=null;rt.held=rt.current.safety.blocked;return r;
  }catch(e){rt.held=true;throw e;}finally{rt.busy=false;}
 };
 rt.review=async()=>{if(!rt.draft)throw Error("No pending draft");return recovery.classify(rt.draft,await rt.evidence());};
 rt.acknowledge=async()=>{if(!rt.draft)throw Error("No pending draft");await rt.refresh();await recovery.acknowledge(rt.draft,await rt.evidence(),true);rt.draft=null;rt.held=rt.current.safety.blocked;};
 rt.draft=await recovery.read();rt.held=!!rt.draft;await rt.refresh();rt.held||=rt.current.safety.blocked;
 return rt;
}
