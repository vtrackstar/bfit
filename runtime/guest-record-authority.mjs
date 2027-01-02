// Independent production-owned local record authority for the guest BFit app.
// This module intentionally does not import or rename the diagnostic fixture.
import { validateNutritionRow } from "../nutrition/nutrition-authority-bridge.mjs";
import { createGuestAuthoritySnapshotValidator } from "../technical/workout-import/guest-authority-snapshot-validator.mjs";
import { reviewNativeSnapshot } from "../app/native-recovery-review.mjs";
import { reviewRoutineSemantics } from "../app/routine-record-review.mjs";
import "../shared/safety-ledger.js";

const DB = "bfit-guest-records-v1";
const STORE = "authority";
const KEY = "snapshot";
const ADMISSION = "authority-admission-v1";
const CONFLICT = "authority-external-conflict-v1";
const PROGRAMS = "bfit-personal-programs-v1";
const HISTORY = "bfit-personal-session-history-v1";
const fail = message => { throw new Error(message); };
const clone = value => structuredClone(value);
const uuid = value => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
const ALLOWED_ORIGINS = new Set([
  "https://bfit-app.trainwithbfit.workers.dev",
  "https://bfit-host-rehearsal.trainwithbfit.workers.dev"
]);

const retainedKeys = new Set([
  "bfit-first-pushup-v1", "bfit-first-pullup-v1", "bfit-first-pistol-squat-v1",
  "bfit-first-5k-dev-v1", "bfit-glutes-v1", "bfit-mobility-draft-v1",
  "bfit.conditioning.public.v1", "bfit-50plus-v1", "bfit-weekend-warrior-v1",
  "bfit-fixture-5k-attempt", "bfit-fixture-cutover-baseline-v1"
]);
const shellKeys = new Set([
  "bfit-first-pushup-v1", "bfit-first-pullup-v1", "bfit-first-pistol-squat-v1",
  "bfit-first-5k-dev-v1", "bfit-glutes-v1", "bfit-mobility-draft-v1",
  "bfit.conditioning.public.v1", "bfit-50plus-v1", "bfit-weekend-warrior-v1"
]);

const validateSnapshot = createGuestAuthoritySnapshotValidator({
  validateNutritionRow,
  reviewNativeSnapshot(snapshot) {
    // The legacy native reviewer is deliberately kept read-only and is given
    // only its supported native/routine/safety/receipt families. Personal rows
    // are validated independently by the production snapshot validator.
    const rows = snapshot.rows.filter(([key]) => key !== PROGRAMS && key !== HISTORY);
    return reviewNativeSnapshot({ ...snapshot, rows });
  },
  reviewRoutineSemantics,
  validateSafetyRows(safetyRows) {
    try {
      const map = new Map(safetyRows);
      const keys = [...map.keys()];
      const storage = {
        length: keys.length,
        key(index) { return keys[index] ?? null; },
        getItem(key) { return map.get(key) ?? null; }
      };
      const ledger = globalThis.BFitSafetyLedger.createStore(storage);
      return [
        "first-push-up", "first-pull-up", "first-5k", "first-pistol-squat",
        "build-mobility", "build-conditioning", "build-glutes", "keep-moving", "weekend-warrior"
      ].every(source => ledger.inspect(source)?.ok === true);
    } catch { return false; }
  }
});

export function validateGuestSnapshot(snapshot) {
  return validateSnapshot(snapshot);
}

// Admission is bound to the observed destination; the existence of an IndexedDB snapshot alone does not admit records.
function verifyAdmission(snapshot, admission, conflict, expectedDestination) {
  if (!snapshot || !admission || Object.keys(admission).sort().join(",") !== "destinationObservation,kind,releaseAdmission,version" ||
      admission.version !== 1 || admission.kind !== "fresh-local" || admission.releaseAdmission !== false ||
      !/^[a-f0-9]{64}$/.test(admission.destinationObservation) ||
      !expectedDestination?.accepted?.includes(admission.destinationObservation)) fail("Guest authority admission is missing, invalid, or belongs to another destination");
  if (conflict !== undefined) {
    if (!snapshot.quarantined || !conflict || conflict.version !== 1 || conflict.kind !== "later-known-source-evidence" ||
        typeof conflict.raw !== "string" || !/^[a-f0-9]{64}$/.test(conflict.digest)) fail("Guest authority conflict requires review");
  }
}

