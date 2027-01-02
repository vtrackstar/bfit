import {
  validatePersonalProgramRecord,
  validatePersonalProgramsRow,
  validatePersonalHistoryRow,
  validatePersonalHistoryRecord
} from "./personal-records-candidate.mjs";

// The program library and attempt history are separate rows in the same existing guest authority; never create an independent store for them.
const PROGRAM_KEY = "bfit-personal-programs-v1";
const HISTORY_KEY = "bfit-personal-session-history-v1";
const clone = value => JSON.parse(JSON.stringify(value));
const emptyPrograms = () => ({ schema: 1, programs: [] });
const emptyHistory = () => ({ schema: 1, attempts: [] });
// Match the existing Personal-row and guest-authority bounds. Capacity is an
// expected refusal, not corrupt data; do not throw inside the transaction.
const MAX_PERSONAL_ROW_CHARS = 7_000_000;
const MAX_GUEST_CHARS = 8_000_000;
const MAX_GUEST_ROWS = 10_000;
const proposedWriteRefusal = () => ({ok:false,error:"This change could not be saved without invalidating workout records. Review the workout and try again. Existing records have not changed."});
const capacityRefusal = () => ({ok:false,error:"Device workout record capacity reached. Keep the source file, export a backup and review saved records before adding more. Existing records have not changed."});
// Check the proposed row sizes and whole-authority capacity before staging; replacing a row must not count its previous contents twice.
function canStagePersonalRows(storage, replacements) {
  if ([...replacements.values()].some(value=>value.length>MAX_PERSONAL_ROW_CHARS)) return false;
  // The production authority exposes the complete transaction-local storage.
  // Older isolated test adapters may only expose getItem/setItem.
  if (!Number.isSafeInteger(storage.length) || typeof storage.key!=="function") return true;
  let size=0, count=0;
  for (let index=0;index<storage.length;index++) {
    const key=storage.key(index);
    if (replacements.has(key)) continue;
    const value=storage.getItem(key);
    if (typeof key!=="string"||typeof value!=="string") throw new Error("Invalid transaction-local authority row");
    size+=key.length+value.length; count++;
  }
  for (const [key,value] of replacements) {size+=key.length+value.length; count++;}
  return size<=MAX_GUEST_CHARS&&count<=MAX_GUEST_ROWS;
}

// A quarantined or unavailable snapshot is not an empty library. Validate history against its corresponding program inventory.
function decodeRows(snapshot) {
  if (!snapshot || snapshot.quarantined !== false || !Array.isArray(snapshot.rows)) {
    throw new Error("Personal local records require a ready, non-quarantined authority");
  }
  const rows = new Map(snapshot.rows);
  const programs = validatePersonalProgramsRow(PROGRAM_KEY, rows.get(PROGRAM_KEY) ?? JSON.stringify(emptyPrograms()));
  const history = validatePersonalHistoryRow(HISTORY_KEY, rows.get(HISTORY_KEY) ?? JSON.stringify(emptyHistory()), programs);
  return { programs, history };
}

