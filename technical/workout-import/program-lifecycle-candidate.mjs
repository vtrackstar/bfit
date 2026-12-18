import { createManualWorkoutProgramCandidate } from "./manual-workout-candidate.mjs";
import { createProgramContractCandidate } from "./program-contract-candidate.mjs";
// Shared, destination-neutral program lifecycle contracts.
// Pure candidates only: no database, IDs, payment authority, assignment, or execution.
const clone = value => JSON.parse(JSON.stringify(value));
const text = (value, max = 160) => typeof value === "string" && value.trim().length > 0 &&
  value.length <= max && !/[\u0000-\u001f\u007f]/.test(value);
const opaqueRef = value => text(value, 120) && value.length >= 16 && /^[A-Za-z][A-Za-z0-9_-]{15,119}$/.test(value);
const plain = value => !!value && typeof value === "object" && !Array.isArray(value);
const exactKeys = (value, keys) => plain(value) && Object.keys(value).sort().join(",") === [...keys].sort().join(",");
const validSourceNote = note => plain(note) &&
  Number.isSafeInteger(note.sourceBlock) && note.sourceBlock >= 0 &&
  Object.keys(note).every(key => ["sourceBlock","style","text","paragraphIndex","numbering","breaks"].includes(key)) &&
  (note.style === null || text(note.style,120)) &&
  typeof note.text === "string" && note.text.trim().length > 0 && note.text.length <= 8192 &&
  !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(note.text) &&
  (note.paragraphIndex === undefined || note.paragraphIndex === null ||
    Number.isSafeInteger(note.paragraphIndex) && note.paragraphIndex >= 0 && note.paragraphIndex <= 10000) &&
  (note.numbering === undefined || note.numbering === null || plain(note.numbering) &&
    Object.keys(note.numbering).every(key => ["id","level"].includes(key)) &&
    [note.numbering.id,note.numbering.level].every(value => value === null || value === undefined ||
      typeof value === "string" && value.length <= 32)) &&
  (note.breaks === undefined || Array.isArray(note.breaks) && note.breaks.length <= 100 &&
    note.breaks.every(item => exactKeys(item,["type"]) && ["page","column","line"].includes(item.type)));
const validDocxParagraph = paragraph => exactKeys(paragraph, ["index","text","style","numbering","breaks"]) &&
  Number.isSafeInteger(paragraph.index) && paragraph.index >= 0 && paragraph.index <= 10000 &&
  typeof paragraph.text === "string" && paragraph.text.length <= 8192 &&
  !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(paragraph.text) &&
  (paragraph.style === null || text(paragraph.style,120)) &&
  (paragraph.numbering === null || exactKeys(paragraph.numbering,["id","level"]) &&
    [paragraph.numbering.id,paragraph.numbering.level].every(value =>
      value === null || typeof value === "string" && value.length <= 32)) &&
  Array.isArray(paragraph.breaks) && paragraph.breaks.length <= 100 &&
  paragraph.breaks.every(item => exactKeys(item,["type"]) && ["page","column","line"].includes(item.type));
