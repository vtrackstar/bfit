import { createProgramContractCandidate } from "./program-contract-candidate.mjs";
import { createApprovedProgramRelease } from "./program-lifecycle-candidate.mjs";
import {
  prepareRecipientTransferDownload,
  readRecipientTransferFile,
  prepareRecipientTransferFileForPersonalImport,
  downloadRecipientTransfer
} from "./recipient-transfer-browser.mjs";

const draft = {
  version: "bfit-import-draft-v1", requiresReview: true,
  requiresSessionBoundaryReview: false, unassignedRows: [], blankRows: [],
  sourceKind: "catalog", catalogSource: { catalogKey: "general-fitness-4wk", catalogRevision: 2 }, sourceNotes: [],
  sessions: [{
    sourceContext: { phase: null, week: "1", day: "Monday", date: null },
    sourceSessionLabel: "Week 1 - Day 1", dayType: "training",
    sourceRows: [{
      sourceRow: 2, sourceId: null,
      source: [{ column: 1, header: "Exercise", raw: "Back squat" }],
      dayType: "training"
    }],
    movements: [{
      sourceRow: 2, exercise: "Back squat", metric: null, role: "main",
      kind: "strength", group: null, dayType: "training",
      prescription: {
        sets: 3, reps: 5, load: { value: 100, unit: "lb" },
        loadBasis: "combined", sideBasis: "total", rest: { value: 2, unit: "min" }
      }
    }]
  }]
};
const imported = createProgramContractCandidate(draft, { name: "BFIT test program" });
const release = createApprovedProgramRelease(imported, {
  approved: true, coachId: "coach_opaque_ref_001",
  approvedAt: "2026-12-17T20:00:00.000Z", reviewRevision: "review-7",
  nativeCompatibilityReviewed: true, heldItemsResolved: true
});
const handoff = {
  releaseRef: "release_opaque_ref_001",
  assignmentRef: "assignment_opaque_ref_001",
  recipientRef: "recipient_opaque_ref_001",
  recipientContentReviewed: true,
  sourceContentPrivacyReviewed: true
};
const options = {
  recipientAccepted: true,
  executionMetricBySourceRow: { "2": "loaded-repetitions" },
  now: "2026-12-18T00:00:00.000Z",
  idFactory: () => "personal_0001"
};
const tests = [];
const test = async (name, fn) => {
  try { if (!(await fn())) throw new Error("assertion failed"); tests.push({name,pass:true}); }
  catch (error) { tests.push({name,pass:false,error:String(error)}); }
};
const fileFrom = text => ({
  name: "customer.bfitprogram",
  size: new TextEncoder().encode(text).byteLength,
  async arrayBuffer() { return new TextEncoder().encode(text).buffer; }
});

await test("creates a bounded downloadable package without granting authority", () => {
  const result = prepareRecipientTransferDownload(release, handoff);
  return result.status === "TRANSFER_DOWNLOAD_READY" &&
    result.filename.endsWith(".bfitprogram") &&
    result.mimeType === "application/vnd.bfit.program+json" &&
    result.byteLength <= 2_000_000 &&
    result.persistenceAuthorized === false &&
    result.assignmentAuthorized === false &&
    result.executionAuthorized === false;
});
await test("refuses export without explicit privacy review", () =>
  prepareRecipientTransferDownload(release, {...handoff, sourceContentPrivacyReviewed:false}).status === "HOLD");
const prepared = prepareRecipientTransferDownload(release, handoff);
await test("reads and validates a valid transfer file", async () =>
  (await readRecipientTransferFile(fileFrom(prepared.text))).status === "TRANSFER_FILE_VALIDATED");
await test("prepares a recipient-accepted Personal candidate but does not save it", async () => {
  const result = await prepareRecipientTransferFileForPersonalImport(fileFrom(prepared.text), options);
  console.log("recipient preparation diagnostic", JSON.stringify(result));
  if (result.status !== "READY_FOR_EXPLICIT_SAVE" || result.authority !== "none" ||
      result.saveAuthorized !== false || result.executionAuthorized !== false) {
    throw new Error(JSON.stringify({status:result.status,reason:result.reason,authority:result.authority,
      saveAuthorized:result.saveAuthorized,executionAuthorized:result.executionAuthorized}));
  }
  return true;
});
await test("requires recipient acceptance before Personal preparation", async () => {
  const result = await prepareRecipientTransferFileForPersonalImport(fileFrom(prepared.text), {
    ...options, recipientAccepted: false
  });
  return result.status === "HOLD";
});
await test("rejects wrong extension, oversized files, malformed JSON and invalid UTF-8", async () => {
  const wrong = {...fileFrom(prepared.text), name:"workout.json"};
  const oversized = {...fileFrom(prepared.text), size:2_000_001};
  const malformed = fileFrom("{");
  const invalidUtf8 = {
    name:"invalid.bfitprogram", size:1,
    async arrayBuffer() { return new Uint8Array([0xff]).buffer; }
  };
  return (await readRecipientTransferFile(wrong)).status === "HOLD" &&
    (await readRecipientTransferFile(oversized)).status === "HOLD" &&
    (await readRecipientTransferFile(malformed)).status === "HOLD" &&
    (await readRecipientTransferFile(invalidUtf8)).status === "HOLD";
});
await test("starts a user-invoked browser download and revokes its object URL", () => {
  let clicked = false, revoked = false, removed = false;
  class FakeBlob { constructor(parts, options) { this.parts=parts; this.type=options.type; } }
  const result = downloadRecipientTransfer(prepared, {
    BlobCtor: FakeBlob,
    URLApi: { createObjectURL: () => "blob:test", revokeObjectURL: url => { revoked = url === "blob:test"; } },
    schedule: callback => callback(),
    documentRef: {
      body: { appendChild() {} },
      createElement() {
        return { click() { clicked=true; }, remove() { removed=true; } };
      }
    }
  });
  return result.status === "DOWNLOAD_STARTED" && clicked && removed && revoked;
});
console.log(JSON.stringify(tests, null, 2));
if (tests.some(result => !result.pass)) process.exitCode = 1;
