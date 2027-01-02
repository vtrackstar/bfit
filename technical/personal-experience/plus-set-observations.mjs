// Separate, read-only recorded set observations. Never combine unlike
// load/side bases, infer missing values, count both legacy and engine
// representations, or call tonnage a complete physiological training load.
import {reviewPersonalPeriods} from "./plus-period-review.mjs";
export function summarizeRecordedSets(readback,period){
 // Reuse the recorded-attempt period validation; this projection counts observations within the current UTC interval.
 const overview=reviewPersonalPeriods(readback,period);
 if(overview.status!=="ready")return {status:"unavailable",releaseAdmission:false};
 // Use a half-open UTC interval for individual observation timestamps, not the local-civil 30-day review contract.
 const lo=Date.parse(overview.period.startDay+"T00:00:00.000Z"),hi=Date.parse(overview.period.endDay+"T00:00:00.000Z");
 const groups=new Map();let legacySets=0,typedWorkItems=0,typedSkipped=0,legacyReps=0;
 const fail=()=>({status:"unavailable",releaseAdmission:false});
 for(const a of readback.attempts){
  if(!Array.isArray(a.entries)||a.entries.length>10000)return fail();
  // Typed engine is the authoritative representation when present.
  if(a.engineEntries!==undefined){
   if(!Array.isArray(a.engineEntries)||a.engineEntries.length>10000)return fail();
   for(const e of a.engineEntries){
    if(!e||!["completed","skipped"].includes(e.status)||!Number.isFinite(Date.parse(e.recordedAt)))return fail();
    const t=Date.parse(e.recordedAt);if(t<lo||t>=hi)continue;
    // Typed work items count separately by completion status; they are not necessarily resistance sets.
    if(e.status==="completed")typedWorkItems++;else typedSkipped++;
   }
   continue;
  }
  for(const e of a.entries){
   if(!e||!Number.isSafeInteger(e.reps)||e.reps<1||e.reps>10000||!Number.isFinite(Date.parse(e.recordedAt)))return fail();
   const t=Date.parse(e.recordedAt);if(t<lo||t>=hi)continue;
   legacySets++;legacyReps+=e.reps;
   // An explicitly unloaded repetition observation still counts as recorded work but contributes no loaded volume.
   if(e.load===null&&e.loadUnit===null&&e.loadBasis===null&&e.sideBasis===null)continue;
   if(!Number.isFinite(e.load)||e.load<0||!["kg","lb"].includes(e.loadUnit)||typeof e.loadBasis!=="string"||!e.loadBasis||typeof e.sideBasis!=="string"||!e.sideBasis)return fail();
   // Keep units and measurement conventions separate; no conversion or implicit multiplication for implements or limbs.
   const key=JSON.stringify([e.loadUnit,e.loadBasis,e.sideBasis]);
   const g=groups.get(key)||{unit:e.loadUnit,loadBasis:e.loadBasis,sideBasis:e.sideBasis,sets:0,repetitions:0,recordedLoadTimesRepetitions:0};
   // Calculate the arithmetic product of recorded load and repetitions, not mechanical work or physiological load.
   g.sets++;g.repetitions+=e.reps;g.recordedLoadTimesRepetitions+=e.load*e.reps;
   if(!Number.isFinite(g.recordedLoadTimesRepetitions))return fail();groups.set(key,g);
  }
 }
 return {status:"ready",version:"personal-recorded-set-observations-v1",period:overview.period,legacySets,legacyReps,typedWorkItems,typedSkipped,
  loadedGroups:[...groups.values()].sort((a,b)=>JSON.stringify([a.unit,a.loadBasis,a.sideBasis]).localeCompare(JSON.stringify([b.unit,b.loadBasis,b.sideBasis]))),
  limitations:["Recorded work only; not all training, measured effort, physiological load or adherence.","Load × repetitions is grouped by original unit, load basis and side basis. No implicit doubling, conversion or mixed-basis total.","Typed engine items counted separately; their load, distance, duration, jump and other measures are not included in legacy set totals."],releaseAdmission:false};
}
