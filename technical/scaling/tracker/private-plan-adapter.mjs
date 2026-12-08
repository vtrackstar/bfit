// Private manifest projection; no program data or customer identities in this source.
// Run with the actual approved private manifest, not a public fixture.
import {validatePlan,classifyWorkingSets,safetySourceForPlan} from "./workout-tracker.mjs";
const validId=x=>typeof x==="string"&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(x);
const validSets=x=>Number.isInteger(x)&&x>=1&&x<=100;
export function bindPrivatePlan(source,{planId,planVersion,planInstanceId,coachVerified=false}={}){
  if(coachVerified!==true||!validId(planId)||!validId(planVersion)||!validId(planInstanceId)||planInstanceId==="fixture")throw Error("Exact owner-reviewed delivered plan identity required.");
  if(!Array.isArray(source?.plans))throw Error("Missing private manifests.");
  const matches=source.plans.filter(p=>p.plan_id===planId&&p.plan_version===planVersion);
  if(matches.length!==1)throw Error("Exact private plan not found.");
  const p=matches[0];
  if(!Array.isArray(p.sessions)||p.duration_weeks!==12||![3,4].includes(p.days_per_week)||p.required_sessions!==12*p.days_per_week)throw Error("Unexpected schedule.");
  const sessions=p.sessions.map(s=>{
    if(typeof s.required!=="boolean"||!Number.isInteger(s.planned_week)||s.planned_week>12)throw Error("Invalid schedule row.");
    const row={session_id:s.session_id,planned_week:s.planned_week,planned_day:s.planned_day,required:s.required,label:s.title};
    if(!s.required)return row;
    if(!Array.isArray(s.exercises)||!s.exercises.length||s.exercises.length>100)throw Error("Missing prescribed exercises.");
    const ids=new Set();
    row.working_sets=s.exercises.map(e=>{
      if(!validId(e.exercise_id)||ids.has(e.exercise_id)||![e.sets_default,e.sets_entry_option,e.sets_min_recovery_option,e.sets_cap].every(validSets)||
        e.sets_entry_option>e.sets_default||e.sets_min_recovery_option>e.sets_default||e.sets_default>e.sets_cap)throw Error("Invalid prescribed working sets.");
      ids.add(e.exercise_id);
      return {id:e.exercise_id,standard:e.sets_default,entry:e.sets_entry_option,recovery:e.sets_min_recovery_option};
    });return row;
  });
  if(sessions.filter(s=>s.required).length!==p.required_sessions)throw Error("Required count mismatch.");
  for(let w=1;w<=12;w++)if(sessions.filter(s=>s.required&&s.planned_week===w).length!==p.days_per_week)throw Error("Weekly count mismatch.");
  const plan=validatePlan({plan_id:planId,plan_version:planVersion,plan_instance_id:planInstanceId,sessions,private_manifest_bound:true});
  if(!safetySourceForPlan(plan)||safetySourceForPlan(plan)==="paid-tracker-preview")throw Error("Unknown paid plan.");
  return plan;
}
export function freezePrescription(session,choices={}){
  if(!session.required)return [];
  if(!Array.isArray(session.working_sets)||!session.working_sets.length||!choices||typeof choices!=="object"||Array.isArray(choices))throw Error("Missing prescribed working sets.");
  const ids=new Set(session.working_sets.map(s=>s.id));
  if(ids.size!==session.working_sets.length||Object.keys(choices).some(k=>!ids.has(k)))throw Error("Unknown exercise choice.");
  return session.working_sets.map(s=>{
    const mode=Object.hasOwn(choices,s.id)?choices[s.id]:"standard";
    if(!validId(s.id)||!["standard","entry","recovery"].includes(mode)||!validSets(s[mode]))throw Error("Unknown training option.");
    return {id:s.id,planned:s[mode],mode};
  });
}
export function evaluatePrescription(prescription,work){
  if(!Array.isArray(prescription)||!prescription.length||!Array.isArray(work)||work.length!==prescription.length)throw Error("Record each prescribed exercise, including skipped work.");
  const rows=prescription.map(p=>{
    const matches=work.filter(w=>w?.id===p.id);
    if(matches.length!==1||matches[0].planned!==p.planned)throw Error("Workout does not match the selected prescription.");
    return {id:p.id,planned:p.planned,done:matches[0].done,mode:p.mode};
  });
  return {...classifyWorkingSets(rows),work:rows,adapted:prescription.some(p=>p.mode!=="standard")};
}
