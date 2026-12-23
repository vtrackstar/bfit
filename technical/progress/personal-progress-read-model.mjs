// Extension of the existing dashboard projection. No storage, writes, inferred
// targets, user identity creation or cross-domain fitness score.
import {validatePersonalProgramsRow,validatePersonalHistoryRow} from "../shared/workout-import/personal-records.mjs";
import {localNutritionOwner} from "../nutrition/local-device-namespace.mjs";
import {projectNutrition} from "../nutrition/nutrition-authority-bridge.mjs";
import {history,periodOverview} from "../nutrition/diary-history.mjs";
import {review as habitReview} from "../nutrition/habit-core.mjs";
const PROGRAMS="bfit-personal-programs-v1",HISTORY="bfit-personal-session-history-v1";
const key=s=>typeof s==="string"?s.normalize("NFC").trim().toLowerCase().replace(/\s+/g," "):"";
export function exerciseIndex(catalog){
 if(catalog===null)return null;
 if(!catalog||!Array.isArray(catalog.entries)||catalog.entries.length!==264)throw Error("Catalog revision unavailable");
 const index=new Map(),ids=new Set();
 index.byId=new Map();
 for(const e of catalog.entries){
  if(!/^BFIT-\d{5}$/.test(e.id)||ids.has(e.id)||!key(e.name)||!Array.isArray(e.aliases)||!Array.isArray(e.muscles_primary)||!Array.isArray(e.muscles_secondary)||typeof e.domain!=="string")throw Error("Invalid exercise metadata");
  ids.add(e.id);index.byId.set(e.id,e);
  for(const n of new Set([e.name,...e.aliases].map(key).filter(Boolean))){
   const entries=index.get(n)??[];entries.push(e);index.set(n,entries);
  }
 }
 return index;
}
export function classifyExercise(index,name,{changed=false,selection=null}={}){
 if(changed)return {status:"changed-identity"};
 if(!index)return {status:"catalog-unavailable"};
 let e;
 if(selection!==null){
  if(!selection||typeof selection.name!=="string"||key(selection.name)!==key(name)||!/^BFIT-\d{5}$/.test(selection.id??""))return {status:"changed-identity"};
  e=index.byId?.get(selection.id);
  if(!e||![e.name,...e.aliases].some(n=>key(n)===key(selection.name)))return {status:"changed-identity"};
 }else{
  const hits=index.get(key(name))??[];
  if(hits.length!==1)return {status:hits.length?"ambiguous":"unmatched"};
  e=hits[0];
 }
 if(e.id==="BFIT-00265"||/^withheld\b/i.test(e.readiness??""))return {status:"withheld"};
 return {status:"matched",id:e.id,name:e.name,domain:e.domain,primary:[...new Set(e.muscles_primary)],secondary:[...new Set(e.muscles_secondary)].filter(m=>!e.muscles_primary.includes(m))};
}
const localDate=value=>{const d=new Date(value);if(!Number.isFinite(+d))return null;return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
const begin=(end,days)=>new Date(Date.parse(end+"T00:00:00Z")-(days-1)*86400000).toISOString().slice(0,10);
const inPeriod=(d,start,end)=>typeof d==="string"&&d>=start&&d<=end;
const qty=value=>value&&typeof value==="object"&&Number.isFinite(value.value)&&value.value>=0&&(value.unit===null||typeof value.unit==="string")?{value:value.value,unit:value.unit??""}:null;
// The shared execution engine emits {value,unit}, paired distance/time,
// and optional nested load/height/recovery quantities. Preserve recorded
// measurements and units without inventing a value for unmeasured work.
export function structuredValues(actual,measure){
 const countUnit=["reps","contacts"].includes(measure)?measure:"";
 if(typeof actual==="number"&&Number.isFinite(actual)&&actual>=0)return [{label:measure,value:actual,unit:countUnit}];
 if(!actual||typeof actual!=="object"||Array.isArray(actual))return [];
 const scalar=qty(actual),values=scalar?[{label:measure,...scalar,unit:scalar.unit||countUnit}]:[];
 for(const [label,value] of Object.entries(actual)){
  if(label==="value"||label==="unit")continue;
  const q=qty(value);if(q)values.push({label,...q});
 }
 return values;
}
const unavailable=status=>({status});
function personalRows(observed,index,start,end){
 const rows=new Map(observed.snapshot.rows);
 if(!rows.has(PROGRAMS)&&!rows.has(HISTORY))return unavailable("missing");
 if(!rows.has(PROGRAMS))throw Error("Missing programs");
 const programs=validatePersonalProgramsRow(PROGRAMS,rows.get(PROGRAMS));
 const history=rows.has(HISTORY)?validatePersonalHistoryRow(HISTORY,rows.get(HISTORY),programs):{attempts:[]};
 const result={status:"ready",completed:0,partial:0,active:0,dates:[],nativeSets:0,typedResults:0,skipped:0,unmeasured:0,coverage:{},typedMuscleCoverage:{},typedStrengthSets:0,muscles:[],secondaryMuscles:[],exercises:[],typed:[],typedByExercise:{},comparableResults:[],comparableHeights:[],programs:[]};
 const dates=new Set(),groups=new Map(),muscles=new Map(),secondaryMuscles=new Map(),programCounts=new Map(),typedGroups=new Map(),comparable=new Map(),heights=new Map();
 const addMuscles=match=>{if(match.status!=="matched"||match.domain!=="Strength & resistance")return;for(const [list,counts] of [[match.primary,muscles],[match.secondary,secondaryMuscles]])for(const name of list)counts.set(name,(counts.get(name)??0)+1);};
 const pById=new Map(programs.programs.map(p=>[p.id,p]));
 for(const a of history.attempts){
  const p=pById.get(a.programId),s=p.sessions.find(s=>s.id===a.sessionId);
  const completion=localDate(a.completedAt??a.startedAt);
  if(inPeriod(completion,start,end)){
   const k=a.status==="completed"?"completed":a.status==="completed-with-skips"?"partial":"active";result[k]++;
   const counts=programCounts.get(p.id)??{id:p.id,name:p.name,completed:0,partial:0,active:0};counts[k]++;programCounts.set(p.id,counts);
   if(k!=="active")dates.add(completion);
  }
  const movementById=new Map(s.movements.map(m=>[m.id,m]));
  for(const e of a.entries){
   const d=localDate(e.recordedAt);if(!inPeriod(d,start,end))continue;
   dates.add(d);result.nativeSets++;
   const m=movementById.get(e.movementId);
   // Older native rows refer to the movement, not an immutable exercise ID.
   // A later substitution can change the movement's label: never assign those
   // older sets to the replacement muscle groups.
   const changed=!!(m.substitution||m.sourceDetails?.additionalFields?.bfitSubstitution);
   const selection=p.source?.kind==="manual"?m.sourceDetails?.additionalFields?.bfitLibrarySelection??null:null;
   const match=classifyExercise(index,m.name,{changed,selection});
   result.coverage[match.status]=(result.coverage[match.status]??0)+1;
   addMuscles(match);
   // Unlinked names stay separated by source program/session/movement.
   const identity=match.status==="matched"?match.id:[p.id,s.id,m.id].join(":");
   const g=groups.get(identity)??{name:match.status==="matched"?match.name:m.name,reference:match.status==="matched"?match.id:null,match:match.status,sets:0,reps:0,last:null,loads:new Map(),recent:[]};
   g.sets++;g.reps+=e.reps;
   g.recent.push({date:d,recordedAt:e.recordedAt,reps:e.reps,load:e.load,unit:e.loadUnit,basis:e.loadBasis,side:e.sideBasis});
   if(g.last===null||e.recordedAt>g.last.recordedAt)g.last={recordedAt:e.recordedAt,reps:e.reps,load:e.load,unit:e.loadUnit,basis:e.loadBasis,side:e.sideBasis};
   if(Number.isFinite(e.load)&&["kg","lb"].includes(e.loadUnit)&&e.loadBasis&&e.sideBasis&&!changed){
    const k=[e.loadUnit,e.loadBasis,e.sideBasis].join("|"),load=g.loads.get(k)??{unit:e.loadUnit,basis:e.loadBasis,side:e.sideBasis,sets:0,highest:null,volume:0,byReps:new Map()};
    load.sets++;load.highest=load.highest===null?e.load:Math.max(load.highest,e.load);load.volume+=e.load*e.reps;
    const days=load.byReps.get(e.reps)??new Map(),highest=days.get(d);days.set(d,highest===undefined?e.load:Math.max(highest,e.load));load.byReps.set(e.reps,days);g.loads.set(k,load);
   }
   groups.set(identity,g);
  }
  result.skipped+=a.skipped.filter(e=>inPeriod(localDate(e.recordedAt),start,end)).length;
  for(const e of a.engineEntries??[]){
   const d=localDate(e.recordedAt);if(!inPeriod(d,start,end))continue;
   if(e.status==="skipped"){result.skipped++;continue;}
   dates.add(d);result.typedResults++;
   const plan=p.source?.enginePlan?.sessions?.[s.order]?.movements?.[e.movementIndex];
   const name=e.context?.substitution?.selectedExercise??e.context?.movementName??plan?.name??"Movement";
   const values=structuredValues(e.actual,e.measure);
   if(!values.length)result.unmeasured++;
   // The engine persists per-result movementName/kind/substitution context.
   // Do not count a typed result in a mixed legacy/typed attempt (possible duplicate).
   // Only measured resistance repetition sets count, never sprint contacts/holds.
   const recorded=e.context?.movementName,sub=e.context?.substitution;
   const selection=p.source?.kind==="manual"&&!sub?plan?.sourceDetails?.additionalFields?.bfitLibrarySelection??null:null;
   const match=typeof recorded==="string"&&recorded.trim()&&(!sub||key(sub.selectedExercise)===key(recorded))?classifyExercise(index,recorded,{selection}):{status:"changed-identity"};
   const reference=match.status==="matched"?match.id:null;
   if(!a.entries.length&&e.context?.kind==="strength"&&e.measure==="reps"&&values.some(v=>v.label==="reps"&&Number.isInteger(v.value)&&v.value>0)){
    result.typedStrengthSets++;
    result.typedMuscleCoverage[match.status]=(result.typedMuscleCoverage[match.status]??0)+1;addMuscles(match);
   }
   const item={name,reference,date:d,recordedAt:e.recordedAt,measure:e.measure,values,source:{attempt:a.id,workIndex:e.workIndex}};
   result.typed.push(item);
   if(reference){const rows=typedGroups.get(reference)??[];rows.push(item);typedGroups.set(reference,rows);}
   // Compare only same source movement and exact prescription, actual distance,
   // time unit, and segment/station context; no inferred pace or universal PR.
   const distance=values.find(v=>v.label==="distance"),time=values.find(v=>v.label==="time");
   // Only the explicitly named countermovement vertical jump has an
   // unambiguous athlete-height interpretation here. Do not turn a box,
   // hurdle or drop height into an athlete's vertical jump record.
   const height=values.find(v=>v.label==="height");
   if(!a.entries.length&&reference==="BFIT-00201"&&!sub&&["jump","plyometric"].includes(e.context?.kind)&&height?.value>0&&["cm","m","in","ft"].includes(height.unit)){
    const k=JSON.stringify([p.id,s.id,e.movementIndex,reference,plan?.prescription??null,e.target,e.context.protocolSegmentIndex??null,e.context.circuitStationNumber??null,height.unit]);
    const best=heights.get(k)??{reference,name,program:p.name,height:height.value,unit:height.unit,date:d,count:0};
    best.count++;if(height.value>best.height||height.value===best.height&&d<best.date){best.height=height.value;best.date=d;}heights.set(k,best);
   }
   if(!a.entries.length&&reference&&!sub&&e.context?.kind==="sprint"&&e.measure==="distance-and-time"&&distance?.value>0&&time?.value>0&&["s","sec","ms","min"].includes(time.unit)&&distance.unit){
    const k=JSON.stringify([p.id,s.id,e.movementIndex,reference,e.target,e.context.protocolSegmentIndex??null,e.context.circuitStationNumber??null,distance.value,distance.unit,time.unit]);
    const best=comparable.get(k)??{reference,name,program:p.name,distance:distance.value,distanceUnit:distance.unit,timeUnit:time.unit,time:time.value,date:d,count:0};
    best.count++;if(time.value<best.time){best.time=time.value;best.date=d;}comparable.set(k,best);
   }
  }
 }
 result.dates=[...dates].sort();
 result.programs=[...programCounts.values()].sort((a,b)=>a.name.localeCompare(b.name));
 result.exercises=[...groups.values()].map(g=>({...g,recent:g.recent.sort((a,b)=>b.recordedAt.localeCompare(a.recordedAt)).slice(0,20),loads:[...g.loads.values()].map(({byReps,...l})=>({...l,bestByReps:[...byReps].map(([reps,points])=>{const best=[...points].reduce((a,b)=>b[1]>a[1]||b[1]===a[1]&&b[0]<a[0]?b:a);return {reps,date:best[0],load:best[1]};}).sort((a,b)=>a.reps-b.reps),series:[...byReps].map(([reps,points])=>({reps,points:[...points].sort(([a],[b])=>a.localeCompare(b)).map(([date,load])=>({date,load}))})).filter(s=>s.points.length>=2).sort((a,b)=>b.points.length-a.points.length||a.reps-b.reps).slice(0,10)}))})).sort((a,b)=>b.sets-a.sets||a.name.localeCompare(b.name));
 const counts=map=>[...map].map(([name,sets])=>({name,sets})).sort((a,b)=>b.sets-a.sets||a.name.localeCompare(b.name));
 result.muscles=counts(muscles);result.secondaryMuscles=counts(secondaryMuscles);
 result.typed.sort((a,b)=>b.recordedAt.localeCompare(a.recordedAt));
 // Keep all counted totals, with only a bounded recent display list.
 result.typed=result.typed.slice(0,100);
 result.typedByExercise=Object.fromEntries([...typedGroups].map(([id,rows])=>[id,{count:rows.length,recent:rows.sort((a,b)=>b.recordedAt.localeCompare(a.recordedAt)).slice(0,100)}]));
 result.comparableResults=[...comparable.values()].sort((a,b)=>b.date.localeCompare(a.date));
 result.comparableHeights=[...heights.values()].sort((a,b)=>b.date.localeCompare(a.date));
 return result;
}
function nutritionRows(observed,end,days){
 const identity=localNutritionOwner(observed);
 if(!identity)return unavailable("missing");
 const owner=identity.owner,projection=projectNutrition(observed.snapshot,{owner,actor:owner,nutritionEnabled:true,namespaceAdmitted:true,verified:true,fresh:true,deletionPending:false,favoriteSchemaAdmitted:true});
 if(!projection.bundle)return unavailable("missing");
 const bundle=projection.bundle,rows=[],habits={done:0,skip:0,"not-recorded":0};
 // Reuse the bounded diary and habit readers; combine disjoint date blocks,
 // then compute averages from individual days (never averages of averages).
 for(let offset=0;offset<days;offset+=30){
  const last=begin(end,offset+1),count=Math.min(30,days-offset),block=history(bundle.nutrition.diary,last,end,count);
  rows.unshift(...block.rows);const h=habitReview(bundle.habits,block.start,last,end);for(const k of Object.keys(habits))habits[k]+=h[k];
 }
 const report={rows,start:rows[0].date,end},overview=periodOverview(report);
 return {status:"ready",overview,days:rows.map(r=>({date:r.date,entries:r.entryCount,confirmed:r.confirmed===true,summary:r.summary})),habits};
}
export function derivePersonalProgress(observed,catalog,end,days=7){
 if(![7,30,90,"all"].includes(days)||!/^\d{4}-\d{2}-\d{2}$/.test(end)||new Date(end+"T00:00:00Z").toISOString().slice(0,10)!==end)throw Error("Invalid progress range");
 const start=days==="all"?"0001-01-01":begin(end,days);
 if(observed?.status!=="ready"||observed.snapshot?.quarantined!==false)return {start,end,days,training:unavailable(observed?.status==="missing"?"missing":"review-required"),nutrition:unavailable(observed?.status==="missing"?"missing":"review-required"),catalog:"unavailable"};
 let index=null;try{index=exerciseIndex(catalog);}catch{}
 let training,nutrition;
 try{training=personalRows(observed,index,start,end);}catch{training=unavailable("review-required");}
 if(days==="all")nutrition=unavailable("training-only");else try{nutrition=nutritionRows(observed,end,days);}catch{nutrition=unavailable("review-required");}
 return {start,end,days,revision:observed.snapshot.revision,training,nutrition,catalog:index?"ready":"unavailable"};
}
export async function readPersonalProgress(observed,today){
 let catalog=null;try{const r=await fetch("../exercise-library/catalog.json");if(r.ok)catalog=await r.json();}catch{}
 return {7:derivePersonalProgress(observed,catalog,today,7),30:derivePersonalProgress(observed,catalog,today,30),90:derivePersonalProgress(observed,catalog,today,90),all:derivePersonalProgress(observed,catalog,today,"all")};
}

// Display-only values: absent days and partial nutrient values are never numeric zero.
export function nutrientSeries(days,key,end){return days.map(row=>{const n=row.summary?.nutrients?.[key];return {date:row.date,today:row.date===end,confirmed:row.confirmed===true,status:!row.entries?"unlogged":!n?"hidden":n.total!==null?"known":n.missingItems===row.entries?"unavailable":"partial",value:n?.total??null,subtotal:n&&n.total===null&&n.missingItems<row.entries?n.knownSubtotal:null};});}
