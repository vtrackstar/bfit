import assert from "node:assert/strict";
import {
  createGuestAuthoritySnapshotValidator,
  GUEST_AUTHORITY_ROW_KEYS
} from "./guest-authority-snapshot-validator.mjs";

const guideNames = ["first-push-up", "first-pull-up", "first-pistol-squat", "first-5k"];
const routineKeys = [
  "bfit-glutes-v1", "bfit-mobility-draft-v1", "bfit.conditioning.public.v1",
  "bfit-50plus-v1", "bfit-weekend-warrior-v1"
];
const nativeKeys = GUEST_AUTHORITY_ROW_KEYS.native;
const nativeReview = snapshot => ({
  guides: guideNames.map((guide, i) => ({
    guide,
    status: snapshot.rows.some(([key]) => key === nativeKeys[i]) ? "native-valid" : "absent"
  })),
  attempt: "absent"
});
const routineReview = snapshot => ({
  records: routineKeys.map(key => ({
    key,
    semanticStatus: snapshot.rows.some(([rowKey]) => rowKey === key)
      ? "semantic-checks-passed" : "absent"
  }))
});
const validate = createGuestAuthoritySnapshotValidator({
  validateNutritionRow(key, value) {
    if (!/^bfit-nutrition-v1:[A-Za-z0-9_-]{1,64}$/.test(key) || value !== "valid") {
      throw new Error("invalid nutrition row");
    }
    return true;
  },
  reviewNativeSnapshot: nativeReview,
  reviewRoutineSemantics: routineReview,
  validateSafetyRows(rows) {
    const holds = new Map();
    const returns = [];
    for (const [key, raw] of rows) {
      const match = /^bfit-safety-v1:(hold|return):([A-Za-z0-9_-]{16,100})$/.exec(key);
      if (!match || typeof raw !== "string" || raw.length > 2000) return false;
      let value; try { value = JSON.parse(raw); } catch { return false; }
      if (match[1] === "hold") {
        if (!value || Object.keys(value).sort().join(",") !== "day,id,scope,source,version" ||
            value.version !== 1 || value.id !== match[2] ||
            !["local","broad"].includes(value.scope) ||
            !["first-push-up","first-pull-up","first-5k","first-pistol-squat","build-mobility","build-conditioning","build-glutes","keep-moving","weekend-warrior","foundation","athleticism","gamer-fit","run-strong","conditioning-education","mobility-education","paid-hypertrophy","paid-body-recomposition","paid-tracker-preview"].includes(value.source) ||
            !/^\d{4}-\d{2}-\d{2}$/.test(value.day)) return false;
        holds.set(match[2], value);
      } else returns.push([match[2], value]);
    }
    return returns.every(([id, value]) => {
      const hold = holds.get(id);
      return !!hold && value && Object.keys(value).sort().join(",") === "advice,day,id,safeNow,version" &&
        value.version === 1 && value.id === id && value.day > hold.day &&
        value.advice === true && value.safeNow === true;
    });
  }
});
const empty = () => ({ schema: 1, revision: 0, quarantined: false, rows: [] });
const results = [];
function test(name, fn) {
  try { fn(); results.push({ name, pass: true }); }
  catch (error) { results.push({ name, pass: false, error: String(error) }); }
}
function rejects(fn) { assert.throws(fn); }

