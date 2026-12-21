import assert from "node:assert/strict";
import { prepareBrowserPersonalImport, prepareReviewedPersonalProgramCandidate, prepareApprovedPersonalReviewDraft, savePreparedBrowserPersonalImport } from "./browser-personal-import.mjs";

const bytes = new TextEncoder().encode(
  "id,day,session,exercise,sets,reps\n" +
  "a,Monday,AM,Back squat,3,5\n" +
  "b,Monday,AM,Push-up,2,8"
);
const file = {
  name: "personal-plan.csv",
  size: bytes.byteLength,
  async arrayBuffer() { return bytes.buffer.slice(0); }
};
const idFactory = (() => { let n = 0; return () => "bfit-import-" + String(++n).padStart(8, "0"); })();
const prepared = await prepareBrowserPersonalImport(file, {
  name: "Imported Strength Plan",
  now: "2026-12-15T18:00:00.000Z",
  idFactory,
  executionMetricBySourceRow: { "2": "repetitions", "3": "repetitions" },
  sessionBySourceRow: { "2": "Monday AM", "3": "Monday AM" },
  approvedSourceRows: [2, 3]
});
assert.equal(prepared.status, "READY_FOR_EXPLICIT_SAVE");
assert.equal(prepared.saveAuthorized, false);
assert.equal(prepared.executionAuthorized, false);
assert.equal(prepared.program.sessions.length, 1);
assert.equal(prepared.program.sessions[0].movements.length, 2);
assert.equal(prepared.program.sessions[0].sourceSessionLabel, "Monday AM");
assert.equal(prepared.program.source.kind, "delimited-text");

let snapshot = { schema: 1, revision: 0, quarantined: false, rows: [] };
const clone = x => JSON.parse(JSON.stringify(x));
const inspectAuthority = async () => ({ status: "ready", snapshot: clone(snapshot) });
const mutateAuthority = async (_idb, { expectedRevision, decide }) => {
  if (expectedRevision !== snapshot.revision) {
    return { ok: false, revision: snapshot.revision, error: "Record changed; review again" };
  }
  const map = new Map(snapshot.rows);
  const storage = {
    getItem: key => map.get(key) ?? null,
    setItem: (key, value) => map.set(String(key), String(value)),
    removeItem: key => map.delete(key)
  };
  const result = decide(storage);
  if (!result?.ok) return { ...result, revision: snapshot.revision };
  snapshot = { schema: 1, revision: snapshot.revision + 1, quarantined: false, rows: [...map] };
  return { ...result, revision: snapshot.revision };
};
const noImplicitSave = await savePreparedBrowserPersonalImport(prepared, {
  idb: {}, expectedRevision: 0, inspectAuthority, mutateAuthority
});
assert.equal(noImplicitSave.ok, true);
assert.equal(noImplicitSave.status, "SAVED");
assert.equal(noImplicitSave.readback.programs.length, 1);
assert.equal(noImplicitSave.readback.attempts.length, 0);

const rebasedPrepared = {
  ...prepared,
  program: { ...prepared.program, id: "bfit-import-rebased", name: "Rebased after review" }
};
const rebased = await savePreparedBrowserPersonalImport(rebasedPrepared, {
  idb: {}, expectedRevision: 0, inspectAuthority, mutateAuthority
});
assert.equal(rebased.ok, true);
assert.equal(rebased.status, "SAVED");
assert.equal(rebased.revision, 2);
assert.equal(rebased.readback.programs.length, 2);

const noMetric = await prepareBrowserPersonalImport(file, {
  name: "No Metric",
  now: "2026-12-15T18:00:00.000Z",
  idFactory: (() => { let n=0; return () => "bfit-nometric-" + String(++n).padStart(8,"0"); })(),
  executionMetricBySourceRow: {},
  approvedSourceRows: [2, 3]
});
assert.equal(noMetric.status, "HOLD");
assert.equal(noMetric.program, null);