// Inject the existing authority's inspect and revisioned mutation ports; this adapter does not own IndexedDB transactions.
export function createPersonalLocalStore({ inspectAuthority, mutateAuthority }) {
  if (typeof inspectAuthority !== "function" || typeof mutateAuthority !== "function") {
    throw new Error("The existing BFit local authority adapters are required");
  }
  // Expose detached copies for UI use. Empty arrays under an unavailable/review status must not be treated as authorization to overwrite saved data.
  async function read(idb) {
    const inspected = await inspectAuthority(idb);
    if (inspected?.status !== "ready" || !inspected.snapshot) {
      return { status: inspected?.status ?? "unavailable", revision: null, programs: [], attempts: [] };
    }
    try {
      const { programs, history } = decodeRows(inspected.snapshot);
      return { status: "ready", revision: inspected.snapshot.revision, programs: clone(programs.programs), attempts: clone(history.attempts) };
    } catch {
      return { status: "review-required", revision: inspected.snapshot.revision, programs: [], attempts: [] };
    }
  }
  // Validate the proposal and require the revision observed by the caller before entering the authority transaction.
  async function saveProgram(idb, program, { expectedRevision } = {}) {
    validatePersonalProgramRecord(program);
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) throw new Error("Expected local revision is required");
    return mutateAuthority(idb, {
      expectedRevision,
      decide(storage) {
        const programs = validatePersonalProgramsRow(PROGRAM_KEY, storage.getItem(PROGRAM_KEY) ?? JSON.stringify(emptyPrograms()));
        validatePersonalHistoryRow(HISTORY_KEY, storage.getItem(HISTORY_KEY) ?? JSON.stringify(emptyHistory()), programs);
        // A new program may not reuse an existing identity, even if its displayed name is different.
        if (programs.programs.some(item => item.id === program.id)) return { ok: false, error: "Program ID already exists" };
        if (programs.programs.length>=500) return capacityRefusal();
        programs.programs.push(clone(program));
        const programRow=JSON.stringify(programs), historyRow=storage.getItem(HISTORY_KEY);
        const replacements=new Map([[PROGRAM_KEY,programRow]]);
        // Initialize the missing companion history row only; preserve any existing history.
        if (historyRow===null) replacements.set(HISTORY_KEY,JSON.stringify(emptyHistory()));
        if (!canStagePersonalRows(storage,replacements)) return capacityRefusal();
        try { validatePersonalProgramsRow(PROGRAM_KEY,programRow); } catch { return proposedWriteRefusal(); }
        for (const [key,value] of replacements) storage.setItem(key,value);
        return { ok: true, programId: program.id };
      }
    });
  }
  // An edit preserves the saved program identity and must remain compatible with all previously recorded attempts.
  async function updateProgram(idb, program, { expectedRevision } = {}) {
    validatePersonalProgramRecord(program);
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) throw new Error("Expected local revision is required");
    return mutateAuthority(idb, {
      expectedRevision,
      decide(storage) {
        const programs = validatePersonalProgramsRow(PROGRAM_KEY, storage.getItem(PROGRAM_KEY) ?? JSON.stringify(emptyPrograms()));
        const history = validatePersonalHistoryRow(HISTORY_KEY, storage.getItem(HISTORY_KEY) ?? JSON.stringify(emptyHistory()), programs);
        const index = programs.programs.findIndex(item => item.id === program.id);
        if (index < 0) return { ok: false, error: "Saved workout no longer exists on this device" };
        const next = { schema: 1, programs: programs.programs.map((item, itemIndex) => itemIndex === index ? clone(program) : item) };
        const programRow=JSON.stringify(next);
        if (!canStagePersonalRows(storage,new Map([[PROGRAM_KEY,programRow]]))) return capacityRefusal();
        try {
          validatePersonalProgramsRow(PROGRAM_KEY,programRow);
          // Revalidate against the proposed program inventory before committing so an edit cannot orphan existing movement references.
          validatePersonalHistoryRow(HISTORY_KEY, JSON.stringify(history), next);
        } catch { return proposedWriteRefusal(); }
        storage.setItem(PROGRAM_KEY,programRow);
        return { ok: true, programId: program.id };
      }
    });
  }
  // Replace the current attempt by stable attempt ID rather than creating another record for every set or status update.
  async function saveAttempt(idb, attempt, { expectedRevision } = {}) {
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) throw new Error("Expected local revision is required");
    return mutateAuthority(idb, {
      expectedRevision,
      decide(storage) {
        const programs = validatePersonalProgramsRow(PROGRAM_KEY, storage.getItem(PROGRAM_KEY) ?? JSON.stringify(emptyPrograms()));
        const history = validatePersonalHistoryRow(HISTORY_KEY, storage.getItem(HISTORY_KEY) ?? JSON.stringify(emptyHistory()), programs);
        const next = { schema: 1, attempts: history.attempts.filter(item => item.id !== attempt.id) };
        next.attempts.push(clone(attempt));
        const historyRow=JSON.stringify(next);
        if (next.attempts.length>10000||!canStagePersonalRows(storage,new Map([[HISTORY_KEY,historyRow]]))) return capacityRefusal();
        // Invalid proposed history is an ordinary refusal; do not quarantine valid existing records for an invalid new write.
        try { validatePersonalHistoryRecord(next, programs); } catch { return proposedWriteRefusal(); }
        storage.setItem(HISTORY_KEY,historyRow);
        return { ok: true, attemptId: attempt.id, attemptStatus: attempt.status };
      }
    });
  }
  return Object.freeze({ read, saveProgram, updateProgram, saveAttempt });
}

