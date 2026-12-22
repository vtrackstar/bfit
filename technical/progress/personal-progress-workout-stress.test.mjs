import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const root="../../artifacts/unified-progress/candidate/";
const {derivePersonalProgress,structuredValues}=await import(root+"app/personal-progress-read-model.mjs");
const {createManualWorkoutProgramCandidate}=await import(root+"shared/workout-import/manual-workout-candidate.mjs");
const {createPersonalProgramRecord}=await import(root+"shared/workout-import/personal-records-candidate.mjs");
const {validatePersonalProgramsRow,validatePersonalHistoryRow}=await import(root+"shared/workout-import/personal-records.mjs");
const {createWorkoutEnginePlan}=await import(root+"shared/workout-import/workout-engine-contract.mjs");
const {startPersonalEngineSession,recordPersonalEngineResult,completePersonalEngineWorkItem}=await import(root+"shared/workout-import/personal-engine-runner-candidate.mjs");
const catalog=JSON.parse(readFileSync(new URL(root+"exercise-library/catalog.json",import.meta.url)));
const end="2026-12-21",stamp=(d,minute=0)=>new Date(Date.parse(end+"T12:00:00Z")-(119-d)*86400000+minute*60000).toISOString();
let seq=0;const id=()=>"stress-fixture-"+String(++seq).padStart(8,"0");
function makeProgram(name,unit){
 const movements=[{name:"Goblet Squat",sets:2,reps:8,metric:"loaded-repetitions",load:20,unit,restSeconds:60},{name:"Wall Push-Up",sets:1,reps:5,metric:"repetitions",restSeconds:30},{name:"Unmapped fictional movement",sets:1,reps:5,metric:"repetitions",restSeconds:30}];
 const candidate=createManualWorkoutProgramCandidate({name,workoutType:"strength",movements});
 assert.equal(candidate.status,"REVIEW_REQUIRED");return createPersonalProgramRecord(candidate,{name,createdAt:stamp(0),idFactory:id,executionMetricBySourceRow:candidate.executionMetricBySourceRow});
}
const lb=makeProgram("Strength pounds","lb"),kg=makeProgram("Strength kilos","kg"),mixed=makeProgram("Structured mixed","lb");
mixed.source.enginePlan=createWorkoutEnginePlan({name:mixed.name,sessions:[{label:"Mixed",movements:[
 {name:"Goblet Squat",kind:"strength",prescription:{sets:1,reps:8,load:{value:20,unit:"lb"}}},
 {name:"Sprint",kind:"sprint",prescription:{sets:1,distance:{value:20,unit:"m"}}},
 {name:"Running Acceleration",kind:"sprint",prescription:{sets:1,distance:{value:20,unit:"m"},time:{value:3.25,unit:"sec"}}},
 {name:"Isometric hold",kind:"isometric",prescription:{sets:1,hold:{value:30,unit:"sec"}}},
 {name:"Jump contacts",kind:"plyometric",prescription:{sets:1,contacts:5}},
 {name:"Countermovement Vertical Jump",kind:"jump",prescription:{sets:1,reps:1,height:{value:40,unit:"cm"}}},
 {name:"Mobility practice",kind:"other",prescription:{protocol:"Fictional self-paced mobility practice"}}
]}]});
const programs=[lb,kg,mixed],pk="bfit-personal-programs-v1",hk="bfit-personal-session-history-v1",programJSON=JSON.stringify({schema:1,programs});
const validated=validatePersonalProgramsRow(pk,programJSON),attempts=[];
const totals=new Map([["lb",{sets:0,volume:0,high:0}],["kg",{sets:0,volume:0,high:0}]]);
for(let d=0;d<120;d++){
 const prog=d%2?kg:lb,session=prog.sessions[0],load=20+d%7,entries=[];
 for(const m of session.movements)for(let k=0;k<m.target.sets.min;k++){
  const loaded=m.executionMetric==="loaded-repetitions",reps=loaded?8:5;
  entries.push({movementId:m.id,setIndex:k,reps,recordedAt:stamp(d,k+1),belowTarget:false,aboveTarget:false,load:loaded?load+k:null,loadUnit:loaded?m.target.load.unit:null,loadBasis:loaded?m.target.loadBasis:null,sideBasis:loaded?m.target.sideBasis:null});
  if(loaded&&d>=90){const x=totals.get(m.target.load.unit);x.sets++;x.volume+=(load+k)*reps;x.high=Math.max(x.high,load+k);}
 }
 attempts.push({id:id(),programId:prog.id,sessionId:session.id,startedAt:stamp(d),completedAt:stamp(d,10),status:"completed",entries,skipped:[],remainingMovementIds:[]});
 // Actual structured runner writes and reads back a validated attempt.
 let rev=0,stored=[];const store={read:async()=>({status:"ready",revision:rev,programs,attempts:structuredClone(stored)}),saveAttempt:async(_idb,attempt,{expectedRevision})=>{assert.equal(expectedRevision,rev);validatePersonalHistoryRow(hk,JSON.stringify({schema:1,attempts:[attempt]}),validated);stored=[structuredClone(attempt)];return {ok:true,revision:++rev};}};
 const run=await startPersonalEngineSession({store,idb:null,programId:mixed.id,sessionId:mixed.sessions[0].id,idFactory:id,startedAt:stamp(d)});
 for(let k=0;k<run.queue.items.length;k++){
  const item=run.queue.items[k];const opts={recordedAt:stamp(d,20+k)};
  if(item.movementName==="Mobility practice"){await completePersonalEngineWorkItem(run,"Completed as written",opts);continue;}
  let actual;
  if(item.measure==="distance-and-time")actual={distance:{value:d%7===0?25:20,unit:item.target.distance.unit},time:{value:d%7===0?4.1:(327-d%5)/100,unit:item.target.time.unit}};
  else if(item.movementName==="Countermovement Vertical Jump")actual={value:1,unit:"reps",height:{value:40+d%8,unit:"cm"}};
  else if(item.measure==="reps")actual={value:8,load:{value:20,unit:"lb"}};
  else actual={value:typeof item.target==="number"?item.target:item.target.value,unit:typeof item.target==="number"?null:item.target.unit};
  await recordPersonalEngineResult(run,actual,opts);
 }
 assert.equal(stored.length,1);assert.equal(stored[0].status,"completed");attempts.push(stored[0]);
}
const historyJSON=JSON.stringify({schema:1,attempts});validatePersonalHistoryRow(hk,historyJSON,validated);
const observed={status:"ready",snapshot:{schema:1,revision:123,quarantined:false,rows:[[pk,programJSON],[hk,historyJSON]]}};
const before=JSON.stringify(observed),start=performance.now(),month=derivePersonalProgress(observed,catalog,end,30).training,elapsed=performance.now()-start;
assert.equal(month.status,"ready");assert.equal(month.completed,60);assert.equal(month.nativeSets,120);assert.equal(month.dates.length,30);assert.equal(month.coverage.matched,60);assert.equal(month.coverage.ambiguous,30);assert.equal(month.coverage.unmatched,30);
assert.equal(month.typedResults,30*7);assert.equal(month.unmeasured,30);assert.equal(month.typed.length,100);
const g=month.exercises.find(x=>x.reference==="BFIT-00001");assert.equal(g.sets,60);assert.equal(g.reps,480);assert.equal(g.loads.length,2);
for(const l of g.loads){const e=totals.get(l.unit);assert.equal(l.sets,e.sets);assert.equal(l.volume,e.volume);assert.equal(l.highest,e.high);assert.equal(l.series[0].reps,8);assert.equal(l.series[0].points.length,15);assert.equal(l.bestByReps[0].reps,8);assert.equal(l.bestByReps[0].load,e.high);}
const primary=catalog.entries.find(x=>x.id==="BFIT-00001").muscles_primary;
assert.deepEqual(month.muscles.map(x=>x.name).sort(),[...new Set(primary)].sort());for(const x of month.muscles)assert.equal(x.sets,90);
assert.equal(month.typedStrengthSets,30);assert.equal(month.typedMuscleCoverage.matched,30);
const secondary=catalog.entries.find(x=>x.id==="BFIT-00001").muscles_secondary.filter(x=>!primary.includes(x));
assert.deepEqual(month.secondaryMuscles.map(x=>x.name).sort(),[...new Set(secondary)].sort());for(const x of month.secondaryMuscles)assert.equal(x.sets,90);
const sprint=month.typed.find(x=>x.name==="Sprint");assert.deepEqual(sprint.values,[{label:"distance",value:20,unit:"m"}]);
const timed=month.typed.find(x=>x.name==="Running Acceleration");assert.equal(timed.reference,"BFIT-00187");assert.ok(timed.values.some(x=>x.label==="time"&&x.value===4.1));
assert.equal(month.comparableResults.length,2);const twenty=month.comparableResults.find(x=>x.distance===20),twentyFive=month.comparableResults.find(x=>x.distance===25);assert.equal(twenty.time,3.23);assert.equal(twentyFive.time,4.1);assert.equal(twenty.count+twentyFive.count,30);assert.equal(twenty.reference,"BFIT-00187");
const strength=month.typed.find(x=>x.name==="Goblet Squat");assert.ok(strength.values.some(x=>x.label==="reps"&&x.value===8));assert.ok(strength.values.some(x=>x.label==="load"&&x.value===20&&x.unit==="lb"));assert.equal(strength.reference,"BFIT-00001");
assert.deepEqual(structuredValues({value:0,unit:null},"contacts"),[{label:"contacts",value:0,unit:"contacts"}]);assert.deepEqual(structuredValues({value:12,unit:"s",recovery:{value:3,unit:"min"}},"interval"),[{label:"interval",value:12,unit:"s"},{label:"recovery",value:3,unit:"min"}]);
assert.deepEqual(structuredValues(null,"duration"),[]);assert.deepEqual(structuredValues({value:-1,unit:"m"},"distance"),[]);
const week=derivePersonalProgress(observed,catalog,end,7).training;assert.equal(week.completed,14);assert.equal(week.nativeSets,28);assert.equal(week.typedResults,49);assert.equal(week.unmeasured,7);
const quarter=derivePersonalProgress(observed,catalog,end,90).training;assert.equal(quarter.completed,180);assert.equal(quarter.nativeSets,360);assert.equal(quarter.typedResults,630);assert.equal(quarter.typedStrengthSets,90);assert.equal(quarter.typedByExercise["BFIT-00001"].count,90);assert.equal(quarter.typedByExercise["BFIT-00001"].recent.length,90);
const all=derivePersonalProgress(observed,catalog,end,"all");assert.equal(all.training.completed,240);assert.equal(all.training.nativeSets,480);assert.equal(all.training.typedResults,840);assert.equal(all.training.typedByExercise["BFIT-00001"].count,120);assert.equal(all.training.typedByExercise["BFIT-00001"].recent.length,100);assert.equal(all.nutrition.status,"training-only");assert.equal(all.training.comparableHeights.length,1);const jump=all.training.comparableHeights[0];assert.equal(jump.reference,"BFIT-00201");assert.equal(jump.height,47);assert.equal(jump.unit,"cm");assert.equal(jump.count,120);
assert.equal(JSON.stringify(observed),before);
console.log("BFIT_WORKOUT_PROGRESS_STRESS "+JSON.stringify({source:"synthetic validated records, actual structured runner",historyDays:120,attempts:attempts.length,nativeSets:attempts.reduce((n,a)=>n+a.entries.length,0),structuredResults:attempts.reduce((n,a)=>n+(a.engineEntries?.length??0),0),month:{completed:month.completed,nativeSets:month.nativeSets,structured:month.typedResults,unmeasured:month.unmeasured,matched:month.coverage.matched,typedStrengthSets:month.typedStrengthSets,typedMatched:month.typedMuscleCoverage.matched,primaryReferences:month.muscles,secondaryReferences:month.secondaryMuscles,loads:g.loads.map(({unit,sets,volume,highest})=>({unit,sets,volume,highest}))},projectionMs:Math.round(elapsed),readOnly:true}));
