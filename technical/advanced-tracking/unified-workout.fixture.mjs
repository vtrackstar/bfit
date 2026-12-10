// In-memory UI controller; fictional sample, no authentication or persistence.
import {createAuthor} from "./program-authoring.fixture.mjs";
import {createFixtureExecution} from "./reviewed-execution.fixture.mjs";
import {createPerformance} from "./reviewed-performance.fixture.mjs";
import {createIntervalTimer} from "./generated-logger-timer.fixture.mjs";
function createUnified(author,engine,performance,days,timerFactory=createIntervalTimer){
 const copy=x=>JSON.parse(JSON.stringify(x)),deny=reason=>({status:"review",reason}),ok=()=>({status:"fixture-updated"});
 const recovery=new Map(),drafts=new Map(),paused=new Set(),programDrafts=new Map(),previews=new Map(),contextDrafts=new Map(),recoveryDrafts=new Map(),changeDrafts=new Map(),dates=days.slice().sort(),interval=timerFactory(engine);let rest=null,timerDate=null;let date=dates[0],tab="Today",sessionId=null,stepIndex=0;
 const fields=(l,bout)=>l.loggingFields.filter(f=>!(l.context.kind==="endurance"&&l.context.finalRecovery===false&&bout===l.bouts&&f.key==="rest"));
 const current=()=>{const s=engine.view(date).sessions?.find(x=>x.id===sessionId),step=s?.sequence[stepIndex],line=s?.lines.find(l=>l.id===step?.lineId);return {s,step,line};};
 const key=(s,step)=>JSON.stringify([s.id,step.lineId,step.bout]);
 function navigate(next,dateChoice=date){
  if(!["Today","Program","Workout","Progress","Recovery"].includes(next)||!dates.includes(dateChoice))return deny("Choose a sample date and screen.");
  if(next==="Workout"&&(date!==dateChoice||!current().s))return deny("Choose a workout first.");
  if(date!==dateChoice){stopTimer();date=dateChoice;sessionId=null;stepIndex=0;}tab=next;return ok();
 }
 function openSession(id){const s=engine.view(date).sessions?.find(x=>x.id===id);if(!s)return deny("Choose a workout for this date.");if(sessionId!==id)stopTimer();sessionId=id;stepIndex=Math.max(0,s.sequence.findIndex(st=>!s.lines.find(l=>l.id===st.lineId).attempts.some(a=>a.bout===st.bout)));tab="Workout";return ok();}
 function goStep(i){const {s}=current();if(!s||!Number.isSafeInteger(i)||i<0||i>=s.sequence.length)return deny("Choose a valid step.");stepIndex=i;return ok();}
 function edit({status,values}={}){
  const {s,step,line}=current();if(!line||!["completed","partial","skipped","invalid"].includes(status)||!values||typeof values!=="object"||Array.isArray(values)||Object.keys(values).some(k=>!fields(line,step.bout).some(f=>f.key===k))||Object.values(values).some(v=>typeof v!=="string"||v.length>32))return deny("Check the entry.");
  const k=key(s,step),prev=line.attempts.find(a=>a.bout===step.bout),old=drafts.get(k);drafts.set(k,{status,values:copy(values),correctionId:old?old.correctionId:prev?.id??null});return ok();
 }
 function discard(){const {s,step}=current();if(!step)return deny("No workout step.");drafts.delete(key(s,step));return ok();}
 function save(){const {s,step,line}=current();if(!line)return deny("No workout step.");const k=key(s,step),d=drafts.get(k);if(!d)return deny("Enter your result first.");
  if(paused.has(date)&&d.correctionId===null&&d.status!=="skipped")return deny("Workout paused. New results are held in this sample.");
  const values={};if(d.status!=="skipped")for(const [k,v] of Object.entries(d.values)){if(!v.trim())continue;if(!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(v.trim())||!Number.isFinite(Number(v)))return deny("Enter a valid number.");values[k]=Number(v);}
  const r=engine.record({date,sessionId:s.id,lineId:line.id,bout:step.bout,status:d.status,values,correctionId:d.correctionId});if(r.status==="fixture-applied")drafts.delete(k);return r;
 }
 function changeDraft(){
  const {s,step,line}=current();if(!s||!step||!line||line.extraReason)return null;
  return changeDrafts.get(key(s,step))??null;
 }
 function editChange({reason,raw=""}={}){
  const {s,step,line}=current();
  if(!s||!step||!line||line.extraReason||s.status.lifecycle!=="started"||paused.has(date)||!["extra-exercise","substitution"].includes(reason)||typeof raw!=="string"||raw.length>1000)return deny("Choose an active prescribed bout and adjustment.");
  engine.discardAdjustment(s.id);changeDrafts.set(key(s,step),{reason,raw,line:null,values:{},preview:null});return ok();
 }
 function inspectChange(){
  const {s,step}=current(),d=changeDraft();
  if(!d||!s||paused.has(date))return deny("Choose an adjustment.");
  const r=engine.inspectAdjustment(date,d.raw);if(r.status!=="fixture-adjustment-draft")return r;
  engine.discardAdjustment(s.id);changeDrafts.set(key(s,step),{...d,line:r.line,values:{},preview:null});return ok();
 }
 function editChangeContext(values){
  const {s,step}=current(),d=changeDraft();if(!s||!d?.line||d.preview||!values||typeof values!=="object"||Array.isArray(values)||Object.keys(values).length>20||Object.values(values).some(v=>typeof v!=="string"||v.length>60))return deny("Review adjustment context.");
  engine.discardAdjustment(s.id);changeDrafts.set(key(s,step),{...d,values:copy(values),preview:null});return ok();
 }
 function previewChange({reason,reviewRow}={}){
  const {s,step,line}=current(),d=changeDraft();
  if(!s||!step||!line||line.extraReason||paused.has(date)||s.status.lifecycle!=="started")return deny("Choose an active prescribed bout.");
  if(reason==="substitution"&&drafts.has(key(s,step)))return deny("Save or discard the original result draft before replacing it.");
  if(reason!=="extra-set"&&(!d?.line||d.reason!==reason))return deny("Review one new exercise first.");
  const r=engine.prepareAdjustment({date,sessionId:s.id,lineId:line.id,bout:step.bout,reason,...(reason==="extra-set"?{}:{raw:d.raw,reviewRow})});
  if(r.status!=="fixture-adjustment-preview"){if(d)changeDrafts.set(key(s,step),{...d,preview:null});return r;}
  changeDrafts.set(key(s,step),{...(reason==="extra-set"?{reason,raw:"",line:null,values:{}}:d),preview:r});return ok();
 }
 function discardChange(){
  const {s,step}=current();if(!s||!step)return deny("Choose a workout step.");
  engine.discardAdjustment(s.id);changeDrafts.delete(key(s,step));return ok();
 }
 function confirmChange(token,confirmed){
  const {s,step}=current(),d=changeDraft();if(!s||!step||!d?.preview||d.preview.token!==token||confirmed!==true||paused.has(date)||d.reason==="substitution"&&drafts.has(key(s,step)))return deny("Confirm the current adjustment first.");
  const r=engine.admitAdjustment({sessionId:s.id,token,confirmed});if(r.status!=="fixture-applied")return r;
  changeDrafts.delete(key(s,step));const updated=engine.view(date).sessions.find(x=>x.id===s.id);stepIndex=updated.sequence.findIndex(x=>x.lineId===r.lineId);return r;
 }
 function start(){const {s}=current();if(!s||paused.has(date))return deny("Workout is paused or not selected.");return engine.command("start",{sessionId:s.id});}
 function close(completion){const {s}=current();if(!s)return deny("Choose a workout.");if(s.sequence.some(st=>drafts.has(key(s,st))||changeDrafts.has(key(s,st))))return deny("Save or discard unfinished entries and adjustments first.");const r=engine.command("close",{sessionId:s.id,completion});if(r.status==="fixture-applied")stopTimer();return r;}
 function pause(){paused.add(date);stopTimer();return ok();}
 function resume(confirmed){if(confirmed!==true)return deny("Review the pause before resuming sample logging.");paused.delete(date);return ok();}
 function saveRecovery(input){if(!input||Object.keys(input).sort().join(",")!=="fatigue,sleep,soreness"||!(input.sleep===null||typeof input.sleep==="number"&&Number.isFinite(input.sleep)&&input.sleep>=0&&input.sleep<=24)||![input.fatigue,input.soreness].every(v=>v===null||Number.isInteger(v)&&v>=1&&v<=5)||Object.values(input).every(v=>v===null))return deny("Check recovery measurements.");recovery.set(date,{...copy(input),revision:(recovery.get(date)?.revision??0)+1});recoveryDrafts.delete(date);return ok();}
 function editRecovery(values){
  if(!values||Object.keys(values).sort().join(",")!=="fatigue,sleep,soreness"||Object.values(values).some(v=>typeof v!=="string"||v.length>32))return deny("Check recovery draft.");
  recoveryDrafts.set(date,copy(values));return ok();
 }
 function discardRecovery(){recoveryDrafts.delete(date);return ok();}
 const signature=p=>p.review?JSON.stringify([p.dayRevision,p.raw,p.review.resolutions]):null;
 function readContext(p){const d=contextDrafts.get(date);return d&&d.signature===signature(p)?d.values:{};}
 function editContext(lineId,values){
  const p=author.preview(date),sig=signature(p);
  if(!sig||programDrafts.has(date)||engine.view(date).sessions?.length||!p.review.candidate.sessions.some(s=>s.blocks.some(b=>b.lines.some(l=>l.id===lineId)))||!values||typeof values!=="object"||Array.isArray(values)||Object.keys(values).length>20||Object.entries(values).some(([k,v])=>!/^[a-zA-Z][a-zA-Z0-9]{0,40}$/.test(k)||typeof v!=="string"||v.length>60))return deny("Review the current program context.");
  contextDrafts.set(date,{signature:sig,values:{...readContext(p),[lineId]:copy(values)}});previews.delete(date);return ok();
 }
 function editProgram(raw){
  if(engine.view(date).sessions?.length)return deny("Assigned workouts are locked; revision reconciliation is not available yet.");
  if(typeof raw!=="string"||raw.length>16000||raw.split(/\r?\n/).length>200)return deny("Check draft length.");
  const old=programDrafts.get(date);programDrafts.set(date,{raw,version:old?.version??author.view().version});previews.delete(date);return ok();
 }
 function discardProgram(){programDrafts.delete(date);previews.delete(date);return ok();}
 function saveProgram(){
  const d=programDrafts.get(date);if(!d||engine.view(date).sessions?.length)return deny("Choose an unassigned draft.");
  const r=author.save({localDate:date,raw:d.raw,expectedVersion:d.version});if(!r.ok)return deny(r.message);
  programDrafts.delete(date);previews.delete(date);if(!r.unchanged)contextDrafts.delete(date);return ok();
 }
 function reviewProgram(resolutions=[]){
  if(programDrafts.has(date)||engine.view(date).sessions?.length)return deny("Save the unassigned draft first.");
  const p=author.preview(date),r=author.review({localDate:date,expectedVersion:p.version,dayRevision:p.dayRevision,raw:p.raw,confirmed:true,resolutions});previews.delete(date);return r.ok?ok():deny(r.message);
 }
 function previewProgram(reviewRows){
  if(programDrafts.has(date)||paused.has(date)||engine.view(date).sessions?.length)return deny("Save and review an unassigned day first.");
  const r=engine.prepare({date,reviewRows});if(r.status!=="fixture-executable-preview"){previews.delete(date);return r;}previews.set(date,r);return copy(r);
 }
 function discardPreview(){previews.delete(date);return ok();}
 function generateProgram(token,confirmed){
  const p=previews.get(date);
  if(!p||token!==p.token||confirmed!==true||programDrafts.has(date)||paused.has(date))return deny("Confirm the current workout preview.");
  const r=engine.admit({date,token,confirmed});if(r.status==="fixture-assigned"){previews.delete(date);contextDrafts.delete(date);return ok();}return r;
 }
 const validClock=n=>Number.isSafeInteger(n)&&n>=0;
 function stopTimer(){interval.stop();rest=null;timerDate=null;return {status:"idle"};}
 function timerView(now){
  if(timerDate===null)return {status:"idle"};
  if(timerDate!==date||paused.has(date)){return stopTimer();}
  if(!rest)return interval.view(now);
  if(!validClock(now)||now<rest.last)return deny("Clock needs review.");
  if(engine.view(date).sessions?.find(s=>s.id===rest.sessionId)?.status.lifecycle!=="started")return stopTimer();
  if(rest.status==="running"){rest.remaining=Math.max(0,rest.remaining-(now-rest.last));if(!rest.remaining)rest.status="finished";}
  rest.last=now;return {status:rest.status,role:"rest",secondsRemaining:Math.ceil(rest.remaining/1000),trainingLogged:false};
 }
 function startTimer({mode,seconds,now}={}){
  const {s,line}=current();if(!s||!line||s.status.lifecycle!=="started"||paused.has(date)||!validClock(now))return deny("Choose an active workout.");
  const prior=timerView(now);if(["running","paused","review"].includes(prior.status))return deny("Stop the current timer first.");
  stopTimer();
  if(mode==="interval"){
   const r=interval.start({date,sessionId:s.id,lineId:line.id,now});if(r.status==="running")timerDate=date;return r;
  }
  if(mode!=="rest"||!Number.isSafeInteger(seconds)||seconds<1||seconds>7200)return deny("Enter rest seconds between 1 and 7200.");
  rest={sessionId:s.id,status:"running",remaining:seconds*1000,last:now};timerDate=date;return timerView(now);
 }
 function pauseTimer(now){const t=timerView(now);if(t.status!=="running")return deny("Timer not running.");if(!rest)return interval.pause(now);rest.status="paused";return timerView(now);}
 function resumeTimer(now){const t=timerView(now);if(t.status!=="paused")return deny("Timer not paused.");if(!rest)return interval.resume(now);rest.status="running";return timerView(now);}
 function view(){const p=author.preview(date),v=engine.view(date),{s,step,line}=current(),prev=line?.attempts.find(a=>a.bout===step.bout),d=step?drafts.get(key(s,step)):null;
  return copy({status:"fixture-unified",sample:true,persisted:false,date,tab,paused:paused.has(date),draftCount:drafts.size,calendar:dates.map(date=>{const p=author.preview(date);return {date,kind:p.saved?p.candidate.dayType:"unplanned"};}),source:p.raw??"",program:{saved:p.saved??false,assigned:!!v.sessions?.length,version:p.version,dayRevision:p.dayRevision??null,draft:programDrafts.get(date)?.raw??null,review:p.review??null,candidate:p.candidate??null,preview:previews.get(date)??null,contextDrafts:readContext(p)},sessions:v.sessions??[],recovery:recovery.get(date)??null,recoveryDraft:recoveryDrafts.get(date)??null,workload:engine.workload(date),selected:s&&step&&line?{sessionId:s.id,title:s.title,lifecycle:s.status.lifecycle,step:stepIndex+1,total:s.sequence.length,round:step.round,group:line.group,side:line.basis,segmentRole:line.segmentRole,raw:line.raw,kind:line.kind,extraReason:line.extraReason??null,replacesLineId:line.replacesLineId??null,replacesBout:line.replacesBout??null,change:changeDraft(),context:line.context,bout:step.bout,fields:fields(line,step.bout),previous:prev??null,draft:d??null}:null,performance:tab==="Progress"?performance.report():null,trainingAuthorized:false});
 }
 const reviewBenchmark=(attemptId,conditions)=>performance.review({attemptId,conditions,confirmed:true});
 return {view,navigate,openSession,goStep,edit,discard,save,start,close,editChange,inspectChange,editChangeContext,previewChange,discardChange,confirmChange,pause,resume,saveRecovery,editRecovery,discardRecovery,editContext,reviewBenchmark,editProgram,discardProgram,saveProgram,reviewProgram,previewProgram,discardPreview,generateProgram,startTimer,timerView,pauseTimer,resumeTimer,stopTimer};
}
export const createUnifiedWorkout=createUnified;
function seed(makeAuthor,makeExecution,makePerformance,makeUnified){
 const grant={tenant:"fixture-team",subject:"fixture-person",actor:"fixture-person",scope:"fixture-self-log",active:true,epoch:1},scope={tenant:grant.tenant,subject:grant.subject},author=makeAuthor(),engine=makeExecution(author,grant),performance=makePerformance(engine,scope),dates=["2027-07-01","2027-07-02","2027-07-03","2027-07-04"];
 const setup=(sourceExercise,equipment="fixture-dumbbell",loadConvention="per-implement")=>({sourceExercise,equipment,target:"fixture-quads",setType:"working",loadConvention});
 const day=(date,raw,rows)=>{
  if(!author.save({localDate:date,raw,expectedVersion:author.view().version}).ok)throw Error("save");const p=author.preview(date);if(!author.review({localDate:date,expectedVersion:p.version,dayRevision:p.dayRevision,raw,confirmed:true}).ok)throw Error("review");if(!rows)return;
  const lines=p.candidate.sessions.flatMap(s=>s.blocks.flatMap(b=>b.lines));const a=engine.prepare({date,reviewRows:rows.map((r,i)=>({quality:"strength",role:"develop",confirmed:true,...r,draftLineId:lines[i].id}))});if(engine.admit({date,token:a.token,confirmed:true}).status!=="fixture-assigned")throw Error("admit");
 };
 const row=(basis="per-side",equipment="fixture-dumbbell",convention="per-implement")=>({exercise:"fixture-split",basis,setup:setup("split squat",equipment,convention)});
 author.setup({id:"fixture-plan",label:"Sample",mode:"cycle",start:dates[0],end:dates[3],cycles:[]});
 day(dates[0],"Session 1: Strength\nCircuit A: 2 rounds\nPer round: Split squat 1x5 @20 kg per side\nPer round: 1x8 bodyweight push-up total\nEnd circuit",[row(),{exercise:"fixture-push",basis:"total",setup:{sourceExercise:"push-up",equipment:"fixture-floor",target:"fixture-press",setType:"working"}}]);
 day(dates[1],"off",null);day(dates[2],"Session 1: Strength\nSplit squat 1x6 @22 kg per side\nSplit squat 1x6 @22 kg per side",[row(),row("per-side","fixture-barbell","total-external")]);
 return {model:makeUnified(author,engine,performance,dates),dates};
}
export const createSample=()=>seed(createAuthor,createFixtureExecution,createPerformance,createUnified).model;
function tests(makeAuthor,makeExecution,makePerformance,makeUnified){
 const {model:m,dates}=seed(makeAuthor,makeExecution,makePerformance,makeUnified);let n=0;const ok=x=>{if(!x)throw Error("unified "+n);n++;};const v=()=>m.view();
 ok(v().calendar.map(x=>x.kind).join(",")==="training-candidate,rest,training-candidate,unplanned");ok(m.navigate("Workout").status==="review");ok(m.openSession(v().sessions[0].id).status==="fixture-updated");ok(v().selected.round===1&&v().selected.side==="left");
 ok(m.start().status==="fixture-applied");ok(m.edit({status:"completed",values:{reps:"5",load:"20"}}).status==="fixture-updated");
 ok(m.goStep(1).status==="fixture-updated"&&v().selected.side==="right");ok(m.edit({status:"partial",values:{reps:"3"}}).status==="fixture-updated");ok(m.navigate("Progress").status==="fixture-updated"&&v().draftCount===2);ok(m.navigate("Workout").status==="fixture-updated"&&v().selected.draft.values.reps==="3");
 ok(m.close("partial").status==="review");ok(m.save().status==="fixture-applied"&&v().draftCount===1);ok(m.goStep(0).status==="fixture-updated"&&v().selected.draft.values.load==="20");ok(m.pause().status==="fixture-updated"&&v().paused);ok(m.save().status==="review");ok(m.resume(false).status==="review");ok(m.resume(true).status==="fixture-updated");ok(m.save().status==="fixture-applied");
 ok(m.reviewBenchmark(v().selected.previous.id,"matched").status==="fixture-reviewed");ok(m.goStep(2).status==="fixture-updated"&&v().selected.side==="total");ok(m.edit({status:"completed",values:{reps:"oops"}}).status==="fixture-updated");ok(m.save().status==="review"&&v().draftCount===1);ok(m.discard().status==="fixture-updated");
 ok(m.saveRecovery({sleep:7.5,fatigue:2,soreness:null}).status==="fixture-updated");ok(v().recovery.revision===1);ok(m.saveRecovery({sleep:25,fatigue:null,soreness:null}).status==="review");
 ok(m.navigate("Today",dates[1]).status==="fixture-updated"&&v().sessions.length===0&&v().recovery===null);ok(m.navigate("Today",dates[2]).status==="fixture-updated");ok(m.openSession(v().sessions[0].id).status==="fixture-updated");ok(m.start().status==="fixture-applied");
 ok(m.edit({status:"completed",values:{reps:"5",load:"23"}}).status==="fixture-updated");ok(m.save().status==="fixture-applied");ok(m.reviewBenchmark(v().selected.previous.id,"matched").status==="fixture-reviewed");ok(m.goStep(2).status==="fixture-updated");ok(m.edit({status:"completed",values:{reps:"5",load:"45"}}).status==="fixture-updated");ok(m.save().status==="fixture-applied");ok(m.reviewBenchmark(v().selected.previous.id,"matched").status==="fixture-reviewed");ok(m.navigate("Progress").status==="fixture-updated");
 const bins=v().performance.series.filter(s=>s.metric==="load"&&s.validCount>0);ok(bins.length===2&&bins.some(s=>s.best===23&&s.validCount===2)&&bins.some(s=>s.best===45&&s.validCount===1));ok(v().performance.series.some(s=>s.metric==="load"&&s.pendingCount===1&&s.best===null));
 ok(m.navigate("Today",dates[0]).status==="fixture-updated"&&v().recovery.sleep===7.5);ok(!v().persisted&&!v().trainingAuthorized);return n;
}
export const runSyntheticTests=()=>tests(createAuthor,createFixtureExecution,createPerformance,createUnified);
