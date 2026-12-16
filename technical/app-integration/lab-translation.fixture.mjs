// Coach-reviewed translation of fictional Lab-shaped records, not a workbook parser or automatic prescription generator.
import {makeFixtureLifecycle} from "./plan-reference-lifecycle.fixture.mjs";
import {validRichRow} from "./personalized-multimodal.fixture.mjs";
import {validSessionStructure,validExternalWork} from "./personalized-structure.fixture.mjs";
const refs=makeFixtureLifecycle(),id=x=>typeof x==="string"&&/^fixture-[a-z0-9][a-z0-9-]{0,62}$/.test(x);
const exact=(o,ks)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),copy=x=>JSON.parse(JSON.stringify(x));
const int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const key=(week,session,order)=>[week,session,order].join(":");
const sessionKey=(week,session)=>[week,session].join(":");
const hold=reason=>({status:"review",reason,releaseAdmission:false});
export function translateLabFixture(source,normalized,approval,catalog){
 try{
  if(!exact(source,["program","sessions","workouts","decisions"])||!exact(normalized,["reference","approval","sessions","external","lineMap"])||!exact(approval,["id","humanApproved","verified","source","normalized"])||approval.humanApproved!==true||approval.verified!==true||!id(approval.id)||approval.id!==normalized.approval||!same(approval.source,source)||!same(approval.normalized,normalized))return hold("exact coach review required");
  if(JSON.stringify(source).length>512000||JSON.stringify(normalized).length>512000)return hold("translation capacity");
  const p=source.program,r=refs.parse(refs.encode(normalized.reference));
  if(r.kind!=="personalized"||!exact(p,["programId","version","caseId","intakeVersion","product","weeks","status"])||![p.programId,p.version,p.caseId,p.intakeVersion,p.product].every(id)||p.status!=="approved"||p.programId!==r.planId||p.version!==r.revision||!int(p.weeks,1,52))return hold("program/version mismatch");
  if(!Array.isArray(source.sessions)||!Array.isArray(source.workouts)||!Array.isArray(source.decisions)||!Array.isArray(normalized.sessions)||!Array.isArray(normalized.lineMap)||!int(source.sessions.length,1,200)||!int(source.workouts.length,1,10000)||source.decisions.length>10000||normalized.sessions.length!==source.sessions.length||normalized.lineMap.length!==source.workouts.length)return hold("incomplete source coverage");
  const sessionIds=new Set(),schedule=new Map(),decisions=new Set(),lines=new Map(),rows=new Map(),mapped=new Set();
  for(const d of source.decisions){
   if(!exact(d,["id","programId","version"])||!id(d.id)||decisions.has(d.id)||d.programId!==p.programId||d.version!==p.version)return hold("decision reference mismatch");
   decisions.add(d.id);
  }
  for(let i=0;i<source.sessions.length;i++){
   const x=source.sessions[i],n=normalized.sessions[i];
   if(!exact(x,["programId","version","week","sessionId","order"])||x.programId!==p.programId||x.version!==p.version||!int(x.week,1,p.weeks)||!id(x.sessionId)||!int(x.order,1,200)||schedule.has(sessionKey(x.week,x.sessionId))||!exact(n,["sourceWeek","sourceSession","sourceOrder","session"])||n.sourceWeek!==x.week||n.sourceSession!==x.sessionId||n.sourceOrder!==x.order||!id(n.session?.id)||sessionIds.has(n.session.id)||!int(n.session.rows?.length,1,100)||!validSessionStructure(n.session,catalog))return hold("session mapping needs review");
   if(i&& (source.sessions[i-1].week>x.week||source.sessions[i-1].week===x.week&&source.sessions[i-1].order>=x.order))return hold("source schedule not explicit");
   sessionIds.add(n.session.id);schedule.set(sessionKey(x.week,x.sessionId),n.session);
   for(const row of n.session.rows){if(rows.has(row.id)||!validRichRow(row,catalog)||!decisions.has(row.decision))return hold("exercise or decision mapping needs review");rows.set(row.id,{row,session:n.session.id});}
  }
  for(const x of source.workouts){
   if(!exact(x,["programId","version","week","sessionId","order","block","exercise","variation","setsRounds","doseMin","doseMax","doseUnit","sideTotal","loadIntensity","tempoPace","restSec","progressionCues"])||x.programId!==p.programId||x.version!==p.version||!schedule.has(sessionKey(x.week,x.sessionId))||!int(x.order,1,10000)||!id(x.exercise)||!int(x.setsRounds,1,100)||!["total","left","right"].includes(x.sideTotal)||!["block","variation","doseUnit","loadIntensity","tempoPace","progressionCues"].every(k=>x[k]===null||id(x[k]))||!(x.restSec===null||int(x.restSec,0,86400))||!(x.doseMin===null||int(x.doseMin,1,100000))||!(x.doseMax===null||int(x.doseMax,x.doseMin??1,100000))||lines.has(key(x.week,x.sessionId,x.order)))return hold("ambiguous or unsupported source line");
   // Only explicit physical-row counts are supported. Per-side or complex expressions require a reviewed richer schema, not inference.
   lines.set(key(x.week,x.sessionId,x.order),x);
  }
  for(const m of normalized.lineMap){
   if(!exact(m,["week","sessionId","order","rows","sideTotal","approvedPhysicalCount"])||!int(m.approvedPhysicalCount,1,100)||!Array.isArray(m.rows)||m.rows.length!==m.approvedPhysicalCount)return hold("line translation incomplete");
   const k=key(m.week,m.sessionId,m.order),x=lines.get(k),target=schedule.get(sessionKey(m.week,m.sessionId));
   if(!x||!target||m.sideTotal!==x.sideTotal||m.approvedPhysicalCount!==x.setsRounds||mapped.has(k))return hold("line source or physical count mismatch");
   mapped.add(k);
   for(const rowId of m.rows){const entry=rows.get(rowId);if(!entry||entry.session!==target.id||entry.row.exercise!==x.exercise||entry.used)return hold("row lineage mismatch");entry.used=true;}
  }
  if(mapped.size!==lines.size||[...rows.values()].some(x=>!x.used)||!validExternalWork(normalized.external,rows.keys())||normalized.external.some(x=>!decisions.has(x.decision)||x.week>p.weeks))return hold("unmapped workout or external decision");
  // Side is not represented in the existing execution adapter. Refuse rather than silently discard it.
  if(source.workouts.some(x=>x.sideTotal!=="total"))return hold("side-specific execution schema not admitted");
  const snapshot={reference:r,approval:approval.id,sessions:normalized.sessions.map(n=>copy(n.session)),external:copy(normalized.external)};
  return {status:"fictional-translation-reviewed",snapshot,sourceSchedule:normalized.sessions.map(n=>({week:n.sourceWeek,session:n.sourceSession,order:n.sourceOrder,executionSession:n.session.id})),releaseAdmission:false};
 }catch{return hold("invalid translation");}
}
