// Synthetic intake and deliverable contract only; no live form, payment, storage or medical screening claim.
const nonempty=x=>typeof x==='string'&&x.trim().length>0;
export function routeAssessmentDraft(x={}) {
  if(x.safety_status==='emergency')return {route:'emergency-exit',collectContact:false,payment:false,message:'Seek emergency help now (911 in the US). Do not wait for this form or coach.'};
  if(x.adult_us!=='yes')return {route:'eligibility-hold',collectContact:false,payment:false};
  if(x.safety_status!=='no_concern')return {route:'safety-hold',collectContact:false,payment:false};
  if(x.desired_help==='free_resources')return {route:'free-resources',collectContact:false,payment:false};
  if(x.coaching_overlap!=='no')return {route:'existing-benefit-review',collectContact:false,payment:false};
  if(!nonempty(x.goal)||x.goal.length>500||!['one_time_assessment','written_analysis','ongoing_coaching','unsure'].includes(x.desired_help))return {route:'scope-review',collectContact:false,payment:false};
  if(x.desired_help!=='one_time_assessment')return {route:'scope-review',collectContact:false,payment:false};
  if(x.contact_consent!=='yes')return {route:'no-contact',collectContact:false,payment:false};
  return {route:'closed-draft-review',collectContact:false,payment:false,requiresHumanAcceptance:true};
}
export function reviewSummary(x={}) {
  const failures=[];
  for(const k of ['fictionalCaseId','scope','coachLabel','goal','limitations','safetyDisposition','nextStep'])if(!nonempty(x[k]))failures.push(k);
  if(!['no_concern_reported','hold_or_refer'].includes(x.safetyDisposition))failures.push('safetyDisposition-invalid');
  if(!Array.isArray(x.sources)||!x.sources.length||x.sources.some(s=>!nonempty(s?.description)||!['self-reported','observed','synthetic-record'].includes(s.kind)))failures.push('source-provenance');
  if(!Array.isArray(x.findings)||!x.findings.length||x.findings.some(f=>!nonempty(f?.statement)||!['fact','interpretation'].includes(f.kind)||f.kind==='interpretation'&&!nonempty(f.uncertainty)))failures.push('findings');
  if(!Array.isArray(x.actions)||x.actions.length<2||x.actions.length>4||x.actions.some(a=>!nonempty(a?.action)||!nonempty(a.rationale)||!nonempty(a.successMeasure)))failures.push('actions');
  if(x.handoff?.requested===true&&(x.handoff.consent!=='verified-specific'||!nonempty(x.handoff.recipient)||!nonempty(x.handoff.purpose)))failures.push('handoff-consent');
  if(x.requiresFurtherPurchase!==false||x.medicalDiagnosis!==false||x.recording!==false)failures.push('scope-boundary');
  return {status:failures.length?'hold':'structurally-complete',failures,qualifiedHumanReviewRequired:true,publish:false};
}