const validSourceCell = cell => {
  const allowed = new Set(["column","header","raw","key","address","formula","kind","rawValue",
    "rawType","cellType","sourceBlock","sourceTableRow","cellParagraphs","span","verticalMerge",
    "nestedTable","page","line"]);
  if (!plain(cell) || Object.keys(cell).some(key => !allowed.has(key)) ||
      !Number.isSafeInteger(cell.column) || cell.column < 1 || cell.column > 64 ||
      !(cell.header === undefined || cell.header === null || typeof cell.header === "string" && cell.header.length <= 120) ||
      !(cell.raw === null || typeof cell.raw === "string" && cell.raw.length <= 8192 ||
        typeof cell.raw === "number" && Number.isFinite(cell.raw) || typeof cell.raw === "boolean")) return false;
  if (cell.key !== undefined && cell.key !== null && !text(cell.key,120)) return false;
  if (cell.address !== undefined && cell.address !== null &&
      (typeof cell.address !== "string" || !/^[A-Z]{1,3}[1-9][0-9]{0,6}$/.test(cell.address))) return false;
  if (cell.formula !== undefined && cell.formula !== null &&
      (typeof cell.formula !== "string" || cell.formula.length > 8192)) return false;
  if (cell.kind !== undefined && !["literal","formula","error","pdf-line"].includes(cell.kind)) return false;
  if (cell.rawValue !== undefined && !(cell.rawValue === null || typeof cell.rawValue === "string" ||
      typeof cell.rawValue === "number" && Number.isFinite(cell.rawValue))) return false;
  for (const key of ["rawType","cellType"]) {
    if (cell[key] !== undefined && cell[key] !== null && !text(cell[key],32)) return false;
  }
  if (cell.page !== undefined || cell.line !== undefined) {
    if (cell.kind !== "pdf-line" || !Number.isSafeInteger(cell.page) || cell.page < 1 ||
        !Number.isSafeInteger(cell.line) || cell.line < 1) return false;
  }
  if (cell.sourceBlock !== undefined || cell.sourceTableRow !== undefined) {
    if (!Number.isSafeInteger(cell.sourceBlock) || cell.sourceBlock < 0 ||
        !Number.isSafeInteger(cell.sourceTableRow) || cell.sourceTableRow < 0 ||
        !Array.isArray(cell.cellParagraphs) || cell.cellParagraphs.length > 100 ||
        cell.cellParagraphs.some(paragraph => !validDocxParagraph(paragraph)) ||
        typeof cell.span !== "string" || !/^(?:[1-9]|[1-9][0-9]|1[0-9]{2}|2[0-5][0-6])$/.test(cell.span) ||
        !(cell.verticalMerge === null || ["restart","continue"].includes(cell.verticalMerge)) ||
        typeof cell.nestedTable !== "boolean") return false;
  }
  return true;
};
const safeJson = value => {
  try { return JSON.stringify(value).length <= 2_000_000; } catch { return false; }
};
function validProgramDefinition(definition) {
  if (!exactKeys(definition, ["version","name","source","scheduleSemantics","sessions","blankRows",
      "requiresNativeCompatibilityReview","nativeIdsAllocated","assignment","execution"]) ||
      definition.version !== "bfit-program-contract-candidate-v1" ||
      !text(definition.name, 100) ||
      !exactKeys(definition.source, definition.source?.kind === "catalog"
        ? ["kind","mode","provenance","notes","catalog"] : ["kind","mode","provenance","notes"]) ||
      !["delimited-text","xlsx","docx","pdf","manual","generated","catalog"].includes(definition.source.kind) ||
      definition.source.mode !== "prescription" || definition.source.provenance !== "source-row-and-cell" ||
      (definition.source.kind === "catalog" ?
        !(exactKeys(definition.source.catalog,["catalogKey","catalogRevision"]) &&
          text(definition.source.catalog.catalogKey,120) &&
          /^[A-Za-z0-9][A-Za-z0-9._-]{1,119}$/.test(definition.source.catalog.catalogKey) &&
          Number.isSafeInteger(definition.source.catalog.catalogRevision) &&
          definition.source.catalog.catalogRevision >= 1 && definition.source.catalog.catalogRevision <= 1000000) :
        definition.source.catalog !== undefined) ||
      !Array.isArray(definition.source.notes) || definition.source.notes.length > 5000 ||
      definition.source.notes.some(note => !validSourceNote(note)) ||
      definition.scheduleSemantics !== "source-context-only" ||
      definition.requiresNativeCompatibilityReview !== true || definition.nativeIdsAllocated !== false ||
      definition.assignment !== null || definition.execution !== null ||
      !Array.isArray(definition.sessions) || definition.sessions.length < 1 ||
      definition.sessions.length > 500 || !Array.isArray(definition.blankRows) ||
      definition.blankRows.length > 5000 || !safeJson(definition)) return false;
  const seenRows = new Set();
  for (const session of definition.sessions) {
    if (!exactKeys(session, ["sourceContext","sourceSessionLabel","dayType","sourceRows","movements"]) ||
        !exactKeys(session.sourceContext, ["phase","week","day","date"]) ||
        !["training","rest","blank","incomplete"].includes(session.dayType) ||
        !["phase","week","day","date"].every(key => session.sourceContext[key] === null ||
          typeof session.sourceContext[key] === "string" && session.sourceContext[key].length <= 120) ||
        !(session.sourceContext.date === null || /^\d{4}-\d{2}-\d{2}$/.test(session.sourceContext.date) &&
          Number.isFinite(Date.parse(session.sourceContext.date)) &&
          new Date(session.sourceContext.date).toISOString().slice(0,10) === session.sourceContext.date) ||
        !text(session.sourceSessionLabel, 120) ||
        !Array.isArray(session.sourceRows) || session.sourceRows.length < 1 ||
        !Array.isArray(session.movements)) return false;
    for (const row of session.sourceRows) {
      if (!exactKeys(row, ["sourceRow","sourceId","cells","dayType"]) ||
          !Number.isSafeInteger(row.sourceRow) || row.sourceRow < 2 || seenRows.has(row.sourceRow) ||
          !Array.isArray(row.cells) || !["training","rest","blank","incomplete"].includes(row.dayType)) return false;
      seenRows.add(row.sourceRow);
      if (row.sourceId !== null && !text(row.sourceId, 120)) return false;
      if (row.cells.length > 64 || row.cells.some(cell => !validSourceCell(cell))) return false;
    }
    if (session.dayType === "training" && session.movements.length === 0) return false;
    if (session.dayType !== "training" && session.movements.length !== 0) return false;
    for (const [index, movement] of session.movements.entries()) {
      if (!exactKeys(movement, ["sourceRow","order","name","metric","role","kind","pairingGroup","prescription"]) ||
          !Number.isSafeInteger(movement.sourceRow) || !session.sourceRows.some(row => row.sourceRow === movement.sourceRow) ||
          movement.order !== index || !text(movement.name, 120) ||
          !plain(movement.prescription) || !safeJson(movement.prescription)) return false;
      for (const key of ["metric","role","kind","pairingGroup"]) {
        if (movement[key] !== null && !text(movement[key], 120)) return false;
      }
    }
  }
  for (const row of definition.blankRows) {
    if (!exactKeys(row, ["sourceRow","source"]) || !Number.isSafeInteger(row.sourceRow) ||
        row.sourceRow < 2 || seenRows.has(row.sourceRow) || !Array.isArray(row.source) ||
        row.source.length > 64 || row.source.some(cell => !validSourceCell(cell))) return false;
    seenRows.add(row.sourceRow);
  }
  return true;
}
const isoDateTime = value => typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const fail = (reason, details = []) => ({
  status: "HOLD", reason, details, authority: "none",
  persistenceAuthorized: false, assignmentAuthorized: false, executionAuthorized: false, candidate: null
});

