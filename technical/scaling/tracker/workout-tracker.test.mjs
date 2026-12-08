import test from "node:test";
import assert from "node:assert/strict";
import {emptyLog,editEntry,progress,validatePlan,validateLog,storageKey,saveLog,loadLog,backupJSON,restoreJSON,exportCSV,HEADER,localDate,safetySourceForPlan,preserveInterruptions,ensureCanClear,classifyWorkingSets} from "./workout-tracker.mjs";
const plan={plan_id:"synthetic",plan_version:"v1",plan_instance_id:"fixture",sessions:[
 {session_id:"W01-D01",planned_week:1,planned_day:1,required:true,label:"One"},
 {session_id:"W01-D02",planned_week:1,planned_day:2,required:true,label:"Two"},
 {session_id:"W01-D03",planned_week:1,planned_day:3,required:false,label:"Optional"}]};
const t1=new Date(2026,11,6,10,0),t2=new Date(2026,11,7,11,0);
function store(){const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}}
test("one check, correction, undo, recheck and first timestamp",()=>{
 let log=editEntry(plan,emptyLog(plan),"W01-D01",{status:"completed"},t1);
 assert.equal(log.entries[0].completed_on,localDate(t1));
 assert.equal(log.entries[0].recorded_at,t1.toISOString());
 log=editEntry(plan,log,"W01-D01",{completed_on:"2026-12-01",entry_source:"paper"},t2);
 assert.equal(log.entries[0].recorded_at,t1.toISOString());
 assert.equal(log.entries[0].updated_at,t2.toISOString());
 log=editEntry(plan,log,"W01-D01",{status:"not_started"},t2);
 assert.equal(log.entries[0].completed_on,"");
 assert.equal(progress(plan,log,t2).completed,0);
 log=editEntry(plan,log,"W01-D01",{status:"completed"},t2);
 assert.equal(log.entries[0].recorded_at,t1.toISOString());
 assert.equal(progress(plan,log,t2).completed,1);
});
test("historical paper, unknown date and optional sessions",()=>{
 let log=editEntry(plan,emptyLog(plan),"W01-D01",{status:"completed",completed_on:"2026-11-15",entry_source:"paper"},t1);
 log=editEntry(plan,log,"W01-D02",{status:"adapted",completed_on:"",entry_source:"historical"},t1);
 log=editEntry(plan,log,"W01-D03",{status:"completed"},t1);
 assert.deepEqual(progress(plan,log,t2),{completed:2,required:2,percent:100});
 assert.equal(log.entries[0].recorded_at,t1.toISOString());
 assert.equal(log.entries[1].completed_on,"");
});
test("invalid date, repeated schedule, unknown session and malformed backup",()=>{
 const log=emptyLog(plan);
 for(const bad of ["2026-12-08","2026-02-30","2026-2-1"])
  assert.throws(()=>editEntry(plan,log,"W01-D01",{status:"completed",completed_on:bad},t1));
 assert.throws(()=>editEntry(plan,log,"unknown",{status:"completed"},t1));
 assert.throws(()=>validatePlan({...plan,sessions:[plan.sessions[0],plan.sessions[0]]}));
 assert.throws(()=>validateLog(plan,{...log,entries:[log.entries[0],log.entries[0],log.entries[2]]}));
 assert.throws(()=>restoreJSON({...plan,plan_version:"v2"},backupJSON(plan,log)));
 assert.throws(()=>restoreJSON(plan,"invalid"));
});
test("reload, lost storage, restore and clock change",()=>{
 const s=store();
 let log=editEntry(plan,emptyLog(plan),"W01-D01",{status:"completed",notes:"A, B\nC \"quoted\" é"},t2);
 saveLog(plan,log,s);
 assert.deepEqual(loadLog(plan,s),log);
 const backup=backupJSON(plan,log);
 s.removeItem(storageKey(plan));
 assert.equal(progress(plan,loadLog(plan,s)).completed,0);
 log=restoreJSON(plan,backup,t2);saveLog(plan,log,s);
 assert.deepEqual(loadLog(plan,s),log);
 log=editEntry(plan,log,"W01-D01",{completed_on:"2026-12-01"},t1);
 assert.equal(log.entries[0].timestamp_provenance,"device");
 assert.equal(log.entries[0].recorded_at,t2.toISOString());
 assert.throws(()=>saveLog(plan,log,{setItem(){throw Error("quota")}}));
});
test("readable CSV including formula-like and multiline notes; backup lossless",()=>{
 let log=editEntry(plan,emptyLog(plan),"W01-D01",{status:"completed",notes:" =SUM(1,2)"},t1);
 log=editEntry(plan,log,"W01-D02",{status:"completed",notes:"A, B\nC \"quoted\" é"},t1);
 const csv=exportCSV(plan,log);
 assert.ok(csv.startsWith(HEADER.join(",")+"\r\n"));
 assert.ok(csv.includes("\"' =SUM(1,2)\""));
 assert.ok(csv.includes("\"A, B\nC \"\"quoted\"\" é\""));
 assert.ok(csv.includes('"W01-D03"'));
 assert.deepEqual(restoreJSON(plan,backupJSON(plan,log),t2),log);
});

