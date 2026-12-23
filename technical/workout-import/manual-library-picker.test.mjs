import {readFileSync} from "node:fs";
import {createManualWorkoutProgramCandidate,manualLibraryEntries,manualLibrarySuggestions,uniqueLibraryNames} from "./manual-workout-candidate.mjs";
import {createPersonalProgramRecord,validatePersonalProgramRecord} from "./personal-records-candidate.mjs";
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
 const checks=[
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
