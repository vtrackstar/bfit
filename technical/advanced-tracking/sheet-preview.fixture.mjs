// Synthetic owner-only connection and preview model. No OAuth, database or live writes.
import * as bridge from "./spreadsheet-bridge.fixture.mjs";
function makePreviewEngine(bridge){
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const copy=x=>JSON.parse(JSON.stringify(x));
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const deny=reason=>({status:"review",reason,writeAuthorized:false,trainingAuthorized:false});
 const validGrant=g=>g&&[g.actor,g.subject,g.workbook,g.connection].every(id)&&g.actor===g.subject&&g.active===true&&g.scope==="plan-read"&&Number.isSafeInteger(g.epoch)&&g.epoch>0;
 const bound=(v,g)=>v&&v.subject===g.subject&&v.workbook===g.workbook&&v.connection===g.connection&&v.epoch===g.epoch;
 const scope=g=>({subject:g.subject,workbook:g.workbook});
 function stage({grant,first,second,accepted,requestId}){
  try{
   if(!validGrant(grant)||!id(requestId))return deny("inactive or mismatched fixture grant");
   for(const r of [first,second])if(!bound(r,grant)||r.complete!==true||r.schema!=="fixture-wtwc-v1"||!Number.isSafeInteger(r.generation)||r.generation<1||!date(r.start)||!date(r.end)||r.end<r.start)return deny("incomplete or mismatched read");
   if(!eq(first,second))return deny("source changed during refresh");
   if(accepted){
    if(!bound(accepted,grant)||!Number.isSafeInteger(accepted.generation)||accepted.generation<1||first.generation<accepted.generation)return deny("stale or mismatched baseline");
    if(first.generation===accepted.generation&&!eq(accepted.source,first))return deny("changed data without new generation");
   }
   const p=bridge.preview({...scope(grant),complete:true,calendar:first.calendar,training:first.training},scope(grant));
   if(p.status!=="candidate")return deny("source schema review");
   if(p.rows.some(r=>r.fields[0]<first.start||r.fields[0]>first.end))return deny("outside block");
   return {status:accepted&&eq(accepted.source,first)?"unchanged":"candidate",subject:grant.subject,workbook:grant.workbook,connection:grant.connection,epoch:grant.epoch,requestId,generation:first.generation,source:copy(first),rows:copy(p.rows),warnings:copy(p.warnings),writeAuthorized:false,trainingAuthorized:false};
  }catch{return deny("invalid refresh input");}
 }
 // Explicitly fictional approval does not activate training, persistence or actual record writes.
 function approve({grant,candidate,first,second,accepted,decision}){
  if(!validGrant(grant)||!bound(candidate,grant)||candidate.status!=="candidate"||!decision||decision.actor!==grant.actor||decision.requestId!==candidate.requestId||decision.accepted!==true)return deny("approval not bound");
  const recomputed=stage({grant,first,second,accepted,requestId:candidate.requestId});
  if(!eq(candidate,recomputed)||candidate.warnings.length)return deny("changed candidate or unresolved warnings");
  if(accepted)return deny("existing baseline changes require separate locked-history reconciliation");
  return {status:"fixture-approved-preview",subject:grant.subject,workbook:grant.workbook,connection:grant.connection,epoch:grant.epoch,generation:candidate.generation,source:copy(candidate.source),rows:copy(candidate.rows),writeAuthorized:false,trainingAuthorized:false};
 }
 function views({grant,baseline,selectedDate}){
  if(!validGrant(grant)||!bound(baseline,grant)||baseline.status!=="fixture-approved-preview"||!date(selectedDate))return deny("preview scope unavailable");
  const check=bridge.preview({...scope(grant),complete:true,calendar:baseline.source.calendar,training:baseline.source.training},scope(grant));
  if(check.status!=="candidate"||check.warnings.length||!eq(check.rows,baseline.rows))return deny("baseline mismatch");
  const sessions=baseline.rows.filter(r=>r.kind==="session"),exercises=baseline.rows.filter(r=>r.kind==="exercise");
  const outside=selectedDate<baseline.source.start||selectedDate>baseline.source.end;
  const daily=outside?[]:sessions.filter(r=>r.fields[0]===selectedDate).map(r=>({id:r.id,name:r.fields[3],quality:r.fields[4],intent:r.fields[5],targetMinutes:r.fields[6],exercises:exercises.filter(e=>e.parent===r.key).sort((a,b)=>a.fields[4]-b.fields[4]).map(e=>({id:e.id,fields:copy(e.fields)}))}));
  const weeks=[...new Set(sessions.map(r=>r.fields[1]))].sort((a,b)=>a-b).map(week=>({week,scheduledEntries:sessions.filter(r=>r.fields[1]===week).length,prescribedExercises:exercises.filter(r=>r.fields[1]===week).length,actualCoverage:"not-imported",completionRate:null,actualMinutes:null}));
  return {status:"fixture-preview",today:{date:selectedDate,status:outside?"outside-block":daily.length?"scheduled-entries":"no-prescription",sessions:daily},weekly:weeks,actualCoverage:"not-imported",writeAuthorized:false,trainingAuthorized:false};
 }
 return {stage,approve,views};
}
export const {stage,approve,views}=makePreviewEngine(bridge);