test("refuses to construct without an explicit Safety ledger validator", () => {
  assert.throws(() => createGuestAuthoritySnapshotValidator({
    validateNutritionRow: () => true,
    reviewNativeSnapshot: nativeReview,
    reviewRoutineSemantics: routineReview
  }));
});
test("accepts a fresh empty snapshot without creating Personal records", () => {
  assert.equal(validate(empty()).revision, 0);
});
test("registry explicitly covers all four native and five routine families", () => {
  assert.equal(GUEST_AUTHORITY_ROW_KEYS.native.length, 4);
  assert.equal(GUEST_AUTHORITY_ROW_KEYS.routines.length, 5);
});
test("accepts the complete legacy key registry plus valid Nutrition and Safety rows", () => {
  const snapshot = empty();
  snapshot.rows = [
    ...nativeKeys.map(key => [key, "{}"]),
    ...routineKeys.map(key => [key, "{}"]),
    ["bfit-nutrition-v1:owner_1", "valid"],
    ["bfit-safety-v1:hold:abcdefghijklmnop", JSON.stringify({
      version: 1, id: "abcdefghijklmnop", source: "first-push-up", scope: "local", day: "2026-12-17"
    })]
  ];
  assert.equal(validate(snapshot), snapshot);
});
test("rejects an unknown key instead of dropping it", () => {
  const snapshot = empty();
  snapshot.rows.push(["bfit-unrecognized-v1", "{}"]);
  rejects(() => validate(snapshot));
});
test("rejects duplicate keys", () => {
  const snapshot = empty();
  snapshot.rows = [["bfit-first-pushup-v1", "{}"], ["bfit-first-pushup-v1", "{}"]];
  rejects(() => validate(snapshot));
});
test("rejects malformed snapshot envelopes", () => {
  rejects(() => validate({ ...empty(), revision: -1 }));
  rejects(() => validate({ ...empty(), extra: true }));
});
test("rejects malformed Nutrition rows", () => {
  const snapshot = empty();
  snapshot.rows.push(["bfit-nutrition-v1:owner_1", "bad"]);
  rejects(() => validate(snapshot));
});
test("accepts explicit empty Personal program and attempt collections", () => {
  const snapshot = empty();
  snapshot.rows.push(
    ["bfit-personal-programs-v1", JSON.stringify({ schema: 1, programs: [] })],
    ["bfit-personal-session-history-v1", JSON.stringify({ schema: 1, attempts: [] })]
  );
  assert.equal(validate(snapshot), snapshot);
});
test("accepts a dated imported engine-plan session in the production snapshot", () => {
  const program = {
    schema: 1,
    id: "bfit-date-program-0001",
    name: "Dated imported workout",
    createdAt: "2026-12-20T12:00:00.000Z",
    updatedAt: "2026-12-20T12:00:00.000Z",
    source: {
      kind: "delimited-text",
      sourceRowCount: 1,
      enginePlan: {
        schema: "bfit-workout-engine-plan-v1",
        name: "Dated imported workout",
        source: { kind: "delimited-text" },
        authority: "review-only",
        persistenceAuthorized: false,
        executionAuthorized: false,
        sessions: [{
          id: null,
          label: "Monday AM",
          phase: null,
          week: "1",
          day: "Monday",
          date: "2027-01-04",
          sessionType: "strength",
          order: 0,
          movements: [{
            schema: "bfit-workout-movement-v1",
            id: null,
            order: 0,
            name: "Back squat",
            kind: "strength",
            role: null,
            group: null,
            prescription: { sets: 2, reps: 5 },
            prescriptionFields: ["sets", "reps"],
            cues: null,
            purpose: null,
            sourceDetails: null
          }]
        }]
      }
    },
    sessions: [{
      id: "bfit-date-session-0001",
      order: 0,
      sourceContext: { phase: null, week: "1", day: "Monday", date: "2027-01-04" },
      sourceSessionLabel: "Monday AM",
      dayType: "training",
      sourceRows: [{
        sourceRow: 2,
        sourceId: null,
        cells: [{ column: 1, header: "exercise", raw: "Back squat" }],
        dayType: "training"
      }],
      movements: [{
        id: "bfit-date-movement-0001",
        sourceRow: 2,
        order: 0,
        name: "Back squat",
        sourceMetric: null,
        executionMetric: "repetitions",
        target: {
          sets: { min: 2, max: 2 },
          reps: { min: 5, max: 5 },
          metric: "repetitions",
          rest: { value: 120, unit: "sec" },
          tempo: null,
          load: null,
          loadBasis: null,
          sideBasis: null
        }
      }]
    }]
  };
  const snapshot = empty();
  snapshot.rows.push(
    ["bfit-personal-programs-v1", JSON.stringify({ schema: 1, programs: [program] })],
    ["bfit-personal-session-history-v1", JSON.stringify({ schema: 1, attempts: [] })]
  );
  assert.equal(validate(snapshot), snapshot);
});

test("accepts a canonical idempotency receipt at the committed revision", () => {
  const snapshot = empty();
  snapshot.revision = 1;
  const id = "00000000-0000-4000-8000-000000000000";
  snapshot.rows.push([ "bfit-fixture-receipt:" + id,
    JSON.stringify({ id, action: "personal:save-program", revision: 1 }) ]);
  assert.equal(validate(snapshot), snapshot);
});
test("rejects malformed Personal program rows", () => {
  const snapshot = empty();
  snapshot.rows.push(["bfit-personal-programs-v1", "{"]);
  rejects(() => validate(snapshot));
});
test("rejects Personal attempts with no valid program relationship", () => {
  const snapshot = empty();
  snapshot.rows.push(["bfit-personal-session-history-v1", JSON.stringify({
    schema: 1, attempts: [{ id: "orphaned-attempt" }]
  })]);
  rejects(() => validate(snapshot));
});
test("rejects semantically invalid native rows", () => {
  const snapshot = empty();
  snapshot.rows.push(["bfit-first-pushup-v1", "{}"]);
  rejects(validateGuestAuthoritySnapshotWith({
    native: () => ({ guides: guideNames.map(guide => ({ guide, status: "native-invalid" })) , attempt: "absent" })
  }, snapshot));
});
test("rejects semantically invalid routine rows", () => {
  const snapshot = empty();
  snapshot.rows.push(["bfit-glutes-v1", "{}"]);
  rejects(validateGuestAuthoritySnapshotWith({
    routines: () => ({ records: routineKeys.map(key => ({ key, semanticStatus: "manual-review-required" })) })
  }, snapshot));
});
test("rejects malformed Safety records", () => {
  const snapshot = empty();
  snapshot.rows.push(["bfit-safety-v1:hold:abcdefghijklmnop", "{}"]);
  rejects(() => validate(snapshot));
});
test("rejects invalid mutation receipts and receipt revisions", () => {
  const snapshot = empty();
  snapshot.rows.push(["bfit-fixture-receipt:00000000-0000-4000-8000-000000000000",
    JSON.stringify({ id: "00000000-0000-4000-8000-000000000000", action: "save", revision: 1 })]);
  rejects(() => validate(snapshot));
});
test("rejects snapshots beyond the bounded record size", () => {
  const snapshot = empty();
  snapshot.rows.push(["bfit-first-pushup-v1", "x".repeat(8000001)]);
  rejects(() => validate(snapshot));
});

function validateGuestAuthoritySnapshotWith(overrides, snapshot) {
  const validator = createGuestAuthoritySnapshotValidator({
    validateNutritionRow: () => true,
    reviewNativeSnapshot: overrides.native ?? nativeReview,
    reviewRoutineSemantics: overrides.routines ?? routineReview,
    validateSafetyRows: () => true
  });
  return () => validator(snapshot);
}

if (results.some(result => !result.pass)) {
  console.error(JSON.stringify(results, null, 2));
  process.exitCode = 1;
} else {
  console.log(JSON.stringify(results, null, 2));
}
