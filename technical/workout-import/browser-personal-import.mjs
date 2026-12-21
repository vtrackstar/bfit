import { readDelimitedWorkoutFile } from "./browser-file-intake.mjs";
import { assembleBrowserXlsxReviewDraft } from "./browser-xlsx-review-bridge.mjs";
import { assembleBrowserDocxReviewDraft } from "./browser-docx-review-bridge.mjs";
import { createProgramContractCandidate } from "./program-contract-candidate.mjs";
import { createPersonalProgramRecord, validatePersonalProgramRecord } from "./personal-records-candidate.mjs";
import { createPersonalLocalStore } from "./personal-store-adapter-candidate.mjs";
import { createExecutionQueueFromProgramContract } from "./workout-engine-execution-candidate.mjs";

function stableRecordValue(value) {
  if (Array.isArray(value)) return value.map(stableRecordValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, stableRecordValue(value[key])]));
  }
  return value;
}
const sameRecord = (left, right) =>
  JSON.stringify(stableRecordValue(left)) === JSON.stringify(stableRecordValue(right));

// Preparation is read-only. Saving is a separate explicit call with a reviewed
// record and the current local-authority revision.

// Repetition-only work can enter the legacy Personal runner only after an
// explicit tracking choice. Typed distance, time, hold, contact, interval and
// circuit prescriptions are routed through the shared engine without a fake
// repetitions mapping.
function hasExplicitExecutionMetricMap(sessions, mapping) {
  if (!mapping || typeof mapping !== "object" || Array.isArray(mapping)) return false;
  const movements = (sessions ?? []).flatMap(session => session.movements ?? []);
  const needsNativeMetric = movement => {
    const p = movement.prescription ?? {};
    const hasTypedMeasure = ["distance","time","hold","work","recovery","intervals","rounds","contacts","protocolSegments","stations"]
      .some(field => p[field] !== undefined && p[field] !== null);
    const hasReps = p.reps !== undefined && p.reps !== null ||
      p.repsRange !== undefined && p.repsRange !== null ||
      [p.setDetails,p.setEntries].some(details => Array.isArray(details) &&
        details.some(item => item && (item.repsValue != null || item.reps != null || item.repsRaw != null)));
    return hasReps && !hasTypedMeasure;
  };
  return movements.every(movement => !needsNativeMetric(movement) ||
    Number.isSafeInteger(movement.sourceRow) && movement.sourceRow >= 2 &&
    ["repetitions", "loaded-repetitions"].includes(mapping[String(movement.sourceRow)]));
}