const partialMetric = await prepareBrowserPersonalImport(file, {
  name: "Partial Metric Map",
  now: "2026-12-15T18:00:00.000Z",
  idFactory: (() => { let n=0; return () => "bfit-partialmetric-" + String(++n).padStart(8,"0"); })(),
  executionMetricBySourceRow: { "2": "repetitions" },
  approvedSourceRows: [2, 3]
});
assert.equal(partialMetric.status, "HOLD");
assert.equal(partialMetric.program, null);

const unassignedBytes = new TextEncoder().encode("exercise,sets,reps\nSquat,3,5");
const unassignedFile = {
  name: "unassigned.csv", size: unassignedBytes.byteLength,
  async arrayBuffer() { return unassignedBytes.buffer.slice(0); }
};
const unassigned = await prepareBrowserPersonalImport(unassignedFile, {
  name: "Unassigned",
  now: "2026-12-15T18:00:00.000Z",
  idFactory: (() => { let n=0; return () => "bfit-unassigned-" + String(++n).padStart(8,"0"); })(),
  executionMetricBySourceRow: { "2": "repetitions" },
  approvedSourceRows: [2]
});
assert.equal(unassigned.status, "HOLD");
assert.equal(unassigned.program, null);
const rowAssigned = await prepareBrowserPersonalImport(unassignedFile, {
  name: "Assigned after review",
  now: "2026-12-15T18:00:00.000Z",
  idFactory: (() => { let n=0; return () => "bfit-rowassigned-" + String(++n).padStart(8,"0"); })(),
  executionMetricBySourceRow: { "2": "repetitions" },
  sessionBySourceRow: { "2": "Monday AM" },
  approvedSourceRows: [2]
});
assert.equal(rowAssigned.status, "READY_FOR_EXPLICIT_SAVE");
assert.equal(rowAssigned.program.sessions.length, 1);
assert.equal(rowAssigned.program.sessions[0].sourceSessionLabel, "Monday AM");
assert.equal(rowAssigned.program.sessions[0].movements[0].name, "Squat");

const incompleteBytes=new TextEncoder().encode("day,session,exercise,sets,reps\nMonday,AM,,3,10");
const incompleteFile={name:"incomplete-movement.csv",size:incompleteBytes.byteLength,async arrayBuffer(){return incompleteBytes.buffer.slice(0);}};
const incompleteUncorrected=await prepareBrowserPersonalImport(incompleteFile,{
  name:"Incomplete source row",now:"2026-12-15T18:00:00.000Z",
  idFactory:(()=>{let n=0;return()=>"bfit-incomplete-"+String(++n).padStart(8,"0");})(),
  executionMetricBySourceRow:{"2":"repetitions"},approvedSourceRows:[2]
});
assert.equal(incompleteUncorrected.status,"HOLD");
const incompleteCorrected=await prepareBrowserPersonalImport(incompleteFile,{
  name:"Corrected source row",now:"2026-12-15T18:00:00.000Z",
  idFactory:(()=>{let n=0;return()=>"bfit-corrected-"+String(++n).padStart(8,"0");})(),
  exerciseBySourceRow:{"2":"Goblet squat"},sessionBySourceRow:{"2":"Monday AM"},
  executionMetricBySourceRow:{"2":"repetitions"},approvedSourceRows:[2]
});
assert.equal(incompleteCorrected.status,"READY_FOR_EXPLICIT_SAVE");
assert.equal(incompleteCorrected.program.sessions[0].sourceSessionLabel,"Monday AM");
assert.equal(incompleteCorrected.program.sessions[0].movements[0].name,"Goblet squat");

