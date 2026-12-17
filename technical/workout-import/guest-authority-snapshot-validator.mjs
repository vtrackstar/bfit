// Production-owned snapshot validation foundation. This module deliberately has no
// IndexedDB access and cannot write, admit, restore, or authorize training.
// The storage authority must call this against the complete staged snapshot.
import {
  validatePersonalProgramsRow,
  validatePersonalHistoryRow
} from "./personal-records.mjs";

const NATIVE_KEYS = [
  "bfit-first-pushup-v1",
  "bfit-first-pullup-v1",
  "bfit-first-pistol-squat-v1",
  "bfit-first-5k-dev-v1"
];
const ROUTINE_KEYS = [
  "bfit-glutes-v1",
  "bfit-mobility-draft-v1",
  "bfit.conditioning.public.v1",
  "bfit-50plus-v1",
  "bfit-weekend-warrior-v1"
];
const PERSONAL_PROGRAMS = "bfit-personal-programs-v1";
const PERSONAL_HISTORY = "bfit-personal-session-history-v1";
const RECEIPT_PREFIX = "bfit-fixture-receipt:";
const LEGACY_KEYS = ["bfit-fixture-5k-attempt", "bfit-fixture-cutover-baseline-v1"];
const exact = (value, keys) => !!value && typeof value === "object" &&
  !Array.isArray(value) && Object.keys(value).sort().join(",") === [...keys].sort().join(",");
const emptyPrograms = () => JSON.stringify({ schema: 1, programs: [] });
const emptyHistory = () => JSON.stringify({ schema: 1, attempts: [] });

function allowedKey(key) {
  return NATIVE_KEYS.includes(key) || ROUTINE_KEYS.includes(key) ||
    key === PERSONAL_PROGRAMS || key === PERSONAL_HISTORY || LEGACY_KEYS.includes(key) ||
    key.startsWith("bfit-nutrition-v1:") ||
    key.startsWith("bfit-safety-v1:") ||
    key.startsWith(RECEIPT_PREFIX);
}

function validateReview(snapshot, nativeReview, routineReview) {
  const native = nativeReview(snapshot);
  if (!native || !Array.isArray(native.guides) || native.guides.length !== NATIVE_KEYS.length ||
      native.attempt === "invalid") throw new Error("Native records require review");
  for (const key of NATIVE_KEYS) {
    const item = native.guides.find(entry => ({
      "first-push-up": "bfit-first-pushup-v1",
      "first-pull-up": "bfit-first-pullup-v1",
      "first-pistol-squat": "bfit-first-pistol-squat-v1",
      "first-5k": "bfit-first-5k-dev-v1"
    })[entry.guide] === key);
    const present = snapshot.rows.some(([rowKey]) => rowKey === key);
    if (!item || item.status !== (present ? "native-valid" : "absent")) {
      throw new Error("Native row failed semantic validation: " + key);
    }
  }

  const routines = routineReview(snapshot);
  if (!routines || !Array.isArray(routines.records) || routines.records.length !== ROUTINE_KEYS.length) {
    throw new Error("Routine records require review");
  }
  for (const key of ROUTINE_KEYS) {
    const item = routines.records.find(entry => entry.key === key);
    const present = snapshot.rows.some(([rowKey]) => rowKey === key);
    if (!item || item.semanticStatus !== (present ? "semantic-checks-passed" : "absent")) {
      throw new Error("Routine row failed semantic validation: " + key);
    }
  }
}

export function createGuestAuthoritySnapshotValidator({
  validateNutritionRow,
  reviewNativeSnapshot,
  reviewRoutineSemantics,
  validateSafetyRows
} = {}) {
  if (typeof validateNutritionRow !== "function" ||
      typeof reviewNativeSnapshot !== "function" ||
      typeof reviewRoutineSemantics !== "function" ||
      typeof validateSafetyRows !== "function") {
    throw new Error("Complete authority validators are required");
  }

  return function validateGuestAuthoritySnapshot(snapshot) {
    if (!exact(snapshot, ["schema", "revision", "quarantined", "rows"]) ||
        snapshot.schema !== 1 || !Number.isSafeInteger(snapshot.revision) ||
        snapshot.revision < 0 || typeof snapshot.quarantined !== "boolean" ||
        !Array.isArray(snapshot.rows) || snapshot.rows.length > 10000) {
      throw new Error("Invalid guest authority envelope");
    }

    const seen = new Set();
    const rows = new Map();
    let size = 0;
    for (const pair of snapshot.rows) {
      if (!Array.isArray(pair) || pair.length !== 2 ||
          typeof pair[0] !== "string" || typeof pair[1] !== "string" ||
          !allowedKey(pair[0]) || seen.has(pair[0])) {
        throw new Error("Unknown, duplicate, or malformed authority row");
      }
      seen.add(pair[0]);
      rows.set(pair[0], pair[1]);
      size += pair[0].length + pair[1].length;
      if (size > 8000000) throw new Error("Guest authority record limit");
      if (pair[0].startsWith("bfit-nutrition-v1:")) validateNutritionRow(pair[0], pair[1]);
      if (pair[0] === "bfit-fixture-cutover-baseline-v1") {
        const baseline = JSON.parse(pair[1]);
        if (!exact(baseline, ["version", "sha256"]) || baseline.version !== 1 ||
            !/^[a-f0-9]{64}$/.test(baseline.sha256)) throw new Error("Invalid legacy baseline evidence");
      }
      if (pair[0].startsWith(RECEIPT_PREFIX)) {
        const receipt = JSON.parse(pair[1]);
        const id = pair[0].slice(RECEIPT_PREFIX.length);
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id) ||
            !exact(receipt, ["id", "action", "revision"]) ||
            receipt.id !== id || typeof receipt.action !== "string" ||
            !receipt.action || receipt.action.length > 32000 ||
            !Number.isSafeInteger(receipt.revision) || receipt.revision < 1 ||
            receipt.revision > snapshot.revision) {
          throw new Error("Invalid authority mutation receipt");
        }
      }
    }

    const programs = validatePersonalProgramsRow(
      PERSONAL_PROGRAMS, rows.get(PERSONAL_PROGRAMS) ?? emptyPrograms()
    );
    validatePersonalHistoryRow(
      PERSONAL_HISTORY, rows.get(PERSONAL_HISTORY) ?? emptyHistory(), programs
    );

    const safetyRows = snapshot.rows.filter(([key]) => key.startsWith("bfit-safety-v1:"));
    if (validateSafetyRows(safetyRows, snapshot) !== true) {
      throw new Error("Safety records require review");
    }
    validateReview(snapshot, reviewNativeSnapshot, reviewRoutineSemantics);
    return snapshot;
  };
}

export const GUEST_AUTHORITY_ROW_KEYS = Object.freeze({
  native: Object.freeze([...NATIVE_KEYS]),
  routines: Object.freeze([...ROUTINE_KEYS]),
  personal: Object.freeze([PERSONAL_PROGRAMS, PERSONAL_HISTORY])
});
