// Qualification against exact authenticated retained app source. Uses real
// manual workout record validators and actual derivePersonalProgress, no
// browser or provider, synthetic workout records only.
import assert from "node:assert/strict";
import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
import {resolve,sep} from "node:path";
import {pathToFileURL} from "node:url";
import {createHash} from "node:crypto";
import {buildComprehensiveReport} from "./plus-comprehensive-report.mjs";
import {renderComprehensivePdf} from "./plus-report-pdf.mjs";
import {renderComprehensiveXlsx} from "./plus-report-xlsx.mjs";
import {createReportDelivery} from "./plus-report-delivery.mjs";
const root=resolve(process.argv[2]||"");
const hash=b=>createHash("sha256").update(b).digest("hex"),raw=readFileSync(resolve(root,"app/package-inventory.json"));
assert.equal(hash(raw),"059a0aa5387757deaaba33940a3e387dd977111fa4aeb6ff17544665ac91a782");
for(const e of JSON.parse(raw).entries){const p=resolve(root,e.path);assert(p.startsWith(root+sep));const b=readFileSync(p);assert.equal(hash(b),e.sha256);assert.equal(b.length,e.bytes);}
const load=p=>import(pathToFileURL(resolve(root,p)).href);
const [manual,records,progress]=await Promise.all(["shared/workout-import/manual-workout-candidate.mjs","shared/workout-import/personal-records-candidate.mjs","app/personal-progress-read-model.mjs"].map(load));
const catalog=JSON.parse(readFileSync(resolve(root,"exercise-library/catalog.json")));
const chosen=catalog.entries.find(e=>e.id==="BFIT-00001");assert(chosen);
let next=0;const idFactory=()=>"report-fixture-"+String(++next).padStart(8,"0");
const candidate=manual.createManualWorkoutProgramCandidate({name:"Recorded strength sample",workoutType:"strength",movements:[{name:chosen.name,sets:1,reps:5,metric:"loaded-repetitions",load:30,unit:"lb",restSeconds:60,tempo:null}]});
assert.equal(candidate.status,"REVIEW_REQUIRED");
const program=records.createPersonalProgramRecord(candidate,{name:"Recorded strength sample",createdAt:"2026-10-01T16:00:00.000Z",idFactory,executionMetricBySourceRow:candidate.executionMetricBySourceRow});
const session=program.sessions[0],movement=session.movements[0];assert(movement);
function attempt(date,load){
 const at=date+"T16:00:00.000Z";
 return {id:idFactory(),programId:program.id,sessionId:session.id,startedAt:date+"T15:55:00.000Z",completedAt:at,status:"completed",entries:[{movementId:movement.id,setIndex:0,reps:5,recordedAt:at,belowTarget:false,aboveTarget:false,load,loadUnit:movement.target.load.unit,loadBasis:movement.target.loadBasis,sideBasis:movement.target.sideBasis}],skipped:[],remainingMovementIds:[]};
}
const programs={schema:1,programs:[program]},history={schema:1,attempts:[attempt("2026-11-12",30),attempt("2026-12-02",35),attempt("2026-12-12",40)]};
records.validatePersonalProgramRecord(program);records.validatePersonalHistoryRecord(history,programs);
const observed={status:"ready",snapshot:{revision:7,quarantined:false,rows:[["bfit-personal-programs-v1",JSON.stringify(programs)],["bfit-personal-session-history-v1",JSON.stringify(history)]]}};
const endDay="2026-12-30",derive=progress.derivePersonalProgress;
const source=derive(observed,catalog,endDay,30);assert.equal(source.training.status,"ready");assert.equal(source.training.completed,2);assert.equal(source.training.nativeSets,2);
const report=buildComprehensiveReport({observed,catalog,endDay,derive});
assert.equal(report.status,"ready");const strength=report.tables.find(t=>t.name==="Strength comparison");
assert.equal(strength.rows.length,1);assert.equal(strength.rows[0][5],40);assert.equal(strength.rows[0][6],30);assert.equal(strength.rows[0][7],10);
assert.equal(report.tables.find(t=>t.name==="Resistance volume").rows[0][7],375);
assert.equal(report.muscleContributions.status,"ready");
for(const muscle of chosen.muscles_primary)assert(report.muscleContributions.rows.some(r=>r.role==="Primary"&&r.muscle===muscle&&r.reference===chosen.id&&r.sets===2));
for(const muscle of chosen.muscles_secondary)assert(report.muscleContributions.rows.some(r=>r.role==="Secondary"&&r.muscle===muscle&&r.reference===chosen.id&&r.sets===2));
assert.equal(report.tables.find(t=>t.name==="Nutrition overview").rows.length,0);
const grant={status:"authorized",feature:"personal-reports",ownerId:"sample",sessionBinding:"fixture",entitlementRevision:2,formats:["pdf","xlsx"],checkedAtMs:0,validUntilMs:100};
const readback={status:"ready",revision:7,attempts:history.attempts};
let currentSource=observed;
const opts={enabled:true,now:()=>1,readEpoch:()=>1,readAuthorizedGrant:async()=>grant,readOwnedRecords:async()=>({ownerId:"sample",sessionBinding:"fixture",records:readback}),readPerformanceSource:async()=>({ownerId:"sample",sessionBinding:"fixture",observed:currentSource,catalog}),deriveProgress:derive};
const delivery=createReportDelivery(opts);
for(const format of ["pdf","xlsx"]){const result=await delivery.prepare({format,scope:"comprehensive",endDay});assert.equal(result.status,"prepared");assert.equal(result.scope,"comprehensive");assert.deepEqual(result.bytes,format==="pdf"?renderComprehensivePdf(report):renderComprehensiveXlsx(report));}
let calls=0;const stale=createReportDelivery({...opts,readPerformanceSource:async()=>({ownerId:"sample",sessionBinding:"fixture",catalog,observed:++calls===1?observed:{...observed,snapshot:{...observed.snapshot,revision:8}}})});
assert.equal((await stale.prepare({format:"pdf",scope:"comprehensive",endDay})).status,"unavailable");
mkdirSync("artifacts/plus-comprehensive-source",{recursive:true});
writeFileSync("artifacts/plus-comprehensive-source/validated-training.pdf",renderComprehensivePdf(report));
writeFileSync("artifacts/plus-comprehensive-source/validated-training.xlsx",renderComprehensiveXlsx(report));
writeFileSync("artifacts/plus-comprehensive-source/receipt.json",JSON.stringify({parentSeal:hash(raw),strengthGroups:strength.rows.length,currentCompleted:source.training.completed,workSets:source.training.nativeSets,releaseAdmission:false,syntheticRecords:true},null,2));
console.log("PLUS_COMPREHENSIVE_SOURCE_PASS actual retained validators, progress derivation, owner-bound exports, missing nutrition and changed revision");
