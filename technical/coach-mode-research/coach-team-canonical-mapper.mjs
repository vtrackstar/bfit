// Pure, non-authorizing bridge from a reviewed local practice snapshot to the
// canonical Coach/Team workout payload. This creates a proposal only: it never
// authenticates a coach, assigns workspace membership, or writes to a server.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const FIXTURE_ID = /^fixture-[a-z0-9-]{1,80}$/;
const own = (value, key) => Object.prototype.hasOwnProperty.call(value ?? {}, key);
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const onlyKeys = (value, allowed) => Object.keys(value).every(key => allowed.includes(key));
const exactKeys = (value, allowed) => object(value) && Object.keys(value).length === allowed.length && allowed.every(key => own(value, key));
const fail = (code, detail) => ({ status: "HELD", code, detail, proposal: null, writeAuthorized: false });
const finite = (v, min, max, exclusive = false) =>
  typeof v === "number" && Number.isFinite(v) && (exclusive ? v > min : v >= min) && v <= max;
const boundedText = (v, max = 100) => typeof v === "string" && v.trim().length > 0 && v.length <= max;

function validPrescription(category, p) {
  if (!object(p)) return false;
  if (category === "sprint") return onlyKeys(p, ["distanceMeters", "resistanceMode", "surface", "sledLoadKg", "repetitions", "restSeconds"]) && finite(p.distanceMeters, 0, 10000, true) &&
    ["flat", "hill", "sled"].includes(p.resistanceMode) &&
    ["track", "grass", "turf", "road", "court", "indoor", "other"].includes(p.surface) &&
    Number.isSafeInteger(p.repetitions) && p.repetitions >= 1 && p.repetitions <= 200 &&
    (p.restSeconds === undefined || p.restSeconds === null || finite(p.restSeconds, 0, 7200)) &&
    (p.resistanceMode === "sled" ? finite(p.sledLoadKg, 0, 1000) : p.sledLoadKg === undefined || p.sledLoadKg === null);
  if (category === "isometric") return onlyKeys(p, ["targetIntensityPercent", "holdSeconds", "sets", "implement", "externalLoadKg"]) && finite(p.targetIntensityPercent, 0, 100, true) &&
    finite(p.holdSeconds, 0, 600, true) && Number.isSafeInteger(p.sets) && p.sets >= 1 && p.sets <= 50 &&
    boundedText(p.implement) && (p.externalLoadKg === undefined || p.externalLoadKg === null || finite(p.externalLoadKg, 0, 1000));
  if (category === "running") return onlyKeys(p, ["workoutType", "terrain", "distanceMeters", "repetitions", "workSeconds", "restSeconds", "restMode"]) && ["continuous", "tempo", "interval", "repetition", "fartlek", "hill", "recovery", "other"].includes(p.workoutType) &&
    ["track", "grass", "turf", "road", "trail", "treadmill", "indoor", "mixed", "other"].includes(p.terrain) &&
    finite(p.distanceMeters, 0, 100000, true) && Number.isSafeInteger(p.repetitions) && p.repetitions >= 1 && p.repetitions <= 500 &&
    (p.workSeconds === null || p.workSeconds === undefined || finite(p.workSeconds, 0, 7200, true)) &&
    (p.restSeconds === null || finite(p.restSeconds, 0, 7200)) &&
    (p.restMode === undefined || ["standing", "walking", "jogging", "passive", "other"].includes(p.restMode));
  if (category === "resistance") return onlyKeys(p, ["sets", "repetitions", "loadKg", "restSeconds", "tempo"]) && Number.isSafeInteger(p.sets) && p.sets >= 1 && p.sets <= 50 &&
    Number.isSafeInteger(p.repetitions) && p.repetitions >= 1 && p.repetitions <= 500 &&
    (p.loadKg === null || finite(p.loadKg, 0, 2000)) && (p.restSeconds === null || finite(p.restSeconds, 0, 7200)) &&
    (p.tempo === undefined || typeof p.tempo === "string" && p.tempo.length <= 20);
  if (["plyometric", "skill", "other"].includes(category)) return onlyKeys(p, ["sets", "repetitions", "durationSeconds", "distanceMeters", "loadKg", "restSeconds", "details"]) && Number.isSafeInteger(p.sets) && p.sets >= 1 && p.sets <= 50 &&
    Number.isSafeInteger(p.repetitions) && p.repetitions >= 1 && p.repetitions <= 1000 &&
    (p.durationSeconds === undefined || p.durationSeconds === null || finite(p.durationSeconds, 0, 86400, true)) &&
    (p.distanceMeters === undefined || p.distanceMeters === null || finite(p.distanceMeters, 0, 100000, true)) &&
    (p.loadKg === undefined || p.loadKg === null || finite(p.loadKg, 0, 2000)) &&
    (p.restSeconds === undefined || p.restSeconds === null || finite(p.restSeconds, 0, 7200)) &&
    (p.details === undefined || typeof p.details === "string" && p.details.length <= 500);
  return false;
}

