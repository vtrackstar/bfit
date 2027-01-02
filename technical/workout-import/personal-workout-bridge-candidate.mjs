import {
  prepareNativeSession, startSessionRun, recordSet, skipCurrentSet,
  finishCurrentMovement, finishSessionRun
} from "./native-session-runner-candidate.mjs";
import { createPersonalAttemptRecord } from "./personal-records-candidate.mjs";

const clone = value => JSON.parse(JSON.stringify(value));
// Translate stored minimum/maximum targets into the reviewed runner representation without changing their meaning.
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

// This bridge uses the existing revisioned store and ID allocator; it owns neither a new database nor import interpretation.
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
    // Reuse an existing active attempt when available instead of starting another record for the same session.
    const active = snapshot.attempts.find(a => a.programId === programId && a.sessionId === sessionId && a.status === "active");
    let state, attemptId;
    if (active) {
      state = startSessionRun(prepared.plan, { startedAt: active.startedAt });
      const movementIndex = new Map(session.movements.map((m, i) => [m.id, i]));
      // Replay observations and skips together in the native runner's sequential movement/set order.
      const events = [
        ...active.entries.map(entry => ({ kind: "entry", movementIndex: movementIndex.get(entry.movementId), setIndex: entry.setIndex, value: entry })),
        ...active.skipped.map(entry => ({ kind: "skip", movementIndex: movementIndex.get(entry.movementId), setIndex: entry.setIndex, value: entry }))
      ].sort((a, b) => a.movementIndex - b.movementIndex || a.setIndex - b.setIndex);
      for (const event of events) {
        // Each replayed event must match the active cursor; inconsistent history requires review rather than guessing the next set.
        if (!Number.isSafeInteger(event.movementIndex) || state.activeMovementIndex !== event.movementIndex ||
            state.activeSetIndex !== event.setIndex || state.status !== "active") {
          throw new Error("Saved in-progress session history cannot be replayed safely. Review records before continuing.");
        }
        if (event.kind === "entry") {
          const e = event.value;
          state = recordSet(state, prepared.plan, {
            reps: e.reps, load: e.load ?? undefined, loadUnit: e.loadUnit ?? undefined,
            loadBasis: e.loadBasis ?? undefined, sideBasis: e.sideBasis ?? undefined
          }, { recordedAt: e.recordedAt });
        } else {
          const e = event.value;
          state = skipCurrentSet(state, prepared.plan, e.reason, { recordedAt: e.recordedAt });
        }
      }
      if (state.status !== "active") throw new Error("Saved session is already complete; review its history instead.");
      // Resumption keeps the original attempt identity and start timestamp.
      attemptId = active.id;
    } else {
      state = startSessionRun(prepared.plan, { startedAt });
      attemptId = idFactory();
    }
    const run = { idb, program: clone(program), session: clone(session), plan: prepared.plan,
      state, attemptId, revision: snapshot.revision };
    // A newly created empty attempt must be saved before returning an active run.
    if (!active) await persist(run, state);
    return run;
  }

  async function persist(run, nextState) {
    const attempt = createPersonalAttemptRecord(run.program, run.session.id, nextState, {
      attemptId: run.attemptId, idFactory
    });
    // Use the last observed revision to reject conflicting writes.
    const saved = await store.saveAttempt(run.idb, attempt, { expectedRevision: run.revision });
    if (!saved?.ok) throw new Error(saved?.error ?? "Session history was not saved. Reopen Personal and review records.");
    // Publish the next in-memory state only after the store acknowledges the write.
    run.state = nextState;
    run.revision = saved.revision;
    return { saved: true, revision: run.revision, status: attempt.status, attemptId: run.attemptId };
  }

  async function apply(run, transition, timestamp) {
    if (!run || !run.plan || !run.state) throw new Error("Start a Personal session before recording work.");
    // Keep state transition and persistence distinct; the store is responsible for validating the resulting history record.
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
