import { decodeRecipientTransferPackage, createApprovedProgramRelease, createRecipientTransferPackage, encodeRecipientTransferPackage } from "./program-lifecycle-candidate.mjs";
import { createProgramContractCandidate } from "./program-contract-candidate.mjs";
import { prepareReviewedPersonalProgramCandidate } from "./browser-personal-import.mjs";

// Recipient-side bridge: a validated coach-prepared package becomes a review-only
// Personal candidate. This function never saves, assigns, or starts execution.
export function prepareRecipientTransferForPersonalImport(serialized, {
  recipientAccepted = false,
  name,
  executionMetricBySourceRow,
  now = new Date().toISOString(),
  idFactory
} = {}) {
  const decoded = decodeRecipientTransferPackage(serialized);
  if (decoded.status !== "TRANSFER_PACKAGE_DECODED" || decoded.authority !== "none" ||
      decoded.persistenceAuthorized !== false || decoded.assignmentAuthorized !== false ||
      decoded.executionAuthorized !== false) {
    return {
      status: "HOLD", reason: decoded.reason ?? "A validated recipient transfer package is required",
      authority: "none", saveAuthorized: false, executionAuthorized: false, program: null
    };
  }
  if (recipientAccepted !== true) {
    return {
      status: "HOLD", reason: "The recipient must explicitly accept this program before preparing a local save",
      authority: "none", saveAuthorized: false, executionAuthorized: false, program: null
    };
  }
  const transfer = decoded.candidate;
  const candidateResult = {
    status: "REVIEW_REQUIRED",
    candidate: transfer.release.definition,
    authority: "none",
    saveAuthorized: false,
    executionAuthorized: false
  };
  const prepared = prepareReviewedPersonalProgramCandidate(candidateResult, {
    name: name ?? transfer.release.definition.name,
    executionMetricBySourceRow,
    now,
    idFactory
  });
  return {
    ...prepared,
    authority: "none",
    saveAuthorized: false,
    executionAuthorized: false,
    transfer: {
      releaseRef: transfer.releaseRef,
      assignmentRef: transfer.assignmentRef,
      recipientRef: transfer.recipientRef,
      privacyReview: transfer.privacyReview,
      approval: transfer.release.approval
    }
  };
}

function runTests() {
  const results = [];
  const test = (name, fn) => {
    try { if (!fn()) throw new Error("assertion failed"); results.push({ name, pass: true }); }
    catch (error) { results.push({ name, pass: false, error: String(error) }); }
  };
  let id = 0;
  const idFactory = () => "personal_" + String(++id).padStart(4, "0");
  const draft = {
    version: "bfit-import-draft-v1", requiresReview: true,
    requiresSessionBoundaryReview: false, unassignedRows: [], blankRows: [],
    sourceKind: "catalog", catalogSource: { catalogKey: "general-fitness-4wk", catalogRevision: 2 },
    sourceNotes: [],
    sessions: [{
      sourceContext: { phase: null, week: "1", day: "Monday", date: null },
      sourceSessionLabel: "Week 1 - Day 1", dayType: "training",
      sourceRows: [{ sourceRow: 2, sourceId: null,
        source: [{ column: 1, header: "Exercise", raw: "Back squat" }], dayType: "training" }],
      movements: [{ sourceRow: 2, exercise: "Back squat", metric: null, role: "main",
        kind: "strength", group: null, dayType: "training",
        prescription: { sets: 3, reps: 5, load: { value: 100, unit: "lb" },
          loadBasis: "combined", sideBasis: "total", rest: { value: 2, unit: "min" } } }]
    }]
  };
  const imported = createProgramContractCandidate(draft, { name: "Purchased BFIT General Fitness" });
  const approval = {
    approved: true, coachId: "coach_opaque_ref_001",
    approvedAt: "2026-12-17T20:00:00.000Z", reviewRevision: "review-7",
    nativeCompatibilityReviewed: true, heldItemsResolved: true
  };
  const release = createApprovedProgramRelease(imported, approval);
  const packageResult = createRecipientTransferPackage(release, {
    releaseRef: "release_opaque_ref_001", assignmentRef: "assignment_opaque_ref_001",
    recipientRef: "recipient_opaque_ref_001", recipientContentReviewed: true,
    sourceContentPrivacyReviewed: true
  });
  const encoded = encodeRecipientTransferPackage(packageResult);
  const options = {
    recipientAccepted: true,
    executionMetricBySourceRow: { "2": "loaded-repetitions" },
    now: "2026-12-18T00:00:00.000Z",
    idFactory
  };
  test("imports a recipient package into a Personal save candidate without granting authority", () => {
    const prepared = prepareRecipientTransferForPersonalImport(encoded.text, options);
    return prepared.status === "READY_FOR_EXPLICIT_SAVE" && prepared.program.source.kind === "catalog" &&
      prepared.program.source.catalog.catalogKey === "general-fitness-4wk" &&
      prepared.program.source.catalog.catalogRevision === 2 &&
      prepared.authority === "none" && prepared.saveAuthorized === false &&
      prepared.executionAuthorized === false && prepared.transfer.recipientRef === "recipient_opaque_ref_001";
  });
  test("requires explicit recipient acceptance", () =>
    prepareRecipientTransferForPersonalImport(encoded.text, { ...options, recipientAccepted: false }).status === "HOLD");
  test("holds when native execution mapping is missing", () =>
    prepareRecipientTransferForPersonalImport(encoded.text, { ...options, executionMetricBySourceRow: {} }).status === "HOLD");
  test("rejects malformed or tampered transfer packages", () =>
    prepareRecipientTransferForPersonalImport("{", options).status === "HOLD");
  return results;
}

export { runTests };
if (typeof process !== "undefined" && process.argv[1] &&
    new URL(import.meta.url).pathname.endsWith("/" + process.argv[1].split("/").pop())) {
  const results = runTests();
  console.log(JSON.stringify(results, null, 2));
  if (results.some(result => !result.pass)) process.exitCode = 1;
}