export function prepareApprovedPersonalReviewDraft(reviewDraft,{
  approvedSourceRows,manualBlockAcceptedSourceRows=[]
}={}){
  const hold=reason=>({status:"HOLD",reason,reviewDraft:null,authority:"none",saveAuthorized:false,executionAuthorized:false});
  if(!Array.isArray(approvedSourceRows)||!approvedSourceRows.length||
    approvedSourceRows.some(row=>!Number.isSafeInteger(row)||row<2)||
    new Set(approvedSourceRows).size!==approvedSourceRows.length){
    return hold("An explicitly confirmed set of source rows is required");
  }
  if(!Array.isArray(manualBlockAcceptedSourceRows)||
    manualBlockAcceptedSourceRows.some(row=>!Number.isSafeInteger(row)||row<2)||
    new Set(manualBlockAcceptedSourceRows).size!==manualBlockAcceptedSourceRows.length){
    return hold("Manual workout-block acceptance must identify unique reviewed source rows");
  }
  const approved=new Set(approvedSourceRows);
  const manualAccepted=new Set(manualBlockAcceptedSourceRows);
  if([...manualAccepted].some(row=>!approved.has(row)))return hold("A workout block can only be accepted after its source row is approved");
  const sanitizeRow=row=>{
    const accepted=manualAccepted.has(row.sourceRow);
    const reviewIssues=(row.reviewIssues??[]).filter(issue=>!(accepted&&issue.code==="SESSION_DESCRIPTION_REQUIRES_COACH_REVIEW"));
    const sourceDetails=accepted?{
      ...(row.sourceDetails??{}),
      additionalFields:{...(row.sourceDetails?.additionalFields??{}),manualBlockAcceptedAsWorkoutBlock:true}
    }:row.sourceDetails;
    return {...row,reviewIssues,sourceDetails};
  };
  const filteredSessions=(reviewDraft.sessions??[]).map(session=>({
    ...session,
    sourceRows:(session.sourceRows??[]).filter(row=>approved.has(row.sourceRow)).map(sanitizeRow),
    movements:(session.movements??[]).filter(row=>approved.has(row.sourceRow)).map(sanitizeRow)
  })).filter(session=>session.sourceRows.length>0);
  const filteredUnassignedRows=(reviewDraft.unassignedRows??[])
    .filter(row=>approved.has(row.item?.sourceRow))
    .map(row=>({...row,item:sanitizeRow(row.item)}));
  const approvedRows=[...filteredSessions.flatMap(session=>session.sourceRows??[]),...filteredUnassignedRows.map(row=>row.item)];
  if(approvedRows.some(row=>Array.isArray(row.reviewIssues)&&row.reviewIssues.length)){
    return hold("A source row with unresolved parser issues cannot be approved for saving");
  }
  const found=filteredSessions.flatMap(session=>session.sourceRows.map(row=>row.sourceRow));
  if(found.length!==approved.size||approvedSourceRows.some(row=>!found.includes(row))){
    return hold("Confirmed rows do not match the reviewed source movements");
  }
  return {
    status:"REVIEW_REQUIRED",
    reviewDraft:{...reviewDraft,sessions:filteredSessions,unassignedRows:filteredUnassignedRows,requiresSessionBoundaryReview:filteredUnassignedRows.length>0},
    approvedRows,approvedSourceRows:[...approved],manualBlockAcceptedSourceRows:[...manualAccepted],
    authority:"none",saveAuthorized:false,executionAuthorized:false
  };
}