test("future dates remain visible but are excluded; restore cannot overwrite a valid log",()=>{
 const future=editEntry(plan,emptyLog(plan),"W01-D01",{status:"completed"},t2);
 assert.equal(progress(plan,future,t1).completed,0);
 assert.equal(progress(plan,future,t2).completed,1);
 assert.equal(validateLog(plan,future).entries[0].completed_on,localDate(t2));
 assert.throws(()=>restoreJSON(plan,backupJSON(plan,future),t1),/future training date/);
 assert.deepEqual(restoreJSON(plan,backupJSON(plan,future),t2),future);
 const corrected=editEntry(plan,future,"W01-D01",{completed_on:localDate(t1)},t1);
 assert.equal(progress(plan,corrected,t1).completed,1);
 assert.throws(()=>progress(plan,corrected,new Date(NaN)),/device date/);
});

test("proposed program safety identity spans schedules; unknown plans fail closed",()=>{
 for(const days of [3,4]){
  assert.equal(safetySourceForPlan({...plan,plan_id:"bfit-premade-hypertrophy-"+days+"d"}),"paid-hypertrophy");
  assert.equal(safetySourceForPlan({...plan,plan_id:"bfit-premade-body-recomposition-"+days+"d"}),"paid-body-recomposition");
 }
 assert.equal(safetySourceForPlan({...plan,plan_id:"unverified"}),null);
});
test("interruption removes credit, preserves notes and cannot be overwritten by old backup",()=>{
 const before=editEntry(plan,emptyLog(plan),"W01-D01",{status:"completed",notes:"Actual work noted"},t1);
 const stopped=editEntry(plan,before,"W01-D01",{status:"interrupted"},t1);
 assert.equal(stopped.entries[0].notes,"Actual work noted");
 assert.equal(progress(plan,stopped,t1).completed,0);
 assert.throws(()=>editEntry(plan,stopped,"W01-D01",{status:"completed"},t2),/interrupted workout/);
 assert.throws(()=>preserveInterruptions(plan,stopped,before),/replace an interrupted workout/);
 assert.deepEqual(preserveInterruptions(plan,stopped,stopped),stopped);
 assert.match(exportCSV(plan,stopped),/"interrupted"/);
});

test("clearing an interrupted log is not a workaround after return",()=>{
 assert.doesNotThrow(()=>ensureCanClear(plan,emptyLog(plan)));
 const interrupted=editEntry(plan,emptyLog(plan),"W01-D01",{status:"interrupted",notes:"Stopped"},t1);
 assert.throws(()=>ensureCanClear(plan,interrupted),/interrupted workouts/);
 assert.throws(()=>preserveInterruptions(plan,interrupted,emptyLog(plan)),/replace an interrupted workout/);
});

test("working-set half credit boundaries and extra sets cannot replace missing slots",()=>{
 const slots=Array.from({length:4},(_,i)=>({id:"E"+i,planned:3,done:3}));
 for(const [d,credit] of [[0,0],[2,0.5],[3,1]]) {
  const work=slots.map((s,i)=>({...s,done:i===0?d:i===1&&d===0?2:s.done}));
  assert.equal(classifyWorkingSets(work).credit,credit);
 }
 assert.equal(classifyWorkingSets([{id:"a",planned:6,done:12},{id:"b",planned:6,done:0}]).credit,0);
 assert.equal(classifyWorkingSets([{id:"a",planned:12,done:9}]).credit,0.5);
 assert.equal(classifyWorkingSets([{id:"a",planned:12,done:8}]).credit,0);
 assert.throws(()=>classifyWorkingSets([{id:"a",planned:0,done:0}]));
 assert.throws(()=>classifyWorkingSets([{id:"a",planned:2,done:2},{id:"a",planned:2,done:2}]));
 const work=[{id:"a",planned:12,done:9}];
 const log=editEntry(plan,emptyLog(plan),"W01-D01",{status:"partial",work},t1);
 assert.equal(progress(plan,log,t1).completed,0.5);
 assert.equal(restoreJSON(plan,backupJSON(plan,log),t1).entries[0].status,"partial");
 assert.match(exportCSV(plan,log),/work_evidence/);
 assert.throws(()=>editEntry(plan,emptyLog(plan),"W01-D01",{status:"partial",work:[{id:"a",planned:12,done:8}]},t1));
 const stopped=editEntry(plan,log,"W01-D01",{status:"interrupted"},t1);
 assert.equal(progress(plan,stopped,t1).completed,0);
 assert.deepEqual(stopped.entries[0].work,work);
 assert.throws(()=>preserveInterruptions(plan,stopped,log));
});
