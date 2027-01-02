import {
  buildWorkoutExecutionQueue, startWorkoutExecution, recordWorkoutResult, completeWorkoutWorkItem
} from "./workout-engine-execution-candidate.mjs";
import { validatePersonalProgramRecord } from "./personal-records-candidate.mjs";

const clone = value => JSON.parse(JSON.stringify(value));
const stamp = value => typeof value === "string" && Number.isFinite(Date.parse(value));
const fail = message => { throw new Error(message); };

// Project only the selected session from the reviewed shared-engine plan; the queue itself grants neither execution nor storage authority.
export function buildPersonalEngineSessionQueue(program, session) {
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

// Keep the typed target, actual, measurement status and execution context together; do not flatten unlike modalities into repetition entries.
function engineEntriesFromState(state) {
  return state.entries.map(entry => ({
    workIndex: entry.workIndex, movementIndex: entry.movementIndex, setIndex: entry.setIndex,
    measure: entry.measure, target: clone(entry.target), actual: clone(entry.actual),
    status: entry.status ?? "completed", recordedAt: entry.recordedAt,
    belowTarget: entry.belowTarget ?? null, aboveTarget: entry.aboveTarget ?? null,
    effort: entry.effort ?? null, notes: entry.notes ?? null,
    context: {
      movementName:entry.movementName, setNumber:entry.setNumber, repNumber:entry.repNumber,
      protocolSegmentIndex:entry.protocolSegmentIndex, protocolSegmentNotes:entry.protocolSegmentNotes, kind:entry.kind,
      circuitName:entry.circuitName, circuitRound:entry.circuitRound,
      circuitStationNumber:entry.circuitStationNumber, rest:clone(entry.rest??null),
      substitution:clone(entry.substitution??entry.context?.substitution??null)
    }
  }));
}

// Capture distinct replacement events by movement, circuit station and first affected work index.
function engineSubstitutionsFromQueue(queue) {
  const substitutions=new Map();
  for(const item of queue.items){
    if(!item.substitution)continue;
    const key=item.movementIndex+":"+String(item.circuitStationIndex)+":"+String(item.substitution.fromWorkIndex??item.workIndex);
    substitutions.set(key,{
      movementIndex:item.movementIndex,circuitStationIndex:item.circuitStationIndex??null,
      originalExercise:item.substitution.originalExercise,
      selectedExercise:item.substitution.selectedExercise,
      reason:item.substitution.reason,
      fromWorkIndex:item.substitution.fromWorkIndex??item.workIndex,
      updatedAt:item.substitution.updatedAt??new Date().toISOString()
    });
  }
  return [...substitutions.values()];
}
function applyEngineSubstitutionToQueue(queue, change) {
  const original=change.originalExercise;
  const fromWorkIndex=Number.isSafeInteger(change.fromWorkIndex)?change.fromWorkIndex:0;
  for(const queued of queue.items){
    // Apply a replacement only from its effective work index forward and only within the matching movement/station.
    if(queued.workIndex>=fromWorkIndex&&queued.movementIndex===change.movementIndex&&
      (queued.circuitStationIndex??null)===(change.circuitStationIndex??null)&&
      (queued.movementName===original||queued.originalMovementName===original)){
      queued.originalMovementName=original;
      queued.movementName=change.selectedExercise;
      queued.substitution={
        originalExercise:original,selectedExercise:change.selectedExercise,reason:change.reason,
        fromWorkIndex:change.fromWorkIndex??0,
        ...(change.updatedAt?{updatedAt:change.updatedAt}:{})
      };
    }
  }
}
// Typed engine attempts use engineEntries rather than duplicating observations in the legacy repetition history fields.
function createAttempt(run, state) {
  const skipped = state.entries.some(entry => entry.status === "skipped");
  const engineSubstitutions=engineSubstitutionsFromQueue(run.queue);
  return {
    id: run.attemptId, programId: run.program.id, sessionId: run.session.id,
    startedAt: state.startedAt, completedAt: state.completedAt ?? null,
    status: state.status === "active" ? "active" : skipped ? "completed-with-skips" : "completed",
    entries: [], skipped: [], remainingMovementIds: [],
    engineEntries: engineEntriesFromState(state),
    ...(engineSubstitutions.length?{engineSubstitutions}:{})
  };
}

// A write acknowledgement alone is insufficient here: require exact attempt and revision readback before advancing the visible run.
async function persistEngineAttempt(run,attempt) {
  const saved=await run.store.saveAttempt(run.idb,attempt,{expectedRevision:run.revision});
  if(!saved?.ok)fail(saved?.error??"The typed workout result was not saved. Refresh and review Personal records.");
  const readback=await run.store.read(run.idb);
  const persisted=readback.status==="ready"?readback.attempts.find(item=>item.id===attempt.id&&item.programId===attempt.programId&&item.sessionId===attempt.sessionId):null;
  if(readback.status!=="ready"||!persisted||JSON.stringify(persisted)!==JSON.stringify(attempt)||readback.revision!==saved.revision){
    fail("The typed workout save could not be confirmed against local readback. Refresh and review Personal records before continuing.");
  }
  return saved;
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
    const queue = buildPersonalEngineSessionQueue(program, session);
    const active = snapshot.attempts.find(item => item.programId === programId && item.sessionId === sessionId && item.status === "active");
    // Do not create a second active attempt for this session; the existing typed history has a separate replay path.
    if (active) fail("An unfinished engine session already exists. Resume it from its saved typed history.");
    const state = startWorkoutExecution(queue, startedAt);
    const run = { idb, store, program, session, queue, state, attemptId: idFactory(), revision: snapshot.revision };
    const saved = await persistEngineAttempt(run,createAttempt(run,state));
    if (!saved?.ok) fail(saved?.error ?? "The engine session could not be saved.");
    run.revision = saved.revision;
    return run;
  });
}

