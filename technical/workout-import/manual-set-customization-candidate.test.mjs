import {createManualSetCustomizationCandidate} from "./manual-set-customization-candidate.mjs";
import {createPersonalProgramRecord,validatePersonalProgramRecord} from "./personal-records-candidate.mjs";
import {buildPersonalEngineSessionQueue} from "./personal-engine-runner-candidate.mjs";
export function manualSetCustomizationTests(){
 const input={name:"Bench progression",workoutType:"strength",movements:[{name:"Barbell Bench Press",metric:"loaded-repetitions",sets:4,reps:5,load:135,unit:"lb",restSeconds:90,librarySelection:{id:"BFIT-00025",name:"Barbell Bench Press"}}]};
 const sets=[{type:"warm-up",reps:10,load:45,unit:"lb",restSeconds:30},{type:"working",repsRange:[5,8],load:135,unit:"lb",restSeconds:120,rpe:8},{type:"working",reps:5,load:155,unit:"lb",restSeconds:0,rir:2},{type:"drop",reps:8,load:115,unit:"lb",restSeconds:60}];
 const create=s=>createManualSetCustomizationCandidate(input,[{movementIndex:0,sets:s}]);
 const original=JSON.stringify(input),result=create(sets),tests=[];
 const check=(name,fn)=>{try{tests.push({name,pass:!!fn()});}catch(e){tests.push({name,pass:false,error:String(e?.message??e)});}};
 check("four ordered sets keep individual weights, rep range and recovery",()=>result.status==="REVIEW_REQUIRED"&&result.queue.items.length===4&&result.queue.items.map(x=>x.prescribedLoad.value).join(",")==="45,135,155,115"&&JSON.stringify(result.queue.items[1].target)==="[5,8]"&&result.queue.items.map(x=>x.rest.value).join(",")==="30,120,0,60");
 check("set labels and effort targets are retained without actual logging",()=>result.queue.items.map(x=>x.sourceSetDetail.setType).join(",")==="warm-up,working,working,drop"&&result.queue.items[1].effort==="RPE 8"&&result.queue.items[2].effort==="RIR 2"&&!result.saveAuthorized&&!result.executionAuthorized);
 check("existing draft unchanged and identity survives typed queue",()=>JSON.stringify(input)===original&&result.queue.items.every(x=>x.sourceDetails.additionalFields.bfitLibrarySelection.id==="BFIT-00025"));
 check("saved record restores identical reviewed set queue",()=>{let i=0;const p=createPersonalProgramRecord(result,{name:input.name,createdAt:"2026-12-22T12:00:00Z",idFactory:()=>"set-test-"+String(++i).padStart(8,"0"),executionMetricBySourceRow:result.executionMetricBySourceRow});const restored=JSON.parse(JSON.stringify(p));validatePersonalProgramRecord(restored);return JSON.stringify(buildPersonalEngineSessionQueue(restored,restored.sessions[0]).items)===JSON.stringify(result.queue.items);});
 check("bad counts, duplicate prescriptions, invalid ranges, units and effort rejected",()=>[sets.slice(1),[{...sets[0],repsRange:[5,8]},...sets.slice(1)],[sets[0],{...sets[1],repsRange:[8,5]},...sets.slice(2)],[{...sets[0],unit:"kg"},...sets.slice(1)],[{...sets[0],restSeconds:-1},...sets.slice(1)],[{...sets[0],rpe:8,rir:2},...sets.slice(1)]].every(s=>create(s).status==="HOLD"));
 return tests;
}
