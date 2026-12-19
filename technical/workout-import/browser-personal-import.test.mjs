import assert from "node:assert/strict";
import { prepareBrowserPersonalImport, prepareBrowserPersonalImportFromCandidate, savePreparedBrowserPersonalImport } from "./browser-personal-import.mjs";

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

const stale = await savePreparedBrowserPersonalImport(prepared, {
  idb: {}, expectedRevision: 0, inspectAuthority, mutateAuthority
});
assert.equal(stale.ok, false);
assert.equal(stale.status, "REVIEW_REQUIRED");
assert.match(stale.error, /changed/i);

const noMetric = await prepareBrowserPersonalImport(file, {
  name: "No Metric",
  now: "2026-12-15T18:00:00.000Z",
  idFactory: (() => { let n=0; return () => "bfit-nometric-" + String(++n).padStart(8,"0"); })(),
  executionMetricBySourceRow: {},
  approvedSourceRows: [2, 3]
});
assert.equal(noMetric.status, "HOLD");
assert.equal(noMetric.program, null);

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


const universalCell={
  id:"Week 1:r2:c1",locator:{sheet:"Week 1",row:2,column:1,address:"A2"},
  header:"Exercise",raw:"Back squat",rawType:"string",disposition:"mapped",
  reason:null,field:"movement.name",value:"Back squat"
};
const universalCandidate={
  status:"REVIEW_REQUIRED",authority:"none",saveAuthorized:false,executionAuthorized:false,
  candidate:{
    source:{
      kind:"xlsx",provenance:"source-ir-row-and-cell",sourceIrSchema:"bfit-workout-source-ir-v1",
      sourceHash:"a".repeat(64),sourceFileName:"coach.xlsx",importedAt:"2026-12-16T12:00:00.000Z",
      extractor:"xlsx-native-v1",sizeBytes:1200,reviewProjectionSchema:"bfit-workout-review-projection-v1",
      sourceCellAccounting:{sourceRows:1,sourceCells:1,mappedCells:1,noteCells:0,heldCells:0,ignoredCells:0,mappedFieldCounts:{"movement.name":1}},
      originalRows:[{id:"Week 1:r2",kind:"row",locator:{sheet:"Week 1",row:2},disposition:"mapped",reason:null,notes:[]}]
    },
    blankRows:[],
    sessions:[{
      sourceContext:{phase:null,week:null,day:null,date:null},sourceSessionLabel:"Monday AM",dayType:"training",
      sourceRows:[{sourceRow:2,sourceId:"Week 1:r2",cells:[universalCell],dayType:"training"}],
      movements:[{sourceRow:2,name:"Back squat",metric:null,role:null,kind:null,group:null,prescription:{sets:3,reps:5}}]
    }]
  }
};
const universalPrepared=prepareBrowserPersonalImportFromCandidate(universalCandidate,{
  name:"Universal Imported Plan",now:"2026-12-16T12:05:00.000Z",
  idFactory:(()=>{let n=0;return()=>"bfit-universal-"+String(++n).padStart(8,"0");})(),
  executionMetricBySourceRow:{"2":"repetitions"}
});
assert.equal(universalPrepared.status,"READY_FOR_EXPLICIT_SAVE",universalPrepared.reason??"universal candidate preparation failed");
assert.equal(universalPrepared.saveAuthorized,false);
assert.equal(universalPrepared.program.source.importProvenance.sha256,"a".repeat(64));
assert.equal(universalPrepared.program.source.originalRows[0].id,"Week 1:r2");
assert.equal(universalPrepared.program.sessions[0].sourceRows[0].sourceId,"Week 1:r2");
assert.equal(universalPrepared.program.sessions[0].sourceRows[0].cells[0].locator.address,"A2");
const unauthorizedUniversal=prepareBrowserPersonalImportFromCandidate({
  ...universalCandidate,saveAuthorized:true
},{
  name:"Must Hold",idFactory:()=> "bfit-universal-hold-0001",
  executionMetricBySourceRow:{"2":"repetitions"}
});
assert.equal(unauthorizedUniversal.status,"HOLD");

// A nonblank heading can be excluded from execution while its source text and locator survive.
const ignoredRow={sourceRow:3,sourceId:"Week 1:r3",disposition:"ignored",
  source:[{id:"Week 1:r3:c1",locator:{sheet:"Week 1",row:3,column:1,address:"A3"},
    header:"Exercise",raw:"WEEK ONE - LOWER BODY",rawType:"string",disposition:"ignored",
    reason:"Document heading, not a workout movement",field:null,value:null}],
  locator:{sheet:"Week 1",row:3}};
const universalWithIgnoredRow=JSON.parse(JSON.stringify(universalCandidate));
universalWithIgnoredRow.candidate.blankRows=[ignoredRow];
universalWithIgnoredRow.candidate.source.sourceCellAccounting={
  sourceRows:2,sourceCells:2,mappedCells:1,noteCells:0,heldCells:0,ignoredCells:1,
  mappedFieldCounts:{"movement.name":1}};
universalWithIgnoredRow.candidate.source.originalRows.push({
  id:"Week 1:r3",kind:"row",locator:{sheet:"Week 1",row:3},
  disposition:"ignored",reason:"Document heading, not a workout movement",notes:[]});
const preparedWithIgnoredRow=prepareBrowserPersonalImportFromCandidate(universalWithIgnoredRow,{
  name:"Universal Plan With Retained Heading",now:"2026-12-16T12:10:00.000Z",
  idFactory:(()=>{let n=0;return()=>"bfit-universal-ignored-"+String(++n).padStart(8,"0");})(),
  executionMetricBySourceRow:{"2":"repetitions"}});
assert.equal(preparedWithIgnoredRow.status,"READY_FOR_EXPLICIT_SAVE",preparedWithIgnoredRow.reason??"ignored source row should remain provenance-only");
assert.equal(preparedWithIgnoredRow.program.sessions.length,1);
assert.equal(preparedWithIgnoredRow.program.sessions[0].movements.length,1);
assert.equal(preparedWithIgnoredRow.program.source.originalRows.length,2);
assert.equal(preparedWithIgnoredRow.program.source.originalRows[1].disposition,"ignored");
assert.equal(preparedWithIgnoredRow.program.source.originalRows[1].locator.row,3);
assert.equal(preparedWithIgnoredRow.program.source.blankRows.length,1);
assert.equal(preparedWithIgnoredRow.program.source.blankRows[0].dayType,"blank");
assert.equal(preparedWithIgnoredRow.program.source.blankRows[0].cells[0].raw,"WEEK ONE - LOWER BODY");
assert.equal(preparedWithIgnoredRow.program.source.blankRows[0].cells[0].disposition,"ignored");
assert.equal(preparedWithIgnoredRow.saveAuthorized,false);
assert.equal(preparedWithIgnoredRow.executionAuthorized,false);

console.log("PASS browser Personal import preparation, explicit save, readback, stale revision, session correction, incomplete-row recovery and retained ignored source rows");
