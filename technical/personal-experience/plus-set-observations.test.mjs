import assert from "node:assert/strict";
import {summarizeRecordedSets} from "./plus-set-observations.mjs";
const day="2026-12-08",recordedAt=day+"T11:00:00.000Z";
const entry=(reps,load,loadUnit,loadBasis,sideBasis)=>({reps,load,loadUnit,loadBasis,sideBasis,recordedAt});
const attempt=(id,entries,extra={})=>({id,status:"completed",startedAt:day+"T10:00:00.000Z",completedAt:recordedAt,entries,...extra});
// Synthetic observations deliberately mix units, implement/side conventions and unloaded repetitions.
const native=attempt("a",[entry(5,100,"lb","combined","total"),entry(5,40,"kg","combined","total"),entry(6,20,"lb","per-implement","per-side"),entry(8,null,null,null,null)]);
// Include both representations in one fixture to protect typed precedence and prevent double counting.
const typed=attempt("b",[entry(20,50,"lb","combined","total")],{engineEntries:[{status:"completed",recordedAt},{status:"skipped",recordedAt}]});
const input={status:"ready",revision:1,attempts:[native,typed]};
const period={startDay:"2026-12-01",endDay:"2027-01-01"};
const out=summarizeRecordedSets(input,period);
assert.equal(out.status,"ready");assert.equal(out.legacySets,4);assert.equal(out.legacyReps,24);assert.equal(out.typedWorkItems,1);assert.equal(out.typedSkipped,1);
// Exact products protect the recorded load-times-repetitions calculation, including separate original measurement conventions.
assert.equal(out.loadedGroups.length,3);assert.equal(out.loadedGroups.find(g=>g.unit==="kg").recordedLoadTimesRepetitions,200);
assert.equal(out.loadedGroups.find(g=>g.loadBasis==="per-implement").recordedLoadTimesRepetitions,120);
assert.equal(out.loadedGroups.find(g=>g.unit==="lb"&&g.loadBasis==="combined").recordedLoadTimesRepetitions,500);
// Unknown load units are unavailable rather than implicitly converted.
assert.equal(summarizeRecordedSets({...input,attempts:[attempt("a",[entry(5,10,"unknown","combined","total")])]},period).status,"unavailable");
assert.equal(summarizeRecordedSets({...input,status:"missing"},period).status,"unavailable");
// A known empty inventory has no load groups; do not confuse this with an unavailable readback.
assert.equal(summarizeRecordedSets({...input,attempts:[]},period).loadedGroups.length,0);
console.log("Plus set observations: separate typed/legacy, units, load/side basis and unavailable-data handling passed");
