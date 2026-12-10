import {readFileSync} from "node:fs";
import {units,project,runSyntheticTests} from "./workload-projection.fixture.mjs";
const legacy=readFileSync(new URL("../bfit/training_data.py",import.meta.url),"utf8");
const definitions=Object.fromEntries([...legacy.match(/MEASURES=\{([\s\S]*?)\}/)[1].matchAll(/"([^"]+)":"([^"]+)"/g)].map(x=>[x[1],x[2]]));
if(JSON.stringify(definitions)!==JSON.stringify(units))throw Error("legacy measure drift");
const cases=[["strength_direct_sets","strength_direct_set","sets","strength",1],["hypertrophy_direct_sets","hypertrophy_direct_set","sets","strength",1],["isometric_sets","isometric_set","sets","isometric",1],["braking_trials","braking_trial","trials","agility",1],["planned_cuts","planned_cut_count","cuts","agility",3],["reactive_agility","reactive_trial","trials","agility",1],["isometric_hold","hold","s","isometric"],["mobility_active","reps","repetitions","mobility"],["mobility_static","hold","s","mobility"],["plyometric_contacts","contacts","contacts","plyometric"],["acceleration_distance","distance","m","sprint"],["max_velocity_fast_zone","timed_zone","m","sprint"],["sprint_run_in","run_in","m","sprint"],["aerobic_qualifying_time","elapsed","s","endurance"],["conditioning_work","elapsed","s","endurance"],["conditioning_rest","rest","s","circuit"],["power_repetitions","reps","repetitions","strength"],["throw_repetitions","reps","repetitions","throw"],["skill_practice","reps","repetitions","skill"],["carry_distance","distance","m","other"],["carry_duration","elapsed","s","other"]];
let passed=0;
for(const [measure,metric,unit,kind,count] of cases){
 const scope={tenant:"fixture-team",subject:"fixture-person"};
 const identity={...scope,plan:"fixture-plan",revision:1,session:"fixture-session",line:"fixture-line",bout:1,kind,basis:"total",protocol:"fixture-protocol"};
 const r={...identity,id:"fixture-exposure",date:"2027-01-01",measure,unit:units[measure],amount:count??10,role:"practice",context:"fixture-context",source:"planned",mapping:"fixture-mapping",actualMetric:metric};
 const o={...identity,id:"fixture-observation",status:"completed",metrics:[{key:metric,value:count??7,unit}],supersedes:null};
 const result=project({scope,plan:identity.plan,revision:1,from:r.date,to:r.date,rows:[r],observations:[o],complete:true});
 if(result.metrics?.[0]?.actualKnownSubtotal!==(count??7))throw Error(measure);passed++;
}
console.log(runSyntheticTests()+" projection assertions; "+passed+" actual mapping cases; "+Object.keys(definitions).length+" measure definitions in parity");