function validEntry(entry) {
  if (!object(entry) || !onlyKeys(entry, ["entryId", "exerciseId", "category", "completion", "effortRpe", "prescription"]) || !UUID.test(entry.entryId ?? "") || !boundedText(entry.exerciseId) ||
      !["sprint", "isometric", "running", "resistance", "plyometric", "skill", "other"].includes(entry.category) ||
      !["planned", "completed", "modified", "skipped"].includes(entry.completion) ||
      !(entry.effortRpe === undefined || entry.effortRpe === null || finite(entry.effortRpe, 0, 10)) ||
      !validPrescription(entry.category, entry.prescription)) return false;
  return true;
}


export function validateCoachTeamWorkoutPayloadV1(payload) {
  if (!exactKeys(payload, ["schemaVersion", "macrocycle", "microcycle", "phase", "practice", "athleteId", "entries"]) &&
      !(object(payload) && own(payload, "coachNote") &&
        exactKeys(payload, ["schemaVersion", "macrocycle", "microcycle", "phase", "practice", "athleteId", "entries", "coachNote"]))) return false;
  if (payload.schemaVersion !== 1 || !UUID.test(payload.athleteId ?? "") ||
      !Array.isArray(payload.entries) || payload.entries.length < 1 || payload.entries.length > 100) return false;
  for (const key of ["macrocycle", "microcycle", "phase"]) {
    const ref = payload[key];
    if (!exactKeys(ref, ["id", "label"]) || !boundedText(ref.id) || !boundedText(ref.label)) return false;
  }
  const practice = payload.practice;
  if (!exactKeys(practice, ["occurrenceId", "sessionNumber", "sequenceNumber", "occurredAt"]) ||
      !UUID.test(practice.occurrenceId ?? "") ||
      !Number.isSafeInteger(practice.sessionNumber) || practice.sessionNumber < 1 || practice.sessionNumber > 20 ||
      !Number.isSafeInteger(practice.sequenceNumber) || practice.sequenceNumber < 1 ||
      typeof practice.occurredAt !== "string" || !Number.isFinite(Date.parse(practice.occurredAt)) ||
      new Date(practice.occurredAt).toISOString() !== practice.occurredAt) return false;
  if (own(payload, "coachNote") && (typeof payload.coachNote !== "string" || payload.coachNote.length > 500)) return false;
  const ids = new Set();
  for (const entry of payload.entries) {
    if (!validEntry(entry) || ids.has(entry.entryId)) return false;
    ids.add(entry.entryId);
  }
  return true;
}

function sourceReference(record) {
  if (!object(record) || !FIXTURE_ID.test(record.stream ?? "") || !FIXTURE_ID.test(record.id ?? "") ||
      !FIXTURE_ID.test(record.assignment ?? "") || !FIXTURE_ID.test(record.block ?? "") ||
      !["field", "heat", "queue"].includes(record.recordType) ||
      !Number.isSafeInteger(record.attempt ?? record.repetition) ||
      (record.attempt ?? record.repetition) < 1) return null;
  return {
    streamId: record.stream,
    sourceRecordId: record.id,
    assignmentId: record.assignment,
    blockId: record.block,
    recordType: record.recordType,
    ordinal: record.recordType === "field" ? record.attempt : record.repetition
  };
}

/**
 * historyDraft: result of live-practice-store.historyDraft(...), after coach review.
 * identity: explicit canonical IDs and phase/cycle references obtained by a trusted
 * application layer. These values are identifiers, not proof of authorization.
 * resolveEntry: caller-owned, loss-averse mapping from one local reviewed record
 * to one canonical v1 entry. Returning null/undefined holds the entire proposal.
 */
