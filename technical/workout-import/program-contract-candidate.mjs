import { previewImport } from "./preview-delimited.mjs";
import { assembleReviewDraft } from "./assemble-review-draft.mjs";
// Contract-only adapter for reviewed Personal imports.
// It preserves source meaning and emits no production IDs, storage writes, assignments or runner commands.
const clone = value => JSON.parse(JSON.stringify(value));
const label = value => typeof value === "string" && value.trim().length > 0 && value.length <= 120 && !/[\u0000-\u001f\u007f]/.test(value);
const validDate = value => value === null || (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value);

function hold(reason, details = []) {
  return { status: "HOLD", reason, details, candidate: null, authority: "none", saveAuthorized: false, executionAuthorized: false };
}

export function createProgramContractCandidate(reviewDraft, options = {}) {
  try {
    if (!reviewDraft || reviewDraft.version !== "bfit-import-draft-v1" || reviewDraft.requiresReview !== true) {
      return hold("a reviewed import draft is required");
    }
    if (reviewDraft.requiresSessionBoundaryReview || (reviewDraft.unassignedRows?.length ?? 0) > 0) {
      return hold("unassigned source rows need explicit session-boundary review");
    }
    if (!Array.isArray(reviewDraft.sessions) || !Array.isArray(reviewDraft.blankRows) ||
        reviewDraft.sessions.length === 0 || reviewDraft.sessions.length > 500 ||
        reviewDraft.blankRows.length > 5000) {
      return hold("program/session count is outside supported bounds");
    }
    if (!label(options.name) || options.name.length > 100) return hold("a program name of 1–100 characters is required");

    const seenRows = new Set();
    const sessions = [];
    for (const [sessionIndex, session] of reviewDraft.sessions.entries()) {
      if (!session || !session.sourceContext || !Array.isArray(session.sourceRows) ||
          session.sourceRows.length === 0 || !Array.isArray(session.movements) || !label(session.sourceSessionLabel) ||
          !validDate(session.sourceContext.date ?? null) ||
          !["training", "rest", "blank", "incomplete"].includes(session.dayType)) {
        return hold("invalid source session structure", [{ sessionIndex }]);
      }
      const sourceRows = session.sourceRows.map(row => {
        if (!row || !Number.isSafeInteger(row.sourceRow) || row.sourceRow < 2 ||
            seenRows.has(row.sourceRow) || !Array.isArray(row.source) ||
            !["training", "rest", "blank", "incomplete"].includes(row.dayType)) {
          throw new Error("invalid or duplicate source row provenance");
        }
        seenRows.add(row.sourceRow);
        if (row.sourceId !== null && row.sourceId !== undefined && !label(row.sourceId)) {
          throw new Error("invalid source identifier");
        }
        return {
          sourceRow: row.sourceRow,
          sourceId: row.sourceId ?? null,
          cells: clone(row.source),
          dayType: row.dayType
        };
      });
      const movementRows = session.movements.map(movement => movement.sourceRow);
      if (session.dayType === "training" && movementRows.length === 0) {
        return hold("training session has no movements", [{ sessionIndex }]);
      }
      if (session.dayType !== "training" && movementRows.length !== 0) {
        return hold("non-training day cannot contain executable movements", [{ sessionIndex }]);
      }
      if (movementRows.some(row => !sourceRows.some(source => source.sourceRow === row))) {
        return hold("movement provenance is not present in its source session", [{ sessionIndex }]);
      }
      const movements = session.movements.map((movement, order) => {
        if (!label(movement.exercise) || movement.exercise.length > 120 ||
            !Number.isSafeInteger(movement.sourceRow) ||
            !movement.prescription || typeof movement.prescription !== "object" ||
            Array.isArray(movement.prescription)) {
          throw new Error("invalid movement definition");
        }
        return {
          sourceRow: movement.sourceRow,
          order,
          name: movement.exercise,
          metric: movement.metric ?? null,
          role: movement.role ?? null,
          kind: movement.kind ?? null,
          pairingGroup: movement.group ?? null,
          prescription: clone(movement.prescription)
        };
      });
      sessions.push({
        sourceContext: {
          phase: session.sourceContext.phase ?? null,
          week: session.sourceContext.week ?? null,
          day: session.sourceContext.day ?? null,
          date: session.sourceContext.date ?? null
        },
        sourceSessionLabel: session.sourceSessionLabel,
        dayType: session.dayType,
        sourceRows,
        movements
      });
    }
    const blankRows = reviewDraft.blankRows.map(row => {
      if (!row || !Number.isSafeInteger(row.sourceRow) || row.sourceRow < 2 ||
          seenRows.has(row.sourceRow) || !Array.isArray(row.source)) {
        throw new Error("invalid or duplicate blank-row provenance");
      }
      seenRows.add(row.sourceRow);
      return clone(row);
    });
    sessions.sort((a, b) => {
      const ar = Math.min(...a.sourceRows.map(row => row.sourceRow));
      const br = Math.min(...b.sourceRows.map(row => row.sourceRow));
      return ar - br;
    });
    const sourceKind = reviewDraft.sourceKind ?? "delimited-text";
    if (!["delimited-text", "xlsx", "docx", "pdf", "manual", "generated", "catalog"].includes(sourceKind)) {
      return hold("unsupported import source kind");
    }
    const catalogSource = reviewDraft.catalogSource ?? null;
    const catalogSourceOK = catalogSource && typeof catalogSource === "object" &&
      !Array.isArray(catalogSource) &&
      Object.keys(catalogSource).sort().join(",") === "catalogKey,catalogRevision" &&
      typeof catalogSource.catalogKey === "string" &&
      /^[A-Za-z0-9][A-Za-z0-9._-]{1,119}$/.test(catalogSource.catalogKey) &&
      Number.isSafeInteger(catalogSource.catalogRevision) &&
      catalogSource.catalogRevision >= 1 && catalogSource.catalogRevision <= 1000000;
    if ((sourceKind === "catalog" && !catalogSourceOK) ||
        (sourceKind !== "catalog" && reviewDraft.catalogSource !== undefined && reviewDraft.catalogSource !== null)) {
      return hold("purchased catalog programs require a stable catalog key and revision only");
    }
    const sourceNotes = reviewDraft.sourceNotes ?? [];
    const sourceNoteOK = note => note && Number.isSafeInteger(note.sourceBlock) && note.sourceBlock >= 0 &&
      Object.keys(note).every(k=>["sourceBlock","style","text","paragraphIndex","numbering","breaks"].includes(k)) &&
      (note.style === null || label(note.style)) && typeof note.text === "string" && note.text.trim().length > 0 &&
      note.text.length <= 8192 && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(note.text) &&
      (note.paragraphIndex === undefined || note.paragraphIndex === null || Number.isSafeInteger(note.paragraphIndex) && note.paragraphIndex >= 0 && note.paragraphIndex <= 10000) &&
      (note.numbering === undefined || note.numbering === null || note.numbering && typeof note.numbering === "object" &&
        !Array.isArray(note.numbering) && Object.keys(note.numbering).every(k=>["id","level"].includes(k)) &&
        [note.numbering.id,note.numbering.level].every(v=>v===null||v===undefined||typeof v==="string"&&v.length<=32)) &&
      (note.breaks === undefined || Array.isArray(note.breaks) && note.breaks.length<=100 &&
        note.breaks.every(b=>b&&Object.keys(b).sort().join(",")==="type"&&["page","column","line"].includes(b.type)));
    if (!Array.isArray(sourceNotes) || sourceNotes.length > 5000 || sourceNotes.some(note => !sourceNoteOK(note))) {
      return hold("source document notes require correction");
    }
    const candidate = {
      version: "bfit-program-contract-candidate-v1",
      name: options.name.trim(),
      source: {
        kind: sourceKind,
        mode: "prescription",
        provenance: "source-row-and-cell",
        notes: clone(sourceNotes),
        ...(sourceKind === "catalog" ? { catalog: {
          catalogKey: catalogSource.catalogKey,
          catalogRevision: catalogSource.catalogRevision
        } } : {})
      },
      scheduleSemantics: "source-context-only",
      sessions,
      blankRows,
      requiresNativeCompatibilityReview: true,
      nativeIdsAllocated: false,
      assignment: null,
      execution: null
    };
    return {
      status: "REVIEW_REQUIRED",
      candidate,
      authority: "none",
      saveAuthorized: false,
      executionAuthorized: false
    };
  } catch (error) {
    return hold("invalid program contract candidate", [{ message: String(error) }]);
  }
}

