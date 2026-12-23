import {readFileSync} from "node:fs";
import {createManualWorkoutProgramCandidate,manualLibraryEntries,manualLibrarySuggestions,uniqueLibraryNames,manualWorkoutDefaultMetric,manualEntriesForMetric} from "./manual-workout-candidate.mjs";
import {createPersonalProgramRecord,validatePersonalProgramRecord} from "./personal-records-candidate.mjs";
import {buildPersonalEngineSessionQueue} from "./personal-engine-runner-candidate.mjs";
export function manualLibraryPickerTests(){
 const catalog=JSON.parse(readFileSync(new URL("../../exercise-library/catalog.json",import.meta.url)));
 const entries=manualLibraryEntries(catalog);
 const result=manualLibrarySuggestions(entries,"bench press");
 const wall=manualLibrarySuggestions(entries,"wall push-up");
 const selected={id:"BFIT-00152",name:"Wall Push-Up"};
 const movement={name:selected.name,librarySelection:selected,sets:2,reps:8,metric:"repetitions",restSeconds:60};
 const create=movements=>createManualWorkoutProgramCandidate({name:"Library test",workoutType:"strength",movements});
 const candidate=create([movement,{...movement,name:"My custom activity",librarySelection:null}]);
 let i=0;const program=createPersonalProgramRecord(candidate,{name:"Library test",createdAt:"2026-12-22T12:00:00Z",idFactory:()=>"bfit-picker-"+String(++i).padStart(8,"0"),executionMetricBySourceRow:candidate.executionMetricBySourceRow});
 const restored=JSON.parse(JSON.stringify(program));
 const mixedRows=[
 {name:"Sprint",metric:"sprint-distance-time",sets:3,distance:20,distanceUnit:"m",seconds:4,restSeconds:120},
 {name:"Countermovement Vertical Jump",metric:"contacts",sets:2,contacts:4,restSeconds:90,librarySelection:{id:"BFIT-00201",name:"Countermovement Vertical Jump"}},
 {name:"Goblet Squat",metric:"loaded-repetitions",sets:2,reps:5,load:30,unit:"lb",restSeconds:90},
 {name:"Plank",metric:"hold",sets:2,seconds:30,restSeconds:30},
 {name:"Run",metric:"run-distance",sets:1,distance:2,distanceUnit:"km"},
 {name:"Easy run",metric:"run-time",sets:1,seconds:600},
 {name:"Station",metric:"interval",sets:3,seconds:30,restSeconds:15},
 {name:"Throw",metric:"throw-distance",sets:2,distance:8,distanceUnit:"m"},
 {name:"Agility",metric:"agility-time",sets:2,seconds:6},
 {name:"Mobility",metric:"mobility-reps",sets:1,reps:10},
 {name:"Stretch",metric:"mobility-hold",sets:1,seconds:20}
 ];
 const makeMixed=movements=>createManualWorkoutProgramCandidate({name:"Mixed training",workoutType:"mixed",movements});
 const mixed=makeMixed(mixedRows);
 const mixedProgram=createPersonalProgramRecord(mixed,{name:"Mixed training",createdAt:"2026-12-22T12:00:00Z",idFactory:()=>"bfit-picker-"+String(++i).padStart(8,"0"),executionMetricBySourceRow:mixed.executionMetricBySourceRow});
 const restoredMixed=JSON.parse(JSON.stringify(mixedProgram));
 const items=buildPersonalEngineSessionQueue(restoredMixed,restoredMixed.sessions[0]).items;
 const checks=[
 ["category presets use appropriate measurement",manualWorkoutDefaultMetric("running")==="run-distance"&&manualWorkoutDefaultMetric("speed")==="sprint-distance"&&manualWorkoutDefaultMetric("power")==="contacts"&&manualWorkoutDefaultMetric("conditioning")==="interval"],
 ["mixed typed plan survives Personal validation and queue expansion",validatePersonalProgramRecord(restoredMixed)&&restoredMixed.source.enginePlan.sessions[0].movements.length===mixedRows.length&&items.length===20&&items.slice(0,3).every(i=>i.measure==="distance-and-time"&&i.target.distance.value===20&&i.target.time.value===4)&&items[3].measure==="contacts"&&items[3].target===4&&items[3].sourceDetails.additionalFields.bfitLibrarySelection.id==="BFIT-00201"&&items[5].measure==="reps"&&items[7].measure==="duration"&&items[9].measure==="distance"&&items[9].target.unit==="km"&&items[11].measure==="interval"&&items[11].target.recovery.value===15&&items[14].kind==="throw"],
 ["typed entries reject invalid targets and missing units",[{...mixedRows[0],distance:null},{...mixedRows[0],distanceUnit:"unknown"},{...mixedRows[0],seconds:0},{...mixedRows[1],contacts:1.5},{...mixedRows[3],seconds:null},{...mixedRows[6],restSeconds:null},{...mixedRows[6],restSeconds:-1},{...mixedRows[2],reps:null},{...mixedRows[0],sets:101}].every(row=>makeMixed([row]).status==="HOLD")],
 ["zero interval recovery allowed",makeMixed([{...mixedRows[6],restSeconds:0}]).candidate.sessions[0].movements[0].prescription.recovery.value===0],
 ["typed library discovery includes sprints and contacts",manualEntriesForMetric(manualLibraryEntries(catalog,{all:true}),"sprint-distance").some(e=>e.name==="Flying Sprint")&&manualEntriesForMetric(manualLibraryEntries(catalog,{all:true}),"contacts").some(e=>e.id==="BFIT-00201")],
 ["same catalog, bounded results",entries.length>0&&entries.length<=264&&result.length<=6],
 ["alias and case-insensitive search",result.some(e=>e.id==="BFIT-00025")&&manualLibrarySuggestions(entries,"DB BENCH PRESS").some(e=>e.id==="BFIT-00026")],
 ["name-only review excludes ambiguous canonical names",!uniqueLibraryNames(entries,catalog).some(e=>e.id==="BFIT-00152"||e.id==="BFIT-00126")&&uniqueLibraryNames(entries,catalog).some(e=>e.id==="BFIT-00025")],
 ["ambiguous alias shows distinct choices",wall.some(e=>e.id==="BFIT-00152")&&wall.some(e=>e.id==="BFIT-00002")],
 ["no blank, withheld, distance-only or invented result",manualLibrarySuggestions(entries," ").length===0&&!entries.some(e=>e.id==="BFIT-00265"||e.domain==="Speed & running")&&manualLibrarySuggestions(entries,"invented unmapped name").length===0],
 ["selection survives saved record and serialized engine plan",validatePersonalProgramRecord(restored)&&restored.sessions[0].movements[0].sourceDetails.additionalFields.bfitLibrarySelection.id===selected.id&&restored.source.enginePlan.sessions[0].movements[0].sourceDetails.additionalFields.bfitLibrarySelection.id===selected.id],
 ["custom name remains valid and unlinked",restored.sessions[0].movements[1].name==="My custom activity"&&!restored.sessions[0].movements[1].sourceDetails?.additionalFields?.bfitLibrarySelection],
 ["stale or malformed choice held",create([{...movement,name:"Different exercise"}]).status==="HOLD"&&create([{...movement,librarySelection:{id:"wrong",name:selected.name}}]).status==="HOLD"]
 ];
 return checks.map(([name,pass])=>({name,pass:!!pass}));
}
