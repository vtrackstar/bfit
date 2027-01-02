import assert from "node:assert/strict";
import { previewImport } from "./preview-delimited.mjs";
import { assembleReviewDraft } from "./assemble-review-draft.mjs";
import { createProgramContractCandidate } from "./program-contract-candidate.mjs";
import { createPersonalProgramRecord, validatePersonalHistoryRecord } from "./personal-records-candidate.mjs";
import { createPersonalWorkoutBridge, prepareSavedPersonalSession } from "./personal-workout-bridge-candidate.mjs";

// Use synthetic imported rows to protect the actual review-to-saved-program-to-runner pathway.
const csv = [
  "phase,week,day,session,exercise,sets,reps,load,load unit,load basis,side basis",
  "Prep,1,Monday,AM,Squat,2,5,100,lb,combined,total",
  "Prep,1,Monday,AM,Push-up,2,8,,,,"
].join("\n");
const parsed = previewImport(csv);
assert.equal(parsed.issues.length, 0);
const assembled = assembleReviewDraft(parsed);
const candidate = createProgramContractCandidate(assembled.draft, { name: "Bridge test" });
const now = "2026-12-15T20:00:00.000Z";
let id = 0;
const idFactory = () => "bridge-test-" + String(++id).padStart(8, "0");
const program = createPersonalProgramRecord(candidate, {
  name: "Bridge test", createdAt: now, idFactory,
  executionMetricBySourceRow: { "2": "loaded-repetitions", "3": "repetitions" }
});
const prepared = prepareSavedPersonalSession(program.sessions[0]);
assert.equal(prepared.status, "READY_FOR_RUNNER_REVIEW");
assert.equal(prepared.plan.movements[0].target.metric, "loaded-repetitions");
assert.equal(prepared.plan.movements[1].target.metric, "repetitions");

let revision = 0;
let attempts = [];
// This isolated revisioned store validates attempt records but is not a real browser storage durability test.
const store = {
  async read() { return { status: "ready", revision, programs: [program], attempts: structuredClone(attempts) }; },
  async saveAttempt(_idb, attempt, { expectedRevision }) {
    if (expectedRevision !== revision) return { ok: false, revision, error: "Record changed; review again" };
    const next = { schema: 1, attempts: [...attempts.filter(a => a.id !== attempt.id), structuredClone(attempt)] };
    validatePersonalHistoryRecord(next, { schema: 1, programs: [program] });
    attempts = next.attempts;
    revision++;
    return { ok: true, revision, attemptId: attempt.id };
  }
};
const bridge = createPersonalWorkoutBridge({ store, idFactory });
const run = await bridge.start(null, program.id, program.sessions[0].id, { startedAt: now });
assert.equal(run.state.status, "active");
assert.equal(attempts[0].status, "active");
await bridge.recordSet(run, { reps: 5, load: 100, loadUnit: "lb", loadBasis: "combined", sideBasis: "total" }, { recordedAt: now });
assert.equal(attempts[0].entries.length, 1);
assert.equal(attempts[0].entries[0].movementId, program.sessions[0].movements[0].id);
// Resume must preserve attempt identity, prior set history and the next cursor position without creating a second attempt.
const resumed = await bridge.start(null, program.id, program.sessions[0].id, { startedAt: now });
assert.equal(resumed.attemptId, run.attemptId);
assert.equal(resumed.state.activeMovementIndex, 0);
assert.equal(resumed.state.activeSetIndex, 1);
assert.equal(attempts.length, 1);
await bridge.recordSet(resumed, { reps: 5, load: 100, loadUnit: "lb", loadBasis: "combined", sideBasis: "total" }, { recordedAt: now });
await bridge.recordSet(resumed, { reps: 8 }, { recordedAt: now });
await bridge.recordSet(resumed, { reps: 8 }, { recordedAt: now });
assert.equal(resumed.state.status, "completed");
assert.equal(attempts[0].status, "completed");
assert.ok(attempts[0].completedAt);
assert.equal(attempts[0].entries.length, 4);
assert.equal(attempts.length, 1);

// A repetitions-only session exercises restoration without assuming that every observation contains load metadata.
const repsOnlyCsv = ["id,day,session,exercise,sets,reps", "1,Monday,AM,Squat,3,5"].join(String.fromCharCode(10));
const repsOnlyCandidate = createProgramContractCandidate(assembleReviewDraft(previewImport(repsOnlyCsv)).draft, { name: "Rep-only resume" });
const repsOnlyProgram = createPersonalProgramRecord(repsOnlyCandidate, {
  name: "Rep-only resume", createdAt: now, idFactory, executionMetricBySourceRow: { "2": "repetitions" }
});
let revision2 = 0, attempts2 = [];
const store2 = {
  async read() { return { status: "ready", revision: revision2, programs: [repsOnlyProgram], attempts: structuredClone(attempts2) }; },
  async saveAttempt(_idb, attempt, { expectedRevision }) {
    if (expectedRevision !== revision2) return { ok: false, revision: revision2, error: "Record changed; review again" };
    attempts2 = [...attempts2.filter(a => a.id !== attempt.id), structuredClone(attempt)];
    validatePersonalHistoryRecord({ schema: 1, attempts: attempts2 }, { schema: 1, programs: [repsOnlyProgram] });
    revision2++;
    return { ok: true, revision: revision2, attemptId: attempt.id };
  }
};
const bridge2 = createPersonalWorkoutBridge({ store: store2, idFactory });
const firstRun = await bridge2.start(null, repsOnlyProgram.id, repsOnlyProgram.sessions[0].id, { startedAt: now });
await bridge2.recordSet(firstRun, { reps: 5 }, { recordedAt: now });
const resumedRun = await bridge2.start(null, repsOnlyProgram.id, repsOnlyProgram.sessions[0].id, { startedAt: now });
assert.equal(resumedRun.attemptId, firstRun.attemptId);
assert.equal(resumedRun.state.activeMovementIndex, 0);
assert.equal(resumedRun.state.activeSetIndex, 1);
assert.equal(attempts2.length, 1);
console.log("PASS rep-only saved Personal program -> per-set history -> reload resume");
console.log("PASS saved Personal program -> native runner -> per-set local history -> clean completion");
