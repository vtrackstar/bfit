// Uses the actual shared engine execution planner and result recorder,
// plus the exact Personal row validators used by the imported history host.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {projectVerifiedNativeComparison} from "./native-history-projector.mjs";
import {buildWorkoutExecutionQueue,startWorkoutExecution,recordWorkoutResult} from "../workout-import/workout-engine-execution-candidate.mjs";
const sha=v=>createHash("sha256").update(v).digest("hex"),date="2026-12-23T12:00:00.000Z";
const program={schema:1,id:"program_0001",name:"Fixture training plan",createdAt:date,updatedAt:date,source:{kind:"manual",sourceRowCount:1},sessions:[{id:"session_01",order:0,sourceContext:{phase:null,week:null,day:null,date:null},sourceSessionLabel:"Monday",dayType:"training",sourceRows:[{sourceRow:2,sourceId:null,cells:[],dayType:"training"}],movements:[{id:"movement_01",sourceRow:2,order:0,name:"Squat",sourceMetric:null,executionMetric:"repetitions",target:{sets:{min:1,max:1},reps:{min:5,max:5},metric:"repetitions",rest:null,tempo:null,load:null,loadBasis:null,sideBasis:null}}]}]};
const attempt={id:"attempt_01",programId:program.id,sessionId:"session_01",startedAt:date,completedAt:date,status:"completed",entries:[{movementId:"movement_01",setIndex:0,reps:5,recordedAt:date,belowTarget:false,aboveTarget:false,load:null,loadUnit:null,loadBasis:null,sideBasis:null}],skipped:[],remainingMovementIds:[]};

