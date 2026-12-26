// Fictional preview only. Never included in the admitted guest app or used
// as a fallback for real missing records. Existing source projection shape.
const DATE=86400000,at=(d,i)=>new Date(Date.parse(d+"T00:00:00Z")+i*DATE).toISOString().slice(0,10);
export function demoPerformanceSource(readback){
 const observed={status:"ready",snapshot:{quarantined:false,revision:readback.revision}};
 const catalog={entries:[{id:"BFIT-00001",movement_pattern:"Squat; bilateral hip and knee extension"}]};
 const derive=(source,_catalog,end,days)=>{
  if(days!==30)throw Error("Preview supports two equal 30-day periods");
  const start=at(end,-29),current=end==="2026-12-31";
  const attempts=readback.attempts.filter(a=>a.completedAt.slice(0,10)>=start&&a.completedAt.slice(0,10)<=end);
  const dates=[...new Set(attempts.map(a=>a.completedAt.slice(0,10)))].sort();
  const load=current?60:50,sets=attempts.length*3,reps=sets*5,last=dates.at(-1),first=dates[0];
  const foodDays=Array.from({length:30},(_,i)=>{const logged=current&&i%2===0||!current&&i%3===0;return {date:at(start,i),entries:logged?3:0,confirmed:logged,summary:logged?{nutrients:{kcal:{total:2100},protein_g:{total:130},carbs_g:{total:240},fat_g:{total:69},fiber_g:{total:26},sodium_mg:{total:1800}}}:null};});
  const logged=foodDays.filter(r=>r.entries).length;
  return {start,end,days,revision:source.snapshot.revision,catalog:"ready",training:{status:"ready",completed:attempts.filter(a=>a.status==="completed").length,partial:attempts.filter(a=>a.status==="completed-with-skips").length,active:0,dates,nativeSets:sets,typedResults:0,skipped:0,unmeasured:0,coverage:{matched:sets},typedMuscleCoverage:{},muscles:sets?[{name:"Quadriceps",sets}]:[],secondaryMuscles:sets?[{name:"Glutes",sets}]:[],programs:attempts.length?[{name:"Fictional strength plan",completed:attempts.filter(a=>a.status==="completed").length,partial:attempts.filter(a=>a.status==="completed-with-skips").length,active:0}]:[],exercises:sets?[{name:"Goblet squat (example)",reference:"BFIT-00001",match:"matched",sets,reps,last:{recordedAt:last+"T11:00:00.000Z"},loads:[{unit:"lb",basis:"combined",side:"total",sets,highest:load,volume:load*reps,bestByReps:[{reps:5,load,date:last}],series:dates.length>1?[{reps:5,points:[{date:first,load},{date:last,load}]}]:[]}]}]:[],typed:[],comparableResults:[],comparableHeights:[]},nutrition:{status:"ready",overview:{days,loggedDays:logged,confirmedDays:logged,entryCount:logged*3,confirmedMetrics:Object.fromEntries([["kcal",2100],["protein_g",130],["carbs_g",240],["fat_g",69],["fiber_g",26],["sodium_mg",1800]].map(([k,v])=>[k,{days:logged,average:v}]))},days:foodDays,habits:{done:0,skip:0,"not-recorded":0}}};
 };
 return {observed,catalog,derive};
}
