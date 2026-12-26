// Private record compatibility rehearsal. Uses synthetic records and the
// actual sealed package modules, not the repository versions or live storage.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync as read,writeFileSync as write} from "node:fs";
import {resolve,join,sep} from "node:path";
import {pathToFileURL} from "node:url";
const root=resolve(process.argv[2]??"artifacts/personal-combined-review");
const review=JSON.parse(read(join(root,"review.json")));
const pin=JSON.parse(read(new URL("./verified-reference-v22.json",import.meta.url)));
const hash=b=>createHash("sha256").update(b).digest("hex");
const clone=v=>JSON.parse(JSON.stringify(v));
function verifiedDirectory(name,seal,count){
 const dir=join(root,name),raw=read(join(dir,"app/package-inventory.json"));
 assert.equal(hash(raw),seal);const inv=JSON.parse(raw);
 assert.equal(inv.releaseAdmission,false);assert.equal(inv.entries.length,count);
 assert.equal(new Set(inv.entries.map(e=>e.path)).size,count);
 for(const e of inv.entries){const p=resolve(dir,e.path);assert(p.startsWith(dir+sep));const b=read(p);assert.equal(b.length,e.bytes);assert.equal(hash(b),e.sha256,e.path);}
 return dir;
}
assert.equal(review.parentSeal,pin.seal);assert.equal(review.releaseAdmission,false);assert.equal(review.deploy,false);
const normal=verifiedDirectory("normal",review.candidateSeal,review.files);
const reference=verifiedDirectory("reference-v22",pin.seal,pin.files);
const mod=(dir,name)=>import(pathToFileURL(join(dir,"shared/workout-import",name+".mjs")).href);
const [author,records,runner,oldRecords,oldRunner]=await Promise.all([
 mod(normal,"manual-grouping-candidate"),mod(normal,"personal-records-candidate"),mod(normal,"personal-engine-runner-candidate"),
 mod(reference,"personal-records-candidate"),mod(reference,"personal-engine-runner-candidate")
]);
const input={name:"Synthetic mixed recovery check",workoutType:"mixed",movements:[
 {name:"Goblet Squat",metric:"loaded-repetitions",sets:3,reps:5,load:30,unit:"lb",restSeconds:60},
 {name:"Row",metric:"repetitions",sets:2,reps:8,restSeconds:90},
 {name:"Push-up",metric:"repetitions",sets:2,reps:8,restSeconds:90},
 {name:"Jump",metric:"contacts",sets:2,contacts:4,restSeconds:60},
 {name:"Plank",metric:"hold",sets:2,seconds:30,restSeconds:40},
 {name:"Sprint",metric:"sprint-distance-time",sets:2,distance:20,distanceUnit:"m",seconds:4,restSeconds:120},
 {name:"Easy run",metric:"run-time",sets:1,seconds:300}
]};
const groups=[
 {type:"superset",members:[1,2],rounds:2,transitionSeconds:10,roundRestSeconds:90,finalRestSeconds:30},
 {type:"circuit",members:[3,4,5],rounds:2,transitionSeconds:15,roundRestSeconds:120,finalRestSeconds:0}
];
const custom=[{movementIndex:0,sets:[
 {type:"warm-up",reps:10,load:10,unit:"lb",restSeconds:30},
 {type:"working",repsRange:[5,8],load:30,unit:"lb",restSeconds:120,rpe:8},
 {type:"drop",reps:8,load:20,unit:"lb",restSeconds:0}
]}];
const planned=author.createManualGroupingCandidate(input,groups,custom);
assert.equal(planned.status,"REVIEW_REQUIRED",planned.reason);
let n=0;const idFactory=()=>"compat-"+String(++n).padStart(8,"0");
const time=i=>new Date(Date.UTC(2026,11,22,12,0,i)).toISOString();
const program=records.createPersonalProgramRecord(planned,{name:input.name,createdAt:time(0),idFactory,executionMetricBySourceRow:planned.executionMetricBySourceRow});
const programRow=JSON.stringify({schema:1,programs:[program]});
const key="bfit-personal-programs-v1",historyKey="bfit-personal-session-history-v1";
const a=records.validatePersonalProgramsRow(key,programRow),b=oldRecords.validatePersonalProgramsRow(key,programRow);
assert.deepEqual(a,b);
assert.deepEqual(runner.buildPersonalEngineSessionQueue(program,program.sessions[0]),oldRunner.buildPersonalEngineSessionQueue(b.programs[0],b.programs[0].sessions[0]));
let revision=0,attempts=[];
const verifyHistory=next=>{
 const raw=JSON.stringify({schema:1,attempts:next});
 assert.deepEqual(records.validatePersonalHistoryRow(historyKey,raw,a),oldRecords.validatePersonalHistoryRow(historyKey,raw,b));
};
const store={
 async read(){return clone({status:"ready",programs:[program],attempts,revision});},
 async saveAttempt(_idb,attempt,{expectedRevision}){
  assert.equal(expectedRevision,revision);
  const next=[...attempts.filter(x=>x.id!==attempt.id),clone(attempt)];
  verifyHistory(next);attempts=next;return {ok:true,revision:++revision};
 }
};
const args={store,idb:null,programId:program.id,sessionId:program.sessions[0].id};
let run=await runner.startPersonalEngineSession({...args,idFactory,startedAt:time(0)});
const original=JSON.stringify(program),queue=clone(run.queue);
assert.equal(queue.items.length,14);
function measured(item){
 if(item.measure==="distance-and-time")return {distance:{value:19,unit:item.target.distance.unit},time:{value:4.2,unit:item.target.time.unit}};
 const target=item.target;const actual={value:Array.isArray(target)?target[0]:typeof target==="number"?target:target.value};
 if(target?.unit)actual.unit=target.unit;
 if(item.prescribedLoad)actual.load=clone(item.prescribedLoad);
 return actual;
}
for(let i=0;i<4;i++)await runner.recordPersonalEngineResult(run,measured(run.queue.items[run.state.activeIndex]),{recordedAt:time(i+1)});
const activeBefore=clone(attempts);
run=await oldRunner.restorePersonalEngineSession(args);
assert.equal(run.state.activeIndex,4);assert.deepEqual(run.queue,queue);assert.deepEqual(attempts,activeBefore);
await oldRunner.skipPersonalEngineWorkItem(run,"Synthetic unavailable equipment",{recordedAt:time(5)});
const resumed=await runner.restorePersonalEngineSession(args);
assert.equal(resumed.state.activeIndex,5);assert.deepEqual(resumed.queue,queue);
run=resumed;
for(let i=5;i<queue.items.length;i++)await runner.recordPersonalEngineResult(run,measured(run.queue.items[run.state.activeIndex]),{recordedAt:time(i+1)});
assert.equal(attempts.length,1);assert.equal(attempts[0].status,"completed-with-skips");assert.equal(attempts[0].engineEntries.length,queue.items.length);assert.equal(attempts[0].engineEntries.filter(e=>e.status==="skipped").length,1);
assert.equal(JSON.stringify(program),original);verifyHistory(attempts);
const report={kind:"synthetic-cross-package-record-compatibility",candidateSeal:review.candidateSeal,referenceSeal:pin.seal,workItems:queue.items.length,completed:queue.items.length-1,skipped:1,validatedOnBothReaders:true,resumedInReference:true,resumedInCandidate:true,originalProgramPreserved:true,browserRecoveryQualified:false,releaseAdmission:false,deploy:false};
write(join(root,"record-compatibility.json"),JSON.stringify(report,null,2)+"\n");
console.log("BFIT_PERSONAL_CROSS_PACKAGE_RECORD_COMPATIBILITY_PASS "+JSON.stringify(report));