const accountId="11111111-1111-4111-8111-111111111111",subject="22222222-2222-4222-8222-222222222222",scope={accountId,subject};
const catalog={schema_version:"1.1",entries:[{id:"BFIT-00001",name:"Squat",aliases:[],readiness:"Beginner"},{id:"BFIT-00002",name:"Box Jump",aliases:[],readiness:"Beginner"}]};
const movement=(name,kind,prescription,role="working",order=0)=>({schema:"bfit-workout-movement-v1",id:null,order,name,kind,role,group:null,prescription,prescriptionFields:Object.keys(prescription),cues:null,purpose:null,sourceDetails:null});
function typed(movements,actuals){
 const p=structuredClone(program);
 p.source.enginePlan={schema:"bfit-workout-engine-plan-v1",name:p.name,source:{kind:"manual"},authority:"review-only",persistenceAuthorized:false,executionAuthorized:false,sessions:[{id:null,label:"Monday",phase:null,week:null,day:null,date:null,sessionType:"training",order:0,movements}]};
 const queue=buildWorkoutExecutionQueue(p.source.enginePlan);
 let state=startWorkoutExecution(queue,date);
 for(const a of actuals)state=recordWorkoutResult(queue,state,a,{recordedAt:"2026-12-23T00:30:00.000Z"});
 assert.equal(state.status,"completed");
 const typedAttempt={...structuredClone(attempt),engineEntries:state.entries.map(e=>({workIndex:e.workIndex,movementIndex:e.movementIndex,setIndex:e.setIndex,measure:e.measure,target:e.target,actual:e.actual,status:e.status??"completed",recordedAt:e.recordedAt,belowTarget:e.belowTarget??null,aboveTarget:e.aboveTarget??null,effort:e.effort??null,notes:e.notes??null,context:{movementName:e.movementName,kind:e.kind,circuitStationNumber:e.circuitStationNumber,repNumber:e.repNumber,protocolSegmentIndex:e.protocolSegmentIndex,substitution:e.substitution??null}}))};
 return {p,a:typedAttempt};
}
const snapshot=(p,a,extra=[])=>{const raw=JSON.stringify([["bfit-personal-programs-v1",JSON.stringify({schema:1,programs:[p]})],["bfit-personal-session-history-v1",JSON.stringify({schema:1,attempts:[a]})],...extra]);return {accountId,subject,domain:"training",revision:1,digest:sha(raw),raw};};
const project=(p,a,extra=[],options={})=>projectVerifiedNativeComparison({enabled:true,scope,snapshot:snapshot(p,a,extra),catalog,timeZone:"America/New_York",...options});
const basic=typed([movement("Squat","strength",{sets:1,reps:5},"warmup"),movement("Box Jump","jump",{sets:1,reps:3,height:{value:20,unit:"in"}},"working",1)],[{value:6},{value:3,height:{value:22,unit:"in"}}]);
const v=await project(basic.p,basic.a);assert.equal(v.status,"native-comparison-ready");assert.equal(v.nativeComparisonComplete,true);assert.equal(v.native.length,1);assert.equal(v.native[0].date,"2026-12-22");assert.equal(v.native[0].entries.length,2);assert.equal(v.native[0].entries[0].reps,6);assert.equal(v.native[0].entries[0].role,"warmup");assert.deepEqual(v.native[0].entries[1].height,{value:22,unit:"in"});assert.equal(v.native[0].entries[1].role,"working");assert.equal(v.native[0].entries[1].exerciseId,"BFIT-00002");
const wrong=structuredClone(basic.a);wrong.engineEntries[0].context.movementName="Box Jump";const invalid=await project(basic.p,wrong);assert.equal(invalid.nativeComparisonComplete,false);assert(invalid.reasons.includes("typed-context-review-required"));
const loaded=typed([movement("Squat","strength",{sets:1,reps:5,load:{value:30,unit:"lb"}})],[{value:5,load:{value:30,unit:"lb"}}]);const l=await project(loaded.p,loaded.a);assert.equal(l.nativeComparisonComplete,false);assert(l.reasons.includes("typed-load-basis-review-required"));assert.equal(l.native.length,0);
// Actual recorded load, not planned load; preserve original units and basis.
const explicit=typed([movement("Squat","strength",{sets:1,reps:5,load:{value:30,unit:"lb"},loadBasis:"combined",sideBasis:"total"})],[{value:7,load:{value:35,unit:"lb"}}]);
const e=await project(explicit.p,explicit.a);assert.equal(e.status,"native-comparison-ready");assert.equal(e.native[0].entries.length,1);assert.deepEqual(e.native[0].entries[0].load,{amount:35,unit:"lb",basis:"combined"});assert.equal(e.native[0].entries[0].reps,7);
const per=typed([movement("Squat","strength",{sets:1,reps:5,load:{value:20,unit:"kg"},loadBasis:"per-implement",sideBasis:"total"})],[{value:5,load:{value:22,unit:"kg"}}]);
const perResult=await project(per.p,per.a);assert.equal(perResult.nativeComparisonComplete,true);assert.deepEqual(perResult.native[0].entries[0].load,{amount:22,unit:"kg",basis:"per-implement"});
const zero=typed([movement("Squat","strength",{sets:1,reps:5,load:{value:30,unit:"lb"},loadBasis:"combined",sideBasis:"total"})],[{value:5,load:{value:0,unit:"lb"}}]);assert.equal((await project(zero.p,zero.a)).native[0].entries[0].load.amount,0);
const range=typed([movement("Squat","strength",{sets:1,reps:5,loadRange:[10,20],loadUnit:"kg",loadBasis:"combined",sideBasis:"total"})],[{value:5,load:{value:15,unit:"kg"}}]);assert.equal((await project(range.p,range.a)).native[0].entries[0].load.amount,15);
const tampered=structuredClone(explicit.a);tampered.engineEntries[0].actual.load.unit="kg";assert.equal((await project(explicit.p,tampered)).nativeComparisonComplete,false);
const missing=structuredClone(explicit.a);delete missing.engineEntries[0].actual.load;assert.equal((await project(explicit.p,missing)).nativeComparisonComplete,false);
const rangeTampered=structuredClone(range.a);rangeTampered.engineEntries[0].actual.load.value=25;assert.equal((await project(range.p,rangeTampered)).nativeComparisonComplete,false);
const sided=typed([movement("Squat","strength",{sets:1,reps:5,load:{value:30,unit:"lb"},loadBasis:"combined",sideBasis:"left"})],[{value:5,load:{value:30,unit:"lb"}}]);assert.equal((await project(sided.p,sided.a)).nativeComparisonComplete,false);
const missingSide=typed([movement("Squat","strength",{sets:1,reps:5,load:{value:30,unit:"lb"},loadBasis:"combined"})],[{value:5,load:{value:30,unit:"lb"}}]);assert.equal((await project(missingSide.p,missingSide.a)).nativeComparisonComplete,false);
const heightTampered=structuredClone(basic.a);heightTampered.engineEntries[1].actual.height.unit="cm";assert.equal((await project(basic.p,heightTampered)).nativeComparisonComplete,false);
console.log("PASS typed recorded resistance retains explicit combined/per-implement basis, original units, zero and range results; holds missing basis, side, quantity, altered units or out-of-range data");
const absent=structuredClone(basic.a);absent.engineEntries.pop();assert.equal((await project(basic.p,absent)).nativeComparisonComplete,false);
assert.equal((await project(basic.p,basic.a,[["bfit-first-pushup-v1","{}"]])).nativeComparisonComplete,false);
assert.equal((await project(basic.p,basic.a,[],{enabled:false})).nativeComparisonComplete,false);
assert.equal((await project(program,attempt)).native[0].entries[0].reps,5);
console.log("PASS actual typed engine result projection preserves recorded reps and height, local date, role and no legacy double count; holds ambiguous context, missing coverage and unconfirmed load basis");
