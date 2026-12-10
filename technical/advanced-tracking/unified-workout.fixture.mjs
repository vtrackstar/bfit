// In-memory UI controller; fictional sample, no authentication or persistence.
import {createAuthor} from "./program-authoring.fixture.mjs";
import {createFixtureExecution} from "./reviewed-execution.fixture.mjs";
import {createPerformance} from "./reviewed-performance.fixture.mjs";
function createUnified(author,engine,performance,days){
 const copy=x=>JSON.parse(JSON.stringify(x)),deny=reason=>({status:"review",reason}),ok=()=>({status:"fixture-updated"});
 const recovery=new Map(),drafts=new Map(),paused=new Set(),dates=days.slice().sort();let date=dates[0],tab="Today",sessionId=null,stepIndex=0;
 const fields=(l,bout)=>l.loggingFields.filter(f=>!(l.context.kind==="endurance"&&l.context.finalRecovery===false&&bout===l.bouts&&f.key==="rest"));
 const current=()=>{const s=engine.view(date).sessions?.find(x=>x.id===sessionId),step=s?.sequence[stepIndex],line=s?.lines.find(l=>l.id===step?.lineId);return {s,step,line};};
 const key=(s,step)=>JSON.stringify([s.id,step.lineId,step.bout]);
 function navigate(next,dateChoice=date){
  if(!["Today","Program","Workout","Progress","Recovery"].includes(next)||!dates.includes(dateChoice))return deny("Choose a sample date and screen.");
  if(next==="Workout"&&(date!==dateChoice||!current().s))return deny("Choose a workout first.");
  if(date!==dateChoice){date=dateChoice;sessionId=null;stepIndex=0;}tab=next;return ok();
 }
 function openSession(id){const s=engine.view(date).sessions?.find(x=>x.id===id);if(!s)return deny("Choose a workout for this date.");sessionId=id;stepIndex=Math.max(0,s.sequence.findIndex(st=>!s.lines.find(l=>l.id===st.lineId).attempts.some(a=>a.bout===st.bout)));tab="Workout";return ok();}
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
 function start(){const {s}=current();if(!s||paused.has(date))return deny("Workout is paused or not selected.");return engine.command("start",{sessionId:s.id});}
 function close(completion){const {s}=current();if(!s)return deny("Choose a workout.");if(s.sequence.some(st=>drafts.has(key(s,st))))return deny("Save or discard unfinished entries first.");return engine.command("close",{sessionId:s.id,completion});}
 function pause(){paused.add(date);return ok();}
 function resume(confirmed){if(confirmed!==true)return deny("Review the pause before resuming sample logging.");paused.delete(date);return ok();}
 function saveRecovery(input){if(!input||Object.keys(input).sort().join(",")!=="fatigue,sleep,soreness"||!(input.sleep===null||typeof input.sleep==="number"&&Number.isFinite(input.sleep)&&input.sleep>=0&&input.sleep<=24)||![input.fatigue,input.soreness].every(v=>v===null||Number.isInteger(v)&&v>=1&&v<=5)||Object.values(input).every(v=>v===null))return deny("Check recovery measurements.");recovery.set(date,{...copy(input),revision:(recovery.get(date)?.revision??0)+1});return ok();}
 function view(){const p=author.preview(date),v=engine.view(date),{s,step,line}=current(),prev=line?.attempts.find(a=>a.bout===step.bout),d=step?drafts.get(key(s,step)):null;
  return copy({status:"fixture-unified",sample:true,persisted:false,date,tab,paused:paused.has(date),draftCount:drafts.size,calendar:dates.map(date=>{const p=author.preview(date);return {date,kind:p.saved?p.candidate.dayType:"unplanned"};}),source:p.raw??"",sessions:v.sessions??[],recovery:recovery.get(date)??null,workload:engine.workload(date),selected:s&&step&&line?{sessionId:s.id,title:s.title,lifecycle:s.status.lifecycle,step:stepIndex+1,total:s.sequence.length,round:step.round,group:line.group,side:line.basis,segmentRole:line.segmentRole,raw:line.raw,kind:line.kind,context:line.context,bout:step.bout,fields:fields(line,step.bout),previous:prev??null,draft:d??null}:null,performance:tab==="Progress"?performance.report():null,trainingAuthorized:false});
 }
 const reviewBenchmark=(attemptId,conditions)=>performance.review({attemptId,conditions,confirmed:true});
 return {view,navigate,openSession,goStep,edit,discard,save,start,close,pause,resume,saveRecovery,reviewBenchmark};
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