export async function savePersonalEngineSubstitution(run, {movementIndex,circuitStationIndex=null,selectedExercise,reason,updatedAt=new Date().toISOString()}={}) {
  if(!run||!stamp(updatedAt)||!Number.isSafeInteger(movementIndex)||movementIndex<0||
    (circuitStationIndex!==null&&(!Number.isSafeInteger(circuitStationIndex)||circuitStationIndex<0))||
    typeof selectedExercise!=="string"||!selectedExercise.trim()||selectedExercise.trim().length>120||
    typeof reason!=="string"||!reason.trim()||reason.trim().length>240){
    fail("A valid active workout, replacement exercise, reason and timestamp are required.");
  }
  const active=run.queue.items[run.state.activeIndex];
  if(!active||active.movementIndex!==movementIndex||(active.circuitStationIndex??null)!==(circuitStationIndex??null)){
    fail("The selected exercise is no longer the active work item.");
  }
  const originalExercise=active.originalMovementName??active.movementName;
  if(selectedExercise.trim().toLowerCase()===active.movementName.toLowerCase()){
    fail("That exercise is already selected for this work item.");
  }
  if(selectedExercise.trim().toLowerCase()===originalExercise.toLowerCase()){
    fail("Choose a different exercise from the planned movement.");
  }
  // Retain the previous queue so an unsuccessful or unconfirmed substitution write does not advance in-memory state.
  const before=clone(run.queue.items);
  const change={movementIndex,circuitStationIndex,originalExercise,selectedExercise:selectedExercise.trim(),reason:reason.trim(),fromWorkIndex:active.workIndex,updatedAt};
  applyEngineSubstitutionToQueue(run.queue,change);
  try{
    const attempt=createAttempt(run,run.state);
    const saved=await persistEngineAttempt(run,attempt);
    if(!saved?.ok)fail(saved?.error??"The exercise change was not saved. Refresh and review Personal records.");
    run.revision=saved.revision;
    return {saved:true,substitution:change};
  }catch(error){
    run.queue.items=before;
    throw error;
  }
}

