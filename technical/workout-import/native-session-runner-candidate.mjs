import { previewImport } from "./preview-delimited.mjs";
import { assembleReviewDraft } from "./assemble-review-draft.mjs";
import { createProgramContractCandidate } from "./program-contract-candidate.mjs";
import { normalizeWorkoutMovement } from "./workout-engine-contract.mjs";
// Pure, review-only session runner candidate. No BFit IDs, storage, writes, assignment or UI authority.
const clone = value => JSON.parse(JSON.stringify(value));
const obj = value => !!value && typeof value === "object" && !Array.isArray(value);
const textValue = (value, max = 160) => typeof value === "string" && value.trim().length > 0 && value.length <= max && !/[\u0000-\u001f\u007f]/.test(value);
const integer = (value, min = 1, max = 10000) => Number.isSafeInteger(value) && value >= min && value <= max;
const range = value => Array.isArray(value) && value.length === 2 && integer(value[0]) && integer(value[1]) && value[0] <= value[1];
const hold = (reason, details = []) => ({ status: "HOLD", reason, details, plan: null, runnerAuthorized: false, persistenceAuthorized: false });

// A scalar target becomes an equal lower/upper bound; a reviewed range retains both bounds.
function targetRange(value, field) {
  if (integer(value)) return { min: value, max: value };
  if (range(value)) return { min: value[0], max: value[1] };
  throw new Error("Unsupported " + field + " target; use a positive integer or [min,max].");
}

export function prepareNativeSession(session, { executionMetricBySourceRow = {} } = {}) {
  try {
    if (!obj(session) || session.dayType !== "training" || !Array.isArray(session.movements) ||
        session.movements.length < 1 || session.movements.length > 100) {
      return hold("A training session with 1–100 movements is required.");
    }
    const movements = session.movements.map((movement, index) => {
      if (!obj(movement) || !textValue(movement.name) || !obj(movement.prescription)) {
        throw new Error("Movement " + (index + 1) + " is missing a name or typed prescription.");
      }
      const p = movement.prescription;
      const engineMovement = normalizeWorkoutMovement({
        ...movement,
        name: movement.name,
        kind: movement.kind ?? "other",
        prescription: p
      }, index);
      // Execution metrics require explicit reviewed mapping; movement classification or name is not sufficient.
      const metric = movement.executionMetric ?? (Number.isSafeInteger(movement.sourceRow) ? executionMetricBySourceRow[String(movement.sourceRow)] : undefined);
      if (!["repetitions", "loaded-repetitions"].includes(metric)) {
        throw new Error("Movement " + (index + 1) + " needs review: unsupported metric " + String(metric) + ".");
      }
      const target = {
        sets: targetRange(p.sets ?? p.setsRange, "sets"),
        reps: targetRange(p.reps ?? p.repsRange, "reps"),
        metric,
        rest: p.rest ?? null,
        tempo: p.tempo ?? null
      };
      // Loaded work requires scalar load and explicit unit, implement basis and limb basis. Do not infer any of them.
      if (metric === "loaded-repetitions") {
        if (!obj(p.load) || !Number.isFinite(p.load.value) || p.load.value < 0 ||
            !["kg", "lb"].includes(p.load.unit) ||
            !["combined", "per-implement"].includes(p.loadBasis) ||
            !["total", "left", "right"].includes(p.sideBasis)) {
          throw new Error("Movement " + (index + 1) + " needs explicit load unit, load basis and side basis.");
        }
        Object.assign(target, {
          load: { value: p.load.value, unit: p.load.unit },
          loadBasis: p.loadBasis,
          sideBasis: p.sideBasis
        });
      }
      return {
        sourceMovement: clone(movement),
        engineMovement,
        order: index,
        name: movement.name.trim(),
        // Promote coach-authored grouping and classification into the reviewed
        // runner plan. The original movement remains attached for full provenance.
        group: movement.pairingGroup ?? movement.group ?? null,
        pairing: (() => {
          const label = movement.pairingGroup ?? movement.group;
          if (typeof label !== "string") return null;
          const match = /^([A-Z]+)([1-9][0-9]*)$/i.exec(label.trim());
          return match ? { label: label.trim(), block: match[1].toUpperCase(), position: Number(match[2]) } : null;
        })(),
        role: movement.role ?? null,
        kind: movement.kind ?? null,
        sourceDetails: movement.sourceDetails == null ? null : clone(movement.sourceDetails),
        target
      };
    });
    // Preserve group membership independently of the sequential execution capability of this candidate.
    const pairingGroups = new Map();
    for (const [movementIndex, movement] of movements.entries()) {
      if (!movement.pairing) continue;
      if (!pairingGroups.has(movement.pairing.block)) pairingGroups.set(movement.pairing.block, []);
      pairingGroups.get(movement.pairing.block).push({
        movementIndex,
        label: movement.pairing.label,
        position: movement.pairing.position
      });
    }
    const pairings = [...pairingGroups.entries()].map(([block, members]) => ({
      block,
      members,
      // Preserve the pairing structure now; do not claim alternating execution
      // until the interactive runner implements and tests that sequence.
      executionMode: "sequential",
      requiresPairingExecutionSupport: members.length > 1
    }));
    return {
      status: "READY_FOR_RUNNER_REVIEW",
      plan: {
        version: "bfit-native-session-candidate-v1",
        sourceSessionLabel: session.sourceSessionLabel ?? null,
        sourceContext: clone(session.sourceContext ?? {}),
        movements,
        pairings
      },
      runnerAuthorized: false,
      persistenceAuthorized: false
    };
  } catch (error) {
    return hold("Session cannot be represented losslessly by this runner candidate.", [{ message: String(error) }]);
  }
}

