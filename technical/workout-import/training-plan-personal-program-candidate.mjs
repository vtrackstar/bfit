import { createTrainingPlanNativeConversionCandidate } from "./training-plan-native-conversion-candidate.mjs";
import { createProgramContractCandidate } from "./program-contract-candidate.mjs";

const plainObject = value => !!value && typeof value === "object" && !Array.isArray(value);
const safeText = (value, max = 500) => value === null || value === undefined ||
  typeof value === "string" && value.length <= max && !/[\u0000-\u001f\u007f]/.test(value) ||
  typeof value === "number" && Number.isFinite(value);
const asText = value => value === null || value === undefined ? null : typeof value === "string" ? value.trim() ? value : null : typeof value === "number" && Number.isFinite(value) ? String(value) : null;
const clone = value => JSON.parse(JSON.stringify(value));
const blocked = reason => ({
  status: "HOLD", reason, candidate: null,
  authority: "none", saveAuthorized: false, executionAuthorized: false
});

function dayRows(day) {
  return [
    ...(day.exerciseCandidates ?? []).map(row => ({ ...row, kind: "exercise-candidate" })),
    ...(day.mobilityCandidates ?? []).map(row => ({ ...row, kind: "mobility-candidate" })),
    ...(day.coachingInstructions ?? []).map(row => ({ ...row, kind: row.instructionType ?? "coaching-instruction" })),
    ...(day.unclassified ?? []).map(row => ({ ...row, kind: "unclassified-session-content" }))
  ];
}

