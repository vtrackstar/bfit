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
      if (new Set(movementRows).size !== movementRows.length) {
        return hold("a source row cannot create more than one movement", [{ sessionIndex }]);
      }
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
          prescription: clone(movement.prescription),
          sourceDetails: movement.sourceDetails == null ? null : clone(movement.sourceDetails)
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
    if (!["delimited-text", "xlsx", "docx", "pdf", "manual"].includes(sourceKind)) {
      return hold("unsupported import source kind");
    }
    const sourceNotes = reviewDraft.sourceNotes ?? [];
    const sourceNoteOK = note => note && (
      Number.isSafeInteger(note.sourceBlock) && note.sourceBlock >= 0 ||
      Number.isSafeInteger(note.sourceRow) && note.sourceRow >= 1
    ) &&
      Object.keys(note).every(k=>["sourceBlock","sourceRow","worksheet","address","column","day","lineIndex","style","text","paragraphIndex","numbering","breaks"].includes(k)) &&
      (note.worksheet === undefined || label(note.worksheet)) &&
      (note.address === undefined || note.address === null || label(note.address,32)) &&
      (note.column === undefined || note.column === null || Number.isSafeInteger(note.column) && note.column >= 1 && note.column <= 256) &&
      (note.day === undefined || label(note.day)) &&
      (note.lineIndex === undefined || note.lineIndex === null || Number.isSafeInteger(note.lineIndex) && note.lineIndex >= 0 && note.lineIndex <= 10000) &&
      (note.style === null || note.style === undefined || label(note.style)) && typeof note.text === "string" && note.text.trim().length > 0 &&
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
        notes: clone(sourceNotes)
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
  test("rejects duplicate movement mappings to one source row", () => {
    const draft = {
      version:"bfit-import-draft-v1",requiresReview:true,requiresSessionBoundaryReview:false,
      sourceKind:"delimited-text",blankRows:[],unassignedRows:[],
      sessions:[{sourceContext:{phase:null,week:"1",day:"Monday",date:null},
        sourceSessionLabel:"Monday",dayType:"training",
        sourceRows:[{sourceRow:2,sourceId:null,source:[],dayType:"training"}],
        movements:[
          {sourceRow:2,exercise:"Squat",prescription:{sets:3,reps:5}},
          {sourceRow:2,exercise:"RDL",prescription:{sets:3,reps:8}}
        ]}]
    };
    return createProgramContractCandidate(draft,{name:"Duplicate row"}).status==="HOLD";
  });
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
  test("preserves reviewed movement source details through the Personal contract", () => {
    const draft = clone(base);
    draft.sessions[0].movements[0].sourceDetails = {
      section: "B1", keyCue: "Stay tall", purpose: "Strength",
      plannedPrescription: "3×5 @ 185 lb", additionalFields: { intensity: "Heavy" }
    };
    const result = create(draft);
    const details = result.candidate.sessions[0].movements[0].sourceDetails;
    return details.section === "B1" && details.keyCue === "Stay tall" &&
      details.plannedPrescription === "3×5 @ 185 lb" &&
      details.additionalFields.intensity === "Heavy";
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
  test("accepts exact XLSX cell provenance shape emitted by the workbook assembler", () => {
    const draft=clone(base);draft.sourceKind="xlsx";
    draft.sessions[0].sourceRows[0].source=[{column:6,header:"Exercise",raw:"Back squat",rawValue:"Back squat",rawType:"inlineStr",cellType:"inlineStr",address:"F2",kind:"literal",formula:null}];
    draft.sessions[0].movements[0].source=draft.sessions[0].sourceRows[0].source;
    return create(draft).status==="REVIEW_REQUIRED";
  });
  test("accepts DOCX table-cell notes with paragraph and line provenance",()=>{const draft=clone(base);draft.sourceNotes=[{sourceBlock:3,sourceRow:3,column:2,paragraphIndex:1,lineIndex:2,style:"Workout table section",text:"Isometrics"}];const result=create(draft);return result.status==="REVIEW_REQUIRED"&&result.candidate.source.notes[0].lineIndex===2&&result.candidate.source.notes[0].column===2;});
  test("accepts XLSX worksheet context notes with source row provenance", () => {
    const draft=clone(base);
    draft.sourceKind="xlsx";
    draft.sourceNotes=[{sourceRow:1,worksheet:"Mirocke",style:"Athlete metadata",text:"Athlete: Test Athlete"}];
    const result=create(draft);
    return result.status==="REVIEW_REQUIRED"&&result.candidate.source.notes[0].sourceRow===1&&
      result.candidate.source.notes[0].worksheet==="Mirocke";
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
