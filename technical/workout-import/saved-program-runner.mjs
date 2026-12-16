import { prepareNativeSession, startSessionRun } from "./native-session-runner-candidate.mjs";
import { validatePersonalProgramRecord } from "./personal-records-candidate.mjs";

const object = value => !!value && typeof value === "object" && !Array.isArray(value);
const integer = value => Number.isSafeInteger(value) && value >= 0;
const fail = message => { throw new Error(message); };

export function prepareSavedPersonalSession(program, sessionId) {
  validatePersonalProgramRecord(program);
  const session = program.sessions.find(item => item.id === sessionId);
  if (!session || session.dayType !== "training" || !session.movements.length) {
    return { status: "HOLD", reason: "Choose a saved training session with supported movements.", session: null, plan: null };
  }
  const sourceSession = {
    dayType: session.dayType,
    sourceSessionLabel: session.sourceSessionLabel,
    sourceContext: session.sourceContext,
    movements: session.movements.map(movement => {
      const target=movement.target;
      const athletic=["distance","elapsed-time","hold-duration","sprint-time"].includes(movement.executionMetric);
      let prescription;
      if(athletic){
        prescription={sets:[target.sets.min,target.sets.max],protocol:target.protocol};
        if(movement.executionMetric==="distance")prescription.distance=target.athletic.distance;
        if(movement.executionMetric==="elapsed-time")prescription.time=target.athletic.time;
        if(movement.executionMetric==="hold-duration")prescription.duration=target.athletic.duration;
        if(movement.executionMetric==="sprint-time"){
          prescription.distance=target.athletic.distance;
          prescription.time=target.athletic.time;
        }
      }else{
        prescription={
          sets:[target.sets.min,target.sets.max],
          reps:[target.reps.min,target.reps.max],
          load:target.load,loadBasis:target.loadBasis,sideBasis:target.sideBasis,
          rest:target.rest,tempo:target.tempo
        };
      }
      return {
        sourceRow:movement.sourceRow,name:movement.name,metric:movement.sourceMetric,
        executionMetric:movement.executionMetric,group:movement.group,role:movement.role,
        kind:movement.kind,prescription
      };
    })
  };
  const prepared = prepareNativeSession(sourceSession);
  if (prepared.status !== "READY_FOR_RUNNER_REVIEW") {
    return { status: "HOLD", reason: "This saved session needs review before it can be started.", session, plan: null, details: prepared.details ?? [] };
  }
  return { status: "READY_FOR_RUNNER_REVIEW", reason: null, session, plan: prepared.plan };
}