export function buildCoachTeamOutboxProposal({ historyDraft, identity, resolveEntry }) {
  if (!object(historyDraft) || !object(historyDraft.athlete) || !Array.isArray(historyDraft.athlete.records) ||
      !object(identity) || typeof resolveEntry !== "function") return fail("INPUT_SHAPE", "A reviewed local history snapshot, canonical identity map, and explicit record mapper are required.");
  if (!FIXTURE_ID.test(historyDraft.session ?? "") || !/^\d{4}-\d{2}-\d{2}$/.test(historyDraft.date ?? "") ||
      !Number.isSafeInteger(historyDraft.practiceRevision) || historyDraft.practiceRevision < 0)
    return fail("SOURCE_SNAPSHOT", "The source must be a versioned local practice snapshot.");
  if (!onlyKeys(identity, ["occurrenceId", "athleteId", "sourceAthleteId", "sessionNumber", "sequenceNumber", "occurredAt", "macrocycle", "microcycle", "phase", "coachNote"]) || !UUID.test(identity.occurrenceId ?? "") || !UUID.test(identity.athleteId ?? "") ||
      !Number.isSafeInteger(identity.sessionNumber) || identity.sessionNumber < 1 || identity.sessionNumber > 20 ||
      !Number.isSafeInteger(identity.sequenceNumber) || identity.sequenceNumber < 1 ||
      typeof identity.occurredAt !== "string" || !Number.isFinite(Date.parse(identity.occurredAt)) ||
      new Date(identity.occurredAt).toISOString() !== identity.occurredAt || identity.occurredAt.slice(0, 10) !== historyDraft.date)
    return fail("CANONICAL_IDENTITY", "Occurrence, athlete, session number, sequence number, and exact ISO timestamp must be supplied explicitly.");
  for (const key of ["macrocycle", "microcycle", "phase"]) {
    const ref = identity[key];
    if (!exactKeys(ref, ["id", "label"]) || !boundedText(ref.id) || !boundedText(ref.label)) return fail("PHASE_MAPPING", `Missing, extra, or invalid ${key} reference fields.`);
  }
  if (historyDraft.athlete.athlete !== identity.sourceAthleteId ||
      !FIXTURE_ID.test(identity.sourceAthleteId ?? "")) return fail("ATHLETE_MAPPING", "The local athlete key must match the reviewed snapshot and be explicitly mapped to a canonical athlete UUID.");
  const records = historyDraft.athlete.records;
  if (records.length < 1 || records.length > 100) return fail("RECORD_COUNT", "A canonical workout requires 1–100 reviewed records.");
  const entries = [], provenance = [], seen = new Set(), entryIds = new Set();
  try {
    for (const record of records) {
      const ref = sourceReference(record);
      if (!ref) return fail("SOURCE_RECORD", "A source record is missing stable stream, record, assignment, block, or ordinal identity.");
      const unique = JSON.stringify([ref.streamId, ref.sourceRecordId]);
      if (seen.has(unique)) return fail("DUPLICATE_SOURCE", "The reviewed snapshot contains a duplicate source record.");
      seen.add(unique);
      const entry = resolveEntry(record, ref);
      if (!validEntry(entry)) return fail("LOSSY_OR_INVALID_MAPPING", "Every local record must be explicitly converted to a complete canonical entry; unknown or unmapped prescriptions are not discarded.");
      if (entryIds.has(entry.entryId)) return fail("DUPLICATE_ENTRY", "Canonical entry IDs must be unique within the workout payload.");
      entryIds.add(entry.entryId);
      entries.push(entry);
      provenance.push(ref);
    }
  } catch {
    return fail("MAPPER_ERROR", "The supplied record mapper failed; no partial proposal was retained.");
  }
  if (own(identity, "coachNote") && (typeof identity.coachNote !== "string" || identity.coachNote.length > 500)) return fail("COACH_NOTE", "A supplied coach note must be text of at most 500 characters.");
  const payload = {
    schemaVersion: 1,
    macrocycle: identity.macrocycle,
    microcycle: identity.microcycle,
    phase: identity.phase,
    practice: {
      occurrenceId: identity.occurrenceId,
      sessionNumber: identity.sessionNumber,
      sequenceNumber: identity.sequenceNumber,
      occurredAt: identity.occurredAt
    },
    athleteId: identity.athleteId,
    ...(own(identity, "coachNote") ? { coachNote: identity.coachNote } : {}),
    entries
  };
  return {
    status: "PROPOSAL_ONLY",
    source: { localSessionId: historyDraft.session, localDate: historyDraft.date, practiceRevision: historyDraft.practiceRevision },
    proposalKey: JSON.stringify([historyDraft.session, historyDraft.practiceRevision, identity.occurrenceId, identity.athleteId, identity.sessionNumber, identity.sequenceNumber]),
    provenance,
    payload,
    authority: "none",
    writeAuthorized: false,
    historyPublished: false
  };
}