export async function prepareBrowserPersonalImport(file, {
  name,
  defaultSessionLabel,
  sheetName,
  sessionLabelByBlock,
  sessionBySourceRow,
  exerciseBySourceRow,
  executionMetricBySourceRow,
  approvedSourceRows,
  manualBlockAcceptedSourceRows = [],
  now = new Date().toISOString(),
  idFactory
} = {}) {
  const extension = typeof file?.name === "string" ? file.name.toLowerCase().match(/(\.[a-z0-9]+)$/)?.[1] : "";
  let intake, reviewDraft;
  if (extension === ".csv" || extension === ".tsv") {
    intake = await readDelimitedWorkoutFile(file, { defaultSessionLabel, sessionBySourceRow, exerciseBySourceRow });
    reviewDraft = intake.draft?.draft ?? null;
  } else if (extension === ".xlsx") {
    intake = await assembleBrowserXlsxReviewDraft(file, { sheetName, defaultSessionLabel, sessionBySourceRow, exerciseBySourceRow });
    reviewDraft = intake.draft ?? null;
  } else if (extension === ".docx") {
    intake = await assembleBrowserDocxReviewDraft(file, { sessionLabelByBlock, defaultSessionLabel, sessionBySourceRow, exerciseBySourceRow });
    reviewDraft = intake.draft ?? null;
  } else {
    return {
      status: "HOLD", reason: "This browser import path currently accepts CSV, TSV, XLSX and DOCX files.",
      intake: null, program: null, authority: "none", saveAuthorized: false, executionAuthorized: false
    };
  }
  if (intake.status !== "REVIEW_REQUIRED" || !reviewDraft) {
    return {
      status: intake.status ?? "HOLD",
      reason: intake.reason ?? "The file needs more review before it can become a Personal program",
      intake, program: null, authority: "none", saveAuthorized: false, executionAuthorized: false
    };
  }
  if (!Array.isArray(approvedSourceRows) || !approvedSourceRows.length ||
      approvedSourceRows.some(row => !Number.isSafeInteger(row) || row < 2) ||
      new Set(approvedSourceRows).size !== approvedSourceRows.length) {
    return { status:"HOLD", reason:"An explicitly confirmed set of source rows is required", intake, program:null, authority:"none", saveAuthorized:false, executionAuthorized:false };
  }
  const approvedDraft=prepareApprovedPersonalReviewDraft(reviewDraft,{approvedSourceRows,manualBlockAcceptedSourceRows});
  if(approvedDraft.status!=="REVIEW_REQUIRED")return {status:"HOLD",reason:approvedDraft.reason,intake,program:null,authority:"none",saveAuthorized:false,executionAuthorized:false};
  reviewDraft=approvedDraft.reviewDraft;
  if (!hasExplicitExecutionMetricMap(reviewDraft.sessions, executionMetricBySourceRow)) {
    return {
      status: "HOLD",
      reason: "Every movement needs an explicit BFit execution-metric mapping",
      intake, program: null, authority: "none",
      saveAuthorized: false, executionAuthorized: false
    };
  }
  const candidate = createProgramContractCandidate(reviewDraft, { name });
  if (candidate.status !== "REVIEW_REQUIRED" || !candidate.candidate) {
    return {
      status: candidate.status ?? "HOLD",
      reason: candidate.reason ?? "The reviewed file cannot be represented safely as a Personal program",
      intake, candidate, program: null, executionPreview:null, authority: "none",
      saveAuthorized: false, executionAuthorized: false
    };
  }
  const executionPreview = createExecutionQueueFromProgramContract(candidate.candidate);
  if (executionPreview.status !== "REVIEW_REQUIRED") {
    return {
      status:"HOLD",reason:executionPreview.reason??"The reviewed program could not be adapted to the shared workout engine",
      intake,candidate,program:null,executionPreview,authority:"none",saveAuthorized:false,executionAuthorized:false
    };
  }
  if (typeof idFactory !== "function") {
    return {
      status: "HOLD",
      reason: "A unique local ID allocator is required before record preparation",
      intake, candidate, program: null, executionPreview, authority: "none",
      saveAuthorized: false, executionAuthorized: false
    };
  }
  try {
    const program = createPersonalProgramRecord(candidate, {
      name, createdAt: now, idFactory, executionMetricBySourceRow
    });
    validatePersonalProgramRecord(program);
    return {
      status: "READY_FOR_EXPLICIT_SAVE",
      reason: null,
      intake, candidate, program, executionPreview,
      authority: "none",
      saveAuthorized: false,
      executionAuthorized: false
    };
  } catch (error) {
    return {
      status: "HOLD",
      reason: String(error?.message ?? error).slice(0, 240),
      intake, candidate, program: null, executionPreview,
      authority: "none",
      saveAuthorized: false,
      executionAuthorized: false
    };
  }
}

