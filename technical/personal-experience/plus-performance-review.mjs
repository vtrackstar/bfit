// Advanced review projection over existing validated Personal Progress
// read models. Same authority revision, equal 30-day LOCAL civil periods.
// Existing Free metrics remain Free. Never infer missing food, load, identity,
// running pace, physiological adaptation or combined fitness scores.
import {validCivilDay} from "./welcome-activity.mjs";
const DAY=86400000,MAX=10000,MAX_ROWS=100;
// Represent validated civil-day labels on a uniform UTC day axis for date arithmetic; this is not a conversion of the user's recorded event times.
const dayMs=s=>validCivilDay(s)?Date.parse(s+"T00:00:00Z"):NaN;
const count=x=>Number.isSafeInteger(x)&&x>=0;
const finite=x=>typeof x==="number"&&Number.isFinite(x)&&x>=0;
const label=x=>typeof x==="string"&&x.length>0&&x.length<=240;
const unavailable=()=>({status:"unavailable",reason:"Current validated local progress projections required.",releaseAdmission:false});
// Use only catalog-matched exercises with explicit comparable load groups; unmatched names do not establish longitudinal identity.
function strengthMap(training){
 if(training?.status!=="ready"||!Array.isArray(training.exercises)||training.exercises.length>MAX)return null;
 const by=new Map();
 for(const e of training.exercises){
  if(e.match!=="matched"||!/^BFIT-\d{5}$/.test(e.reference??""))continue;
  if(!label(e.name)||!Array.isArray(e.loads)||e.loads.length>MAX)return null;
  for(const g of e.loads){
   if(!["kg","lb"].includes(g.unit)||!label(g.basis)||!label(g.side)||!Array.isArray(g.bestByReps)||g.bestByReps.length>MAX)return null;
   for(const b of g.bestByReps){
    if(!Number.isSafeInteger(b.reps)||b.reps<1||!finite(b.load)||!validCivilDay(b.date))return null;
    // The comparison key includes stable exercise identity, original unit, implement/loading convention, side basis and repetition count.
    const k=JSON.stringify([e.reference,g.unit,g.basis,g.side,b.reps]);
    // A duplicate comparison group or exceeded bound makes the map unavailable rather than selecting one arbitrarily.
    if(by.has(k)||by.size>=MAX)return null;
    by.set(k,{exercise:e.name,reference:e.reference,unit:g.unit,basis:g.basis,side:g.side,reps:b.reps,load:b.load,date:b.date});
   }
  }
 }
 return by;
}
// Consume already grouped athletic observations; do not derive a sprint protocol or jump height from an exercise name.
function observedBests(training){
 if(training?.status!=="ready")return {status:"unavailable"};
 if(!Array.isArray(training.comparableResults)||!Array.isArray(training.comparableHeights)||training.comparableResults.length>MAX||training.comparableHeights.length>MAX)return {status:"review-required"};
 const sprint=[],jump=[];
 for(const r of training.comparableResults){
  if(!label(r.name)||!label(r.program)||!finite(r.distance)||r.distance<=0||!label(r.distanceUnit)||!finite(r.time)||r.time<=0||!["s","sec","ms","min"].includes(r.timeUnit)||!validCivilDay(r.date)||!count(r.count)||r.count<1)return {status:"review-required"};
  // Preserve the measured distance and time units together with the originating program and observation count.
  sprint.push({exercise:r.name,program:r.program,distance:r.distance,distanceUnit:r.distanceUnit,time:r.time,timeUnit:r.timeUnit,date:r.date,observations:r.count});
 }
 for(const r of training.comparableHeights){
  if(!label(r.name)||!label(r.program)||!finite(r.height)||r.height<=0||!["cm","m","in","ft"].includes(r.unit)||!validCivilDay(r.date)||!count(r.count)||r.count<1)return {status:"review-required"};
  // Retain height in its original unit and protocol context; unlike groups are not ranked together.
  jump.push({exercise:r.name,program:r.program,height:r.height,unit:r.unit,date:r.date,observations:r.count});
 }
 return {status:"ready",sprint:sprint.slice(0,MAX_ROWS),jump:jump.slice(0,MAX_ROWS),sprintGroups:sprint.length,jumpGroups:jump.length};
}
const nutrients=[["kcal","Energy","kcal"],["protein_g","Protein","g"],["carbs_g","Carbohydrate","g"],["fat_g","Fat","g"]];
function nutrition(n){
 if(n?.status!=="ready")return {status:"unavailable"};
 const o=n.overview;
 if(!o||o.days!==30||![o.loggedDays,o.confirmedDays,o.entryCount].every(count)||o.confirmedDays>o.loggedDays||o.loggedDays>30)return {status:"review-required"};
 const averages=[];
 for(const [key,name,unit] of nutrients){
  const m=o.confirmedMetrics?.[key];
  if(m==null){averages.push({name,unit,knownDays:0,average:null});continue;}
  if(!count(m.days)||m.days>o.confirmedDays||(m.days===0?m.average!==null:!finite(m.average)))return {status:"review-required"};
  averages.push({name,unit,knownDays:m.days,average:m.average});
 }
 return {status:"ready",loggedDays:o.loggedDays,markedDoneDays:o.confirmedDays,entryCount:o.entryCount,confirmedAverages:averages};
}
// Compare adjacent inclusive 30-day civil periods derived from the same authority revision, not arbitrary calendar months.
export function summarizePerformanceReview(current,prior){
 if(!current||!prior||current.days!==30||prior.days!==30||!count(current.revision)||current.revision!==prior.revision||
  dayMs(current.end)-dayMs(current.start)!==29*DAY||dayMs(prior.end)-dayMs(prior.start)!==29*DAY||dayMs(current.start)-dayMs(prior.end)!==DAY)return unavailable();
 const a=strengthMap(current.training),b=strengthMap(prior.training),rows=[];
 // Intersect exact comparison keys and require both observation dates to belong to their declared periods.
 if(a&&b)for(const [k,x] of a){const y=b.get(k);if(!y)continue;if(dayMs(x.date)<dayMs(current.start)||dayMs(x.date)>dayMs(current.end)||dayMs(y.date)<dayMs(prior.start)||dayMs(y.date)>dayMs(prior.end))return unavailable();rows.push({...x,previousBest:y.load,previousDate:y.date,difference:x.load-y.load});}
 // Preserve explicit scope; matching only catalog ID, rep count, load unit,
 // loading convention and side basis. Not a measured strength gain.
 rows.sort((x,y)=>x.exercise.localeCompare(y.exercise)||x.reps-y.reps||x.unit.localeCompare(y.unit)||x.basis.localeCompare(y.basis)||x.side.localeCompare(y.side));
 const activity=observedBests(current.training),food=nutrition(current.nutrition),previousFood=nutrition(prior.nutrition);
 return {status:"ready",version:"performance-review-local-30d-v1",revision:current.revision,period:{start:current.start,end:current.end,priorStart:prior.start,priorEnd:prior.end,basis:"Local civil dates, inclusive"},
 strength:{status:a&&b?"ready":"unavailable",comparableGroups:rows.length,comparisons:rows.slice(0,MAX_ROWS)},
 athletic:activity,nutrition:{current:food,prior:previousFood},
 limitations:["Strength comparisons are best recorded loads for the same exercise, repetition count, original unit and loading/side convention. Not measured strength gain.","Sprint and jump bests use existing comparable source protocol groups; no comparison across unknown protocols or inferred records.","Food averages only use days marked done with known logged values; marking done does not establish adequate intake or complete records.","Missing domains or measurements are unavailable, not zero; review is descriptive, not coaching advice."],releaseAdmission:false};
}
// Host passes the real derivePersonalProgress function from the retained
// package and one observed, validated authority snapshot + reviewed catalog.
export function buildPerformanceReview({observed,catalog,endDay,derive}={}){
 if(typeof derive!=="function"||observed?.status!=="ready"||observed.snapshot?.quarantined!==false||!count(observed.snapshot.revision)||!validCivilDay(endDay))return unavailable();
 try{
  // Derive the prior period endpoint exactly 30 civil days earlier using the same observed snapshot.
  const previous=new Date(dayMs(endDay)-30*DAY).toISOString().slice(0,10);
  const current=derive(observed,catalog,endDay,30),prior=derive(observed,catalog,previous,30);
  // Reject mixed revisions even when both individual summaries appear valid.
  if(current?.revision!==observed.snapshot.revision||prior?.revision!==observed.snapshot.revision)return unavailable();
  return summarizePerformanceReview(current,prior);
 }catch{return unavailable();}
}