export function createApprovedProgramRelease(importResult, approval = {}) {
  try {
    if (!importResult || importResult.status !== "REVIEW_REQUIRED" ||
        importResult.authority !== "none" || importResult.saveAuthorized !== false ||
        importResult.executionAuthorized !== false || !importResult.candidate ||
        importResult.candidate.version !== "bfit-program-contract-candidate-v1" ||
        !validProgramDefinition(importResult.candidate)) {
      return fail("a valid review-only shared program candidate is required");
    }
    if (approval.approved !== true || !opaqueRef(approval.coachId) ||
        !isoDateTime(approval.approvedAt) || !text(approval.reviewRevision, 80) ||
        approval.nativeCompatibilityReviewed !== true ||
        approval.heldItemsResolved !== true) {
      return fail("explicit coach approval, compatibility review, and hold resolution are required");
    }
    const release = {
      schema: "bfit-program-release-v1",
      lifecycle: "approved-release-candidate",
      definition: clone(importResult.candidate),
      approval: {
        coachId: approval.coachId.trim(),
        approvedAt: approval.approvedAt,
        reviewRevision: approval.reviewRevision,
        nativeCompatibilityReviewed: true,
        heldItemsResolved: true
      },
      assignment: null,
      destination: null,
      execution: null
    };
    return {
      status: "APPROVED_RELEASE_CANDIDATE",
      authority: "none",
      persistenceAuthorized: false,
      assignmentAuthorized: false,
      executionAuthorized: false,
      candidate: release
    };
  } catch {
    return fail("invalid or non-serializable program candidate");
  }
}

