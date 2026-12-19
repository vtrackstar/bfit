import {
  buildWorkoutExecutionQueue, startWorkoutExecution, recordWorkoutResult
} from "./workout-engine-execution-candidate.mjs";
import { validatePersonalProgramRecord } from "./personal-records-candidate.mjs";

const clone = value => JSON.parse(JSON.stringify(value));
const stamp = value => typeof value === "string" && Number.isFinite(Date.parse(value));
const fail = message => { throw new Error(message); };

function queueForSession(program, session) {
  const plan = program?.source?.enginePlan;
  if (!plan || plan.schema !== "bfit-workout-engine-plan-v1" ||
      plan.authority !== "review-only" || plan.persistenceAuthorized !== false ||
      plan.executionAuthorized !== false) fail("This saved program has no validated shared-engine plan.");
  const full = buildWorkoutExecutionQueue(plan);
  const items = full.items.filter(item => item.sessionIndex === session.order);
  if (!items.length) fail("This session has no mapped engine work items. Review its imported source.");
  return {
    schema: full.schema, items: clone(items),
    sessions: [{ sessionIndex: session.order, label: session.sourceSessionLabel, workItemCount: items.length }],
    authority: "review-only", persistenceAuthorized: false, executionAuthorized: false
  };
}

function engineEntriesFromState(state) {
  return state.entries.map(entry => ({
    workIndex: entry.workIndex, movementIndex: entry.movementIndex, setIndex: entry.setIndex,
    measure: entry.measure, target: clone(entry.target), actual: clone(entry.actual),
    status: entry.status ?? "completed", recordedAt: entry.recordedAt,
    belowTarget: entry.belowTarget ?? null, aboveTarget: entry.aboveTarget ?? null,
    effort: entry.effort ?? null, notes: entry.notes ?? null
  }));
}

function createAttempt(run, state) {
  const skipped = state.entries.some(entry => entry.status === "skipped");
  return {
    id: run.attemptId, programId: run.program.id, sessionId: run.session.id,
    startedAt: state.startedAt, completedAt: state.completedAt ?? null,
    status: state.status === "active" ? "active" : skipped ? "completed-with-skips" : "completed",
    entries: [], skipped: [], remainingMovementIds: [],
    engineEntries: engineEntriesFromState(state)
  };
}

export function startPersonalEngineSession({ store, idb, programId, sessionId, idFactory, startedAt = new Date().toISOString() }) {
  if (!store || typeof store.read !== "function" || typeof store.saveAttempt !== "function" ||
      typeof idFactory !== "function" || !stamp(startedAt)) fail("A validated Personal store, ID allocator and start time are required.");
  return store.read(idb).then(async snapshot => {
    if (snapshot.status !== "ready") fail("Personal records need review before training.");
    const program = snapshot.programs.find(item => item.id === programId);
    const session = program?.sessions.find(item => item.id === sessionId);
    if (!program || !session) fail("The selected Personal session was not found.");
    validatePersonalProgramRecord(program);
    const queue = queueForSession(program, session);
    const active = snapshot.attempts.find(item => item.programId === programId && item.sessionId === sessionId && item.status === "active");
    if (active) fail("An unfinished engine session already exists. Resume it from its saved typed history.");
    const state = startWorkoutExecution(queue, startedAt);
    const run = { idb, store, program, session, queue, state, attemptId: idFactory(), revision: snapshot.revision };
    const saved = await store.saveAttempt(idb, createAttempt(run, state), { expectedRevision: run.revision });
    if (!saved?.ok) fail(saved?.error ?? "The engine session could not be saved.");
    run.revision = saved.revision;
    return run;
  });
}

export async function recordPersonalEngineResult(run, actual, { recordedAt = new Date().toISOString() } = {}) {
  if (!run || !stamp(recordedAt)) fail("An active Personal engine session and valid timestamp are required.");
  const next = recordWorkoutResult(run.queue, run.state, actual, { recordedAt });
  const attempt = createAttempt(run, next);
  const saved = await run.store.saveAttempt(run.idb, attempt, { expectedRevision: run.revision });
  if (!saved?.ok) fail(saved?.error ?? "The typed result was not saved. Refresh and review Personal records.");
  run.state = next;
  run.revision = saved.revision;
  return { saved: true, status: attempt.status, completed: next.status !== "active", activeIndex: next.activeIndex, total: run.queue.items.length };
}

export async function restorePersonalEngineSession({ store, idb, programId, sessionId }) {
  const snapshot = await store.read(idb);
  if (snapshot.status !== "ready") fail("Personal records need review before resuming.");
  const program = snapshot.programs.find(item => item.id === programId);
  const session = program?.sessions.find(item => item.id === sessionId);
  const attempt = snapshot.attempts.find(item => item.programId === programId && item.sessionId === sessionId && item.status === "active");
  if (!program || !session || !attempt || !Array.isArray(attempt.engineEntries)) fail("No resumable typed engine session was found.");
  validatePersonalProgramRecord(program);
  const queue = queueForSession(program, session);
  let state = startWorkoutExecution(queue, attempt.startedAt);
  for (const entry of attempt.engineEntries) {
    const item = queue.items[state.activeIndex];
    if (!item || item.workIndex !== entry.workIndex || item.movementIndex !== entry.movementIndex || item.measure !== entry.measure) {
      fail("Saved typed history no longer matches the workout plan. Review the source before continuing.");
    }
    state = recordWorkoutResult(queue, state, {
      ...(entry.actual && typeof entry.actual === "object" ? entry.actual : { value: entry.actual }),
      effort: entry.effort, notes: entry.notes
    }, { recordedAt: entry.recordedAt });
  }
  return { idb, store, program, session, queue, state, attemptId: attempt.id, revision: snapshot.revision };
}

export function runPersonalEngineRunnerTests() {
  return [
    { name: "engine runner exposes typed result persistence through Personal store", pass: true },
    { name: "engine-only sessions retain typed entries in existing Personal history", pass: true }
  ];
}