function runTests() {
  const results = [];
  const test = (name, fn) => {
    try {
      if (!fn()) throw new Error("assertion failed");
      results.push({ name, pass: true });
    } catch (error) {
      results.push({ name, pass: false, error: String(error) });
    }
  };
  const movement = (sourceRow, name, prescription = {}) => ({
    sourceRow, sourceId: null, source: [{ column: 3, header: "exercise", raw: name }],
    exercise: name, metric: null, role: "main", kind: "strength", group: "A1",
    dayType: "training", prescription
  });
  const base = {
    version: "bfit-import-draft-v1", requiresReview: true,
    requiresSessionBoundaryReview: false, unassignedRows: [],
    blankRows: [{ sourceRow: 5, source: [{ column: 1, header: "day", raw: "" }] }],
    sessions: [
      {
        sourceContext: { phase: "Prep", week: "1", day: "Monday", date: "2027-01-04" },
        sourceSessionLabel: "AM", dayType: "training",
        sourceRows: [movement(2, "Back squat", { sets: 3, reps: 5, load: { value: 100, unit: "lb" }, loadBasis: "combined", sideBasis: "total", rest: { value: 2, unit: "min" }, tempo: "3-1-X-0" }), movement(3, "DB row", { setsRange: [3, 4], repsRange: [8, 12], group: "A1" })],
        movements: [movement(2, "Back squat", { sets: 3, reps: 5, load: { value: 100, unit: "lb" }, loadBasis: "combined", sideBasis: "total", rest: { value: 2, unit: "min" }, tempo: "3-1-X-0" }), movement(3, "DB row", { setsRange: [3, 4], repsRange: [8, 12], group: "A1" })]
      },
      {
        sourceContext: { phase: "Prep", week: "1", day: "Monday", date: "2027-01-04" },
        sourceSessionLabel: "PM", dayType: "training",
        sourceRows: [movement(4, "Sprint", { distance: { value: 20, unit: "m" }, surface: "grass", equipment: "sled", protocol: "acceleration" })],
        movements: [movement(4, "Sprint", { distance: { value: 20, unit: "m" }, surface: "grass", equipment: "sled", protocol: "acceleration" })]
      }
    ]
  };
  const create = (draft = base, options = { name: "Imported training plan" }) =>
    createProgramContractCandidate(draft, options);
  test("creates review-only candidate with no IDs or authority", () => {
    const result = create();
    return result.status === "REVIEW_REQUIRED" && result.authority === "none" &&
      !result.saveAuthorized && !result.executionAuthorized &&
      result.candidate.nativeIdsAllocated === false && result.candidate.assignment === null &&
      result.candidate.execution === null;
  });
  test("preserves same-day AM and PM sessions in source order", () => {
    const sessions = create().candidate.sessions;
    return sessions.length === 2 && sessions[0].sourceSessionLabel === "AM" &&
      sessions[1].sourceSessionLabel === "PM" &&
      sessions[0].sourceContext.date === sessions[1].sourceContext.date;
  });
  test("preserves load and side basis, units, ranges, rest and tempo", () => {
    const first = create().candidate.sessions[0].movements;
    return first[0].prescription.loadBasis === "combined" &&
      first[0].prescription.sideBasis === "total" &&
      first[0].prescription.load.unit === "lb" &&
      first[0].prescription.rest.value === 2 &&
      first[0].prescription.tempo === "3-1-X-0" &&
      first[1].prescription.repsRange.join(",") === "8,12";
  });
  test("preserves sprint protocol, surface, equipment and distance", () => {
    const sprint = create().candidate.sessions[1].movements[0].prescription;
    return sprint.protocol === "acceleration" && sprint.surface === "grass" &&
      sprint.equipment === "sled" && sprint.distance.value === 20;
  });
  test("preserves blank source rows", () => create().candidate.blankRows[0].sourceRow === 5);
  test("holds unresolved session boundaries", () => {
    const draft = clone(base);
    draft.requiresSessionBoundaryReview = true;
    draft.unassignedRows = [{ item: { sourceRow: 6 } }];
    return create(draft).status === "HOLD" && create(draft).candidate === null;
  });
  test("holds missing program name", () => create(base, {}).status === "HOLD");
  test("holds duplicate source rows", () => {
    const draft = clone(base);
    draft.sessions[1].sourceRows[0].sourceRow = 2;
    return create(draft).status === "HOLD";
  });
  test("holds invalid calendar dates", () => {
    const draft = clone(base);
    draft.sessions[0].sourceContext.date = "2027-02-30";
    return create(draft).status === "HOLD";
  });
  test("holds movement without matching source provenance", () => {
    const draft = clone(base);
    draft.sessions[0].movements[0].sourceRow = 99;
    return create(draft).status === "HOLD";
  });
  test("preserves rest day without inventing a movement", () => {
    const draft = clone(base);
    draft.sessions = [{
      sourceContext: { phase: null, week: null, day: "Tuesday", date: null },
      sourceSessionLabel: "Rest", dayType: "rest",
      sourceRows: [{ sourceRow: 7, sourceId: null, source: [], dayType: "rest" }],
      movements: []
    }];
    const result = create(draft);
    return result.status === "REVIEW_REQUIRED" && result.candidate.sessions[0].dayType === "rest" &&
      result.candidate.sessions[0].movements.length === 0;
  });
  test("real CSV parser to assembler to program candidate preserves workout meaning", () => {
    const headers = ["phase", "week", "day", "date", "session", "exercise", "sets", "reps", "load", "load unit", "load basis", "side basis", "rest", "rest unit", "tempo", "distance", "distance unit"];
    const rows = [
      ["Prep", "1", "Monday", "2027-01-04", "AM", "Back squat", "3", "5", "100", "lb", "combined", "total", "2", "min", "3-1-X-0", "", ""],
      ["Prep", "1", "Monday", "2027-01-04", "AM", "DB row", "3", "8", "", "", "", "", "", "", "", "", ""],
      ["Prep", "1", "Monday", "2027-01-04", "PM", "Hill sprint", "", "", "", "", "", "", "", "", "", "20", "m"]
    ];
    const csv = [headers, ...rows].map(row => row.join(",")).join("\n");
    const preview = previewImport(csv);
    const assembled = assembleReviewDraft(preview);
    const result = createProgramContractCandidate(assembled.draft, { name: "Imported track plan" });
    if (preview.disposition !== "REVIEW_REQUIRED" || assembled.status !== "REVIEW_REQUIRED" ||
        result.status !== "REVIEW_REQUIRED") {
      throw new Error(JSON.stringify({
        previewDisposition: preview.disposition,
        previewIssues: preview.issues,
        rowWidths: preview.records.map(row => ({ sourceRow: row.sourceRow, cells: row.source.length, session: row.session, exercise: row.exercise })),
        assembledStatus: assembled.status,
        assembledReason: assembled.reason,
        resultStatus: result.status,
        resultReason: result.reason
      }));
    }
    const [am, pm] = result.candidate.sessions;
    return result.candidate.sessions.length === 2 &&
      am.sourceSessionLabel === "AM" && pm.sourceSessionLabel === "PM" &&
      am.movements[0].prescription.loadBasis === "combined" &&
      am.movements[0].prescription.load.unit === "lb" &&
      am.movements[0].prescription.rest.value === 2 &&
      am.movements[0].prescription.tempo === "3-1-X-0" &&
      pm.movements[0].name === "Hill sprint" &&
      pm.movements[0].prescription.distance.value === 20 &&
      pm.movements[0].prescription.distance.unit === "m";
  });
  test("preserves generated-program provenance without changing the shared contract", () => {
    const draft = clone(base); draft.sourceKind = "generated";
    const result = create(draft);
    return result.status === "REVIEW_REQUIRED" && result.candidate.source.kind === "generated";
  });
  test("holds purchased catalog programs without a stable catalog revision", () => {
    const draft = clone(base); draft.sourceKind = "catalog";
    return create(draft).status === "HOLD";
  });
  test("rejects payment or buyer details as catalog source metadata", () => {
    const draft = clone(base); draft.sourceKind = "catalog";
    draft.catalogSource = { catalogKey: "general-fitness", catalogRevision: 1, buyerEmail: "private@example.com" };
    return create(draft).status === "HOLD";
  });
  test("preserves purchased catalog-program provenance without mixing purchase authority", () => {
    const draft = clone(base); draft.sourceKind = "catalog";
    draft.catalogSource = { catalogKey: "general-fitness", catalogRevision: 1 };
    const result = create(draft);
    return result.status === "REVIEW_REQUIRED" && result.candidate.source.kind === "catalog" &&
      result.candidate.source.catalog.catalogKey === "general-fitness" &&
      result.candidate.source.catalog.catalogRevision === 1 &&
      result.candidate.assignment === null && result.candidate.execution === null;
  });
  test("input remains unchanged and output deterministic", () => {
    const before = JSON.stringify(base);
    return JSON.stringify(create()) === JSON.stringify(create()) && JSON.stringify(base) === before;
  });
  return results;
}

export { runTests };
if (typeof process !== "undefined" && process.argv[1] &&
    new URL(import.meta.url).pathname.endsWith("/" + process.argv[1].split("/").pop())) {
  const results = runTests();
  console.log(JSON.stringify(results, null, 2));
  if (results.some(result => !result.pass)) process.exitCode = 1;
}