const trainingPlanSchedule=Array.from({length:56},(_,i)=>({
  sourceRow:5000+i,date:new Date(Date.UTC(2027,0,4+i)).toISOString().slice(0,10),
  day:"Day "+(i+1),trainingWeek:"Week "+(Math.floor(i/7)+1),phase:"Phase 1",
  plannedMainSession:i===0?"Strength":"Rest",plannedMobility:"Hip PM",
  footballStudy:null,guardrail:"Keep quality high",source:[]
}));
const trainingPlanCandidate={
  status:"REVIEW_REQUIRED",authority:"none",saveAuthorized:false,executionAuthorized:false,
  candidate:{
    version:"bfit-program-contract-candidate-v1",name:"Training Plan bridge test",
    source:{kind:"xlsx",mode:"prescription",provenance:"source-row-and-cell",notes:[],trainingPlan:{
      schema:1,scheduleSemantics:"planned-prescription-only",schedule:trainingPlanSchedule,
      nonExecutableRows:[{sourceRow:101,date:"2027-01-04",order:2,kind:"coaching-instruction",disposition:"preserved-coaching-source",section:"Main",label:"Keep reps crisp",prescriptionText:null,keyCue:null,purpose:"Coaching instruction"}]
    }},
    sessions:[{
      sourceContext:{phase:"Phase 1",week:"Week 1",day:"Day 1",date:"2027-01-04"},
      sourceSessionLabel:"Strength",dayType:"training",
      sourceRows:[
        {sourceRow:100,sourceId:null,cells:[{column:1,header:"exercise",raw:"Back squat"}],dayType:"training"},
        {sourceRow:101,sourceId:null,cells:[{column:2,header:"cue",raw:"Keep reps crisp"}],dayType:"training"}
      ],
      movements:[{sourceRow:100,order:0,name:"Back squat",metric:null,role:"main",kind:"strength",pairingGroup:null,prescription:{sets:3,reps:5}}]
    }],
    blankRows:[],requiresNativeCompatibilityReview:true,nativeIdsAllocated:false,assignment:null,execution:null
  }
};
const trainingPlanPrepared=prepareReviewedPersonalProgramCandidate(trainingPlanCandidate,{
  name:"Training Plan bridge test",now:"2026-12-15T18:00:00.000Z",
  idFactory:(()=>{let n=0;return()=>"bfit-training-plan-"+String(++n).padStart(8,"0");})(),
  executionMetricBySourceRow:{"100":"repetitions"}
});
assert.equal(trainingPlanPrepared.status,"READY_FOR_EXPLICIT_SAVE");
assert.equal(trainingPlanPrepared.saveAuthorized,false);
assert.equal(trainingPlanPrepared.executionAuthorized,false);
assert.equal(trainingPlanPrepared.program.source.trainingPlan.schedule.length,56);
assert.equal(trainingPlanPrepared.program.source.trainingPlan.nonExecutableRows[0].sourceRow,101);
const trainingPlanSaved=await savePreparedBrowserPersonalImport(trainingPlanPrepared,{
  idb:{},expectedRevision:1,inspectAuthority,mutateAuthority
});
assert.equal(trainingPlanSaved.ok,true);
assert.equal(trainingPlanSaved.readback.programs.length,3);
assert.equal(trainingPlanSaved.readback.programs[2].source.trainingPlan.schedule.length,56);
assert.equal(trainingPlanSaved.readback.programs[2].source.trainingPlan.nonExecutableRows[0].sourceRow,101);

// A successful write response and matching program ID are insufficient if the
// subsequent local read returns a truncated or altered imported record.
let readbackInspection=0;
const alteredProgram={...prepared.program,name:"Truncated readback"};
const mismatchedReadback=await savePreparedBrowserPersonalImport(prepared,{
  idb:{},expectedRevision:0,
  inspectAuthority:async()=>{
    readbackInspection++;
    return {status:"ready",snapshot:readbackInspection===1
      ?{schema:1,revision:0,quarantined:false,rows:[]}
      :{schema:1,revision:1,quarantined:false,rows:[
        ["bfit-personal-programs-v1",JSON.stringify({schema:1,programs:[alteredProgram]})],
        ["bfit-personal-session-history-v1",JSON.stringify({schema:1,attempts:[]})]
      ]}};
  },
  mutateAuthority:async()=>({ok:true,revision:1,programId:prepared.program.id})
});
assert.equal(mismatchedReadback.ok,false);
assert.equal(mismatchedReadback.status,"REVIEW_REQUIRED");
assert.match(mismatchedReadback.error,/complete reviewed program/);

