// Focused qualification for the new local-to-canonical proposal boundary.
// Synthetic fixture data only; no database, network, or authorization is exercised.
import assert from "node:assert/strict";
import {buildCoachTeamOutboxProposal, validateCoachTeamWorkoutPayloadV1} from "./coach-team-canonical-mapper.mjs";

const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const record = (id = "fixture-record-a") => ({
  stream: "fixture-field",
  id,
  assignment: "fixture-assignment-a",
  block: "fixture-block-a",
  recordType: "field",
  attempt: 1
});
const entry = (id = 1) => ({
  entryId: uuid(id),
  exerciseId: "sprint-10m",
  category: "sprint",
  completion: "completed",
  prescription: {
    distanceMeters: 10,
    resistanceMode: "sled",
    surface: "turf",
    sledLoadKg: 20,
    repetitions: 4,
    restSeconds: 90
  }
});
const historyDraft = {
  session: "fixture-practice-am",
  date: "2027-01-05",
  practiceRevision: 7,
  athlete: {athlete: "fixture-athlete-a", records: [record()]}
};
const identity = (sessionNumber = 1) => ({
  occurrenceId: uuid(10),
  athleteId: uuid(11),
  sourceAthleteId: "fixture-athlete-a",
  sessionNumber,
  sequenceNumber: 1,
  occurredAt: "2027-01-05T14:00:00.000Z",
  macrocycle: {id: "macro-1", label: "Preparation"},
  microcycle: {id: "micro-1", label: "Week 1"},
  phase: {id: "phase-1", label: "General preparation"}
});
const map = () => entry();
const build = (draft = historyDraft, ids = identity(), mapper = map) =>
  buildCoachTeamOutboxProposal({historyDraft: draft, identity: ids, resolveEntry: mapper});

const accepted = build();
assert.equal(accepted.status, "PROPOSAL_ONLY");
assert.equal(accepted.authority, "none");
assert.equal(accepted.writeAuthorized, false);
assert.equal(accepted.historyPublished, false);
assert.equal(accepted.payload.entries[0].prescription.sledLoadKg, 20);
assert.equal(accepted.provenance[0].ordinal, 1);
assert.equal(validateCoachTeamWorkoutPayloadV1(accepted.payload), true);
const sprintWithoutRest = {
  ...accepted.payload,
  entries: [{...entry(30), prescription: {distanceMeters: 10, resistanceMode: "flat", surface: "track", repetitions: 4}}]
};
assert.equal(validateCoachTeamWorkoutPayloadV1(sprintWithoutRest), true,
  "sprint restSeconds is optional in the canonical v1 schema");
assert.equal(validateCoachTeamWorkoutPayloadV1({
  ...sprintWithoutRest,
  entries: [{...sprintWithoutRest.entries[0], prescription: {...sprintWithoutRest.entries[0].prescription, restSeconds: 7201}}]
}), false, "optional sprint restSeconds still has the schema maximum");
assert.equal(validateCoachTeamWorkoutPayloadV1({...accepted.payload, unrecognized: true}), false);
const runningPayload = {
  ...accepted.payload,
  entries: [{
    entryId: uuid(20), exerciseId: "tempo-run", category: "running", completion: "planned",
    prescription: {workoutType: "tempo", terrain: "track", distanceMeters: 1600, repetitions: 1, workSeconds: 420, restSeconds: 0, restMode: "walking"}
  }]
};
assert.equal(validateCoachTeamWorkoutPayloadV1(runningPayload), true);
assert.equal(validateCoachTeamWorkoutPayloadV1({
  ...runningPayload,
  entries: [{...runningPayload.entries[0], prescription: {...runningPayload.entries[0].prescription, restMode: "teleport"}}]
}), false, "running rest mode must match the version-1 schema enum");
const resistancePayload = {
  ...accepted.payload,
  entries: [{
    entryId: uuid(21), exerciseId: "squat", category: "resistance", completion: "planned",
    prescription: {sets: 3, repetitions: 5, loadKg: 80, restSeconds: 120, tempo: "3-1-1"}
  }]
};
assert.equal(validateCoachTeamWorkoutPayloadV1(resistancePayload), true);
assert.equal(validateCoachTeamWorkoutPayloadV1({
  ...resistancePayload,
  entries: [{...resistancePayload.entries[0], prescription: {...resistancePayload.entries[0].prescription, tempo: "this-tempo-description-is-too-long"}}]
}), false, "resistance tempo must respect the version-1 length bound");

assert.equal(build(historyDraft, {...identity(), coachNote: 501}).status, "HELD",
  "invalid supplied notes must not be silently dropped");

const secondSession = build(historyDraft, identity(2));
assert.equal(secondSession.status, "PROPOSAL_ONLY");
assert.notEqual(accepted.proposalKey, secondSession.proposalKey,
  "same-day sessions must produce distinct proposal keys");

assert.equal(build(historyDraft, {...identity(), actor: "fixture-coach"}).status, "HELD",
  "authority-bearing fields must not enter the identity map");
assert.equal(build(historyDraft, {...identity(), occurredAt: "2027-01-06T14:00:00.000Z"}).status, "HELD",
  "canonical occurrence date must agree with the reviewed local date");
assert.equal(build(historyDraft, identity(), () => ({...entry(), unexpected: true})).status, "HELD",
  "unknown canonical entry fields must not be silently accepted");
assert.equal(build(historyDraft, identity(), () => entry(1)).status, "PROPOSAL_ONLY");

const duplicateEntries = build({
  ...historyDraft,
  athlete: {athlete: "fixture-athlete-a", records: [record("fixture-record-a"), record("fixture-record-b")]}
}, identity(), () => entry(5));
assert.equal(duplicateEntries.status, "HELD",
  "canonical entry IDs must be unique in one workout");

assert.equal(build(historyDraft, identity(), () => { throw new Error("mapper failure"); }).status, "HELD");
console.log("Coach/Team canonical mapper qualification passed.");
