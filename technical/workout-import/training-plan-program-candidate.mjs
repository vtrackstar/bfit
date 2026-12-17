import { interpretTrainingPlanPrescription } from "./training-plan-prescription-review.mjs";
// Review-only Training Plan adapter. It keeps planned schedule, exercise candidates,
// mobility candidates and coaching metadata separate; it never grants save/run authority.
const clone=v=>JSON.parse(JSON.stringify(v));
const hold=reason=>({status:"HOLD",reason,candidate:null,authority:"none",saveAuthorized:false,executionAuthorized:false});
export function createTrainingPlanProgramCandidate(review){
 if(!review||review.status!=="REVIEW_REQUIRED"||review.authority!=="none"||review.saveAuthorized!==false||review.executionAuthorized!==false||!Array.isArray(review.masterSchedule)||!Array.isArray(review.dailyDetails))return hold("valid review-only Training Plan interpretation required");
 if(review.masterSchedule.length!==56||review.dailyDetails.length<56||review.dailyDetails.length>1500)return hold("schedule or detail count outside supported bounds");
 const dates=new Set(),schedule=[];
 for(const d of review.masterSchedule){
  if(!d||typeof d.date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(d.date)||!Number.isSafeInteger(d.sourceRow)||!Array.isArray(d.source)||dates.has(d.date))return hold("invalid or duplicate schedule date/provenance");
  dates.add(d.date);schedule.push({date:d.date,day:d.day,trainingWeek:d.trainingWeek,phase:d.phase,plannedMainSession:d.mainSession,plannedMobility:d.hipPm,footballStudy:d.footballIq,guardrail:d.guardrail,sourceRow:d.sourceRow,source:clone(d.source)});
 }
 const days=new Map(schedule.map(d=>[d.date,{date:d.date,exerciseCandidates:[],mobilityCandidates:[],coachingInstructions:[],unclassified:[]}]));
 const seen=new Set();
 for(const r of review.dailyDetails){
  if(!r||!dates.has(r.date)||!Number.isSafeInteger(r.sourceRow)||r.sourceRow<1||seen.has(r.sourceRow)||!Number.isSafeInteger(r.order)||r.order<1||!Array.isArray(r.source)||!["exercise-candidate","mobility-candidate","session-focus","session-guardrail","coaching-instruction","unclassified-session-content"].includes(r.rowKind))return hold("invalid detail row, date link, category, or duplicate provenance");
  seen.add(r.sourceRow);
  const prescriptionReview=interpretTrainingPlanPrescription(r.prescriptionText);
  const item={sourceRow:r.sourceRow,order:r.order,section:r.section,label:r.exerciseOrDrill??null,prescriptionText:r.prescriptionText??null,prescriptionReview,keyCue:r.keyCue??null,purpose:r.purpose??null,lookupKey:r.lookupKey??null,plyometricPrescription:r.plyometricPrescription??null,contactCounts:clone(r.contactCounts??null),additionalFields:clone(r.additionalFields??{}),requiresHumanClassification:r.requiresHumanClassification===true,source:clone(r.source)};
  const day=days.get(r.date);
  if(r.rowKind==="exercise-candidate")day.exerciseCandidates.push(item);
  else if(r.rowKind==="mobility-candidate")day.mobilityCandidates.push(item);
  else if(r.rowKind==="session-focus"||r.rowKind==="session-guardrail")day.coachingInstructions.push({...item,instructionType:r.rowKind});
  else if(r.rowKind==="coaching-instruction")day.coachingInstructions.push({...item,instructionType:r.section==="Hip / PM"?"hip-pm-instruction":"session-instruction"});
  else day.unclassified.push(item);
 }
 for(const d of days.values())for(const k of ["exerciseCandidates","mobilityCandidates","coachingInstructions","unclassified"])d[k].sort((a,b)=>a.order-b.order);
 return {status:"REVIEW_REQUIRED",authority:"none",saveAuthorized:false,executionAuthorized:false,candidate:{version:"bfit-training-plan-program-candidate-v1",source:{kind:"xlsx",sheetName:review.sheetName,profile:review.profile,anchorDate:review.anchorDate},scheduleSemantics:"planned-prescription-only",schedule,days:[...days.values()],preparatoryDays:clone(review.preparatoryDays??[]),reviewRequirements:{sourceRowsRequireIndividualOrBulkReview:true,exerciseMappingApprovalRequired:true,mobilityMappingApprovalRequired:true,unclassifiedRowsMustBeResolved:true,coachingInstructionsAreNotExercises:true,actualPerformanceMustBeRecordedSeparately:true},nativeIdsAllocated:false,assignment:null,execution:null}};
}
function runTests(){
 const src=n=>[{address:"A"+n,column:1,raw:"x",formula:null,kind:"literal"}];
 const review={status:"REVIEW_REQUIRED",authority:"none",saveAuthorized:false,executionAuthorized:false,sheetName:"Training Plan",profile:"two-table",anchorDate:"2026-11-23",masterSchedule:Array.from({length:56},(_,i)=>({sourceRow:i+5,date:new Date(Date.UTC(2026,10,23+i)).toISOString().slice(0,10),day:"Day "+(i+1),trainingWeek:"Week 1",phase:"Phase 1",mainSession:"Strength",hipPm:"Mobility",footballIq:"Study",guardrail:"Recover",source:src(i+5)})),dailyDetails:[
 {sourceRow:5,date:"2026-11-23",order:1,rowKind:"session-focus",section:"Focus",exerciseOrDrill:"Focus",source:src(5)},
 {sourceRow:6,date:"2026-11-23",order:2,rowKind:"exercise-candidate",section:"Main",exerciseOrDrill:"Squat",prescriptionText:"3×5",source:src(6)},
 {sourceRow:7,date:"2026-11-23",order:3,rowKind:"mobility-candidate",section:"Hip / PM",exerciseOrDrill:"Hip flow",source:src(7)},
 {sourceRow:8,date:"2026-11-23",order:4,rowKind:"session-guardrail",section:"Guardrail",exerciseOrDrill:"Recovery",source:src(8)},
 {sourceRow:9,date:"2026-11-23",order:5,rowKind:"unclassified-session-content",section:"Main",requiresHumanClassification:true,source:src(9)},
 {sourceRow:10,date:"2026-11-23",order:6,rowKind:"coaching-instruction",section:"Main",exerciseOrDrill:"RPE instruction",purpose:"Session instruction / progression detail",source:src(10)},
 ...Array.from({length:55},(_,i)=>({sourceRow:11+i,date:new Date(Date.UTC(2026,10,24+i)).toISOString().slice(0,10),order:1,rowKind:"session-focus",section:"Focus",exerciseOrDrill:"Focus",source:src(11+i)}))
 ]};
 const r=createTrainingPlanProgramCandidate(review),d=r.candidate?.days[0];
 const tests=[["review-only, no authority",r.status==="REVIEW_REQUIRED"&&!r.saveAuthorized&&!r.executionAuthorized],["56-day schedule retained",r.candidate?.schedule.length===56&&r.candidate.days.length===56],["exercise and mobility separated",d?.exerciseCandidates.length===1&&d.mobilityCandidates.length===1],["focus and guardrail remain coaching metadata",d?.coachingInstructions.filter(item=>item.instructionType==="session-focus"||item.instructionType==="session-guardrail").length===2],
 ["explicit instruction rows join coaching metadata",d?.coachingInstructions.some(item=>item.instructionType==="session-instruction"&&item.purpose==="Session instruction / progression detail")],["unknown content remains unclassified",d?.unclassified.length===1],["original prescription and provenance retained",d?.exerciseCandidates[0].prescriptionText==="3×5"&&d.exerciseCandidates[0].source[0].address==="A6"],["prescription notation is interpreted without runner authority",d?.exerciseCandidates[0].prescriptionReview.kind==="sets-and-repetitions"&&d.exerciseCandidates[0].prescriptionReview.target.min===5&&d.exerciseCandidates[0].prescriptionReview.executionAuthorized===false],["no IDs, assignment or execution",r.candidate?.nativeIdsAllocated===false&&r.candidate.assignment===null&&r.candidate.execution===null],["duplicate source rows held",(()=>{const x=clone(review);x.dailyDetails[1].sourceRow=5;return createTrainingPlanProgramCandidate(x).status==="HOLD"})()],["unlinked dates held",(()=>{const x=clone(review);x.dailyDetails[1].date="2027-02-01";return createTrainingPlanProgramCandidate(x).status==="HOLD"})()]];
 return tests.map(([name,pass])=>({name,pass}));
}
export {runTests};
if(typeof process!=="undefined"&&process.argv[1]&&new URL(import.meta.url).pathname.endsWith("/"+process.argv[1].split("/").pop())){const r=runTests();console.log(JSON.stringify(r,null,2));if(r.some(x=>!x.pass))process.exitCode=1;}
