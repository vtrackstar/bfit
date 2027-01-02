// Isolated presentation projection over a trusted already-authorized report, not an authorization boundary.
// The host must verify owner/session/entitlement and epoch before delivering report and mounting this view.
// Explicit anatomical grouping for the schematic only. Unmapped or mixed
// catalog labels stay available as exact labels, never guessed into a region.
const REGION_LABELS=Object.freeze({"Chest":["Pectoralis major"],"Shoulders":["Anterior deltoid","Anterior deltoids","Lateral deltoids","Posterior deltoid","Posterior deltoids","Deltoids","Shoulder muscles","Shoulder stabilizers","Rotator cuff","Infraspinatus","Supraspinatus","Teres minor"],"Biceps":["Biceps brachii","Brachialis","Brachioradialis"],"Core":["Abdominal wall","Rectus abdominis","Transverse abdominis","Obliques","Internal and external obliques","Trunk stabilizers","Quadratus lumborum"],"Quadriceps":["Quadriceps","Rectus femoris"],"Calves":["Calves","Calf complex","Calf complex (gastrocnemius and soleus)","Calf muscles","Gastrocnemius","Soleus"],"Traps":["Trapezius","Upper trapezius","Middle trapezius","Lower trapezius","Middle and lower trapezius"],"Back":["Rhomboids","Erector spinae","Multifidus","Scapular stabilizers","Levator scapulae"],"Lats":["Latissimus dorsi","Teres major"],"Triceps":["Triceps brachii"],"Glutes":["Gluteal muscles","Gluteus maximus","Gluteus medius","Gluteus medius and minimus","Gluteus minimus"],"Hamstrings":["Hamstrings","Hamstrings (stabilizing/co-contributing)"]});
const regionFor=new Map(Object.entries(REGION_LABELS).flatMap(([region,labels])=>labels.map(label=>[label,region])));
function bodyRegions(contributions){
 const unavailable={status:"unavailable",rows:[]};
 if(contributions.status!=="ready")return unavailable;
 const groups=new Map(),seen=new Map();
 for(const r of contributions.rows){
  const region=regionFor.get(r.muscle);if(!region)continue;
  // Deduplicate contributions from the same exercise within a parent region and role; conflicting counts cannot support a reliable aggregate.
  const key=JSON.stringify([r.role,region,r.reference]),prior=seen.get(key);
  if(prior!==undefined){if(prior!==r.sets)return unavailable;continue;}
  seen.set(key,r.sets);
  // Primary and secondary coverage remain distinct even when mapped to the same anatomical region.
  const k=JSON.stringify([r.role,region]),g=groups.get(k)??{role:r.role,label:region,sets:0};
  g.sets+=r.sets;if(!Number.isSafeInteger(g.sets))return unavailable;groups.set(k,g);
 }
 return {status:"ready",rows:[...groups.values()]};
}
// This presentation entry requires an already verified membership projection; the host still owns account and entitlement authorization.
export function projectInsights({membership,report,revision}={}){
 const held=()=>({status:"unavailable",releaseAdmission:false});
 if(!["active-plus","active-coaching"].includes(membership?.state)||!membership.plus?.includes("advanced-insights")||membership.reason!=="Verified connected membership")return held();
 return projectAuthorizedInsights({report,revision});
}
// Called inside report delivery only after a dedicated server grant.
// This pure transformation has no authority to read records.
export function projectAuthorizedInsights({report,revision}={}){
 const held=()=>({status:"unavailable",releaseAdmission:false});
 if(report?.status!=="ready"||report.version!=="comprehensive-performance-v1"||!Number.isSafeInteger(revision)||revision<0||report.revision!==revision||!Array.isArray(report.tables)||report.tables.length>100)return held();
 // A named report table must occur exactly once; ambiguous or missing inputs do not become empty measured results.
 const t=name=>{const rows=report.tables.filter(x=>x?.name===name);return rows.length===1?rows[0]:null};
 const count=v=>Number.isSafeInteger(v)&&v>=0;
 const label=v=>typeof v==="string"&&v.length>0&&v.length<=240;
 const unavailable={status:"unavailable",rows:[]};
 const coverage=t("Data coverage");
 if(!Array.isArray(coverage?.rows)||coverage.omitted!==0||!coverage.rows.every(Array.isArray))return held();
 // Use the report's explicit coverage status before presenting training tables; existence of rows does not establish coverage.
 const ready=name=>coverage.rows.filter(r=>r[0]===name).length===1&&coverage.rows.find(r=>r[0]===name)[1]==="ready";
 const training=ready("Training"),nutrition=ready("Nutrition");
 function comparisons(name,available){
  const tab=t(name);
  if(!available||tab?.omitted!==0||!Array.isArray(tab.rows)||tab.rows.length>200)return unavailable;
  const rows=[];
  for(const row of tab.rows){
   if(!Array.isArray(row)||row.length!==3||!label(row[0]))return unavailable;
   const [labelText,current,prior]=row;
   if(![current,prior].every(v=>v==="Not available"||v==="Unavailable"||Number.isFinite(v)))return unavailable;
   rows.push({label:labelText,current:Number.isFinite(current)?current:null,prior:Number.isFinite(prior)?prior:null});
  }
  return {status:"ready",rows};
 }
 const trends={training:comparisons("Training summary",training),nutrition:comparisons("Nutrition overview",nutrition),habits:comparisons("Habit observations",nutrition)};
 // Retain recorded set counts only for complete, catalog-backed distributions; omitted rows make the distribution unavailable.
 function distribution(name,roles,tab=t(name)){
  if(!training||!ready("Catalog")||!tab||!Array.isArray(tab.rows)||tab.rows.length>200||tab.omitted!==0)return unavailable;
  // Reject duplicate role/label aggregates rather than adding two summaries of the same coverage.
  const result=[],seen=new Set();
  for(const r of tab.rows){if(!Array.isArray(r))return unavailable;const [role,key,value]=roles?r:[null,...r];if((roles&&!["Primary","Secondary"].includes(role))||!label(key)||!count(value))return unavailable;const k=JSON.stringify([role,key]);if(seen.has(k))return unavailable;seen.add(k);result.push({role,label:key,sets:value});}
  return {status:"ready",rows:result};
 }
 const muscles=distribution("Muscle coverage",true),movement=distribution("Movement patterns",false);
 const previousMuscles=report.priorMuscles?.name==="Muscle coverage"?distribution("Muscle coverage",true,report.priorMuscles):unavailable;
 function projectRows(name,convert){
  const source=t(name);
  if(!training||source?.omitted!==0||!Array.isArray(source.rows)||source.rows.length>200)return unavailable;
  const rows=[];
  for(const row of source.rows){
   if(!Array.isArray(row))return unavailable;
   const item=convert(row);
   if(item)rows.push(item);
  }
  return {status:"ready",rows};
 }
 // Each row retains its original protocol grouping. Never rank by display label.
 const athletics=projectRows("Athletic results",([kind,exercise,program,distance,distanceUnit,best,unit,date,attempts])=>{
  if(!label(exercise)||!label(program)||!Number.isFinite(best)||best<=0||!count(attempts)||!attempts||
     !label(date)||date<report.period.start||date>report.period.end)return null;
  if(kind==="Sprint"&&Number.isFinite(distance)&&distance>0&&label(distanceUnit)&&["s","sec","ms","min"].includes(unit))
   return {kind,exercise,program,distance,distanceUnit,best,unit,date,attempts};
  if(kind==="Jump"&&["cm","m","ft","in"].includes(unit))return {kind,exercise,program,best,unit,date,attempts};
 });
 // Retain original unit, loading basis and side for matched exercise volume; this is not a mixed-unit workload score.
 const volumes=projectRows("Resistance volume",([exercise,match,unit,basis,side,sets,highest,volume])=>{
  if(match==="matched"&&label(exercise)&&["lb","kg"].includes(unit)&&label(basis)&&label(side)&&count(sets)&&sets>0&&Number.isFinite(volume)&&volume>=0)
   return {exercise,unit,basis,side,sets,volume};
 });
 // Source-linked rows require a stable catalog reference and unique role/muscle/exercise identity; never infer drilldown from aggregate counts.
 function linked(source,available){
  const rows=[],keys=new Set();
  if(!available||source?.status!=="ready"||!Array.isArray(source.rows)||source.rows.length>10000)return unavailable;
  for(const r of source.rows){
   const key=JSON.stringify([r?.role,r?.muscle,r?.reference]);
   if(!["Primary","Secondary"].includes(r?.role)||!label(r.muscle)||!/^BFIT-\d{5}$/.test(r.reference??"")||!label(r.exercise)||!count(r.sets)||!r.sets||!(r.pattern===null||label(r.pattern))||keys.has(key))return unavailable;
   keys.add(key);rows.push({role:r.role,muscle:r.muscle,region:regionFor.get(r.muscle)??null,reference:r.reference,exercise:r.exercise,sets:r.sets,pattern:r.pattern});
  }
  return {status:"ready",rows};
 }
 const contributions=linked(report.muscleContributions,training&&ready("Catalog"));
 const priorContributions=linked(report.priorMuscleContributions,report.priorMuscles?.name==="Muscle coverage"&&previousMuscles.status==="ready");
 // Build schematic counts from actual linked contributions, not by distributing broad muscle totals across subregions.
 const regions=bodyRegions(contributions),priorRegions=bodyRegions(priorContributions);
 const recap=Array.isArray(report.highlights)&&report.highlights.length<=20&&report.highlights.every(r=>Array.isArray(r)&&label(r[0])&&(count(r[1])||r[1]==="Unavailable"))?report.highlights.map(([label,value])=>({label,value:value==="Unavailable"?null:value})):null;
 // Reuse the report's existing matched comparison rows; do not create new lifetime records or infer a personal best.
 const strength=t("Strength comparison");const records=[];
 if(training&&strength&&Array.isArray(strength.rows)&&strength.rows.length<=200&&strength.omitted===0)for(const r of strength.rows){
  if(!Array.isArray(r))return held();
  const [exercise,reps,unit,basis,side,current,prior,,currentDate,priorDate]=r;
  if(!label(exercise)||!count(reps)||reps===0||!["lb","kg"].includes(unit)||!label(basis)||!label(side)||![current,prior].every(v=>typeof v==="number"&&Number.isFinite(v)&&v>=0)||!label(currentDate)||!label(priorDate))return held();
  records.push({exercise,reps,unit,basis,side,current,prior,currentDate,priorDate});
 }
 return {status:"ready",revision,period:report.period,muscles,previousMuscles,contributions,regions,priorRegions,athletics,volumes,movement,recap,trends,records:{status:training&&Array.isArray(strength?.rows)&&strength.rows.length<=200&&strength.omitted===0?"ready":"unavailable",rows:records},limitations:["Recorded coverage only; primary and secondary counts stay separate.","Strength comparisons use the existing comparable 30-day review; lifetime and custom phase records are not yet supported.","Unknown, unavailable and truncated coverage is not zero."],releaseAdmission:false};
}