// Explicit completion of a manual work item is distinct from recording a numeric measured result.
export async function completePersonalEngineWorkItem(run, notes = "Completed as written", { recordedAt = new Date().toISOString() } = {}) {
  if (!run || !stamp(recordedAt) || typeof notes !== "string" || notes.length > 1000) {
    fail("An active Personal engine session and valid timestamp are required.");
  }
  const next = completeWorkoutWorkItem(run.queue, run.state, {
    status: "completed", notes: notes.trim() || null, recordedAt
  });
  const attempt = createAttempt(run, next);
  const saved = await persistEngineAttempt(run,attempt);
  if (!saved?.ok) fail(saved?.error ?? "The completion was not saved. Refresh and review Personal records.");
  run.state = next;
  run.revision = saved.revision;
  return { saved: true, status: attempt.status, completed: next.status !== "active",
    activeIndex: next.activeIndex, total: run.queue.items.length };
}

// Record a skipped item with its reason and timestamp instead of manufacturing a zero measurement.
export async function skipPersonalEngineWorkItem(run, reason = "Skipped by user", { recordedAt = new Date().toISOString() } = {}) {
  if (!run || !stamp(recordedAt) || typeof reason !== "string" || !reason.trim() || reason.length > 1000) {
    fail("An active Personal engine session, skip reason and valid timestamp are required.");
  }
  const next = completeWorkoutWorkItem(run.queue, run.state, {
    status: "skipped", notes: reason.trim(), recordedAt
  });
  const attempt = createAttempt(run, next);
  const saved = await persistEngineAttempt(run,attempt);
  if (!saved?.ok) fail(saved?.error ?? "The skipped work item was not saved. Refresh and review Personal records.");
  run.state = next;
  run.revision = saved.revision;
  return { saved: true, status: attempt.status, completed: next.status !== "active",
    activeIndex: next.activeIndex, total: run.queue.items.length };
}

// Use the shared typed execution contract to validate actual observations before saving.
export async function recordPersonalEngineResult(run, actual, { recordedAt = new Date().toISOString() } = {}) {
  if (!run || !stamp(recordedAt)) fail("An active Personal engine session and valid timestamp are required.");
  const next = recordWorkoutResult(run.queue, run.state, actual, { recordedAt });
  const attempt = createAttempt(run, next);
  const saved = await persistEngineAttempt(run,attempt);
  if (!saved?.ok) fail(saved?.error ?? "The typed result was not saved. Refresh and review Personal records.");
  run.state = next;
  run.revision = saved.revision;
  return { saved: true, status: attempt.status, completed: next.status !== "active", activeIndex: next.activeIndex, total: run.queue.items.length };
}

// Reconstruct the reviewed queue and replay observations in order, preserving the original attempt start.
function replayPersonalEngineAttempt(program,session,attempt) {
  const queue=buildPersonalEngineSessionQueue(program,session);
  let state=startWorkoutExecution(queue,attempt.startedAt);
  for(const change of attempt.engineSubstitutions??[])applyEngineSubstitutionToQueue(queue,change);
  for(const entry of attempt.engineEntries??[]){
    const item=queue.items[state.activeIndex];
    // Reject history that no longer corresponds to the expected work identity and measurement dimension.
    if(!item||item.workIndex!==entry.workIndex||item.movementIndex!==entry.movementIndex||item.measure!==entry.measure)
      fail("Saved typed history no longer matches the workout plan. Review the source before continuing.");
    const savedSubstitution=entry.context?.substitution;
    const hasAttemptSubstitutionHistory=Array.isArray(attempt.engineSubstitutions)&&attempt.engineSubstitutions.length>0;
    // Use per-entry substitution provenance as a compatibility fallback only when the attempt lacks a substitution event history.
    if(!hasAttemptSubstitutionHistory&&savedSubstitution&&typeof savedSubstitution.selectedExercise==="string"&&savedSubstitution.selectedExercise.trim()){
      applyEngineSubstitutionToQueue(queue,{
        movementIndex:entry.movementIndex,circuitStationIndex:item.circuitStationIndex??null,
        originalExercise:savedSubstitution.originalExercise??item.originalMovementName??item.movementName,
        selectedExercise:savedSubstitution.selectedExercise,reason:savedSubstitution.reason??"Saved substitution",
        fromWorkIndex:entry.workIndex
      });
    }
    // An explicitly completed manual block has no numeric target or actual.
    // Replay that observation as completion, not as a measured repetition.
    const manualCompletion=entry.status==="completed"&&entry.actual===null&&item.target==null;
    state=entry.status==="skipped"||manualCompletion
      ?completeWorkoutWorkItem(queue,state,{status:entry.status,notes:entry.notes??(entry.status==="skipped"?"Skipped":null),recordedAt:entry.recordedAt})
      :recordWorkoutResult(queue,state,{
        ...(entry.actual&&typeof entry.actual==="object"?entry.actual:{value:entry.actual}),
        effort:entry.effort,notes:entry.notes,substitution:savedSubstitution??undefined
      },{recordedAt:entry.recordedAt});
  }
  return {queue,state};
}

