import {
  prepareNativeSession, startSessionRun, recordSet, skipCurrentSet,
  finishCurrentMovement, finishSessionRun
} from "./native-session-runner-candidate.mjs";
import { createPersonalAttemptRecord } from "./personal-records-candidate.mjs";

const clone = value => JSON.parse(JSON.stringify(value));
const range = value => {
  if (!value || !Number.isSafeInteger(value.min) || !Number.isSafeInteger(value.max)) {
    throw new Error("Saved target range is invalid.");
  }
  return value.min === value.max ? value.min : [value.min, value.max];
};

// Saved records are the canonical program shape. Rebuild the runner's typed
// input from that shape; never infer execution metrics from exercise names.
export function prepareSavedPersonalSession(session) {
  if (!session || session.dayType !== "training" || !Array.isArray(session.movements)) {
    return { status: "HOLD", reason: "Choose a saved training session.", plan: null };
  }
  const source = {
    dayType: "training",
    sourceSessionLabel: session.sourceSessionLabel ?? null,
    sourceContext: clone(session.sourceContext ?? {}),
    movements: session.movements.map(m => ({
      sourceRow: m.sourceRow,
      name: m.name,
      metric: m.sourceMetric,
      executionMetric: m.executionMetric,
      prescription: {
        sets: range(m.target?.sets),
        reps: range(m.target?.reps),
        load: m.target?.load ?? undefined,
        loadBasis: m.target?.loadBasis ?? undefined,
        sideBasis: m.target?.sideBasis ?? undefined,
        rest: m.target?.rest ?? undefined,
        tempo: m.target?.tempo ?? undefined
      }
    }))
  };
  return prepareNativeSession(source);
}

export function createPersonalWorkoutBridge({ store, idFactory }) {
  if (!store || typeof store.read !== "function" || typeof store.saveAttempt !== "function" ||
      typeof idFactory !== "function") throw new Error("A validated Personal store and ID allocator are required");

  async function start(idb, programId, sessionId, { startedAt } = {}) {
    const snapshot = await store.read(idb);
    if (snapshot.status !== "ready") throw new Error("Personal records need review before training.");
    const program = snapshot.programs.find(p => p.id === programId);
    const session = program?.sessions.find(s => s.id === sessionId);
    if (!program || !session) throw new Error("The selected Personal session was not found.");
    const prepared = prepareSavedPersonalSession(session);
    if (prepared.status !== "READY_FOR_RUNNER_REVIEW") throw new Error(prepared.reason ?? "Session needs review.");
    const state = startSessionRun(prepared.plan, { startedAt });
    const run = { idb, program: clone(program), session: clone(session), plan: prepared.plan,
      state, attemptId: idFactory(), revision: snapshot.revision };
    await persist(run, state);
    return run;
  }

  async function persist(run, nextState) {
    const attempt = createPersonalAttemptRecord(run.program, run.session.id, nextState, {
      attemptId: run.attemptId, idFactory
    });
    const saved = await store.saveAttempt(run.idb, attempt, { expectedRevision: run.revision });
    if (!saved?.ok) throw new Error(saved?.error ?? "Session history was not saved. Reopen Personal and review records.");
    run.state = nextState;
    run.revision = saved.revision;
    return { saved: true, revision: run.revision, status: attempt.status, attemptId: run.attemptId };
  }

  function terminal(state, timestamp) {
    return state.status === "completed" ? finishSessionRun(state, currentPlan, timestamp) : state;
  }

  async function apply(run, transition, timestamp) {
    if (!run || !run.plan || !run.state) throw new Error("Start a Personal session before recording work.");
    const next = transition(run.state, run.plan);
    const finalized = next.status === "completed" ? finishSessionRun(next, run.plan, timestamp) : next;
    return persist(run, finalized);
  }

  return Object.freeze({
    start,
    recordSet(run, actual, { recordedAt } = {}) {
      return apply(run, (state, plan) => recordSet(state, plan, actual, { recordedAt }), recordedAt);
    },
    skipCurrentSet(run, reason, { recordedAt } = {}) {
      return apply(run, (state, plan) => skipCurrentSet(state, plan, reason, { recordedAt }), recordedAt);
    },
    finishCurrentMovement(run, reason, { recordedAt } = {}) {
      return apply(run, (state, plan) => finishCurrentMovement(state, plan, reason, { recordedAt }), recordedAt);
    },
    finish(run, completedAt) {
      if (!run || run.state.status !== "active") throw new Error("Only an active Personal session can be ended.");
      const next = finishSessionRun(run.state, run.plan, completedAt);
      return persist(run, next);
    }
  });
}
