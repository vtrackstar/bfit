import {createManualWorkoutProgramCandidate} from "./manual-workout-candidate.mjs";
import {createExecutionQueueFromProgramContract} from "./workout-engine-execution-candidate.mjs";
// Candidate only: one explicit row per prescribed repetition-based set.
// No automatic drop, failure, intensity or actual-result logging.
const clone=v=>JSON.parse(JSON.stringify(v));
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const num=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max;
const hold=reason=>({status:"HOLD",reason,candidate:null,queue:null,saveAuthorized:false,executionAuthorized:false,authority:"none"});
export function createManualSetCustomizationCandidate(input,customizations=[]){
 const original=createManualWorkoutProgramCandidate(input);
 if(original.status!=="REVIEW_REQUIRED")return hold(original.reason);
 if(!Array.isArray(customizations)||customizations.length>30)return hold("Review individual set customization.");
 // Work on a detached candidate; the authoring input remains available for removing or revising customization.
 const candidate=clone(original.candidate),session=candidate.sessions[0],metrics={...original.executionMetricBySourceRow},seen=new Set();
 for(const customization of customizations){
  const i=customization?.movementIndex,sets=customization?.sets;
  // Require exactly one customization record per selected movement.
  if(!int(i,0,session.movements.length-1)||seen.has(i))return hold("Each customized exercise must be selected once.");
  seen.add(i);
  const item=input.movements[i],m=session.movements[i],p=m.prescription,weighted=item.metric==="loaded-repetitions";
  // Per-set customization in this candidate applies only to repetition metrics and must cover every planned set.
  if(!["repetitions","loaded-repetitions","mobility-reps"].includes(item.metric)||!Array.isArray(sets)||sets.length!==p.sets)return hold("Customize each planned repetition set once; keep the explicit set count.");
  const details=[];
  for(const [index,set] of sets.entries()){
   const invalid=reason=>hold("Exercise "+(i+1)+", set "+(index+1)+": "+reason);
   if(!set||!["warm-up","working","drop"].includes(set.type))return invalid("choose a set type.");
   // A fixed target and a repetition range are mutually exclusive representations of the same dimension.
   const fixed=int(set.reps,1,10000),range=Array.isArray(set.repsRange)&&set.repsRange.length===2&&int(set.repsRange[0],1,10000)&&int(set.repsRange[1],set.repsRange[0],10000);
   if(fixed===range||(!fixed&&set.reps!=null)||(!range&&set.repsRange!=null))return invalid("choose a whole-number rep target or an ascending rep range.");
   // Require an explicit recovery decision: null means unspecified, zero means none, and a positive value is seconds.
   if(!Object.hasOwn(set,"restSeconds")||(set.restSeconds!==null&&!num(set.restSeconds,0,7200)))return invalid("enter recovery, zero for none, or explicitly leave it unspecified.");
   // Keep the exercise's explicit load unit; a different unit requires a reviewed change rather than conversion here.
   if(weighted&&(!num(set.load,0,100000)||!["lb","kg"].includes(set.unit)||set.unit!==item.unit))return invalid("enter weight in the same explicit unit as the exercise.");
   if(!weighted&&(set.load!=null||set.unit!=null))return invalid("choose reps with weight before prescribing load.");
   if(set.tempo!=null&&(typeof set.tempo!=="string"||set.tempo.length>80||/[\u0000-\u001f\u007f]/.test(set.tempo)))return invalid("review tempo.");
   // RPE and RIR are alternative effort targets; this candidate does not infer one from the other.
   if(set.rpe!=null&&!num(set.rpe,1,10)||set.rir!=null&&!int(set.rir,0,20)||set.rpe!=null&&set.rir!=null)return invalid("choose one valid optional RPE or RIR target.");
   // Warm-up, working and drop are authored set labels, not automatic fatigue or failure instructions.
   const detail={setType:set.type,reps:fixed?set.reps:null,rest:set.restSeconds===null?null:{value:set.restSeconds,unit:"s"}};
   if(range)detail.repsRange=[...set.repsRange];
   if(weighted)detail.load={value:set.load,unit:set.unit};
   if(Object.hasOwn(set,"tempo"))detail.tempo=set.tempo?.trim()||null;
   if(set.rpe!=null)detail.effort="RPE "+set.rpe;
   if(set.rir!=null)detail.effort="RIR "+set.rir;
   details.push(detail);
  }
  // Each customized set owns its recovery; absent recovery cannot inherit the old default.
  delete p.rest;
  p.setDetails=details;delete metrics[String(m.sourceRow)];
  const source=session.sourceRows.find(row=>row.sourceRow===m.sourceRow);
  // Retain the complete per-set prescription in bounded source-cell chunks for review and provenance.
  for(let offset=0;offset<details.length;offset+=10)source.cells.push({column:source.cells.length+1,header:"individual sets "+(offset+1)+"–"+Math.min(offset+10,details.length),raw:JSON.stringify(details.slice(offset,offset+10))});
 }
 // Require the same shared typed queue review used for grouped and imported work.
 const engine=createExecutionQueueFromProgramContract(candidate);
 if(engine.status!=="REVIEW_REQUIRED"||!engine.queue)return hold(engine.reason??"Review the typed set prescriptions.");
 return {status:"REVIEW_REQUIRED",candidate,queue:engine.queue,executionMetricBySourceRow:metrics,authority:"none",saveAuthorized:false,executionAuthorized:false};
}