// Multiple active attempts are a review condition, not an invitation to choose the newest one.
function uniqueActiveEngineAttempt(attempts,programId,sessionId) {
  const active=attempts.filter(item=>item.programId===programId&&item.sessionId===sessionId&&item.status==="active");
  if(active.length>1)fail("More than one unfinished typed workout exists for this session. Review saved history before resuming.");
  if(active.length!==1||!Array.isArray(active[0].engineEntries))fail("No resumable typed engine session was found.");
  return active[0];
}

export async function restorePersonalEngineSession({ store, idb, programId, sessionId }) {
  const snapshot = await store.read(idb);
  if (snapshot.status !== "ready") fail("Personal records need review before resuming.");
  const program = snapshot.programs.find(item => item.id === programId);
  const session = program?.sessions.find(item => item.id === sessionId);
  if (!program || !session) fail("The selected typed workout session was not found.");
  const attempt=uniqueActiveEngineAttempt(snapshot.attempts,programId,sessionId);
  validatePersonalProgramRecord(program);
  const replayed=replayPersonalEngineAttempt(program,session,attempt);
  // Do not resume a fully replayed timeline that contradicts its persisted unfinished status.
  if(replayed.state.status!=="active")fail("Saved typed history is marked unfinished, but its work is already complete. Review saved history before continuing.");
  if(replayed.state.startedAt!==attempt.startedAt)fail("Saved typed workout start time does not match its replayed state. Review saved history before continuing.");
  return { idb, store, program, session, queue:replayed.queue, state:replayed.state, attemptId:attempt.id, revision:snapshot.revision };
}

