// Read-only imported-history projection. Never contributes native completion, streaks,
// adherence, prescribed targets, verified PRs, or physiological estimates.
import {validateHistoricalLedger} from './history-ledger-candidate.mjs';
import {historicalLibraryIndex} from './history-exercise-mapping.mjs';
const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const sortDate=(a,b)=>a.date.localeCompare(b.date);
const round=n=>Math.round(n*1000000)/1000000;
const key=(...x)=>JSON.stringify(x);
function seriesFor(map,k,meta){if(!map.has(k))map.set(k,{...meta,points:new Map()});return map.get(k);}
// For each comparable series retain the highest recorded value per calendar day; do not invent an attempt timestamp.
function point(series,date,value){const old=series.points.get(date);if(old===undefined||value>old)series.points.set(date,value);}
function finishSeries(map){return [...map.values()].map(({points,...meta})=>{
 const values=[...points].map(([date,value])=>({date,value})).sort(sortDate);
 // Calculate change from first to last daily maximum; a single observation has no trend and a zero baseline has no percentage change.
 const first=values[0],last=values.at(-1),best=values.reduce((a,b)=>b.value>a.value?b:a);
 return {...meta,points:values,first,last,best,change:values.length>=2?round(last.value-first.value):null,changePercent:values.length>=2&&first.value>0?round((last.value-first.value)/first.value*100):null};
});}
export function projectHistoricalProgress(ledger,catalog,{start,end}={}){
 validateHistoricalLedger(ledger);
 // Historical scope uses inclusive calendar dates, not native completion times.
 if(!validDate(start)||!validDate(end)||start>end)throw Error('Invalid historical progress period');
 const index=historicalLibraryIndex(catalog),days=new Map(),exercises=new Map(),loadSeries=new Map(),heightSeries=new Map(),volumes=new Map();
 const roles={working:0,warmup:0,unknown:0},coverage={eligible:0,unavailable:0},omissions={},logical=new Map();let sessions=0,results=0,sessionsInBatchesWithOmissions=0;
 for(const batch of ledger.batches){
  // Omissions without a reliable date are batch-level context, never attributed to a selected period.
  for(const o of batch.omissions)omissions[o.kind]=(omissions[o.kind]??0)+1;
  // Logical sessions are keyed by exact source and heading identity, allowing separate sessions on the same day.
  if(!logical.has(batch.sourceText))logical.set(batch.sourceText,new Map());const source=logical.get(batch.sourceText);
  for(const s of batch.sessions){
   if(s.date<start||s.date>end)continue;
   const first=!source.has(s.sourceDateLine);
   if(first){sessions++;source.set(s.sourceDateLine,{hasOmissions:false});}
   // Count logical sessions once, even if extended by a later append-only batch.
   const marker=source.get(s.sourceDateLine);
   if(batch.omissions.length&&!marker.hasOmissions){marker.hasOmissions=true;sessionsInBatchesWithOmissions++;}
   let day=days.get(s.date);if(!day){day={date:s.date,sessions:0,results:0};days.set(s.date,day);}if(first)day.sessions++;
   for(const e of s.entries){
    results++;day.results++;roles[e.role]++;
    // Count coverage before excluding unavailable catalog references from exercise-specific comparisons.
    const ref=index.all.get(e.exerciseId);if(!ref?.eligible){coverage.unavailable++;continue;}coverage.eligible++;
    if(!exercises.has(e.exerciseId))exercises.set(e.exerciseId,{exerciseId:e.exerciseId,name:ref.name,results:0,roles:{working:0,warmup:0,unknown:0},repetitions:{scalar:0,left:0,right:0,perLimb:0,unknown:0}});
    const g=exercises.get(e.exerciseId);g.results++;g.roles[e.role]++;
    // Keep explicit left/right counts, per-limb counts and scalar counts separate; do not multiply them into a combined total.
    if(e.sideReps){g.repetitions.left+=e.sideReps.left;g.repetitions.right+=e.sideReps.right;}
    else if(e.reps!==null){if(e.sideBasis)g.repetitions.perLimb+=e.reps;else g.repetitions.scalar+=e.reps;}
    else g.repetitions.unknown++;
    // Warmups are displayed in counts, not performance comparisons. Unknown role
    // is retained but never mixed with confirmed working sets. No side multiplication.
    if(e.role==='warmup')continue;
    if(e.height){
     // Recorded height is retained with original unit and set role; this does not establish measured jump displacement.
     const meta={exerciseId:e.exerciseId,name:ref.name,unit:e.height.unit,role:e.role,metric:'logged-height-not-vertical-jump'};
     point(seriesFor(heightSeries,key(e.exerciseId,e.height.unit,e.role),meta),s.date,e.height.value);
    }
    // Exclude ambiguous, asymmetric and segmented results from scalar loaded comparisons instead of guessing an equivalent dose.
    if(!e.load||e.reps===null||e.sideReps||e.repSegments)continue;
    // Best-load series require matching exercise, unit, implement/side basis, role and repetition count.
    const meta={exerciseId:e.exerciseId,name:ref.name,unit:e.load.unit,basis:e.load.basis,sideBasis:e.sideBasis,role:e.role,reps:e.reps,metric:'same-repetition-logged-load'};
    point(seriesFor(loadSeries,key(e.exerciseId,e.load.unit,e.load.basis,e.sideBasis,e.role,e.reps),meta),s.date,e.load.amount);
    // Volume groups combine arithmetic load-times-reps only within the same original conventions and role.
    const vk=key(e.exerciseId,e.load.unit,e.load.basis,e.sideBasis,e.role);
    if(!volumes.has(vk))volumes.set(vk,{exerciseId:e.exerciseId,name:ref.name,unit:e.load.unit,basis:e.load.basis,sideBasis:e.sideBasis,role:e.role,sets:0,loadTimesReps:0});
    // Count each eligible recorded result once; the product is not an estimate of whole-body mechanical or physiological load.
    const v=volumes.get(vk);v.sets++;v.loadTimesReps+=e.load.amount*e.reps;
   }
  }
 }
 return {schema:1,source:'user-reviewed-import',start,end,sessions,recordedDays:days.size,results,sessionsInBatchesWithOmissions,roles,coverage,days:[...days.values()].sort(sortDate),exercises:[...exercises.values()].sort((a,b)=>b.results-a.results||a.exerciseId.localeCompare(b.exerciseId)),loadSeries:finishSeries(loadSeries),heightSeries:finishSeries(heightSeries),loadTimesReps:[...volumes.values()].map(v=>({...v,loadTimesReps:round(v.loadTimesReps)})),allBatchOmissions:omissions,limitations:['Imported data is user-reviewed, not independently verified.','Dates are calendar days, not completion timestamps.','Load units, implement basis, side and set role remain separate.','Load × repetitions is not whole-body tonnage; segmented and asymmetric sets are excluded from comparable load metrics.','Logged box height is not vertical jump height.','No native adherence, streak, completion or verified personal record is inferred.']};
}