export function prepareReviewedPersonalProgramCandidate(candidateResult, {
  name,
  executionMetricBySourceRow,
  now = new Date().toISOString(),
  idFactory
} = {}) {
  if (!candidateResult || candidateResult.status !== "REVIEW_REQUIRED" ||
      candidateResult.authority !== "none" || candidateResult.saveAuthorized !== false ||
      candidateResult.executionAuthorized !== false || !candidateResult.candidate ||
      candidateResult.candidate.version !== "bfit-program-contract-candidate-v1") {
    return { status:"HOLD", reason:"A reviewed Personal program contract candidate is required", candidate:candidateResult??null, program:null, authority:"none", saveAuthorized:false, executionAuthorized:false };
  }
  if (!hasExplicitExecutionMetricMap(candidateResult.candidate.sessions, executionMetricBySourceRow)) {
    return { status:"HOLD", reason:"Every executable movement needs an explicit BFit tracking method", candidate:candidateResult, program:null, authority:"none", saveAuthorized:false, executionAuthorized:false };
  }
  if (typeof idFactory !== "function") {
    return { status:"HOLD", reason:"A unique local ID allocator is required before record preparation", candidate:candidateResult, program:null, authority:"none", saveAuthorized:false, executionAuthorized:false };
  }
  const engineProgram=candidateResult.engineCandidate?.candidate??candidateResult.candidate;
  const executionPreview=createExecutionQueueFromProgramContract(engineProgram);
  if(executionPreview.status!=="REVIEW_REQUIRED")return {
    status:"HOLD",reason:executionPreview.reason??"Shared workout engine preview could not be built",
    intake:null,candidate:candidateResult,program:null,executionPreview,authority:"none",saveAuthorized:false,executionAuthorized:false
  };
  try {
    const program=createPersonalProgramRecord(candidateResult,{name,createdAt:now,idFactory,executionMetricBySourceRow});
    validatePersonalProgramRecord(program);
    return {
      status:"READY_FOR_EXPLICIT_SAVE",reason:null,intake:null,candidate:candidateResult,
      program,executionPreview,authority:"none",saveAuthorized:false,executionAuthorized:false
    };
  } catch(error) {
    return {
      status:"HOLD",reason:String(error?.message??error).slice(0,1200),
      intake:null,candidate:candidateResult,program:null,executionPreview,
      authority:"none",saveAuthorized:false,executionAuthorized:false
    };
  }
}

export async function savePreparedBrowserPersonalImport(prepared, {
  idb,
  expectedRevision,
  inspectAuthority,
  mutateAuthority
} = {}) {
  if (!prepared || prepared.status !== "READY_FOR_EXPLICIT_SAVE" ||
      prepared.authority !== "none" || prepared.saveAuthorized !== false ||
      !prepared.program || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
    return { ok: false, status: "HOLD", error: "A valid reviewed program and current local revision are required" };
  }
  try {
    validatePersonalProgramRecord(prepared.program);
    // The UI's revision is only a preflight observation. File parsing and
    // review can take time, so refresh immediately before the atomic mutation.
    // The authority transaction still rejects any write that races this read.
    const current = await inspectAuthority(idb);
    if (current?.status !== "ready" || !current.snapshot ||
        !Number.isSafeInteger(current.snapshot.revision) || current.snapshot.revision < 0) {
      return { ok: false, status: "REVIEW_REQUIRED", error: "Local records need review before this workout can be saved", revision: null };
    }
    const store = createPersonalLocalStore({ inspectAuthority, mutateAuthority });
    const result = await store.saveProgram(idb, prepared.program, { expectedRevision: current.snapshot.revision });
    if (result?.ok !== true) {
      return { ok: false, status: "REVIEW_REQUIRED", error: result?.error ?? "The local record changed; review again", revision: result?.revision ?? null };
    }
    const readback = await store.read(idb);
    const savedProgram = readback.status === "ready"
      ? readback.programs.find(program => program.id === prepared.program.id)
      : null;
    // A matching ID alone is not proof that the complete imported plan survived
    // the local-authority write. Verify the full record, including source details,
    // all sessions, engine instructions and movement prescriptions.
    if (!savedProgram || !sameRecord(savedProgram, prepared.program)) {
      return {
        ok: false, status: "REVIEW_REQUIRED",
        error: "Save readback did not match the complete reviewed program. Keep the source file and review the local records before continuing.",
        revision: readback.revision
      };
    }
    if (!Number.isSafeInteger(readback.revision) || readback.revision < result.revision) {
      return { ok: false, status: "REVIEW_REQUIRED", error: "Save readback returned an invalid local revision", revision: readback.revision };
    }
    return { ok: true, status: "SAVED", programId: prepared.program.id, revision: readback.revision, readback };
  } catch (error) {
    return { ok: false, status: "HOLD", error: String(error?.message ?? error).slice(0, 240) };
  }
}
