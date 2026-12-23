import {createManualSetCustomizationCandidate} from "./manual-set-customization-candidate.mjs";
import {createManualWorkoutProgramCandidate} from "./manual-workout-candidate.mjs";
import {createExecutionQueueFromProgramContract} from "./workout-engine-execution-candidate.mjs";

// Review-only grouping of the original ordered authoring draft. No UI,
// persistence or runner authorization until the grouped path is qualified.
const clone=value=>JSON.parse(JSON.stringify(value));
const restOK=value=>Number.isSafeInteger(value)&&value>=0&&value<=7200;
const blockName=index=>index<26?String.fromCharCode(65+index):"A"+String.fromCharCode(65+index-26);
const hold=reason=>({status:"HOLD",reason,candidate:null,queue:null,saveAuthorized:false,executionAuthorized:false,authority:"none"});
export function createManualGroupingCandidate(input,groups=[],customizations=[]){
 const original=customizations.length?createManualSetCustomizationCandidate(input,customizations):createManualWorkoutProgramCandidate(input);
 if(original.status!=="REVIEW_REQUIRED")return hold(original.reason);
 if(!Array.isArray(groups)||groups.length>15)return hold("Review the exercise groups.");
 const candidate=clone(original.candidate),session=candidate.sessions[0],metrics={...original.executionMetricBySourceRow};
 const claimed=new Set();
 const sorted=[...groups].sort((a,b)=>(a?.members?.[0]??-1)-(b?.members?.[0]??-1));
 for(const [groupIndex,g] of sorted.entries()){
  if(!g||!["superset","circuit"].includes(g.type)||!Array.isArray(g.members)||g.members.length<(g.type==="superset"?2:3)||(g.type==="superset"&&g.members.length!==2)||
   !Number.isSafeInteger(g.rounds)||g.rounds<1||g.rounds>100||
   !restOK(g.transitionSeconds)||!restOK(g.roundRestSeconds)||!restOK(g.finalRestSeconds))return hold("Set a valid group type, rounds and explicit transition, round and final recovery (zero is allowed).");
  if(!g.members.every((i,j)=>Number.isSafeInteger(i)&&i>=0&&i<session.movements.length&&!claimed.has(i)&&(j===0||i===g.members[j-1]+1)))return hold("Groups must contain consecutive exercises in the reviewed order and cannot overlap.");
  const members=g.members.map(i=>session.movements[i]);
  if(members.some(m=>m.prescription.sets!==g.rounds||m.prescription.intervals!=null||m.prescription.setDetails!=null||m.prescription.setEntries!=null))return hold("Group members need the same explicit number of sets/efforts as rounds. Nested intervals and existing per-set details need separate review.");
  for(const [j,i] of g.members.entries()){
   claimed.add(i);const m=session.movements[i],p=m.prescription,last=j===g.members.length-1;
   m.pairingGroup=blockName(groupIndex)+(j+1);
   // Override recovery only in this derived candidate, never the source draft.
   p.rest={value:last?g.roundRestSeconds:g.transitionSeconds,unit:"s"};
   if(last&&g.finalRestSeconds!==g.roundRestSeconds){
    p.setDetails=Array.from({length:g.rounds},(_,r)=>({rest:{value:r===g.rounds-1?g.finalRestSeconds:g.roundRestSeconds,unit:"s"}}));
   }
   const source=session.sourceRows.find(row=>row.sourceRow===m.sourceRow);
   for(const [header,value] of Object.entries({"group":m.pairingGroup,"group type":g.type,"rounds":g.rounds,"transition seconds":g.transitionSeconds,"round recovery seconds":g.roundRestSeconds,"final recovery seconds":g.finalRestSeconds})){
    source.cells.push({column:source.cells.length+1,header,raw:String(value)});
   }
   // The legacy native runner is sequential; grouped rows must be retained
   // in the canonical typed plan, not mapped to the native rep-only runner.
   delete metrics[String(m.sourceRow)];
  }
 }
 const engine=createExecutionQueueFromProgramContract(candidate);
 if(engine.status!=="REVIEW_REQUIRED"||!engine.queue)return hold(engine.reason??"Group execution needs review.");
 return {status:"REVIEW_REQUIRED",candidate,queue:engine.queue,executionMetricBySourceRow:metrics,authority:"none",saveAuthorized:false,executionAuthorized:false};
}