function assertSupportedOrigin() {
  const path = globalThis.location?.pathname;
  if (globalThis.isSecureContext !== true || !ALLOWED_ORIGINS.has(globalThis.location?.origin) ||
      typeof path !== "string" || !path.startsWith("/bfit/app/") || /[%\\]/.test(path) ||
      path.split("/").some(part => part === "." || part === "..")) fail("Unsupported guest authority origin");
}

async function openDatabase(idb, { create = true } = {}) {
  assertSupportedOrigin();
  return new Promise((resolve, reject) => {
    const request = idb.open(DB, 1);
    let blocked = false;
    request.onupgradeneeded = () => {
      // A read-only inspection must not initialize a missing authority database.
      if (!create) { request.transaction.abort(); reject(new Error("Guest authority does not exist")); return; }
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onerror = () => reject(request.error ?? new Error("Guest authority open failed"));
    request.onblocked = () => { blocked = true; reject(new Error("Guest authority is blocked by another tab")); };
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) { db.close(); return; }
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

async function transact(idb, decide, { write = true, create = write, bootstrap = false, expectedDestination = null } = {}) {
  const db = await openDatabase(idb, { create });
  try {
    return await new Promise((resolve, reject) => {
      let transaction, value, failure;
      try {
        transaction = write ? db.transaction(STORE, "readwrite", { durability: "strict" }) : db.transaction(STORE, "readonly");
        // Refuse writes when strict IndexedDB durability is unavailable instead of silently falling back.
        if (write && transaction.durability !== "strict") { transaction.abort(); reject(new Error("Strict transaction durability is unavailable")); return; }
      } catch (error) { reject(error); return; }
      // Return success only after transaction completion, not when a staged request succeeds.
      transaction.oncomplete = () => resolve(value);
      transaction.onabort = () => reject(failure ?? transaction.error ?? new Error("Guest authority transaction aborted"));
      const store = transaction.objectStore(STORE);
      const snapshotRequest = store.get(KEY), admissionRequest = store.get(ADMISSION), conflictRequest = store.get(CONFLICT);
      let completed = 0;
      const ready = () => {
        // Read snapshot, admission and conflict together before making any decision.
        if (++completed !== 3) return;
        try {
          const snapshot = snapshotRequest.result;
          const admission = admissionRequest.result;
          const conflict = conflictRequest.result;
          if (snapshot === undefined) {
            if (admission !== undefined || conflict !== undefined || (write && !bootstrap)) fail("Guest authority has not been admitted");
          } else {
            validateGuestSnapshot(snapshot);
            verifyAdmission(snapshot, admission, conflict, expectedDestination);
            if (bootstrap) fail("Guest authority already exists");
          }
          // Track exact staged changes for same-transaction readback, including deletion and unchanged protected sidecars.
          const expectedWrites = new Map();
          const trackedStore = new Proxy(store, {
            get(target, property) {
              if (property === "put" || property === "add") return (record, key) => {
                if (key === undefined) fail("Guest authority writes require explicit keys");
                expectedWrites.set(key, clone(record));
                return target[property](record, key);
              };
              if (property === "delete") return key => {
                expectedWrites.set(key, undefined);
                return target.delete(key);
              };
              // The authority cannot be cleared through its mutation callback.
              if (property === "clear") return () => fail("Clearing the guest authority store is prohibited");
              const result = Reflect.get(target, property, target);
              return typeof result === "function" ? result.bind(target) : result;
            }
          });
          value = decide(snapshot, trackedStore, admission, conflict);
          // Verify the authority snapshot and both admission/conflict sidecars
          // from the same IndexedDB transaction, including unchanged sidecars.
          const expectedReadbacks = new Map([
            [KEY, expectedWrites.has(KEY) ? expectedWrites.get(KEY) : snapshot],
            [ADMISSION, expectedWrites.has(ADMISSION) ? expectedWrites.get(ADMISSION) : admission],
            [CONFLICT, expectedWrites.has(CONFLICT) ? expectedWrites.get(CONFLICT) : conflict]
          ]);
          for (const [key, expected] of expectedWrites) expectedReadbacks.set(key, expected);
          for (const [key, expected] of expectedReadbacks) {
            const readback = store.get(key);
            readback.onsuccess = () => {
              if (JSON.stringify(readback.result) !== JSON.stringify(expected)) {
                failure = new Error("Guest authority same-transaction readback failed");
                transaction.abort();
              }
            };
            readback.onerror = () => { failure = new Error("Guest authority same-transaction readback failed"); transaction.abort(); };
          }
        } catch (error) { failure = error; transaction.abort(); }
      };
      snapshotRequest.onsuccess = admissionRequest.onsuccess = conflictRequest.onsuccess = ready;
      snapshotRequest.onerror = admissionRequest.onerror = conflictRequest.onerror = () => { failure = new Error("Guest authority read failed"); transaction.abort(); };
    });
  } finally { db.close(); }
}

async function destinationObservations() {
  const digestFor = async path => {
    const source = `bfit-guest-records-v1|${location.origin}|${path}`;
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(source));
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  };
  // New admissions use the stable app root. Accept the legacy shell-page
  // observation written by the prior guest authority so existing local records
  // remain readable when the user opens the importer or program library.
  const [write, legacyShell] = await Promise.all([
    digestFor("/bfit/app/"),
    digestFor("/bfit/app/app/index.html")
  ]);
  return { write, accepted: [write, legacyShell] };
}

const EXACT_FRESH_ROWS = [
  ["bfit-first-pushup-v1", `{"version":1,"profile":null,"plan":{"targets":[5,5,5],"top":0,"loweringStreak":0,"check":false,"paused":false,"milestone":false},"history":[],"draft":null}`],
  ["bfit-first-pullup-v1", `{"schemaVersion":1,"guide":"first-pull-up","profile":null,"targets":[3,3],"history":[],"attempts":[],"drafts":{},"paused":false,"recheck":false,"formCount":0,"topCount":0,"suggest":false,"milestone":false,"singles":false,"firstSet":null,"archivedDrafts":[],"breakOffer":"","reason":"Find the assistance that lets you practice with control."}`]
];

export async function initializeGuestAuthority(idb, { confirmed = false, initialRows = EXACT_FRESH_ROWS } = {}) {
  if (confirmed !== true || !Array.isArray(initialRows) || !(JSON.stringify(initialRows) === JSON.stringify(EXACT_FRESH_ROWS) || JSON.stringify(initialRows) === "[]")) fail("Only the reviewed fresh guest starting records may be initialized");
  // Bootstrap only the explicitly reviewed fresh record state; existing authority is never replaced by initialization.
  const seed = validateGuestSnapshot({ schema: 1, revision: 0, quarantined: false, rows: clone(initialRows) });
  const expectedDestination = await destinationObservations();
  const destinationObservation = expectedDestination.write;
  const admission = { version: 1, kind: "fresh-local", destinationObservation, releaseAdmission: false };
  await transact(idb, (current, store, oldAdmission, oldConflict) => {
    if (current !== undefined || oldAdmission !== undefined || oldConflict !== undefined) fail("Guest records already exist");
    store.add(admission, ADMISSION); store.add(seed, KEY); return true;
  }, { bootstrap: true, expectedDestination });
  const readback = await inspectGuestAuthority(idb);
  if (readback.status !== "ready" || JSON.stringify(readback.snapshot) !== JSON.stringify(seed)) fail("Guest authority initialization readback failed");
  return { status: "fresh-guest-ready", trainingAuthorized: true, restoreAuthorized: false, releaseAdmission: false };
}

// Distinguish missing, unavailable, invalid and quarantined authority from a ready detached snapshot.
export async function inspectGuestAuthority(idb) {
  try {
    const expectedDestination = await destinationObservations();
    return await transact(idb, (snapshot, _store, admission, conflict) => {
      if (snapshot === undefined) return { status: "missing", snapshot: null };
      try { validateGuestSnapshot(snapshot); verifyAdmission(snapshot, admission, conflict, expectedDestination); }
      catch { return { status: "invalid", snapshot: null }; }
      return { status: snapshot.quarantined ? "quarantined" : "ready", snapshot: clone(snapshot) };
    }, { write: false, expectedDestination });
  } catch (error) {
    return { status: /does not exist|not admitted/i.test(String(error)) ? "missing" : "unavailable", snapshot: null };
  }
}

export async function mutateGuestAuthority(idb, { expectedRevision, allowStaleSafety = false, decide, receipt = null } = {}) {
  if (typeof decide !== "function" || (receipt !== null && (
      !receipt || Object.keys(receipt).sort().join(",") !== "action,id" ||
      !uuid(receipt.id) || typeof receipt.action !== "string" || !receipt.action ||
      receipt.action.length > 32000 || allowStaleSafety
    ))) {
    fail("Invalid guest authority mutation");
  }
  const expectedDestination = await destinationObservations();
  return transact(idb, (snapshot, store) => {
    const current = validateGuestSnapshot(snapshot);
    if (current.quarantined) fail("Guest authority is quarantined");
    // Ordinary edits require the observed revision; only the restricted append-only safety path may bypass it.
    if (!allowStaleSafety && (!Number.isSafeInteger(expectedRevision) || expectedRevision !== current.revision)) {
      return { ok: false, revision: current.revision, error: "Records changed; review before saving", trainingAuthorized: false };
    }
    const map = new Map(current.rows);
    const receiptKey = receipt ? "bfit-fixture-receipt:" + receipt.id : null;
    // Do not repeat a previously recorded action merely because the earlier UI response was interrupted.
    if (receiptKey && map.has(receiptKey)) return { ok: false, revision: current.revision, error: "This action was already recorded; review before retrying", trainingAuthorized: false };
    let keys = null;
    const storage = {
      get length() { return map.size; },
      key(index) { return (keys ??= [...map.keys()])[index] ?? null; },
      getItem(key) { return map.get(String(key)) ?? null; },
      setItem(key, value) {
        key = String(key);
        // A stale safety write may add a new safety event but cannot edit or remove any prior event.
        if (allowStaleSafety && (!key.startsWith("bfit-safety-v1:") || map.has(key))) {
          fail("Stale Safety writes may append new Safety events only");
        }
        if (!map.has(key)) keys = null;
        map.set(key, String(value));
      },
      removeItem(key) {
        key = String(key);
        if (allowStaleSafety) fail("Safety ledger events are append-only");
        if (map.delete(key)) keys = null;
      }
    };
    let result;
    try {
      result = decide(storage);
      // Require a synchronous decision inside the active transaction; asynchronous callbacks cannot define its staged outcome.
      if (!result || typeof result.ok !== "boolean" || typeof result.then === "function") fail("Mutation decision must be synchronous and return an outcome");
    } catch (error) { result = { ok: false, quarantine: true, error: String(error) }; }
    const changed = JSON.stringify([...map]) !== JSON.stringify(current.rows);
    if (receiptKey && result.ok && !result.quarantine) map.set(receiptKey, JSON.stringify({ id: receipt.id, action: receipt.action, revision: current.revision + 1 }));
    // Preserve the last validated rows: failed decisions never commit staged partial writes; quarantine only the authority envelope for review.
    let nextRows = result.ok && !result.quarantine ? [...map] : current.rows;
    let quarantined = result.quarantine === true || (!result.ok && changed);
    try { validateGuestSnapshot({ schema: 1, revision: current.revision + 1, quarantined, rows: nextRows }); }
    catch { nextRows = current.rows; quarantined = true; }
    // Advance revision only for a changed validated snapshot or quarantine state.
    const anyChange = JSON.stringify(nextRows) !== JSON.stringify(current.rows) || quarantined !== current.quarantined;
    const nextRevision = anyChange ? current.revision + 1 : current.revision;
    if (anyChange) {
      if (current.revision === Number.MAX_SAFE_INTEGER) fail("Guest record revision exhausted");
      const next = validateGuestSnapshot({ schema: 1, revision: nextRevision, quarantined, rows: nextRows });
      store.put(next, KEY);
    }
    return { ...result, ok: result.ok && !quarantined, revision: nextRevision, quarantined, trainingAuthorized: result.ok && !quarantined };
  }, { create: false, expectedDestination });
}

export function projectGuestShellRows(snapshot) {
  const valid = validateGuestSnapshot(snapshot);
  return {
    revision: valid.revision,
    quarantined: valid.quarantined,
    rows: valid.rows.filter(([key]) => shellKeys.has(key) || key.startsWith("bfit-safety-v1:") || key === PROGRAMS || key === HISTORY)
  };
}

export async function exportGuestAuthority(idb, confirmed) {
  if (confirmed !== true) fail("Explicit local record export confirmation is required");
  const expectedDestination = await destinationObservations();
  return transact(idb, snapshot => ({ kind: "bfit-local-training-records-v1", exportedAt: new Date().toISOString(), snapshot: clone(validateGuestSnapshot(snapshot)) }), { write: false, expectedDestination });
}

export async function inspectGuestShellAuthority(idb) {
  const result = await inspectGuestAuthority(idb);
  if (!result.snapshot) return { status: result.status, projection: null };
  try { return { status: result.status, projection: projectGuestShellRows(result.snapshot) }; }
  catch { return { status: "invalid", projection: null }; }
}

// Compatibility surface for the existing guest pages while they are rewired as one package.
// These names do not call the diagnostic fixture; every operation reaches this production-owned module.
export const validateFixtureSnapshot = validateGuestSnapshot;
export const inspectAuthority = inspectGuestAuthority;
export const inspectFixture = inspectGuestAuthority;
export const inspectShellFixture = inspectGuestShellAuthority;
export const mutateAuthority = mutateGuestAuthority;
export const mutateFixture = mutateGuestAuthority;
export const exportAuthority = exportGuestAuthority;
export const exportFixture = exportGuestAuthority;
export async function initializeAuthority(idb, confirmed, rows = []) {
  return initializeGuestAuthority(idb, { confirmed: confirmed === true, initialRows: rows });
}
export async function initializeFixture(idb, confirmed, rows = []) {
  return initializeAuthority(idb, confirmed, rows);
}
export async function admitFreshFixture(idb, { confirmed = true, initialRows = EXACT_FRESH_ROWS } = {}) {
  return initializeGuestAuthority(idb, { confirmed, initialRows });
}
export async function inspectAdmissionFixture(idb) {
  const expectedDestination = await destinationObservations();
  try {
    return await transact(idb, (snapshot, _store, admission, conflict) => ({
      snapshot: snapshot === undefined ? null : clone(snapshot), admission: admission ?? null, conflict: conflict ?? null
    }), { write: false, expectedDestination });
  } catch { return null; }
}
export async function stageQuarantinedAuthority() { fail("Quarantined archive restore is not admitted in the guest beta"); }
export const stageQuarantinedFixture = stageQuarantinedAuthority;
export async function stageProtectedArchive() { fail("Archive restore is not part of the guest beta"); }
export async function reportLaterSourceFixture() { return { status: "not-applicable", trainingAuthorized: true, restoreAuthorized: false, releaseAdmission: false }; }
export async function stopForEarlierRecords() { return { status: "not-required", trainingAuthorized: true, releaseAdmission: false }; }

// Private restoration candidate: not included in the admitted public release.
// The public stageProtectedArchive/stageQuarantinedAuthority remain disabled.
// No caller-supplied snapshot, validator, plan, or transaction callback is trusted.
export async function reviewOnlyRestoreTransactionCandidate(idb,{
  incomingEnvelope,incomingPassphrase,preRestoreEnvelope,preRestorePassphrase,
  approvedReviewDigest,confirmed=false
}={}){
  assertSupportedOrigin();
  if(confirmed!==true)fail("Explicit restoration review approval required");
  // Start restore review against the actual admitted authority, not a caller-supplied destination.
  const observation=await inspectGuestAuthority(idb);
  if(observation.status!=="ready")fail("Guest authority must already be admitted and ready");
  const {prepareAuthorityRestore}=await import("../technical/personal-migration/authority-restore-review.mjs");
  const prepared=await prepareAuthorityRestore({
    incomingEnvelope,incomingPassphrase,preRestoreEnvelope,preRestorePassphrase,
    approvedReviewDigest,confirmed,destination:observation.snapshot,
    targetOrigin:location.origin,validateSnapshot:validateGuestSnapshot
  });
  const expectedDestination=await destinationObservations();
  return transact(idb,(current,store)=>{
    validateGuestSnapshot(current);
    // Recheck exact destination bytes and revision inside the transaction after expensive decryption/review.
    if(current.quarantined || current.revision!==prepared.expectedRevision ||
       JSON.stringify(current)!==JSON.stringify(prepared.expectedSnapshot)){
      return {ok:false,reason:"stale-review",revision:current.revision,restoreAuthorized:false};
    }
    // An already-present backup is a no-op; do not manufacture a new revision.
    if(prepared.noOp)return {ok:true,noOp:true,revision:current.revision,insertCount:0,restoreAuthorized:false};
    const next=validateGuestSnapshot(prepared.candidate);
    const prior=new Map(current.rows), proposed=new Map(next.rows);
    // Validate the final insert-only invariant against the locked current snapshot before staging it.
    if(next.revision<=current.revision || next.quarantined ||
       proposed.size-prior.size!==prepared.insertCount ||
       [...prior].some(([key,value])=>proposed.get(key)!==value))fail("Restoration candidate is not an insert-only transaction");
    // transact verifies snapshot and unchanged sidecars before commit. Any
    // exception aborts rather than quarantining or mutating the old snapshot.
    store.put(next,KEY);
    return {ok:true,noOp:false,revision:next.revision,insertCount:prepared.insertCount,
      reviewDigest:prepared.reviewDigest,checkpointDigest:prepared.checkpointDigest,restoreAuthorized:false};
  },{create:false,expectedDestination});
}