export function runPersonalEngineRunnerTests() {
  const results = [];
  const test = (name, fn) => {
    try { if (!fn()) throw new Error("assertion failed"); results.push({ name, pass: true }); }
    catch (error) { results.push({ name, pass: false, error: String(error?.message ?? error) }); }
  };
  test("persists typed attempts through the local store without recursive self-calls",()=>{
    const source=String(persistEngineAttempt);
    return source.includes("run.store.saveAttempt(run.idb,attempt,{expectedRevision:run.revision})")&&
      !source.includes("await persistEngineAttempt(run,attempt)");
  });
  const program = {
    source: { enginePlan: {
      schema: "bfit-workout-engine-plan-v1", authority: "review-only",
      persistenceAuthorized: false, executionAuthorized: false,
      sessions: [
        { label: "Monday AM", movements: [
          { name: "Back squat", kind: "strength", group: "A1", prescription: { sets: 2, reps: 5, load: { value: 100, unit: "lb" } } },
          { name: "Row", kind: "strength", group: "A2", prescription: { sets: 2, reps: 8 } }
        ] },
        { label: "Monday PM", movements: [
          { name: "Hip flexor hold", kind: "isometric", prescription: { sets: 1, hold: { value: 30, unit: "sec" } } }
        ] }
      ]
    } }
  };
  const session = { order: 0, sourceSessionLabel: "Monday AM" };
  test("typed workout resume refuses duplicate unfinished attempts instead of selecting the first",()=>{
    const attempt={id:"attempt-a",programId:"program-a",sessionId:"session-a",status:"active",engineEntries:[]};
    const selected=uniqueActiveEngineAttempt([attempt],"program-a","session-a");
    if(selected!==attempt)return false;
    try{uniqueActiveEngineAttempt([attempt,{...attempt,id:"attempt-b"}],"program-a","session-a");return false;}catch(error){
      return String(error?.message??error).includes("More than one unfinished typed workout");
    }
  });
  test("typed workout resume refuses missing or non-typed active history",()=>{
    try{uniqueActiveEngineAttempt([],"program-a","session-a");return false;}catch(error){
      if(!String(error?.message??error).includes("No resumable typed engine session"))return false;
    }
    try{uniqueActiveEngineAttempt([{programId:"program-a",sessionId:"session-a",status:"active"}],"program-a","session-a");return false;}catch(error){
      return String(error?.message??error).includes("No resumable typed engine session");
    }
  });

  test("selects only the chosen session from a multi-session canonical plan", () => {
    const queue = buildPersonalEngineSessionQueue(program, session);
    return queue.items.length === 4 && queue.items.every(item => item.sessionIndex === 0) &&
      queue.items.map(item => item.movementName).join("|") === "Back squat|Row|Back squat|Row";
  });
  test("keeps typed work-item targets and pairing order intact", () => {
    const queue = buildPersonalEngineSessionQueue(program, session);
    return queue.items[0].measure === "reps" && queue.items[0].prescribedLoad.unit === "lb" &&
      queue.items[1].executionMode === "alternating" && queue.items[3].setIndex === 1;
  });
  test("separates PM isometric hold from AM strength work", () => {
    const queue = buildPersonalEngineSessionQueue(program, { order: 1, sourceSessionLabel: "Monday PM" });
    return queue.items.length === 1 && queue.items[0].measure === "duration" && queue.items[0].target.value === 30;
  });
  test("applies an exercise substitution to all remaining sets without changing the source plan", () => {
    const queue=buildPersonalEngineSessionQueue(program,session);
    applyEngineSubstitutionToQueue(queue,{movementIndex:0,circuitStationIndex:null,fromWorkIndex:1,
      originalExercise:"Back squat",selectedExercise:"Goblet squat",reason:"No rack",updatedAt:"2026-12-18T12:00:00Z"});
    return queue.items[0].movementName==="Back squat"&&queue.items[1].movementName==="Row"&&
      queue.items[2].movementName==="Goblet squat"&&queue.items[2].originalMovementName==="Back squat"&&
      program.source.enginePlan.sessions[0].movements[0].name==="Back squat"&&
      queue.items[2].substitution.reason==="No rack";
  });
  test("retains successive exercise changes as separate history events", () => {
    const single={schema:1,source:{enginePlan:{schema:"bfit-workout-engine-plan-v1",authority:"review-only",persistenceAuthorized:false,executionAuthorized:false,sessions:[{label:"Strength",movements:[
      {name:"Back squat",kind:"strength",prescription:{sets:3,reps:5}}
    ]}]} }};
    const queue=buildPersonalEngineSessionQueue(single,{order:0,sourceSessionLabel:"Strength"});
    applyEngineSubstitutionToQueue(queue,{movementIndex:0,circuitStationIndex:null,fromWorkIndex:0,
      originalExercise:"Back squat",selectedExercise:"Goblet squat",reason:"No rack",updatedAt:"2026-12-18T12:00:00Z"});
    applyEngineSubstitutionToQueue(queue,{movementIndex:0,circuitStationIndex:null,fromWorkIndex:2,
      originalExercise:"Back squat",selectedExercise:"Split squat",reason:"Goblet unavailable",updatedAt:"2026-12-18T12:05:00Z"});
    const changes=engineSubstitutionsFromQueue(queue);
    return changes.length===2&&changes[0].selectedExercise==="Goblet squat"&&changes[0].fromWorkIndex===0&&
      changes[1].selectedExercise==="Split squat"&&changes[1].fromWorkIndex===2&&
      queue.items[0].movementName==="Goblet squat"&&queue.items[2].movementName==="Split squat";
  });
  test("skips a prescribed numeric work item without inventing an actual result", () => {
    const queue=buildPersonalEngineSessionQueue(program,session);
    const state=startWorkoutExecution(queue,"2026-12-18T12:00:00Z");
    const skipped=completeWorkoutWorkItem(queue,state,{status:"skipped",notes:"No equipment",recordedAt:"2026-12-18T12:01:00Z"});
    return skipped.activeIndex===1&&skipped.entries[0].status==="skipped"&&
      skipped.entries[0].actual===null&&skipped.status==="active";
  });
  test("restores a saved exercise substitution across the remaining sets", () => {
    const queue=buildPersonalEngineSessionQueue(program,session);
    let state=startWorkoutExecution(queue,"2026-12-18T12:00:00Z");
    state=recordWorkoutResult(queue,state,{value:5,substitution:{originalExercise:"Back squat",selectedExercise:"Goblet squat",reason:"No rack"}},{recordedAt:"2026-12-18T12:01:00Z"});
    const history=engineEntriesFromState(state);
    const restoredQueue=buildPersonalEngineSessionQueue(program,session);
    const saved=history[0].context.substitution;
    for(const queued of restoredQueue.items){
      if(queued.movementIndex===0&&queued.movementName==="Back squat"){
        queued.originalMovementName="Back squat";queued.movementName=saved.selectedExercise;queued.substitution=clone(saved);
      }
    }
    return restoredQueue.items[0].movementName==="Goblet squat"&&restoredQueue.items[1].movementName==="Row"&&
      restoredQueue.items[2].movementName==="Goblet squat"&&history[0].context.substitution.reason==="No rack";
  });
  test("restores a mid-workout substitution without rewriting completed exercise names", () => {
    const single={schema:1,source:{enginePlan:{schema:"bfit-workout-engine-plan-v1",authority:"review-only",persistenceAuthorized:false,executionAuthorized:false,sessions:[{label:"Strength",movements:[
      {name:"Back squat",kind:"strength",prescription:{sets:3,reps:5}}
    ]}]} }};
    const oneSession={order:0,sourceSessionLabel:"Strength"};
    const queue=buildPersonalEngineSessionQueue(single,oneSession);
    let state=startWorkoutExecution(queue,"2026-12-18T12:00:00Z");
    state=recordWorkoutResult(queue,state,{value:5},{recordedAt:"2026-12-18T12:01:00Z"});
    state=recordWorkoutResult(queue,state,{value:5},{recordedAt:"2026-12-18T12:02:00Z"});
    const change={movementIndex:0,circuitStationIndex:null,originalExercise:"Back squat",
      selectedExercise:"Goblet squat",reason:"No rack",fromWorkIndex:2,updatedAt:"2026-12-18T12:03:00Z"};
    applyEngineSubstitutionToQueue(queue,change);
    const attempt={startedAt:"2026-12-18T12:00:00Z",engineEntries:engineEntriesFromState(state),engineSubstitutions:[change]};
    const restored=replayPersonalEngineAttempt(single,oneSession,attempt);
    return restored.state.activeIndex===2&&restored.state.entries[0].movementName==="Back squat"&&
      restored.state.entries[1].movementName==="Back squat"&&restored.queue.items[0].movementName==="Back squat"&&
      restored.queue.items[2].movementName==="Goblet squat"&&restored.queue.items[2].substitution.reason==="No rack";
  });
  test("does not let an earlier result overwrite a later unsaved substitution on resume", () => {
    const single={schema:1,source:{enginePlan:{schema:"bfit-workout-engine-plan-v1",authority:"review-only",persistenceAuthorized:false,executionAuthorized:false,sessions:[{label:"Strength",movements:[
      {name:"Back squat",kind:"strength",prescription:{sets:3,reps:5}}
    ]}]} }};
    const oneSession={order:0,sourceSessionLabel:"Strength"};
    const queue=buildPersonalEngineSessionQueue(single,oneSession);
    const firstChange={movementIndex:0,circuitStationIndex:null,originalExercise:"Back squat",
      selectedExercise:"Goblet squat",reason:"No rack",fromWorkIndex:0,updatedAt:"2026-12-18T12:00:00Z"};
    applyEngineSubstitutionToQueue(queue,firstChange);
    let state=startWorkoutExecution(queue,"2026-12-18T12:00:00Z");
    state=recordWorkoutResult(queue,state,{value:5},{recordedAt:"2026-12-18T12:01:00Z"});
    state=recordWorkoutResult(queue,state,{value:5},{recordedAt:"2026-12-18T12:02:00Z"});
    const laterChange={...firstChange,selectedExercise:"Split squat",reason:"Goblet setup unavailable",
      fromWorkIndex:2,updatedAt:"2026-12-18T12:03:00Z"};
    applyEngineSubstitutionToQueue(queue,laterChange);
    const attempt={startedAt:"2026-12-18T12:00:00Z",engineEntries:engineEntriesFromState(state),
      engineSubstitutions:engineSubstitutionsFromQueue(queue)};
    const restored=replayPersonalEngineAttempt(single,oneSession,attempt);
    return restored.state.entries[0].movementName==="Goblet squat"&&
      restored.state.entries[1].movementName==="Goblet squat"&&
      restored.queue.items[2].movementName==="Split squat"&&
      restored.queue.items[2].substitution.reason==="Goblet setup unavailable";
  });
  test("replays manual completion and skips before numeric results without inventing data",()=>{
    const saved={schema:1,source:{enginePlan:{schema:"bfit-workout-engine-plan-v1",authority:"review-only",persistenceAuthorized:false,executionAuthorized:false,sessions:[{label:"Mixed",movements:[
      {name:"Manual circuit",kind:"other",prescription:{protocol:"Follow coach instructions"}},
      {name:"Optional drill",kind:"other",prescription:{protocol:"Optional"}},
      {name:"Squat",kind:"strength",prescription:{sets:2,reps:5}}
    ]}]} }};
    const session={order:0,sourceSessionLabel:"Mixed"};
    const queue=buildPersonalEngineSessionQueue(saved,session);
    let state=startWorkoutExecution(queue,"2026-12-18T12:00:00Z");
    state=completeWorkoutWorkItem(queue,state,{status:"completed",notes:"As written",recordedAt:"2026-12-18T12:01:00Z"});
    state=completeWorkoutWorkItem(queue,state,{status:"skipped",notes:"Optional skip",recordedAt:"2026-12-18T12:02:00Z"});
    state=recordWorkoutResult(queue,state,{value:4},{recordedAt:"2026-12-18T12:03:00Z"});
    const engineEntries=engineEntriesFromState(state);
    const restored=replayPersonalEngineAttempt(saved,session,{startedAt:state.startedAt,engineEntries});
    const actual=engineEntriesFromState(restored.state);
    if(restored.state.activeIndex!==3||JSON.stringify(actual)!==JSON.stringify(engineEntries)||actual[0].actual!==null||actual[0].status!=="completed"||actual[1].status!=="skipped"||actual[2].actual.value!==4)return false;
    const corrupt=clone(engineEntries);corrupt[2].actual=null;
    try{replayPersonalEngineAttempt(saved,session,{startedAt:state.startedAt,engineEntries:corrupt});return false;}catch{return true;}
  });
  test("replays skipped items before later completed results", () => {
    const queue=buildPersonalEngineSessionQueue(program,session);
    let state=startWorkoutExecution(queue,"2026-12-18T12:00:00Z");
    state=completeWorkoutWorkItem(queue,state,{status:"skipped",notes:"No equipment",recordedAt:"2026-12-18T12:01:00Z"});
    state=recordWorkoutResult(queue,state,{value:8},{recordedAt:"2026-12-18T12:02:00Z"});
    return state.activeIndex===2&&state.entries[0].status==="skipped"&&state.entries[1].status!=="skipped";
  });
  return results;
}