export function restoreActivePersonalSession(session, plan, attempt) {
  if (!object(session) || !object(plan) || plan.version !== "bfit-native-session-candidate-v1" ||
      !object(attempt) || attempt.status !== "active" || attempt.sessionId !== session.id ||
      !Array.isArray(attempt.entries) || !Array.isArray(attempt.skipped) ||
      !Array.isArray(attempt.remainingMovementIds) || typeof attempt.startedAt !== "string" ||
      !Number.isFinite(Date.parse(attempt.startedAt))) {
    fail("A valid active attempt for this saved session is required.");
  }
  if (plan.movements.length !== session.movements.length) fail("Saved session and runner plan do not match.");
  const indexById = new Map(session.movements.map((movement, index) => [movement.id, index]));
  const state = startSessionRun(plan, { startedAt: attempt.startedAt });
  const observations = new Map();
  const entryRows = attempt.entries.map(entry => {
    const movementIndex = indexById.get(entry.movementId);
    if (movementIndex === undefined || !integer(entry.setIndex)) fail("Saved set history references an unknown movement or set.");
    const key = movementIndex + ":" + entry.setIndex;
    if (observations.has(key)) fail("Saved attempt contains duplicate set observations.");
    observations.set(key, "entry");
    if(entry.metric){
      if(entry.metric!==session.movements[movementIndex].executionMetric||!object(entry.athleticResult)){
        fail("Saved athletic observation does not match its movement prescription.");
      }
      return {
        movementIndex,setIndex:entry.setIndex,movementName:session.movements[movementIndex].name,
        metric:entry.metric,athleticResult:entry.athleticResult,recordedAt:entry.recordedAt
      };
    }
    return {
      movementIndex, setIndex: entry.setIndex,
      movementName: session.movements[movementIndex].name,
      reps: entry.reps, recordedAt: entry.recordedAt,
      belowTarget: entry.belowTarget, aboveTarget: entry.aboveTarget,
      ...(entry.load === null ? {} : {
        load: entry.load, loadUnit: entry.loadUnit,
        loadBasis: entry.loadBasis, sideBasis: entry.sideBasis
      })
    };
  });
  const skippedRows = attempt.skipped.map(item => {
    const movementIndex = indexById.get(item.movementId);
    if (movementIndex === undefined || !integer(item.setIndex) || typeof item.reason !== "string") {
      fail("Saved skip history references an unknown movement or set.");
    }
    const key = movementIndex + ":" + item.setIndex;
    if (observations.has(key)) fail("Saved attempt contains duplicate set observations.");
    observations.set(key, "skipped");
    return { movementIndex, setIndex: item.setIndex, movementName: session.movements[movementIndex].name, reason: item.reason, recordedAt: item.recordedAt };
  });
  const counts = plan.movements.map((movement, movementIndex) => {
    const setIndexes = [...observations.keys()]
      .filter(key => Number(key.split(":")[0]) === movementIndex)
      .map(key => Number(key.split(":")[1]))
      .sort((a, b) => a - b);
    if (setIndexes.some((setIndex, i) => setIndex !== i) || setIndexes.length > movement.target.sets.max) {
      fail("Saved set history is not sequential for this movement.");
    }
    return setIndexes.length;
  });
  const activeIndex = counts.findIndex((count, i) => count < plan.movements[i].target.sets.max);
  if (activeIndex < 0) fail("An active attempt cannot have every prescribed set completed.");
  if (counts.slice(0, activeIndex).some((count, i) => count !== plan.movements[i].target.sets.max) ||
      counts.slice(activeIndex + 1).some(count => count !== 0)) {
    fail("Saved attempt movement order is inconsistent.");
  }
  const expectedRemaining = session.movements.slice(activeIndex).map(movement => movement.id);
  if (JSON.stringify(attempt.remainingMovementIds) !== JSON.stringify(expectedRemaining)) {
    fail("Saved attempt remaining movements do not match the session.");
  }
  state.entries = entryRows;
  state.skipped = skippedRows;
  state.activeMovementIndex = activeIndex;
  state.activeSetIndex = counts[activeIndex];
  return state;
}

