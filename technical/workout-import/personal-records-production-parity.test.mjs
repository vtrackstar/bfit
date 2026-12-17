import assert from "node:assert/strict";
import * as production from "./personal-records.mjs";
import * as candidate from "./personal-records-candidate.mjs";

const timestamp="2026-12-17T12:00:00.000Z";
const program={
  schema:1,id:"program_0001",name:"Test imported program",
  createdAt:timestamp,updatedAt:timestamp,
  source:{kind:"manual",sourceRowCount:1,blankRows:[],notes:[]},
  sessions:[{
    id:"session_0001",order:0,
    sourceContext:{phase:null,week:null,day:null,date:null},
    sourceSessionLabel:"Monday AM",dayType:"training",
    sourceRows:[{sourceRow:2,sourceId:null,cells:[],dayType:"training"}],
    movements:[{
      id:"movement_0001",sourceRow:2,order:0,name:"Back squat",
      sourceMetric:"reps",executionMetric:"repetitions",
      target:{
        sets:{min:2,max:2},reps:{min:5,max:5},metric:"repetitions",
        rest:null,tempo:null,load:null,loadBasis:null,sideBasis:null
      }
    }]
  }]
};
const programs={schema:1,programs:[program]};
const history={schema:1,attempts:[]};
const programRaw=JSON.stringify(programs),historyRaw=JSON.stringify(history);

for(const validator of [production,candidate]){
  assert.deepEqual(validator.validatePersonalProgramRecord(program),program);
  assert.deepEqual(validator.validatePersonalProgramsRow("bfit-personal-programs-v1",programRaw),programs);
  assert.deepEqual(validator.validatePersonalHistoryRow("bfit-personal-session-history-v1",historyRaw,programs),history);
  assert.throws(()=>validator.validatePersonalProgramsRow("bfit-personal-programs-v1","{"));
  assert.throws(()=>validator.validatePersonalHistoryRow("bfit-personal-session-history-v1",JSON.stringify({
    schema:1,attempts:[{
      id:"attempt_0001",programId:"missing_0001",sessionId:"missing_0001",
      startedAt:timestamp,completedAt:null,status:"active",entries:[],skipped:[],remainingMovementIds:[]
    }]
  }),programs));
  const invalid={...program,name:""};
  assert.throws(()=>validator.validatePersonalProgramRecord(invalid));
}
assert.equal(production.validatePersonalProgramRecord.toString(),candidate.validatePersonalProgramRecord.toString());
assert.equal(production.validatePersonalProgramsRow.toString(),candidate.validatePersonalProgramsRow.toString());
assert.equal(production.validatePersonalHistoryRow.toString(),candidate.validatePersonalHistoryRow.toString());
console.log("PASS production-owned Personal record validators match candidate schema and reject invalid rows");
