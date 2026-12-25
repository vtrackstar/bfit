import assert from "node:assert/strict";
import {projectInsights} from "./performance-insights-projection.mjs";
import {buildComprehensiveReport} from "./plus-comprehensive-report.mjs";
import {demoPerformanceSource} from "./plus-comprehensive-demo.mjs";
const membership={state:"active-plus",reason:"Verified connected membership",plus:["advanced-insights"]};
const source=demoPerformanceSource({revision:4,attempts:[{status:"completed",completedAt:"2026-12-10T12:00:00.000Z"},{status:"completed",completedAt:"2026-11-10T12:00:00.000Z"}]});
const report=buildComprehensiveReport({...source,endDay:"2026-12-31"});
assert.equal(report.status,"ready");
const run=(r=report,m=membership,revision=4)=>projectInsights({membership:m,report:r,revision});
const result=run();
assert.equal(result.status,"ready");
assert.deepEqual(result.muscles.rows,[{role:"Primary",label:"Quadriceps",sets:3},{role:"Secondary",label:"Glutes",sets:3}]);
assert.equal(result.movement.rows[0].sets,3);
assert.equal(result.records.rows[0].current,60);
assert.equal(result.records.rows[0].prior,50);
assert.equal(result.recap.find(r=>r.label==="Completed workouts").value,1);
for(const state of ["guest","free","offline","expired","unknown","pending"])assert.equal(run(report,{...membership,state}).status,"unavailable");
assert.equal(run(report,membership,5).status,"unavailable");
assert.equal(run(report,{...membership,plus:[]}).status,"unavailable");
assert.equal(run({...report,tables:report.tables.map(t=>t.name==="Muscle coverage"?{...t,omitted:1}:t)}).muscles.status,"unavailable");
console.log("PASS Plus insights read-only report projection; fictional fixture only");
assert.deepEqual(result.previousMuscles.rows,result.muscles.rows);
assert.equal(result.volumes.rows[0].volume,900);
assert.equal(run({...report,priorMuscles:null}).previousMuscles.status,"unavailable");
assert.equal(run({...report,priorMuscles:{...report.priorMuscles,omitted:1}}).previousMuscles.status,"unavailable");
const athletics=run({...report,tables:report.tables.map(t=>t.name==="Athletic results"?{...t,rows:[
 ["Sprint","Acceleration","Track",30,"m",4.2,"s","2026-12-10",4],
 ["Jump","CMJ","Track",null,null,50,"cm","2026-12-10",3],
 ["Sprint","Acceleration","Track",30,"m",4,"s","2025-12-10",4]
]}:t)});
assert.deepEqual(athletics.athletics.rows.map(r=>[r.kind,r.best,r.unit]),[["Sprint",4.2,"s"],["Jump",50,"cm"]]);
console.log("PASS previous muscle roles, resistance volume and separate athletic protocol groups");

const linkedReport={...report,muscleContributions:{status:"ready",rows:[{role:"Primary",muscle:"Quadriceps",reference:"BFIT-00001",exercise:"Goblet Squat",sets:3,pattern:"Squat"},{role:"Secondary",muscle:"Glutes",reference:"BFIT-00001",exercise:"Goblet Squat",sets:3,pattern:"Squat"}]}};
assert.equal(run(linkedReport).contributions.rows.length,2);
assert.equal(run({...linkedReport,muscleContributions:{status:"ready",rows:[linkedReport.muscleContributions.rows[0],linkedReport.muscleContributions.rows[0]]}}).contributions.status,"unavailable");
assert.equal(run({...linkedReport,muscleContributions:null}).contributions.status,"unavailable");
console.log("PASS source-linked contribution validation, no duplicate or inferred counts");

const glute={role:"Secondary",reference:"BFIT-00001",exercise:"Goblet Squat",sets:3,pattern:"Squat"};
const groupedReport={...linkedReport,muscleContributions:{status:"ready",rows:[{...glute,muscle:"Gluteus medius"},{...glute,muscle:"Gluteus minimus"},{...glute,muscle:"Hip stabilizers"},{...glute,muscle:"Gluteus maximus",role:"Primary"}]},priorMuscleContributions:{status:"ready",rows:[{...glute,muscle:"Gluteus maximus",sets:2,role:"Primary"}]}};
const mapped=run(groupedReport);
assert.deepEqual(mapped.regions.rows,[{role:"Secondary",label:"Glutes",sets:3},{role:"Primary",label:"Glutes",sets:3}]);
assert.deepEqual(mapped.priorRegions.rows,[{role:"Primary",label:"Glutes",sets:2}]);
assert.equal(mapped.contributions.rows.find(r=>r.muscle==="Hip stabilizers").region,null);
const ambiguous={...groupedReport,muscleContributions:{status:"ready",rows:[{...glute,muscle:"Gluteus medius"},{...glute,muscle:"Gluteus minimus",sets:4}]}};
assert.equal(run(ambiguous).regions.status,"unavailable");
console.log("PASS schematic region grouping deduplicates exact exercise IDs, preserves roles and holds conflicting counts");