// Start creates an empty observation state; it does not log attendance or completed sets.
export function startSessionRun(plan, { startedAt } = {}) {
  if (!obj(plan) || plan.version !== "bfit-native-session-candidate-v1" ||
      !Array.isArray(plan.movements) || !plan.movements.length ||
      typeof startedAt !== "string" || !Number.isFinite(Date.parse(startedAt))) {
    throw new Error("A reviewed session plan and valid start timestamp are required.");
  }
  return {
    version: "bfit-session-run-state-v1",
    status: "active",
    startedAt,
    completedAt: null,
    activeMovementIndex: 0,
    activeSetIndex: 0,
    entries: [],
    skipped: []
  };
}

function current(state, plan) {
  if (!obj(state) || state.version !== "bfit-session-run-state-v1" || state.status !== "active") {
    throw new Error("Session is not active.");
  }
  const movement = plan?.movements?.[state.activeMovementIndex];
  if (!movement || state.activeSetIndex >= movement.target.sets.max) throw new Error("No active set.");
  return movement;
}

// Advance the cursor after an observation or skip, using the reviewed maximum set count.
function advance(state, plan, completedAt) {
  const movement = plan.movements[state.activeMovementIndex];
  const nextSet = state.activeSetIndex + 1;
  if (nextSet < movement.target.sets.max) {
    state.activeSetIndex = nextSet;
    return;
  }
  state.activeMovementIndex += 1;
  state.activeSetIndex = 0;
  if (state.activeMovementIndex >= plan.movements.length) { state.status = "completed"; state.completedAt = completedAt; }
}

// Record actual repetitions separately from the prescription; below/above flags compare only the reviewed repetition range.
export function recordSet(state, plan, actual, { recordedAt } = {}) {
  const movement = current(state, plan);
  if (!obj(actual) || !integer(actual.reps) || typeof recordedAt !== "string" || !Number.isFinite(Date.parse(recordedAt))) {
    throw new Error("Actual reps and a valid record timestamp are required.");
  }
  const entry = {
    movementIndex: state.activeMovementIndex,
    setIndex: state.activeSetIndex,
    movementName: movement.name,
    reps: actual.reps,
    recordedAt,
    belowTarget: actual.reps < movement.target.reps.min,
    aboveTarget: actual.reps > movement.target.reps.max
  };
  if (movement.target.metric === "loaded-repetitions") {
    if (!Number.isFinite(actual.load) || actual.load < 0 ||
        // Reject a changed measurement basis rather than silently converting or comparing unlike loads.
        actual.loadUnit !== movement.target.load.unit ||
        actual.loadBasis !== movement.target.loadBasis ||
        actual.sideBasis !== movement.target.sideBasis) {
      throw new Error("Actual load must retain the reviewed unit, load basis and side basis.");
    }
    Object.assign(entry, {
      load: actual.load,
      loadUnit: actual.loadUnit,
      loadBasis: actual.loadBasis,
      sideBasis: actual.sideBasis
    });
  }
  const next = clone(state);
  // Return a new state so the caller can retain the prior state until persistence succeeds.
  next.entries.push(entry);
  advance(next, plan, recordedAt);
  return next;
}