// Bridges the specialized 56-day Training Plan review into the existing Personal
// program contract. Mobility and coaching content stay as non-executable source
// context; only explicitly mapped plain repetition work becomes runner movements.
export function createTrainingPlanPersonalProgramCandidate(program, {
  name,
  sourceReviewByRow = {},
  categoryReviewBySourceRow = {},
  movementMappingBySourceRow = {}
} = {}) {
  if (!program || program.status !== "REVIEW_REQUIRED" ||
      program.authority !== "none" || program.saveAuthorized !== false ||
      program.executionAuthorized !== false || !plainObject(program.candidate) ||
      !Array.isArray(program.candidate.schedule) || program.candidate.schedule.length !== 56 ||
      !Array.isArray(program.candidate.days) || program.candidate.days.length !== 56 ||
      !plainObject(sourceReviewByRow) || !plainObject(categoryReviewBySourceRow) ||
      !plainObject(movementMappingBySourceRow) ||
      typeof name !== "string" || !name.trim() || name.trim().length > 100 ||
      /[\u0000-\u001f\u007f]/.test(name)) {
    return blocked("A valid 56-day review-only Training Plan, program name and review maps are required.");
  }

  const scheduleByDate = new Map();
  const scheduleDates = new Set();
  for (const entry of program.candidate.schedule) {
    if (!entry || typeof entry.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date) ||
        !Number.isFinite(Date.parse(entry.date)) || new Date(entry.date).toISOString().slice(0,10) !== entry.date || !Number.isSafeInteger(entry.sourceRow) ||
        entry.sourceRow < 1 || scheduleDates.has(entry.date) || !Array.isArray(entry.source) ||
        !safeText(entry.day, 120) || !safeText(entry.trainingWeek, 120) ||
        !safeText(entry.phase, 120) || !safeText(entry.plannedMainSession, 240) ||
        !safeText(entry.plannedMobility, 240) || !safeText(entry.footballStudy, 240) ||
        !safeText(entry.guardrail, 500)) {
      return blocked("The 56-day master schedule contains invalid dates, fields or source provenance.");
    }
    scheduleDates.add(entry.date);
    scheduleByDate.set(entry.date, entry);
  }

  const seenRows = new Set();
  const allExerciseRows = [];
  const allDetailRows = [];
  const nonExecutableRows = [];
  for (const day of program.candidate.days) {
    if (!day || !scheduleByDate.has(day.date)) return blocked("A daily detail group is not linked to the master schedule.");
    const rows = dayRows(day);
    for (const row of rows) {
      const sourceDecision = sourceReviewByRow[String(row.sourceRow)];
      if (sourceDecision === "rejected") continue;
      if (!Number.isSafeInteger(row.sourceRow) || row.sourceRow < 1 || seenRows.has(row.sourceRow) ||
          !Array.isArray(row.source) || sourceDecision !== "approved") {
        return blocked("Every retained daily detail row needs unique provenance and explicit source-preservation approval.");
      }
      seenRows.add(row.sourceRow);
      allDetailRows.push({ date: day.date, row });
      if (row.kind === "exercise-candidate") {
        if (categoryReviewBySourceRow[String(row.sourceRow)] !== "approved") {
          return blocked("Every exercise candidate needs explicit category approval before Personal conversion.");
        }
        allExerciseRows.push(row);
      } else if (row.kind === "mobility-candidate") {
        const decision = categoryReviewBySourceRow[String(row.sourceRow)];
        if (!["approved", "rejected"].includes(decision)) {
          return blocked("Every mobility candidate needs an explicit keep-as-source or category decision.");
        }
        nonExecutableRows.push({
          sourceRow: row.sourceRow, date: day.date, order: row.order,
          kind: row.kind, disposition: decision === "approved" ? "preserved-mobility-source" : "preserved-unmapped-source",
          section: asText(row.section), label: asText(row.label),
          prescriptionText: asText(row.prescriptionText), keyCue: asText(row.keyCue),
          purpose: asText(row.purpose)
        });
      } else if (row.kind === "unclassified-session-content") {
        if (!["approved","rejected"].includes(categoryReviewBySourceRow[String(row.sourceRow)])) {
          return blocked("Unclassified content must receive an explicit source-only disposition outside executable movement categories.");
        }
        nonExecutableRows.push({
          sourceRow: row.sourceRow, date: day.date, order: row.order,
          kind: row.kind, disposition: "preserved-unclassified-source",
          section: asText(row.section), label: asText(row.label),
          prescriptionText: asText(row.prescriptionText), keyCue: asText(row.keyCue),
          purpose: asText(row.purpose)
        });
      } else {
        nonExecutableRows.push({
          sourceRow: row.sourceRow, date: day.date, order: row.order,
          kind: row.kind, disposition: "preserved-coaching-source",
          section: asText(row.section), label: asText(row.label),
          prescriptionText: asText(row.prescriptionText), keyCue: asText(row.keyCue),
          purpose: asText(row.purpose)
        });
      }
    }
  }

  const conversionProgram = clone(program);
  for (const day of conversionProgram.candidate.days) {
    for (const key of ["exerciseCandidates","mobilityCandidates","coachingInstructions","unclassified"]) {
      day[key] = (day[key] ?? []).filter(row => sourceReviewByRow[String(row.sourceRow)] === "approved");
    }
  }
  const conversion = createTrainingPlanNativeConversionCandidate(conversionProgram, {
    sourceReviewByRow, movementMappingBySourceRow
  });
  if (conversion.status !== "REVIEW_REQUIRED" || !conversion.candidate ||
      conversion.candidate.movements.length + conversion.candidate.held.length !== allExerciseRows.length) {
    return blocked("Exercise candidates could not all be accounted for as executable movements or preserved source rows.");
  }

  const convertedByRow = new Map(conversion.candidate.movements.map(item => [item.sourceRow, item]));
  const exerciseByRow = new Map(allExerciseRows.map(row => [row.sourceRow, row]));
  for (const held of conversion.candidate.held) {
    const row = exerciseByRow.get(held.sourceRow);
    const day = allDetailRows.find(item => item.row.sourceRow === held.sourceRow)?.date;
    if (!row || !day) return blocked("An unsupported exercise could not be linked back to its original schedule day.");
    nonExecutableRows.push({
      sourceRow:row.sourceRow,date:day,order:row.order,kind:"exercise-candidate",
      disposition:"preserved-unmapped-source",section:asText(row.section),label:asText(row.label),
      prescriptionText:asText(row.prescriptionText),keyCue:asText(row.keyCue),purpose:asText(row.purpose)
    });
  }
  const sessions = [];
  for (const day of program.candidate.days) {
    const schedule = scheduleByDate.get(day.date);
    const rows = dayRows(day).filter(row => sourceReviewByRow[String(row.sourceRow)] === "approved");
    if (!rows.length) continue;
    const movements = (day.exerciseCandidates ?? []).filter(row =>
      sourceReviewByRow[String(row.sourceRow)] === "approved" && convertedByRow.has(row.sourceRow)
    ).map(row => {
      const converted = convertedByRow.get(row.sourceRow);
      return {
        sourceRow: row.sourceRow,
        exercise: converted.name,
        metric: null,
        role: null,
        kind: null,
        group: null,
        dayType: "training",
        prescription: {
          sets: [converted.prescription.sets.min, converted.prescription.sets.max],
          reps: [converted.prescription.reps.min, converted.prescription.reps.max],
          rest: null,
          tempo: null
        },
        // Keep coach-authored context attached to the movement so future runner
        // capabilities can use it without re-importing or guessing from cell text.
        sourceDetails: {
          section: asText(row.section),
          sourceLabel: asText(row.label),
          plannedPrescription: asText(row.prescriptionText),
          keyCue: asText(row.keyCue),
          purpose: asText(row.purpose),
          lookupKey: asText(row.lookupKey),
          plyometricPrescription: asText(row.plyometricPrescription),
          contactCounts: clone(row.contactCounts ?? null),
          additionalFields: clone(row.additionalFields ?? {})
        },
        executionMetric: "repetitions"
      };
    });
    const dayType = movements.length ? "training" : "incomplete";
    sessions.push({
      sourceContext: {
        phase: asText(schedule.phase),
        week: asText(schedule.trainingWeek),
        day: asText(schedule.day),
        date: schedule.date
      },
      sourceSessionLabel: asText(schedule.plannedMainSession) || asText(schedule.day) || "Day " + (sessions.length + 1),
      dayType,
      sourceRows: rows.map(row => ({
        sourceRow: row.sourceRow, sourceId: null, source: clone(row.source), dayType
      })).sort((a, b) => a.sourceRow - b.sourceRow),
      movements
    });
  }

  const reviewDraft = {
    version: "bfit-import-draft-v1",
    requiresReview: true,
    requiresSessionBoundaryReview: false,
    unassignedRows: [],
    blankRows: [],
    sourceKind: "xlsx",
    sourceNotes: [],
    sessions
  };
  const contract = createProgramContractCandidate(reviewDraft, { name });
  if (contract.status !== "REVIEW_REQUIRED" || !contract.candidate) {
    return blocked(contract.reason ?? "The reviewed Training Plan could not be represented by the Personal program contract.");
  }

  contract.candidate.sessions.sort((a, b) =>
    program.candidate.schedule.findIndex(item => item.date === a.sourceContext.date) -
    program.candidate.schedule.findIndex(item => item.date === b.sourceContext.date)
  );
  contract.candidate.source.trainingPlan = {
    schema: 1,
    scheduleSemantics: "planned-prescription-only",
    schedule: program.candidate.schedule.map(day => ({
      sourceRow: day.sourceRow, date: day.date, day: asText(day.day),
      trainingWeek: asText(day.trainingWeek), phase: asText(day.phase),
      plannedMainSession: asText(day.plannedMainSession), plannedMobility: asText(day.plannedMobility),
      footballStudy: asText(day.footballStudy), guardrail: asText(day.guardrail),
      source: clone(day.source)
    })),
    nonExecutableRows,
    preparatoryDays: clone(program.candidate.preparatoryDays ?? [])
  };

  return {
    status: "REVIEW_REQUIRED",
    candidate: contract.candidate,
    conversionSummary: {
      scheduleDays: sessions.length,
      sourceDetailRows: allDetailRows.length,
      executableMovements: conversion.candidate.movements.length,
      nonExecutableSourceRows: nonExecutableRows.length,
      mobilityRows: nonExecutableRows.filter(row => row.kind === "mobility-candidate").length,
      coachingRows: nonExecutableRows.filter(row => row.kind !== "mobility-candidate" && row.kind !== "unclassified-session-content").length,
      unclassifiedRows: nonExecutableRows.filter(row => row.kind === "unclassified-session-content").length
    },
    authority: "none",
    saveAuthorized: false,
    executionAuthorized: false
  };
}