export function createRecipientTransferPackage(releaseResult, handoff = {}) {
  try {
    if (!releaseResult || releaseResult.status !== "APPROVED_RELEASE_CANDIDATE" ||
        releaseResult.authority !== "none" || releaseResult.persistenceAuthorized !== false ||
        !releaseResult.candidate || releaseResult.candidate.schema !== "bfit-program-release-v1" ||
        releaseResult.candidate.lifecycle !== "approved-release-candidate") {
      return fail("an approved release candidate is required");
    }
    if (!opaqueRef(handoff.releaseRef) || !opaqueRef(handoff.assignmentRef) ||
        !opaqueRef(handoff.recipientRef) || handoff.recipientContentReviewed !== true ||
        handoff.sourceContentPrivacyReviewed !== true) {
      return fail("opaque release, assignment, and recipient references are required");
    }
    // Order/payment and buyer contact fields are not accepted. Raw source cells and notes
    // remain in the release, so the coach must explicitly privacy-review that content.
    const transfer = {
      schema: "bfit-recipient-program-transfer-v1",
      releaseRef: handoff.releaseRef.trim(),
      assignmentRef: handoff.assignmentRef.trim(),
      recipientRef: handoff.recipientRef.trim(),
      privacyReview: { recipientContentReviewed: true, sourceContentPrivacyReviewed: true },
      release: clone(releaseResult.candidate)
    };
    if (!validateRecipientTransferPackage(transfer).valid) return fail("transfer package failed strict validation");
    return {
      status: "TRANSFER_PACKAGE_CANDIDATE",
      authority: "none",
      persistenceAuthorized: false,
      assignmentAuthorized: false,
      executionAuthorized: false,
      candidate: transfer
    };
  } catch {
    return fail("invalid transfer package candidate");
  }
}

export function validateRecipientTransferPackage(value) {
  try {
    if (!value || Object.keys(value).sort().join(",") !==
        "assignmentRef,privacyReview,recipientRef,release,releaseRef,schema" ||
        value.schema !== "bfit-recipient-program-transfer-v1" ||
        !opaqueRef(value.releaseRef) || !opaqueRef(value.assignmentRef) ||
        !opaqueRef(value.recipientRef) ||
        !exactKeys(value.privacyReview, ["recipientContentReviewed","sourceContentPrivacyReviewed"]) ||
        value.privacyReview.recipientContentReviewed !== true ||
        value.privacyReview.sourceContentPrivacyReviewed !== true || !value.release ||
        Object.keys(value.release).sort().join(",") !==
        "approval,assignment,definition,destination,execution,lifecycle,schema" ||
        value.release.schema !== "bfit-program-release-v1" ||
        value.release.lifecycle !== "approved-release-candidate" ||
        value.release.assignment !== null || value.release.destination !== null ||
        value.release.execution !== null || !value.release.definition ||
        !validProgramDefinition(value.release.definition) ||
        value.release.definition.version !== "bfit-program-contract-candidate-v1" ||
        !text(value.release.definition.name, 100) ||
        !Array.isArray(value.release.definition.sessions) || value.release.definition.sessions.length === 0 ||
        value.release.definition.sessions.length > 500 ||
        !Array.isArray(value.release.definition.blankRows) ||
        value.release.definition.assignment !== null || value.release.definition.execution !== null ||
        !value.release.approval ||
        Object.keys(value.release.approval).sort().join(",") !== "approvedAt,coachId,heldItemsResolved,nativeCompatibilityReviewed,reviewRevision" ||
        !opaqueRef(value.release.approval.coachId) || !isoDateTime(value.release.approval.approvedAt) ||
        !text(value.release.approval.reviewRevision, 80) ||
        value.release.approval.nativeCompatibilityReviewed !== true ||
        value.release.approval.heldItemsResolved !== true) return { valid: false, reason: "invalid or unsupported transfer package" };
    return { valid: true, reason: null };
  } catch {
    return { valid: false, reason: "invalid transfer package" };
  }
}

export function encodeRecipientTransferPackage(value) {
  try {
    const candidate = value?.candidate ?? value;
    if (!validateRecipientTransferPackage(candidate).valid) {
      return fail("only a strictly validated recipient transfer package can be encoded");
    }
    const serialized = JSON.stringify(candidate);
    if (new TextEncoder().encode(serialized).length > 2_000_000) {
      return fail("recipient transfer package exceeds the 2 MB portable-file limit");
    }
    return {
      status: "TRANSFER_PACKAGE_ENCODED",
      authority: "none",
      persistenceAuthorized: false,
      assignmentAuthorized: false,
      executionAuthorized: false,
      mimeType: "application/vnd.bfit.program+json",
      fileExtension: ".bfitprogram",
      text: serialized
    };
  } catch {
    return fail("recipient transfer package could not be encoded");
  }
}