// A skip records the reason and position, not a zero-repetition performance.
export function skipCurrentSet(state, plan, reason, { recordedAt } = {}) {
  const movement = current(state, plan);
  if (!textValue(reason, 240) || typeof recordedAt !== "string" || !Number.isFinite(Date.parse(recordedAt))) {
    throw new Error("An explicit skip reason and valid timestamp are required.");
  }
  const next = clone(state);
  next.skipped.push({
    movementIndex: state.activeMovementIndex,
    setIndex: state.activeSetIndex,
    movementName: movement.name,
    reason: reason.trim(),
    recordedAt
  });
  advance(next, plan, recordedAt);
  return next;
}

export function finishCurrentMovement(state, plan, reason, { recordedAt } = {}) {
  const movement = current(state, plan);
  if (!textValue(reason, 240) || typeof recordedAt !== "string" || !Number.isFinite(Date.parse(recordedAt))) {
    throw new Error("An explicit reason and valid timestamp are required.");
  }
  // Only recorded completed sets satisfy the minimum; skipped sets do not earn that credit.
  const completedSets = state.entries.filter(entry => entry.movementIndex === state.activeMovementIndex).length;
  if (completedSets < movement.target.sets.min) throw new Error("Minimum completed sets are not complete.");
  const next = clone(state);
  // Explicitly account for remaining optional sets as skips when ending a movement.
  for (let setIndex = state.activeSetIndex; setIndex < movement.target.sets.max; setIndex += 1) {
    next.skipped.push({
      movementIndex: state.activeMovementIndex,
      setIndex,
      movementName: movement.name,
      reason: reason.trim(),
      recordedAt
    });
  }
  next.activeMovementIndex += 1;
  next.activeSetIndex = 0;
  if (next.activeMovementIndex >= plan.movements.length) { next.status = "completed"; next.completedAt = recordedAt; }
  return next;
}

export function finishSessionRun(state, plan, completedAt) {
  if (!obj(state) || state.version !== "bfit-session-run-state-v1" || state.status !== "active" ||
      typeof completedAt !== "string" || !Number.isFinite(Date.parse(completedAt))) {
    throw new Error("An active session and valid completion timestamp are required.");
  }
  const next = clone(state);
  // An early session finish retains remaining work and distinguishes partial completion from a fully completed attempt.
  const remaining = plan.movements.slice(next.activeMovementIndex).map(item => item.name);
  next.status = next.skipped.length || remaining.length ? "completed-with-skips" : "completed";
  next.completedAt = completedAt;
  next.remainingMovements = remaining;
  return next;
}

