import {createManualGroupingCandidate} from "./manual-grouping-candidate.mjs";
import {createPersonalProgramRecord,validatePersonalProgramRecord} from "./personal-records-candidate.mjs";
import {buildPersonalEngineSessionQueue} from "./personal-engine-runner-candidate.mjs";
export function manualGroupingCandidateTests(){
 // Synthetic mixed-modality inputs test ordering and dimensions, not recommended training dosage.
 const input={name:"Athletic session",workoutType:"mixed",movements:[
 {name:"Squat",metric:"loaded-repetitions",sets:2,reps:5,load:100,unit:"lb",restSeconds:120},
 {name:"Row",metric:"repetitions",sets:2,reps:8,restSeconds:90},
 {name:"Jump",metric:"contacts",sets:2,contacts:4,restSeconds:60},
 {name:"Plank",metric:"hold",sets:2,seconds:30,restSeconds:40},
 {name:"Sprint",metric:"sprint-distance",sets:2,distance:20,distanceUnit:"m",restSeconds:120},
 {name:"Easy run",metric:"run-time",sets:1,seconds:300}]};
 const groupA={type:"superset",members:[0,1],rounds:2,transitionSeconds:10,roundRestSeconds:90,finalRestSeconds:30};
 const groupB={type:"circuit",members:[2,3,4],rounds:2,transitionSeconds:15,roundRestSeconds:120,finalRestSeconds:0};
 const original=JSON.stringify(input),r=createManualGroupingCandidate(input,[groupA,groupB]);
 const tests=[],check=(name,fn)=>{try{tests.push({name,pass:!!fn()});}catch(e){tests.push({name,pass:false,error:String(e?.message??e)});}};
 // The precise sequence is the execution contract: alternate group members within each round before moving to the next block.
 const expected="Squat,Row,Squat,Row,Jump,Plank,Sprint,Jump,Plank,Sprint,Easy run";
 check("exact alternating execution order and distinct transition/round/final recovery",()=>r.status==="REVIEW_REQUIRED"&&r.queue.items.map(i=>i.movementName).join(",")===expected&&r.queue.items.slice(0,10).map(i=>i.rest.value).join(",")==="10,90,10,30,15,15,120,15,15,0");
 // Verify that grouping never converts contact, hold or distance targets into repetitions.
 check("mixed measures remain intact",()=>r.queue.items.map(i=>i.measure).join(",")==="reps,reps,reps,reps,contacts,duration,distance,contacts,duration,distance,duration"&&r.queue.items[0].prescribedLoad.value===100);
 check("source authoring inputs unchanged; ungroup uses original targets",()=>JSON.stringify(input)===original&&createManualGroupingCandidate(input,[]).candidate.sessions[0].movements[0].prescription.rest.value===120);
 // A serialized saved program must reconstruct the same typed queue, including group timing.
 check("grouped saved Personal record routes through typed plan with exact queue",()=>{
 let id=0;const record=createPersonalProgramRecord(r,{name:input.name,createdAt:"2026-12-22T12:00:00Z",idFactory:()=>"group-test-"+String(++id).padStart(8,"0"),executionMetricBySourceRow:r.executionMetricBySourceRow});
 const restored=JSON.parse(JSON.stringify(record));validatePersonalProgramRecord(restored);
 return restored.sessions[0].movements.length===0&&JSON.stringify(buildPersonalEngineSessionQueue(restored,restored.sessions[0]).items)===JSON.stringify(r.queue.items);
 });
 // Reject ambiguous order and recovery rather than silently modifying the user's prescribed group.
 check("nonconsecutive, overlap, unequal rounds and unspecified recovery are held",()=>[
 [{...groupA,members:[0,2]}],[groupA,{...groupB,members:[1,2,3]}],[{...groupA,rounds:3}],[{...groupA,transitionSeconds:null}],[{...groupA,finalRestSeconds:-1}],[{...groupB,members:[2,3]}]
 ].every(groups=>createManualGroupingCandidate(input,groups).status==="HOLD"));
 check("no execution or save authority from review",()=>!r.saveAuthorized&&!r.executionAuthorized);
 return tests;
}