// JSON object key order is not meaningful. A valid authority readback with the
// same full record in a different key order must still confirm the save.
const reverseKeys=value=>{
  if(Array.isArray(value))return value.map(reverseKeys);
  if(value&&typeof value==="object"){
    return Object.fromEntries(Object.keys(value).reverse().map(key=>[key,reverseKeys(value[key])]));
  }
  return value;
};
let reorderedInspection=0;
const reorderedReadback=await savePreparedBrowserPersonalImport(prepared,{
  idb:{},expectedRevision:0,
  inspectAuthority:async()=>{
    reorderedInspection++;
    const rows=reorderedInspection===1?[]:[
      ["bfit-personal-programs-v1",JSON.stringify({schema:1,programs:[reverseKeys(prepared.program)]})],
      ["bfit-personal-session-history-v1",JSON.stringify({schema:1,attempts:[]})]
    ];
    return {status:"ready",snapshot:{schema:1,revision:reorderedInspection===1?0:1,quarantined:false,rows}};
  },
  mutateAuthority:async(_idb,{decide})=>{
    const map=new Map();
    const storage={getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,String(value)),removeItem:key=>map.delete(key)};
    const result=decide(storage);
    return {...result,revision:1};
  }
});
assert.equal(reorderedReadback.ok,true);
assert.equal(reorderedReadback.status,"SAVED");

const compositeRow={
  sourceRow:2,exercise:"Monday combined workout block",kind:"other",metric:null,
  prescription:{protocol:"AM: strength block / PM: conditioning block"},
  reviewIssues:[{code:"SESSION_DESCRIPTION_REQUIRES_COACH_REVIEW",severity:"hold"}],
  sourceDetails:{additionalFields:{sourceKind:"docx-weekly-matrix"}}
};
const compositeDraft={sessions:[{sourceSessionLabel:"Week 1 / Monday",sourceRows:[compositeRow],movements:[compositeRow]}],unassignedRows:[]};
const compositeBlocked=prepareApprovedPersonalReviewDraft(compositeDraft,{approvedSourceRows:[2]});
assert.equal(compositeBlocked.status,"HOLD");
const compositeAccepted=prepareApprovedPersonalReviewDraft(compositeDraft,{approvedSourceRows:[2],manualBlockAcceptedSourceRows:[2]});
assert.equal(compositeAccepted.status,"REVIEW_REQUIRED");
assert.equal(compositeAccepted.reviewDraft.sessions[0].sourceRows[0].reviewIssues.length,0);
assert.equal(compositeAccepted.reviewDraft.sessions[0].movements[0].reviewIssues.length,0);
assert.equal(compositeAccepted.reviewDraft.sessions[0].movements[0].sourceDetails.additionalFields.manualBlockAcceptedAsWorkoutBlock,true);
const compositeOtherIssue=prepareApprovedPersonalReviewDraft({
  sessions:[{sourceRows:[{...compositeRow,reviewIssues:[...compositeRow.reviewIssues,{code:"MISSING_EXERCISE",severity:"hold"}]}],movements:[{...compositeRow,reviewIssues:[...compositeRow.reviewIssues,{code:"MISSING_EXERCISE",severity:"hold"}]}]}],
  unassignedRows:[]
},{approvedSourceRows:[2],manualBlockAcceptedSourceRows:[2]});
assert.equal(compositeOtherIssue.status,"HOLD");
const compositeWrongRow=prepareApprovedPersonalReviewDraft(compositeDraft,{approvedSourceRows:[2],manualBlockAcceptedSourceRows:[3]});
assert.equal(compositeWrongRow.status,"HOLD");

console.log("PASS browser Personal import preparation, explicit save, readback, stale revision, session correction, incomplete-row recovery and explicit composite-block acceptance");