function tests() {
  const results = [];
  const test = (name, fn) => { try { if (!fn()) throw new Error("assertion failed"); results.push({ name, pass: true }); } catch (error) { results.push({ name, pass: false, error: String(error) }); } };
  return import("./preview-delimited.mjs").then(async ({ previewImport }) => {
    const { assembleReviewDraft } = await import("./assemble-review-draft.mjs");
    const { createProgramContractCandidate } = await import("./program-contract-candidate.mjs");
    const { createPersonalProgramRecord, createPersonalAttemptRecord } = await import("./personal-records-candidate.mjs");
    const { recordSet } = await import("./native-session-runner-candidate.mjs");
    let id = 0;
    const idFactory = () => "bfit-runner-" + String(++id).padStart(8, "0");
    const csv = [
      "day,session,exercise,sets,reps,load,load unit,load basis,side basis,group,role,kind",
      "Monday,AM,Squat,2,5,100,lb,combined,total,A1,main,strength",
      "Monday,AM,Push-up,2,8,,,,,A2,supplemental,strength"
    ].join("\n");
    const assembled = assembleReviewDraft(previewImport(csv));
    const candidate = createProgramContractCandidate(assembled.draft, { name: "Runner test" });
    const program = createPersonalProgramRecord(candidate, {
      name: "Runner test", createdAt: "2026-12-15T18:00:00.000Z", idFactory,
      executionMetricBySourceRow: { "2": "loaded-repetitions", "3": "repetitions" }
    });
    const session = program.sessions[0];
    const prepared = prepareSavedPersonalSession(program, session.id);
    test("prepares a saved session from the validated Personal program record", () => prepared.status === "READY_FOR_RUNNER_REVIEW" && prepared.plan.movements.length === 2);
    test("preserves superset group and movement role after save and runner preparation", () => prepared.plan.movements[0].sourceMovement.group==="A1"&&prepared.plan.movements[0].sourceMovement.role==="main"&&prepared.plan.movements[1].sourceMovement.group==="A2");
    test("preserves reviewed load basis, unit and repetition targets", () => {
      const target = prepared.plan.movements[0].target;
      return target.metric === "loaded-repetitions" && target.load.value === 100 && target.load.unit === "lb" && target.loadBasis === "combined" && target.sideBasis === "total" && target.sets.max === 2 && target.reps.min === 5;
    });
    const startedAt = "2026-12-15T18:05:00.000Z";
    let state = startSessionRun(prepared.plan, { startedAt });
    state = recordSet(state, prepared.plan, { reps: 5, load: 100, loadUnit: "lb", loadBasis: "combined", sideBasis: "total" }, { recordedAt: startedAt });
    const attempt = createPersonalAttemptRecord(program, session.id, state, { attemptId: idFactory(), idFactory });
    const restored = restoreActivePersonalSession(session, prepared.plan, attempt);
    test("restores the exact active movement and set after reload", () => restored.status === "active" && restored.activeMovementIndex === 0 && restored.activeSetIndex === 1 && restored.entries.length === 1);
    test("restores loaded actual values without changing their units or basis", () => restored.entries[0].load === 100 && restored.entries[0].loadUnit === "lb" && restored.entries[0].loadBasis === "combined");
    test("rejects a gapped set history instead of resuming at the wrong set", () => {
      try { restoreActivePersonalSession(session, prepared.plan, { ...attempt, entries: [{ ...attempt.entries[0], setIndex: 1 }] }); return false; } catch { return true; }
    });
    test("rejects an active attempt with a mismatched remaining movement list", () => {
      try { restoreActivePersonalSession(session, prepared.plan, { ...attempt, remainingMovementIds: [] }); return false; } catch { return true; }
    });
    const athleticCsv=[
      "day,session,exercise,sets,metric,target,target unit,distance,distance unit,kind,protocol,surface",
      "Monday,PM,Fly 30,2,time,4,s,30,m,sprint,fly 30,track"
    ].join("\\n");
    const athleticDraft=assembleReviewDraft(previewImport(athleticCsv));
    const athleticCandidate=createProgramContractCandidate(athleticDraft.draft,{name:"Sprint Runner Test"});
    const athleticProgram=createPersonalProgramRecord(athleticCandidate,{
      name:"Sprint Runner Test",createdAt:startedAt,idFactory,
      executionMetricBySourceRow:{"2":"sprint-time"}
    });
    const athleticSession=athleticProgram.sessions[0];
    const athleticPrepared=prepareSavedPersonalSession(athleticProgram,athleticSession.id);
    test("prepares a saved sprint with exact distance and time targets",()=>athleticPrepared.status==="READY_FOR_RUNNER_REVIEW"&&athleticPrepared.plan.movements[0].target.metric==="sprint-time"&&athleticPrepared.plan.movements[0].target.athletic.distance.value===30&&athleticPrepared.plan.movements[0].target.athletic.time.max===4);
    let athleticState=startSessionRun(athleticPrepared.plan,{startedAt});
    athleticState=recordSet(athleticState,athleticPrepared.plan,{distance:{value:30,unit:"m"},time:{value:4.02,unit:"s"}},{recordedAt:startedAt});
    const athleticAttempt=createPersonalAttemptRecord(athleticProgram,athleticSession.id,athleticState,{attemptId:idFactory(),idFactory});
    const athleticRestored=restoreActivePersonalSession(athleticSession,athleticPrepared.plan,athleticAttempt);
    test("restores typed sprint result and protocol after an active-session reload",()=>athleticRestored.entries.length===1&&athleticRestored.entries[0].metric==="sprint-time"&&athleticRestored.entries[0].athleticResult.actual.time.value===4.02&&athleticRestored.entries[0].athleticResult.protocol.name==="fly 30");
    return results;
  });
}
export { tests as runTests };
if (typeof process !== "undefined" && process.argv[1] && new URL(import.meta.url).pathname.endsWith("/" + process.argv[1].split("/").pop())) {
  tests().then(results => { console.log(JSON.stringify(results, null, 2)); if (results.some(result => !result.pass)) process.exitCode = 1; });
}
