import assert from "node:assert/strict";
import { prepareBrowserPersonalImport, savePreparedBrowserPersonalImport } from "./browser-personal-import.mjs";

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

console.log("PASS browser Personal import preparation, explicit save, readback, stale revision, session correction and incomplete-row recovery");