export function decodeRecipientTransferPackage(serialized) {
  try {
    if (typeof serialized !== "string" || serialized.length === 0 ||
        new TextEncoder().encode(serialized).length > 2_000_000) {
      return fail("recipient transfer file is empty or exceeds the 2 MB limit");
    }
    const candidate = JSON.parse(serialized);
    if (!validateRecipientTransferPackage(candidate).valid) {
      return fail("recipient transfer file is invalid or unsupported");
    }
    return {
      status: "TRANSFER_PACKAGE_DECODED",
      authority: "none",
      persistenceAuthorized: false,
      assignmentAuthorized: false,
      executionAuthorized: false,
      candidate
    };
  } catch {
    return fail("recipient transfer file is not valid JSON");
  }
}

function runTests() {
  const results = [];
  const test = (name, fn) => {
    try { if (!fn()) throw new Error("assertion failed"); results.push({ name, pass: true }); }
    catch (error) { results.push({ name, pass: false, error: String(error) }); }
  };
  const imported = createProgramContractCandidate({
    version: "bfit-import-draft-v1", requiresReview: true,
    requiresSessionBoundaryReview: false, unassignedRows: [], blankRows: [],
    sourceKind: "manual", sourceNotes: [],
    sessions: [{
      sourceContext: { phase: null, week: null, day: "One workout", date: null },
      sourceSessionLabel: "Workout", dayType: "training",
      sourceRows: [{ sourceRow: 2, sourceId: null,
        source: [{ column: 1, header: "exercise", raw: "Sprint" }], dayType: "training" }],
      movements: [{ sourceRow: 2, exercise: "Sprint", metric: null, role: "main",
        kind: "speed-power", group: null, dayType: "training",
        prescription: { distance: { value: 20, unit: "m" } } }]
    }]
  }, { name: "Track plan" });
  const approval = { approved: true, coachId: "coach_opaque_ref_001",
    approvedAt: "2026-12-17T20:00:00.000Z", reviewRevision: "review-7",
    nativeCompatibilityReviewed: true, heldItemsResolved: true };
  test("manual Coach-authored workout enters the same approved-release lifecycle", () => {
    const manual = createManualWorkoutProgramCandidate({
      name: "Coach-authored strength session", workoutType: "strength",
      movements: [{ name: "Back squat", sets: 3, reps: 5, metric: "loaded-repetitions",
        load: 100, unit: "lb", restSeconds: 90, tempo: "3-1-X-0" }]
    });
    const release = createApprovedProgramRelease(manual, approval);
    return manual.status === "REVIEW_REQUIRED" && manual.authority === "none" &&
      release.status === "APPROVED_RELEASE_CANDIDATE" &&
      release.candidate.definition.source.kind === "manual";
  });
  test("purchased BFIT catalog programs use the same approved-release contract", () => {
    const catalog = clone(imported); catalog.candidate.source.kind = "catalog"; catalog.candidate.source.catalog = { catalogKey: "general-fitness", catalogRevision: 1 };
    const release = createApprovedProgramRelease(catalog, approval);
    return release.status === "APPROVED_RELEASE_CANDIDATE" &&
      release.candidate.definition.source.kind === "catalog" &&
      release.candidate.definition.source.catalog.catalogKey === "general-fitness" &&
      release.candidate.definition.source.catalog.catalogRevision === 1 &&
      release.candidate.assignment === null;
  });
  test("rejects catalog programs without stable catalog revision metadata", () => {
    const catalog = clone(imported); catalog.candidate.source.kind = "catalog";
    return createApprovedProgramRelease(catalog, approval).status === "HOLD";
  });
  test("generated programs use the same approved-release contract", () => {
    const generated = clone(imported); generated.candidate.source.kind = "generated";
    const release = createApprovedProgramRelease(generated, approval);
    return release.status === "APPROVED_RELEASE_CANDIDATE" &&
      release.candidate.definition.source.kind === "generated";
  });
  test("rejects a parser result that is not review-only", () =>
    createApprovedProgramRelease({ ...imported, saveAuthorized: true }, approval).status === "HOLD");
  test("requires explicit compatibility and hold review", () =>
    createApprovedProgramRelease(imported, { ...approval, heldItemsResolved: false }).status === "HOLD");
  test("creates destination-neutral approved release without persistence authority", () => {
    const r = createApprovedProgramRelease(imported, approval);
    return r.status === "APPROVED_RELEASE_CANDIDATE" && r.authority === "none" &&
      !r.persistenceAuthorized && !r.assignmentAuthorized && !r.executionAuthorized &&
      r.candidate.assignment === null && r.candidate.destination === null && r.candidate.execution === null;
  });
  test("release does not mutate the import candidate", () => {
    const before = JSON.stringify(imported);
    createApprovedProgramRelease(imported, approval);
    return JSON.stringify(imported) === before;
  });
  test("creates recipient-specific handoff without payment or coach-private fields", () => {
    const release = createApprovedProgramRelease(imported, approval);
    const pkg = createRecipientTransferPackage(release, {
      releaseRef: "release_opaque_ref_001", assignmentRef: "assignment_opaque_ref_001", recipientRef: "recipient_opaque_ref_001", recipientContentReviewed: true, sourceContentPrivacyReviewed: true,
      buyerEmail: "must-not-be-copied@example.invalid", stripePaymentIntent: "must-not-be-copied"
    });
    const serialized = JSON.stringify(pkg.candidate);
    return pkg.status === "TRANSFER_PACKAGE_CANDIDATE" &&
      validateRecipientTransferPackage(pkg.candidate).valid &&
      !serialized.includes("buyerEmail") && !serialized.includes("must-not-be-copied") &&
      !serialized.includes("payment");
  });
  test("accepts a valid recipient transfer package", () => {
    const pkg = createRecipientTransferPackage(createApprovedProgramRelease(imported, approval), {
      releaseRef: "release_opaque_ref_001", assignmentRef: "assignment_opaque_ref_001", recipientRef: "recipient_opaque_ref_001", recipientContentReviewed: true, sourceContentPrivacyReviewed: true
    }).candidate;
    return validateRecipientTransferPackage(pkg).valid === true;
  });
  test("rejects short non-opaque recipient references", () =>
    createRecipientTransferPackage(createApprovedProgramRelease(imported, approval), {
      releaseRef: "short", assignmentRef: "assignment_opaque_ref_001", recipientRef: "recipient_opaque_ref_001", recipientContentReviewed: true, sourceContentPrivacyReviewed: true
    }).status === "HOLD");
  test("rejects numeric-only phone-like recipient references", () =>
    createRecipientTransferPackage(createApprovedProgramRelease(imported, approval), {
      releaseRef: "release_opaque_ref_001", assignmentRef: "assignment_opaque_ref_001",
      recipientRef: "1555123456789012", recipientContentReviewed: true, sourceContentPrivacyReviewed: true
    }).status === "HOLD");
  test("requires explicit privacy review of recipient and retained source content", () =>
    createRecipientTransferPackage(createApprovedProgramRelease(imported, approval), {
      releaseRef: "release_opaque_ref_001", assignmentRef: "assignment_opaque_ref_001",
      recipientRef: "recipient_opaque_ref_001", recipientContentReviewed: true
    }).status === "HOLD");
  test("rejects personal contact details in opaque recipient references", () =>
    createRecipientTransferPackage(createApprovedProgramRelease(imported, approval), {
      releaseRef: "release_opaque_ref_001", assignmentRef: "assignment_opaque_ref_001", recipientRef: "customer@example.com", recipientContentReviewed: true, sourceContentPrivacyReviewed: true
    }).status === "HOLD");
  test("rejects transfer from unapproved program", () =>
    createRecipientTransferPackage({ status: "REVIEW_REQUIRED" }, {
      releaseRef: "release_opaque_ref_001", assignmentRef: "assignment_opaque_ref_001", recipientRef: "recipient_opaque_ref_001", recipientContentReviewed: true, sourceContentPrivacyReviewed: true
    }).status === "HOLD");
  test("rejects contact details injected into coach approval identity", () => {
    const pkg = createRecipientTransferPackage(createApprovedProgramRelease(imported, approval), {
      releaseRef: "release_opaque_ref_001", assignmentRef: "assignment_opaque_ref_001", recipientRef: "recipient_opaque_ref_001", recipientContentReviewed: true, sourceContentPrivacyReviewed: true
    }).candidate;
    const altered = clone(pkg);
    altered.release.approval.coachId = "coach@example.com";
    return validateRecipientTransferPackage(altered).valid === false;
  });
  test("rejects tampered package with unexpected private fields", () => {
    const pkg = createRecipientTransferPackage(createApprovedProgramRelease(imported, approval), {
      releaseRef: "release_opaque_ref_001", assignmentRef: "assignment_opaque_ref_001", recipientRef: "recipient_opaque_ref_001", recipientContentReviewed: true, sourceContentPrivacyReviewed: true
    }).candidate;
    return validateRecipientTransferPackage({ ...pkg, buyerEmail: "private" }).valid === false;
  });
  test("accepts validated imported source notes", () => {
    const candidate = clone(imported);
    candidate.candidate.source.notes = [{ sourceBlock: 0, style: "Heading 2", text: "Week one" }];
    return createApprovedProgramRelease(candidate, approval).status === "APPROVED_RELEASE_CANDIDATE";
  });
  test("rejects unexpected private fields in source notes", () => {
    const candidate = clone(imported);
    candidate.candidate.source.notes = [{
      sourceBlock: 0, style: null, text: "Week one", buyerEmail: "private@example.com"
    }];
    return createApprovedProgramRelease(candidate, approval).status === "HOLD";
  });
  test("accepts XLSX source-cell provenance", () => {
    const candidate = clone(imported);
    candidate.candidate.sessions[0].sourceRows[0].cells[0] = {
      address: "A2", column: 1, raw: "Sprint", formula: null, kind: "literal"
    };
    return createApprovedProgramRelease(candidate, approval).status === "APPROVED_RELEASE_CANDIDATE";
  });
  test("accepts DOCX source-cell provenance", () => {
    const candidate = clone(imported);
    candidate.candidate.sessions[0].sourceRows[0].cells[0] = {
      column: 1, header: "Exercise", raw: "Sprint", sourceBlock: 0, sourceTableRow: 0,
      cellParagraphs: [], span: "1", verticalMerge: null, nestedTable: false
    };
    return createApprovedProgramRelease(candidate, approval).status === "APPROVED_RELEASE_CANDIDATE";
  });
  test("accepts structured DOCX paragraph metadata", () => {
    const candidate = clone(imported);
    candidate.candidate.sessions[0].sourceRows[0].cells[0] = {
      column: 1, header: "Exercise", raw: "Sprint", sourceBlock: 0, sourceTableRow: 0,
      cellParagraphs: [{index:0,text:"Sprint",style:null,numbering:null,breaks:[]}],
      span: "1", verticalMerge: null, nestedTable: false
    };
    return createApprovedProgramRelease(candidate, approval).status === "APPROVED_RELEASE_CANDIDATE";
  });
  test("rejects unvalidated nested DOCX paragraph metadata", () => {
    const candidate = clone(imported);
    candidate.candidate.sessions[0].sourceRows[0].cells[0] = {
      column: 1, header: "Exercise", raw: "Sprint", sourceBlock: 0, sourceTableRow: 0,
      cellParagraphs: [{index:0,text:"Sprint",style:null,numbering:null,breaks:[],privateNotes:"x"}],
      span: "1", verticalMerge: null, nestedTable: false
    };
    return createApprovedProgramRelease(candidate, approval).status === "HOLD";
  });
  test("accepts PDF page and line provenance", () => {
    const candidate = clone(imported);
    candidate.candidate.sessions[0].sourceRows[0].cells[0] = {
      column: 1, header: "Exercise", raw: "Sprint", kind: "pdf-line", page: 1, line: 2
    };
    return createApprovedProgramRelease(candidate, approval).status === "APPROVED_RELEASE_CANDIDATE";
  });
  test("rejects malformed nested program definitions before release", () => {
    const malformed = JSON.parse(JSON.stringify(imported));
    malformed.candidate.sessions[0].movements[0].order = 9;
    return createApprovedProgramRelease(malformed, approval).status === "HOLD";
  });
  test("rejects extra nested fields in a transfer package", () => {
    const pkg = createRecipientTransferPackage(createApprovedProgramRelease(imported, approval), {
      releaseRef: "release_opaque_ref_001", assignmentRef: "assignment_opaque_ref_001", recipientRef: "recipient_opaque_ref_001", recipientContentReviewed: true, sourceContentPrivacyReviewed: true
    }).candidate;
    const movement = pkg.release.definition.sessions[0].movements[0];
    movement.privateNotes = "unexpected";
    if (!Object.keys(movement).includes("privateNotes")) {
      throw new Error("test fixture did not add the nested field");
    }
    if (validProgramDefinition(pkg.release.definition)) {
      throw new Error("program definition validator accepted movement keys: " + Object.keys(movement).join(","));
    }
    const validation = validateRecipientTransferPackage(pkg);
    if (validation.valid) {
      throw new Error("transfer validator accepted nested movement keys: " + Object.keys(movement).join(","));
    }
    return true;
  });
  test("encodes and decodes a validated recipient package without granting authority", () => {
    const pkg = createRecipientTransferPackage(createApprovedProgramRelease(imported, approval), {
      releaseRef: "release_opaque_ref_001", assignmentRef: "assignment_opaque_ref_001",
      recipientRef: "recipient_opaque_ref_001", recipientContentReviewed: true, sourceContentPrivacyReviewed: true
    }).candidate;
    const encoded = encodeRecipientTransferPackage(pkg);
    const decoded = decodeRecipientTransferPackage(encoded.text);
    return encoded.status === "TRANSFER_PACKAGE_ENCODED" &&
      encoded.mimeType === "application/vnd.bfit.program+json" &&
      encoded.fileExtension === ".bfitprogram" &&
      decoded.status === "TRANSFER_PACKAGE_DECODED" &&
      JSON.stringify(decoded.candidate) === JSON.stringify(pkg) &&
      decoded.persistenceAuthorized === false && decoded.assignmentAuthorized === false &&
      decoded.executionAuthorized === false;
  });
  test("refuses to encode a tampered transfer package", () => {
    const pkg = createRecipientTransferPackage(createApprovedProgramRelease(imported, approval), {
      releaseRef: "release_opaque_ref_001", assignmentRef: "assignment_opaque_ref_001",
      recipientRef: "recipient_opaque_ref_001", recipientContentReviewed: true, sourceContentPrivacyReviewed: true
    }).candidate;
    pkg.release.definition.sessions[0].movements[0].privateNotes = "do not export";
    return encodeRecipientTransferPackage(pkg).status === "HOLD";
  });
  test("rejects malformed JSON and oversized transfer files", () =>
    decodeRecipientTransferPackage("{").status === "HOLD" &&
    decodeRecipientTransferPackage("x".repeat(2_000_001)).status === "HOLD");
  test("rejects a transfer package whose privacy-review attestation is changed", () => {
    const pkg = createRecipientTransferPackage(createApprovedProgramRelease(imported, approval), {
      releaseRef: "release_opaque_ref_001", assignmentRef: "assignment_opaque_ref_001",
      recipientRef: "recipient_opaque_ref_001", recipientContentReviewed: true,
      sourceContentPrivacyReviewed: true
    }).candidate;
    pkg.privacyReview.sourceContentPrivacyReviewed = false;
    return validateRecipientTransferPackage(pkg).valid === false;
  });
  test("rejects package with execution or assignment injected", () => {
    const pkg = createRecipientTransferPackage(createApprovedProgramRelease(imported, approval), {
      releaseRef: "release_opaque_ref_001", assignmentRef: "assignment_opaque_ref_001", recipientRef: "recipient_opaque_ref_001", recipientContentReviewed: true, sourceContentPrivacyReviewed: true
    }).candidate;
    const altered = clone(pkg); altered.release.assignment = { athleteId: "x" };
    return validateRecipientTransferPackage(altered).valid === false;
  });
  test("rejects invalid approval timestamp", () =>
    createApprovedProgramRelease(imported, { ...approval, approvedAt: "tomorrow" }).status === "HOLD");
  return results;
}

export { runTests };
if (typeof process !== "undefined" && process.argv[1] &&
    new URL(import.meta.url).pathname.endsWith("/" + process.argv[1].split("/").pop())) {
  const results = runTests();
  console.log(JSON.stringify(results, null, 2));
  if (results.some(result => !result.pass)) process.exitCode = 1;
}