function runTests() {
  const results = [];
  const test = (name, fn) => {
    try { if (!fn()) throw new Error("assertion failed"); results.push({ name, pass: true }); }
    catch (error) { results.push({ name, pass: false, error: String(error) }); }
  };
  const session = {
    dayType: "training",
    sourceSessionLabel: "AM",
    sourceContext: { phase: "Prep", week: "1", day: "Monday" },
    movements: [
      { sourceRow: 2, name: "Back squat", metric: "time", executionMetric: "loaded-repetitions", prescription: { sets: 2, reps: [4, 6], load: { value: 100, unit: "lb" }, loadBasis: "combined", sideBasis: "total", rest: { value: 120, unit: "sec" }, tempo: "3-1-X-0" } },
      { sourceRow: 3, name: "Push-up", executionMetric: "repetitions", prescription: { sets: [1, 2], reps: 8 } }
    ]
  };
  const ready = prepareNativeSession(session), plan = ready.plan;
  const t1 = "2026-12-15T15:00:00.000Z", t2 = "2026-12-15T15:02:00.000Z";
  const loaded = { reps: 5, load: 100, loadUnit: "lb", loadBasis: "combined", sideBasis: "total" };
  test("accepts explicit rep and loaded-rep prescriptions", () => ready.status === "READY_FOR_RUNNER_REVIEW" && plan.movements.length === 2);
  test("retains same-day context and AM/PM label", () => plan.sourceSessionLabel === "AM" && plan.sourceContext.day === "Monday");
  test("promotes imported A1/A2 labels into an explicit pairing block without claiming alternating execution", () => {
    const grouped = prepareNativeSession({ ...session, movements: [
      { ...session.movements[0], pairingGroup: "A1", role: "main", kind: "strength", sourceDetails: { keyCue: "Brace" } },
      { ...session.movements[1], pairingGroup: "A2", role: "supplemental", kind: "strength" }
    ] });
    const pair = grouped.plan.pairings[0];
    return grouped.status === "READY_FOR_RUNNER_REVIEW" &&
      grouped.plan.movements[0].group === "A1" && grouped.plan.movements[1].group === "A2" &&
      grouped.plan.movements[0].pairing.block === "A" && grouped.plan.movements[1].pairing.position === 2 &&
      pair.block === "A" && pair.members.length === 2 && pair.members[0].position === 1 &&
      pair.executionMode === "sequential" && pair.requiresPairingExecutionSupport === true &&
      grouped.plan.movements[0].role === "main" && grouped.plan.movements[0].kind === "strength" &&
      grouped.plan.movements[0].sourceDetails.keyCue === "Brace" &&
      grouped.plan.movements[0].sourceMovement.pairingGroup === "A1";
  });
  test("retains load basis, side basis, unit, rest and tempo", () => { const t = plan.movements[0].target; return t.loadBasis === "combined" && t.sideBasis === "total" && t.load.unit === "lb" && t.rest.value === 120 && t.tempo === "3-1-X-0"; });
  test("holds unsupported sprint execution metrics rather than guessing", () => prepareNativeSession({ ...session, movements: [{ name: "Sprint", executionMetric: "sprint", prescription: { distance: { value: 20, unit: "m" } } }] }).status === "HOLD");
  test("does not confuse imported source metric with the reviewed BFit execution metric", () => prepareNativeSession({ ...session, movements: [{ ...session.movements[0], executionMetric: undefined, metric: "time" }] }).status === "HOLD");
  test("accepts an explicit review mapping keyed by preserved source row", () => { const reviewed = { ...session, movements: session.movements.map(({ executionMetric, ...movement }) => movement) }; return prepareNativeSession(reviewed, { executionMetricBySourceRow: { "2": "loaded-repetitions", "3": "repetitions" } }).status === "READY_FOR_RUNNER_REVIEW"; });
  test("holds loaded reps without explicit basis", () => prepareNativeSession({ ...session, movements: [{ ...session.movements[0], prescription: { sets: 2, reps: 5, load: { value: 100, unit: "lb" } } }] }).status === "HOLD");
  test("holds blank and rest sessions as executable workouts", () => prepareNativeSession({ dayType: "rest", movements: [] }).status === "HOLD");
  test("starts an in-memory run without IDs or persistence authority", () => { const state = startSessionRun(plan, { startedAt: t1 }); return state.status === "active" && state.entries.length === 0 && !("id" in state); });
  test("records a set and advances within the movement", () => { const next = recordSet(startSessionRun(plan, { startedAt: t1 }), plan, loaded, { recordedAt: t1 }); return next.entries.length === 1 && next.activeMovementIndex === 0 && next.activeSetIndex === 1; });
  test("records a completion timestamp when the final prescribed set is saved", () => { let done=startSessionRun(plan,{startedAt:t1}); done=recordSet(done,plan,loaded,{recordedAt:t1}); done=recordSet(done,plan,loaded,{recordedAt:t2}); done=recordSet(done,plan,{reps:8},{recordedAt:t1}); done=recordSet(done,plan,{reps:8},{recordedAt:t2}); return done.status==="completed"&&done.completedAt===t2&&done.activeMovementIndex===plan.movements.length; });
  test("rejects load basis or unit changes at record time", () => { try { recordSet(startSessionRun(plan, { startedAt: t1 }), plan, { ...loaded, loadBasis: "per-implement" }, { recordedAt: t1 }); return false; } catch { return true; } });
  test("requires a reason when skipping a set", () => { try { skipCurrentSet(startSessionRun(plan, { startedAt: t1 }), plan, "", { recordedAt: t1 }); return false; } catch { return true; } });
  test("allows early exit from a set range only after its minimum", () => { let state = startSessionRun(plan, { startedAt: t1 }); state = recordSet(state, plan, loaded, { recordedAt: t1 }); state = recordSet(state, plan, loaded, { recordedAt: t1 }); state = recordSet(state, plan, { reps: 8 }, { recordedAt: t1 }); state = finishCurrentMovement(state, plan, "Time", { recordedAt: t2 }); return state.status === "completed" && state.skipped.length === 1; });
  test("marks unfinished movements as remaining, not completed cleanly", () => { const state = finishSessionRun(startSessionRun(plan, { startedAt: t1 }), plan, t2); return state.status === "completed-with-skips" && state.remainingMovements.length === 2; });
  test("does not count skipped sets toward the minimum completed sets", () => { let state = startSessionRun(plan, { startedAt: t1 }); state = skipCurrentSet(state, plan, "Pain or discomfort", { recordedAt: t1 }); try { finishCurrentMovement(state, plan, "Stop", { recordedAt: t2 }); return false; } catch { return true; } });
  test("marks explicit skips separately from completed work", () => { const state = skipCurrentSet(startSessionRun(plan, { startedAt: t1 }), plan, "Equipment unavailable", { recordedAt: t1 }); const done = finishSessionRun(state, plan, t2); return done.status === "completed-with-skips" && done.skipped.length === 1; });
  test("CSV import to reviewed native runner plan preserves meaning", () => {
    const headers = ["phase", "week", "day", "date", "session", "exercise", "sets", "reps", "load", "load unit", "load basis", "side basis", "rest", "rest unit", "tempo", "group"];
    const rows = [
      ["Prep", "1", "Monday", "2027-01-04", "AM", "Back squat", "3", "5", "100", "lb", "combined", "total", "2", "min", "3-1-X-0", "A1"],
      ["Prep", "1", "Monday", "2027-01-04", "AM", "Push-up", "3", "8", "", "", "", "", "", "", "", "A2"]
    ];
    const csv = [headers, ...rows].map(row => row.join(",")).join(String.fromCharCode(10));
    const parsed = previewImport(csv);
    const assembled = assembleReviewDraft(parsed);
    const imported = createProgramContractCandidate(assembled.draft, { name: "My Personal Plan" });
    if (parsed.issues.length || assembled.status !== "REVIEW_REQUIRED" || imported.status !== "REVIEW_REQUIRED") return false;
    const reviewed = prepareNativeSession(imported.candidate.sessions[0], {
      executionMetricBySourceRow: { "2": "loaded-repetitions", "3": "repetitions" }
    });
    return reviewed.status === "READY_FOR_RUNNER_REVIEW" &&
      reviewed.plan.sourceSessionLabel === "AM" &&
      reviewed.plan.movements.length === 2 &&
      reviewed.plan.movements[0].target.load.unit === "lb" &&
      reviewed.plan.movements[0].target.loadBasis === "combined" &&
      reviewed.plan.movements[1].target.metric === "repetitions" &&
      reviewed.plan.movements[0].group === "A1" && reviewed.plan.movements[1].group === "A2" &&
      reviewed.plan.movements[0].sourceMovement.pairingGroup === "A1" &&
      reviewed.plan.movements[1].sourceMovement.pairingGroup === "A2";
  });
  test("does not mutate the reviewed plan or prior run state", () => { const before = JSON.stringify(plan), state = startSessionRun(plan, { startedAt: t1 }); recordSet(state, plan, loaded, { recordedAt: t1 }); return JSON.stringify(plan) === before && state.entries.length === 0; });
  test("rejects writes after a run has ended", () => { let state = startSessionRun(plan, { startedAt: t1 }); for (let i = 0; i < 4; i++) state = skipCurrentSet(state, plan, "skip", { recordedAt: t1 }); try { recordSet(state, plan, { reps: 8 }, { recordedAt: t2 }); return false; } catch { return true; } });
  return results;
}

export { runTests };
if (typeof process !== "undefined" && process.argv[1] &&
    new URL(import.meta.url).pathname.endsWith("/" + process.argv[1].split("/").pop())) {
  const results = runTests();
  console.log(JSON.stringify(results, null, 2));
  if (results.some(result => !result.pass)) process.exitCode = 1;
}