export function runTests() {
  const source = row => [{ address: "A" + row, column: 1, raw: "row-" + row, formula: null, kind: "literal" }, { address: null, column: 2, raw: null, formula: null, kind: "literal" }, { address: "C" + row, column: 3, raw: true, formula: null, kind: "literal" }];
  const schedule = Array.from({ length: 56 }, (_, index) => ({
    sourceRow: index + 5,
    date: new Date(Date.UTC(2027, 0, 4 + index)).toISOString().slice(0, 10),
    day: "Day " + (index + 1), trainingWeek: "Week " + (Math.floor(index / 7) + 1),
    phase: "Phase 1", plannedMainSession: index === 0 ? "Strength" : "Rest",
    plannedMobility: "Hip PM", footballStudy: "Film", guardrail: "Keep quality high",
    source: source(index + 5)
  }));
  const exercise = { sourceRow: 100, order: 1, section: "Main", label: "Squat",
    prescriptionText: "3×5", source: source(100) };
  const mobility = { sourceRow: 101, order: 2, section: "Hip / PM", label: "Hip flow",
    prescriptionText: "2×20–30 sec/side", source: source(101) };
  const instruction = { sourceRow: 102, order: 3, section: "Main", label: "Keep reps crisp",
    prescriptionText: null, purpose: "Coaching instruction", source: source(102) };
  const mobilityOnly = { sourceRow: 104, order: 1, section: "Hip / PM", label: "Evening mobility",
    prescriptionText: "2×20 sec/side", source: source(104) };
  const secondExercise = { sourceRow: 105, order: 1, section: "Main", label: "Push-up",
    prescriptionText: "2×8", source: source(105) };
  const unclassified = { sourceRow: 103, order: 4, section: "Main", label: "Coach note",
    prescriptionText: null, source: source(103) };
  const program = {
    status: "REVIEW_REQUIRED", authority: "none", saveAuthorized: false, executionAuthorized: false,
    candidate: {
      schedule,
      days: schedule.map((entry, index) => ({
        date: entry.date,
        exerciseCandidates: index === 0 ? [exercise] : index === 1 ? [secondExercise] : [],
        mobilityCandidates: index === 0 ? [mobility] : index === 2 ? [mobilityOnly] : [],
        coachingInstructions: index === 0 ? [instruction] : [],
        unclassified: index === 0 ? [unclassified] : []
      }))
    }
  };
  const sourceReview = Object.fromEntries([100, 101, 102, 103, 104, 105].map(row => [String(row), "approved"]));
  const categoryReview = { "100": "approved", "101": "approved", "103": "rejected", "104": "approved", "105": "approved" };
  const mappings = { "100": { status: "approved", movementName: "Reviewed squat", executionMetric: "repetitions" }, "105": { status: "approved", movementName: "Push-up", executionMetric: "repetitions" } };
  const before = JSON.stringify(program);
  const result = createTrainingPlanPersonalProgramCandidate(program, {
    name: "Washed to World Class", sourceReviewByRow: sourceReview,
    categoryReviewBySourceRow: categoryReview, movementMappingBySourceRow: mappings
  });
  const candidate = result.candidate;
  const tests = [
    ["creates a 56-day Personal contract candidate without save or execution authority", result.status === "REVIEW_REQUIRED" && candidate?.sessions.length === 3 && result.saveAuthorized === false && result.executionAuthorized === false],
    ["maps only explicitly approved plain repetition work", candidate?.sessions[0].movements.length === 1 && candidate.sessions[0].movements[0].name === "Reviewed squat" && candidate.sessions[0].movements[0].prescription.sets.join(",") === "3,3"],
    ["attaches coach-authored movement context for future runner capabilities", candidate?.sessions[0].movements[0].sourceDetails?.section === "Main" && candidate.sessions[0].movements[0].sourceDetails?.plannedPrescription === "3×5" && candidate.sessions[0].movements[0].sourceDetails?.additionalFields !== undefined],
    ["preserves 56 master schedule rows and planned schedule semantics", candidate?.source.trainingPlan.schedule.length === 56 && candidate.source.trainingPlan.scheduleSemantics === "planned-prescription-only"],
    ["preserves mobility, coaching and explicitly unclassified rows outside runner movements", candidate?.source.trainingPlan.nonExecutableRows.length === 4 && candidate.source.trainingPlan.nonExecutableRows.some(row => row.kind === "mobility-candidate") && candidate.source.trainingPlan.nonExecutableRows.some(row => row.kind === "coaching-instruction") && candidate.source.trainingPlan.nonExecutableRows.some(row => row.kind === "unclassified-session-content")],
    ["preserves original source cell provenance", candidate?.sessions[0].sourceRows.length === 4 && candidate.sessions[0].sourceRows[0].cells[0].raw === "row-100" && candidate.source.trainingPlan.schedule[0].source[0].raw === "row-5"],
    ["retains mobility-only days as non-executable sessions while keeping empty schedule days in the 56-day context", candidate?.sessions[2].dayType === "incomplete" && candidate.sessions[2].movements.length === 0 && candidate.sessions[2].sourceRows.length === 1 && candidate.source.trainingPlan.schedule.length === 56],
    ["holds when an exercise candidate lacks source approval", (() => { const map = { ...sourceReview, "100": "pending" }; return createTrainingPlanPersonalProgramCandidate(program, { name: "Plan", sourceReviewByRow: map, categoryReviewBySourceRow: categoryReview, movementMappingBySourceRow: mappings }).status === "HOLD"; })()],
    ["excludes explicitly rejected source rows while retaining the rest of the plan", (() => { const map = { ...sourceReview, "100": "rejected" }; const partial = createTrainingPlanPersonalProgramCandidate(program, { name: "Plan", sourceReviewByRow: map, categoryReviewBySourceRow: categoryReview, movementMappingBySourceRow: mappings }); return partial.status === "REVIEW_REQUIRED" && partial.conversionSummary.sourceDetailRows === 5 && partial.conversionSummary.executableMovements === 1; })()],
    ["permits a source-only plan with no executable workout movements after explicit disposition", (() => { const map = { ...sourceReview, "100": "rejected", "105": "rejected" }; const result=createTrainingPlanPersonalProgramCandidate(program, { name: "Plan", sourceReviewByRow: map, categoryReviewBySourceRow: categoryReview, movementMappingBySourceRow: mappings }); return result.status === "REVIEW_REQUIRED" && result.candidate.sessions.every(session=>session.movements.length===0); })()],
    ["holds when an exercise candidate lacks explicit category approval", (() => { const map = { ...categoryReview, "100": "pending" }; return createTrainingPlanPersonalProgramCandidate(program, { name: "Plan", sourceReviewByRow: sourceReview, categoryReviewBySourceRow: map, movementMappingBySourceRow: mappings }).status === "HOLD"; })()],
    ["holds unclassified content without explicit source-only disposition", (() => { const map = { ...categoryReview, "103": "pending" }; return createTrainingPlanPersonalProgramCandidate(program, { name: "Plan", sourceReviewByRow: sourceReview, categoryReviewBySourceRow: map, movementMappingBySourceRow: mappings }).status === "HOLD"; })()],
    ["preserves unclassified content as source-only after an explicit approved or rejected disposition", (() => { const map = { ...categoryReview, "103": "approved" }; return createTrainingPlanPersonalProgramCandidate(program, { name: "Plan", sourceReviewByRow: sourceReview, categoryReviewBySourceRow: map, movementMappingBySourceRow: mappings }).status === "REVIEW_REQUIRED"; })()],
    ["holds mobility rows without an explicit category decision", (() => { const map = { ...categoryReview, "101": "pending" }; return createTrainingPlanPersonalProgramCandidate(program, { name: "Plan", sourceReviewByRow: sourceReview, categoryReviewBySourceRow: map, movementMappingBySourceRow: mappings }).status === "HOLD"; })()],
    ["preserves unsupported prescriptions as source-only rows instead of blocking the 56-day import", (() => { const altered = clone(program); altered.candidate.days[0].exerciseCandidates[0].prescriptionText = "1–2×6/leg"; const result=createTrainingPlanPersonalProgramCandidate(altered, { name: "Plan", sourceReviewByRow: sourceReview, categoryReviewBySourceRow: categoryReview, movementMappingBySourceRow: mappings }); return result.status === "REVIEW_REQUIRED" && result.conversionSummary.unsupportedExerciseRows===1 && result.candidate.source.trainingPlan.nonExecutableRows.some(row=>row.sourceRow===100&&row.kind==="exercise-candidate"&&row.disposition==="preserved-unmapped-source"); })()],
    ["does not mutate the source candidate", JSON.stringify(program) === before]
  ];
  return tests.map(([name, pass]) => ({ name, pass }));
}

if (typeof process !== "undefined" && process.argv[1] &&
    new URL(import.meta.url).pathname.endsWith("/" + process.argv[1].split("/").pop())) {
  const results = runTests();
  console.log(JSON.stringify(results, null, 2));
  if (results.some(result => !result.pass)) process.exitCode = 1;
}
