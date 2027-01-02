import {createManualGroupingCandidate} from "./manual-grouping-candidate.mjs";
import {createManualSetCustomizationCandidate} from "./manual-set-customization-candidate.mjs";
import {createPersonalProgramRecord,validatePersonalProgramRecord} from "./personal-records-candidate.mjs";
import {buildPersonalEngineSessionQueue} from "./personal-engine-runner-candidate.mjs";
export function manualSetCustomizationTests(){
 const input={name:"Bench progression",workoutType:"strength",movements:[{name:"Barbell Bench Press",metric:"loaded-repetitions",sets:4,reps:5,load:135,unit:"lb",restSeconds:90,librarySelection:{id:"BFIT-00025",name:"Barbell Bench Press"}}]};
 // These explicit synthetic set targets test representation of warm-up, working and drop labels, not automatic progression advice.
 const sets=[{type:"warm-up",reps:10,load:45,unit:"lb",restSeconds:30},{type:"working",repsRange:[5,8],load:135,unit:"lb",restSeconds:120,rpe:8},{type:"working",reps:5,load:155,unit:"lb",restSeconds:0,rir:2},{type:"drop",reps:8,load:115,unit:"lb",restSeconds:60}];
 const create=s=>createManualSetCustomizationCandidate(input,[{movementIndex:0,sets:s}]);
 const original=JSON.stringify(input),result=create(sets),tests=[];
 const check=(name,fn)=>{try{tests.push({name,pass:!!fn()});}catch(e){tests.push({name,pass:false,error:String(e?.message??e)});}};
 // Protect each set's independent load, rep target and recovery rather than a flattened exercise-level default.
 check("four ordered sets keep individual weights, rep range and recovery",()=>result.status==="REVIEW_REQUIRED"&&result.queue.items.length===4&&result.queue.items.map(x=>x.prescribedLoad.value).join(",")==="45,135,155,115"&&JSON.stringify(result.queue.items[1].target)==="[5,8]"&&result.queue.items.map(x=>x.rest.value).join(",")==="30,120,0,60");
 // A prescribed effort label is not an actual observation or authorization to save or run.
 check("set labels and effort targets are retained without actual logging",()=>result.queue.items.map(x=>x.sourceSetDetail.setType).join(",")==="warm-up,working,working,drop"&&result.queue.items[1].effort==="RPE 8"&&result.queue.items[2].effort==="RIR 2"&&!result.saveAuthorized&&!result.executionAuthorized);
 check("existing draft unchanged and identity survives typed queue",()=>JSON.stringify(input)===original&&result.queue.items.every(x=>x.sourceDetails.additionalFields.bfitLibrarySelection.id==="BFIT-00025"));
 check("saved record restores identical reviewed set queue",()=>{let i=0;const p=createPersonalProgramRecord(result,{name:input.name,createdAt:"2026-12-22T12:00:00Z",idFactory:()=>"set-test-"+String(++i).padStart(8,"0"),executionMetricBySourceRow:result.executionMetricBySourceRow});const restored=JSON.parse(JSON.stringify(p));validatePersonalProgramRecord(restored);return JSON.stringify(buildPersonalEngineSessionQueue(restored,restored.sessions[0]).items)===JSON.stringify(result.queue.items);});
 check("bad counts, duplicate prescriptions, invalid ranges, units and effort rejected",()=>[sets.slice(1),[{...sets[0],repsRange:[5,8]},...sets.slice(1)],[sets[0],{...sets[1],repsRange:[8,5]},...sets.slice(2)],[{...sets[0],unit:"kg"},...sets.slice(1)],[{...sets[0],restSeconds:-1},...sets.slice(1)],[{...sets[0],rpe:8,rir:2},...sets.slice(1)]].every(s=>create(s).status==="HOLD"));
 // Null recovery and zero recovery are different authoring decisions; neither may silently inherit the prior default.
 check("unspecified custom recovery does not inherit default",()=>create([{...sets[0],restSeconds:null},...sets.slice(1)]).queue.items[0].rest===null);
 // Distinct movement scopes can coexist; overlapping grouped and per-set overrides require separate review.
 check("groups and customized sets coexist on distinct exercises; overlap is held",()=>{const mixed={...input,movements:[...input.movements,{name:"Row",metric:"repetitions",sets:2,reps:8},{name:"Push-up",metric:"repetitions",sets:2,reps:8}]};const group={type:"superset",members:[1,2],rounds:2,transitionSeconds:0,roundRestSeconds:90,finalRestSeconds:0};const c=[{movementIndex:0,sets}];const both=createManualGroupingCandidate(mixed,[group],c);return both.status==="REVIEW_REQUIRED"&&both.queue.items.length===8&&both.queue.items[0].sourceSetDetail.setType==="warm-up"&&both.queue.items.slice(4).map(x=>x.movementName).join(",")==="Row,Push-up,Row,Push-up"&&createManualGroupingCandidate(mixed,[{...group,members:[0,1],rounds:4}],c).status==="HOLD";});
 return tests;
}