function tests() {
  const results = [];
  const test = (name, fn) => {
    try { if (!fn()) throw new Error("assertion failed"); results.push({ name, pass: true }); }
    catch (error) { results.push({ name, pass: false, error: String(error) }); }
  };
  const cloneState = x => JSON.parse(JSON.stringify(x));
  // This isolated test double simulates optimistic revision checks and quarantine on exceptions; it does not qualify real IndexedDB durability.
  function memoryAuthority() {
    let snapshot = { schema: 1, revision: 0, quarantined: false, rows: [] };
    return {
      inspectAuthority: async () => ({ status: "ready", snapshot: cloneState(snapshot) }),
      mutateAuthority: async (_idb, { expectedRevision, decide }) => {
        if (expectedRevision !== snapshot.revision) return { ok: false, revision: snapshot.revision, error: "Record changed; review again" };
        const map = new Map(snapshot.rows);
        const storage = {
          get length(){return map.size;},
          key:index=>[...map.keys()][index]??null,
          getItem: key => map.get(key) ?? null,
          setItem: (key, value) => map.set(String(key), String(value)),
          removeItem: key => map.delete(key)
        };
        let result;
        try { result=decide(storage); } catch(error) {
          snapshot={...snapshot,revision:snapshot.revision+1,quarantined:true};
          return {ok:false,revision:snapshot.revision,quarantined:true,error:String(error)};
        }
        if (!result || typeof result.ok !== "boolean" || !result.ok) return { ...result, revision: snapshot.revision };
        const rows = [...map];
        // Simulate the same strict snapshot allowlist after the adapter has staged its write.
        for (const [key, value] of rows) {
          if (key === PROGRAM_KEY) validatePersonalProgramsRow(key, value);
          else if (key === HISTORY_KEY) {
            const programs = validatePersonalProgramsRow(PROGRAM_KEY, map.get(PROGRAM_KEY) ?? JSON.stringify(emptyPrograms()));
            validatePersonalHistoryRow(key, value, programs);
          } else if (!/^(bfit-nutrition-v1:|bfit-safety-v1:)/.test(key) &&
              !["bfit-50plus-v1","bfit-weekend-warrior-v1","bfit.conditioning.public.v1","bfit-mobility-draft-v1","bfit-glutes-v1","bfit-first-pistol-squat-v1","bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-5k-dev-v1"].includes(key)) {
            throw new Error("Unknown local authority key");
          }
        }
        snapshot = { schema: 1, revision: snapshot.revision + 1, quarantined: false, rows };
        return { ...result, revision: snapshot.revision };
      }
    };
  }
  let id = 0;
  const idFactory = () => "bfit-store-" + String(++id).padStart(8, "0");
  const now = "2026-12-15T16:00:00.000Z";
  const csv = [
    "phase,week,day,date,session,exercise,sets,reps,load,load unit,load basis,side basis,rest,rest unit",
    "Prep,1,Monday,2027-01-04,AM,Back squat,2,5,100,lb,combined,total,2,min",
    "Prep,1,Monday,2027-01-04,AM,Push-up,2,8,,,,,,"
  ].join(String.fromCharCode(10));
  const parsed = previewImport(csv);
  const assembled = assembleReviewDraft(parsed);
  const candidate = createProgramContractCandidate(assembled.draft, { name: "My Personal Plan" });
  const program = createPersonalProgramRecord(candidate, {
    name: "My Personal Plan", createdAt: now, idFactory,
    executionMetricBySourceRow: { "2": "loaded-repetitions", "3": "repetitions" }
  });
  const authority = memoryAuthority();
  const store = createPersonalLocalStore(authority);
  test("requires the existing authority adapters; no second database is accepted", () => {
    try { createPersonalLocalStore({}); return false; } catch { return true; }
  });
  const read0 = store.read(null);
  return read0.then(async initial => {
    test("reads an empty personal library from the existing local authority", () => initial.status === "ready");
    test("empty library exposes current snapshot revision", () => initial.revision === 0 && initial.programs.length === 0);
    const saved = await store.saveProgram(null, program, { expectedRevision: initial.revision });
    test("saves a reviewed program using the existing authority revision", () => saved.ok && saved.revision === 1);
    const loaded = await store.read(null);
    test("reload returns the saved program and preserves the original snapshot", () => loaded.status === "ready" && loaded.programs[0].id === program.id && loaded.revision === 1);
    const duplicate = await store.saveProgram(null, program, { expectedRevision: loaded.revision });
    test("duplicate program IDs are refused without a revision increment", () => duplicate.ok === false && duplicate.revision === 1);
    // Exercise a competing revision, not just duplicate program identity.
    const stale = await store.saveProgram(null, { ...program, id: idFactory(), name: "Stale copy" }, { expectedRevision: 0 });
    test("stale writes are rejected by optimistic revision control", () => stale.ok === false && stale.revision === 1);
    const session = program.sessions[0];
    const plan = prepareNativeSession(candidate.candidate.sessions[0], {
      executionMetricBySourceRow: { "2": "loaded-repetitions", "3": "repetitions" }
    }).plan;
    let state = startSessionRun(plan, { startedAt: now });
    state = recordSet(state, plan, { reps: 5, load: 100, loadUnit: "lb", loadBasis: "combined", sideBasis: "total" }, { recordedAt: now });
    const attempt = createPersonalAttemptRecord(program, session.id, state, { attemptId: idFactory(), idFactory });
    const attemptSave = await store.saveAttempt(null, attempt, { expectedRevision: loaded.revision });
    test("saves set history through the same revisioned local authority", () => attemptSave.ok && attemptSave.revision === 2);
    const withAttempt = await store.read(null);
    test("reload returns the attempt mapped to the saved movement ID", () => withAttempt.attempts.length === 1 && withAttempt.attempts[0].entries[0].movementId === session.movements[0].id);
    // The attempt update fixture must preserve its ID and existing recorded entries while changing its status.
    const changedAttempt = { ...attempt, status: "completed-with-skips", completedAt: "2026-12-15T16:10:00.000Z", remainingMovementIds: session.movements.map(m => m.id) };
    const update = await store.saveAttempt(null, changedAttempt, { expectedRevision: withAttempt.revision });
    test("updates an in-progress attempt by stable attempt ID instead of duplicating it", () => update.ok && update.revision === 3);
    const afterUpdate = await store.read(null);
    test("attempt updates replace the same history record", () => afterUpdate.attempts.length === 1 && afterUpdate.attempts[0].status === "completed-with-skips");
    const conflict = await store.saveAttempt(null, attempt, { expectedRevision: 0 });
    test("stale attempt saves are rejected", () => conflict.ok === false && conflict.revision === 3);
    const substitutedProgram = { ...program, updatedAt: "2026-12-15T16:01:00.000Z", sessions: program.sessions.map((item, index) => index === 0 ? { ...item, movements: item.movements.map((movement, movementIndex) => movementIndex === 0 ? { ...movement, name: "Goblet squat" } : movement) } : item) };
    const substitution = await store.updateProgram(null, substitutedProgram, { expectedRevision: afterUpdate.revision });
    test("updates an existing saved workout through the same revisioned authority", () => substitution.ok === true && substitution.revision === 4);
    const afterSubstitution = await store.read(null);
    test("exercise substitutions preserve movement IDs and existing workout history", () => afterSubstitution.status === "ready" && afterSubstitution.programs[0].sessions[0].movements[0].id === program.sessions[0].movements[0].id && afterSubstitution.programs[0].sessions[0].movements[0].name === "Goblet squat" && afterSubstitution.attempts.length === 1 && afterSubstitution.attempts[0].entries[0].movementId === program.sessions[0].movements[0].id);
    // Compare complete before/after authority snapshots to protect existing rows and revision on rejected writes.
    const beforeInvalid=await authority.inspectAuthority(null);
    const invalid = { ...attempt, programId: "unknown-program" };
    let unknownProgramRejected=false,directUnknownProgramRejected=false,invalidResult=null;
    try { validatePersonalHistoryRecord({schema:1,attempts:[invalid]},{schema:1,programs:[program]}); }
    catch { directUnknownProgramRejected=true; }
    try { invalidResult=await store.saveAttempt(null, invalid, { expectedRevision: afterUpdate.revision }); unknownProgramRejected=invalidResult?.ok===false; }
    catch { unknownProgramRejected=true; }
    test("unknown program references are refused", () => unknownProgramRejected&&directUnknownProgramRejected);
    const afterInvalid=await authority.inspectAuthority(null);
    test("invalid proposed history is refused without quarantining existing records",()=>invalidResult?.ok===false&&JSON.stringify(beforeInvalid.snapshot)===JSON.stringify(afterInvalid.snapshot));
    // Changing a referenced movement identity is intentionally invalid even when all other program data is well formed.
    const incompatible=clone(substitutedProgram);incompatible.sessions[0].movements[0].id=idFactory();
    const editRefused=await store.updateProgram(null,incompatible,{expectedRevision:afterInvalid.snapshot.revision});
    const afterEdit=await authority.inspectAuthority(null);
    test("an edit that would orphan existing workout history is refused without a revision change",()=>editRefused.ok===false&&JSON.stringify(afterInvalid.snapshot)===JSON.stringify(afterEdit.snapshot));
    const readable=await store.read(null);
    test("valid completed history survives invalid proposed edits and history writes",()=>readable.status==="ready"&&JSON.stringify(readable.attempts)===JSON.stringify(afterSubstitution.attempts));
    const existingRows=new Map([["bfit-existing", "x".repeat(MAX_GUEST_CHARS-100)]]);
    const enumerable={get length(){return existingRows.size;},key:index=>[...existingRows.keys()][index]??null,getItem:key=>existingRows.get(key)??null};
    test("aggregate capacity refusal accounts for other existing record families",()=>!canStagePersonalRows(enumerable,new Map([[PROGRAM_KEY,"x".repeat(100)]])));
    test("replacing a row counts the replacement only once",()=>canStagePersonalRows(enumerable,new Map([["bfit-existing","x"]])));
    test("a Personal row above its limit is refused before staging",()=>!canStagePersonalRows(enumerable,new Map([[PROGRAM_KEY,"x".repeat(MAX_PERSONAL_ROW_CHARS+1)]])));
    // Capacity fixture intentionally uses large synthetic notes to test refusal without deleting or quarantining previous records.
    const large=clone(program);large.id=idFactory();large.name="Capacity fixture";
    large.source.notes=Array.from({length:860},(_,index)=>({sourceBlock:index,style:null,text:"x".repeat(8192)}));
    const beforeLimit=await authority.inspectAuthority(null);
    const refused=await store.saveProgram(null,large,{expectedRevision:beforeLimit.snapshot.revision});
    const afterLimit=await authority.inspectAuthority(null);
    test("capacity exhaustion is a normal refusal with unchanged revision and rows",()=>refused.ok===false&&/capacity reached/i.test(refused.error)&&JSON.stringify(beforeLimit.snapshot)===JSON.stringify(afterLimit.snapshot));
    test("previous saved workouts and history remain readable after capacity refusal",()=>afterLimit.status==="ready"&&!afterLimit.snapshot.quarantined);
    return results;
  });
}
export { tests as runTests };
import { previewImport } from "./preview-delimited.mjs";
import { assembleReviewDraft } from "./assemble-review-draft.mjs";
import { createProgramContractCandidate } from "./program-contract-candidate.mjs";
import { createPersonalProgramRecord, createPersonalAttemptRecord } from "./personal-records-candidate.mjs";
import { prepareNativeSession, startSessionRun, recordSet } from "./native-session-runner-candidate.mjs";
if (typeof process !== "undefined" && process.argv[1] && new URL(import.meta.url).pathname.endsWith("/" + process.argv[1].split("/").pop())) {
  tests().then(results => { console.log(JSON.stringify(results, null, 2)); if (results.some(x => !x.pass)) process.exitCode = 1; });
}
