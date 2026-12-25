// Comprehensive Plus report, derived from the exact shared Personal
// Progress read model, not a second training/nutrition authority. All date
// ranges are inclusive local civil days. Private, non-admitting candidate.
import {summarizePerformanceReview} from "./plus-performance-review.mjs";
import {validCivilDay} from "./welcome-activity.mjs";
import {buildHistoricalCharts} from "./plus-report-charts.mjs";
const DAY=86400000,LIMIT=10000,SHOW=200;
const day=s=>validCivilDay(s)?Date.parse(s+"T00:00:00Z"):NaN;
const date=n=>new Date(n).toISOString().slice(0,10);
const count=v=>Number.isSafeInteger(v)&&v>=0;
const number=v=>typeof v==="number"&&Number.isFinite(v)?Math.round(v*10000)/10000:null;
const str=v=>typeof v==="string"&&v.length<=240?v:"";
const value=v=>number(v)??"Not available";
const list=v=>Array.isArray(v)&&v.length<=LIMIT?v:[];
const metric=(v,k)=>count(v?.[k])?v[k]:"Not available";
const unavailable=()=>({status:"unavailable",reason:"Validated same-revision progress projections required.",releaseAdmission:false});
const nutrients=[["kcal","Energy (kcal)"],["protein_g","Protein (g)"],["carbs_g","Carbohydrate (g)"],["fat_g","Fat (g)"],["fiber_g","Fiber (g)"],["sodium_mg","Sodium (mg)"]];
const missing=v=>v?.status==="ready"?"No eligible recorded observations":"Unavailable: "+(str(v?.status)||"unknown");
const table=(name,description,headers,rows,{empty="No eligible recorded observations",limit=SHOW}={})=>({name,description,headers,rows:rows.slice(0,limit),totalRows:rows.length,empty,omitted:Math.max(0,rows.length-limit)});
const cells=(...values)=>values.map(v=>v===null||v===undefined?"Not available":typeof v==="number"?value(v):str(v)||"Not available");
function trainingOverview(t){
 return t?.status==="ready"?[["Completed",metric(t,"completed")],["Completed with skips",metric(t,"partial")],["Active attempts",metric(t,"active")],["Days with recorded work",list(t.dates).length],["Legacy recorded sets",metric(t,"nativeSets")],["Typed completed work items",metric(t,"typedResults")],["Skipped work items",metric(t,"skipped")],["Unmeasured typed work",metric(t,"unmeasured")]]:[["Training coverage",missing(t)]];
}
// Source-linked legacy resistance counts only. Preserve canonical IDs and exact
// catalog labels, never distribute aggregate counts across exercises.
function muscleContributions(t,catalog){
 const hold=()=>({status:"unavailable",rows:[]});
 if(t?.status!=="ready"||!Array.isArray(t.exercises)||t.exercises.length>LIMIT||!Array.isArray(catalog?.entries)||catalog.entries.length>LIMIT)return hold();
 const entries=new Map();
 for(const e of catalog.entries){if(!/^BFIT-\d{5}$/.test(e?.id??"")||entries.has(e.id))return hold();entries.set(e.id,e);}
 const rows=[],seen=new Set();
 for(const e of t.exercises){
  if(e?.match!=="matched")continue;
  if(!count(e.sets))return hold();if(!e.sets)continue;
  const c=entries.get(e.reference);
  if(!c||!str(c.name)||seen.has(e.reference))return hold();
  seen.add(e.reference);
  for(const [role,labels] of [["Primary",c.muscles_primary],["Secondary",c.muscles_secondary]]){
   if(!Array.isArray(labels)||labels.length>100||labels.some(m=>!str(m))||new Set(labels).size!==labels.length)return hold();
   for(const muscle of labels){if(rows.length>=LIMIT)return hold();rows.push({role,muscle,reference:e.reference,exercise:c.name,sets:e.sets,pattern:str(c.movement_pattern)||null});}
  }
 }
 return {status:"ready",rows};
}
function muscleTable(t){
 const muscles=[];
 for(const [kind,rows] of [["Primary",t?.muscles],["Secondary",t?.secondaryMuscles]])for(const r of list(rows))muscles.push(cells(kind,r.name,r.sets));
 return table("Muscle coverage","Matched resistance sets by catalog muscle role; one set can contribute to several muscles. Do not sum as total sets.",["Role","Muscle","Matched sets"],muscles,{empty:missing(t)});
}
function domainTables(current,prior,catalog,review){
 const t=current.training,p=prior.training,n=current.nutrition,np=prior.nutrition;
 const index=new Map(list(catalog?.entries).filter(e=>/^BFIT-\d{5}$/.test(e?.id??"")).map(e=>[e.id,e]));
 const tables=[];
 const overview=trainingOverview(t),previous=new Map(trainingOverview(p));
 tables.push(table("Training summary","Recorded activity, not schedule adherence; active attempts are not completed workouts.",["Metric","Current 30 days","Previous 30 days"],overview.map(([k,v])=>cells(k,v,previous.get(k))),{empty:missing(t)}));
 const observed=new Set(t?.status==="ready"?list(t.dates):[]);
 const dates=Array.from({length:30},(_,i)=>date(day(current.start)+i*DAY));
 const nutritionDays=new Map(list(n?.days).map(r=>[r.date,r]));
 tables.push(table("Activity calendar","Recorded training days and diary activity. No record does not mean a rest day.",["Date","Training recorded","Food entries","Diary marked done"],dates.map(d=>{const r=nutritionDays.get(d);return cells(d,t?.status!=="ready"?"Unavailable":observed.has(d)?"Yes":"No record",n?.status==="ready"&&r?metric(r,"entries"):"Unavailable",n?.status==="ready"&&r?(r.confirmed?"Yes":"No"):"Unavailable");})));
 tables.push(table("Programs","Recorded attempts by source program; no inferred missed sessions.",["Program","Completed","With skips","Active"],list(t?.programs).map(r=>cells(r.name,r.completed,r.partial,r.active)),{empty:missing(t)}));
 tables.push(table("Exercise breakdown","Legacy set records by resolved exercise or separated source movement. Typed results are reported separately.",["Exercise","Identity coverage","Sets","Reps","Latest recorded"],list(t?.exercises).map(r=>cells(r.name,r.match,r.sets,r.reps,r.last?.recordedAt)),{empty:missing(t)}));
 const loads=[],trends=[];
 for(const e of list(t?.exercises)){
  for(const g of list(e.loads)){
   loads.push(cells(e.name,e.match,g.unit,g.basis,g.side,g.sets,g.highest,g.volume));
   for(const series of list(g.series))for(const point of list(series.points)){if(trends.length>=LIMIT)break;trends.push(cells(e.name,e.match,series.reps,g.unit,g.basis,g.side,point.date,point.load));}
  }
 }
 tables.push(table("Resistance volume","Recorded load × repetitions, separated by original unit and load/side basis. No mixed-unit sum.",["Exercise","Identity coverage","Unit","Load basis","Side basis","Sets","Highest recorded load","Load x reps"],loads,{empty:missing(t)}));
 tables.push(table("Strength comparison","Best recorded load at the same rep count, catalog ID, unit and load/side basis. Descriptive, not measured strength gain.",["Exercise","Reps","Unit","Load basis","Side basis","Current best","Prior best","Difference","Current date","Prior date"],list(review.strength.comparisons).map(r=>cells(r.exercise,r.reps,r.unit,r.basis,r.side,r.load,r.previousBest,r.difference,r.date,r.previousDate)),{empty:review.strength.status==="ready"?"No matching prior-period observations":"Comparison unavailable"}));
 tables.push(table("Strength history","Bounded recorded daily best-load series supplied by the existing progress model. Not full raw history.",["Exercise","Identity coverage","Reps","Unit","Load basis","Side basis","Date","Load"],trends,{empty:missing(t)}));
 tables.push(muscleTable(t));
 const patterns=new Map();
 for(const e of list(t?.exercises)){
  if(e.match!=="matched"||!count(e.sets))continue;
  const entry=index.get(e.reference);if(!entry||!str(entry.movement_pattern))continue;
  const k=entry.movement_pattern;patterns.set(k,(patterns.get(k)??0)+e.sets);
 }
 tables.push(table("Movement patterns","Matched legacy sets by catalog movement-pattern label only; typed or unidentified results excluded.",["Catalog pattern","Legacy sets"],[...patterns].sort((a,b)=>b[1]-a[1]).map(([k,v])=>cells(k,v)),{empty:"No matched legacy movement-pattern observations"}));
 const measured=[];
 for(const r of list(t?.typed))for(const q of list(r.values))if(measured.length<LIMIT&&typeof q.value==="number"&&Number.isFinite(q.value))measured.push(cells(r.date,r.name,r.measure,q.label,q.value,q.unit||"Unit not recorded"));
 tables.push(table("Measured work","Recent measured typed work from the validated projection (at most 100 recent work items); original units retained. No inferred pace or recovery.",["Date","Exercise","Work measure","Quantity","Value","Unit"],measured,{empty:missing(t)}));
 const athletic=[];
 for(const r of list(review.athletic.sprint))athletic.push(cells("Sprint",r.exercise,r.program,r.distance,r.distanceUnit,r.time,r.timeUnit,r.date,r.observations));
 for(const r of list(review.athletic.jump))athletic.push(cells("Jump",r.exercise,r.program,"Not applicable","Not applicable",r.height,r.unit,r.date,r.observations));
 tables.push(table("Athletic results","Existing comparable protocol-group bests only. Separate groups can have the same visible labels; no cross-protocol ranking.",["Type","Exercise","Program","Distance","Distance unit","Best result","Result unit","Date","Observations"],athletic,{empty:missing(review.athletic)}));
 const foodRows=[];
 if(n?.status==="ready"){
  foodRows.push(cells("Days with food logged",n.overview?.loggedDays,np?.overview?.loggedDays));
  foodRows.push(cells("Logged days marked done",n.overview?.confirmedDays,np?.overview?.confirmedDays));
  foodRows.push(cells("Recorded food entries",n.overview?.entryCount,np?.overview?.entryCount));
  for(const [key,label] of nutrients){const a=n.overview?.confirmedMetrics?.[key],b=np?.overview?.confirmedMetrics?.[key];foodRows.push(cells(label+" average on known marked-done days",a?.average,b?.average));foodRows.push(cells(label+" known marked-done days",a?.days,b?.days));}
 }
 tables.push(table("Nutrition overview","Recorded food only; averages use known nutrients on logged days marked done. Missing or hidden values stay unavailable, never zero.",["Metric","Current 30 days","Previous 30 days"],foodRows,{empty:missing(n)}));
 const daily=[];
 for(const r of list(n?.days)){
  const values=nutrients.map(([key])=>{const x=r.summary?.nutrients?.[key];return x?.total!==null&&x?.total!==undefined?value(x.total):"Not available";});
  daily.push(cells(r.date,r.entries,r.confirmed?"Yes":"No",...values));
 }
 tables.push(table("Nutrition daily","Complete known logged nutrient totals only. Partial, hidden and unlogged values are not reported as totals.",["Date","Entries","Marked done",...nutrients.map(x=>x[1])],daily,{empty:missing(n)}));
 tables.push(table("Habit observations","Recorded habit events, not adherence or physiological recovery.",["Recorded status","Current 30 days","Previous 30 days"],n?.status==="ready"?["done","skip","not-recorded"].map(k=>cells(k,metric(n.habits,k),metric(np?.habits,k))):[],{empty:missing(n)}));
 const coverage=[];
 for(const [label,m] of [["Legacy exercise identity",t?.coverage],["Typed resistance identity",t?.typedMuscleCoverage]])for(const [k,v] of Object.entries(m??{}))if(count(v))coverage.push(cells(label,k,v));
 tables.push(table("Data coverage","Identity resolution and source availability; omitted sections must not be interpreted as zero.",["Scope","Status","Recorded count"],[cells("Training",t?.status),cells("Nutrition",n?.status),cells("Catalog",current.catalog),...coverage]));
 return tables;
}
export function buildComprehensiveReport({observed,catalog,endDay,derive}={}){
 if(typeof derive!=="function"||observed?.status!=="ready"||observed.snapshot?.quarantined!==false||!count(observed.snapshot.revision)||!validCivilDay(endDay))return unavailable();
 try{
  const priorEnd=date(day(endDay)-30*DAY),current=derive(observed,catalog,endDay,30),prior=derive(observed,catalog,priorEnd,30);
  if(current?.end!==endDay||prior?.end!==priorEnd||current?.revision!==observed.snapshot.revision||prior?.revision!==observed.snapshot.revision)return unavailable();
  const review=summarizePerformanceReview(current,prior);if(review.status!=="ready")return unavailable();
  const tables=domainTables(current,prior,catalog,review);
  const chartModel=buildHistoricalCharts(current,tables);
  const populated=tables.filter(t=>t.rows.length&&t.name!=="Activity calendar"&&t.name!=="Data coverage");
  const limitations=[...review.limitations,"Training summaries use inclusive local dates. Source work lists may be bounded; row counts and truncation notices are explicit.","No inferred 1RM, missed sessions, recovery score, running pace, hydration, long-term progress or exercise prescription; these require qualified source evidence.","Actual stored workout records and raw exports remain independently available in Free."];
  for(const t of tables)if(t.omitted)limitations.push(t.name+": "+t.omitted+" additional rows omitted by report display cap.");
  if(review.strength.comparableGroups>review.strength.comparisons.length)limitations.push("Strength comparisons limited by the existing review cap.");
  if((review.athletic.sprintGroups??0)>list(review.athletic.sprint).length||(review.athletic.jumpGroups??0)>list(review.athletic.jump).length)limitations.push("Athletic comparable groups limited by the existing review cap.");
  if(chartModel.omitted)limitations.push(chartModel.omitted+" additional eligible chart series omitted by display cap. See the included data tables.");
  const t=current.training,n=current.nutrition;
  const highlights=[["Completed workouts",t?.status==="ready"&&count(t.completed)&&count(t.partial)?t.completed+t.partial:"Unavailable"],["Recorded training days",t?.status==="ready"?list(t.dates).length:"Unavailable"],["Food logging days",n?.status==="ready"?metric(n.overview,"loggedDays"):"Unavailable"],["Comparable strength groups",review.strength.status==="ready"?review.strength.comparableGroups:"Unavailable"]];
  return {status:"ready",version:"comprehensive-performance-v1",revision:current.revision,period:review.period,muscleContributions:current.catalog==="ready"?muscleContributions(t,catalog):{status:"unavailable",rows:[]},priorMuscleContributions:prior.catalog==="ready"?muscleContributions(prior.training,catalog):{status:"unavailable",rows:[]},priorMuscles:prior.training?.status==="ready"&&prior.catalog==="ready"?muscleTable(prior.training):null,highlights,tables,charts:chartModel.charts,limitations,availableSections:populated.map(t=>t.name),releaseAdmission:false};
 }catch{return unavailable();}
}
