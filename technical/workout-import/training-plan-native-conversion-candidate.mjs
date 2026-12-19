import { interpretTrainingPlanPrescription } from "./training-plan-prescription-review.mjs";

// Narrow, review-only bridge from the specialized Training Plan candidate to the
// native runner's repetition metric. It creates no IDs, saves, assignments or runs.
const clone = value => JSON.parse(JSON.stringify(value));
const hold = (sourceRow, reason, details = {}) => ({
  sourceRow, status: "HOLD", reason, details: clone(details), movement: null
});
const safeName = value => typeof value === "string" && value.trim().length > 0 &&
  value.trim().length <= 160 && !/[\u0000-\u001f\u007f]/.test(value);
const plainObject = value => !!value && typeof value === "object" && !Array.isArray(value);

export function createTrainingPlanNativeConversionCandidate(program, {
  sourceReviewByRow = {},
  movementMappingBySourceRow = {}
} = {}) {
  const blocked = reason => ({
    status: "HOLD", reason, candidate: null,
    authority: "none", saveAuthorized: false, executionAuthorized: false
  });
  if (!program || program.status !== "REVIEW_REQUIRED" ||
      program.authority !== "none" || program.saveAuthorized !== false ||
      program.executionAuthorized !== false || !plainObject(program.candidate) ||
      !Array.isArray(program.candidate.days) ||
      !plainObject(sourceReviewByRow) || !plainObject(movementMappingBySourceRow)) {
    return blocked("A valid review-only Training Plan candidate and review maps are required.");
  }

  const movements = [], held = [], seen = new Set();
  for (const day of program.candidate.days) {
    if (!day || !Array.isArray(day.exerciseCandidates)) {
      return blocked("Malformed day or exercise candidate collection.");
    }
    for (const item of day.exerciseCandidates) {
      const row = item?.sourceRow;
      if (!Number.isSafeInteger(row) || row < 1 || seen.has(row)) {
        return blocked("Exercise source rows must be unique positive integers.");
      }
      seen.add(row);
      const sourceReview = sourceReviewByRow[String(row)];
      if (sourceReview !== "approved") {
        held.push(hold(row, "Source preservation must be explicitly approved first."));
        continue;
      }
      const mapping = movementMappingBySourceRow[String(row)];
      if (!mapping || mapping.status !== "approved" || mapping.executionMetric !== "repetitions" ||
          !safeName(mapping.movementName)) {
        held.push(hold(row, "An approved movement name and repetitions metric mapping are required.", {
          mappingStatus: mapping?.status ?? null,
          executionMetric: mapping?.executionMetric ?? null
        }));
        continue;
      }
      const prescription = interpretTrainingPlanPrescription(item.prescriptionText);
      if (prescription.status !== "REVIEW_REQUIRED" ||
          prescription.kind !== "sets-and-repetitions" ||
          prescription.sideBasis !== null || prescription.qualifier !== null || prescription.atValue !== null ||
          !prescription.sets || !prescription.target ||
          !Number.isSafeInteger(prescription.sets.min) ||
          !Number.isSafeInteger(prescription.sets.max) ||
          !Number.isSafeInteger(prescription.target.min) ||
          !Number.isSafeInteger(prescription.target.max)) {
        held.push(hold(row, "Prescription is not a plain, unqualified, non-sided sets-and-repetitions target; typed load and height qualifiers remain in the engine plan.", {
          kind: prescription.kind ?? null,
          sideBasis: prescription.sideBasis ?? null,
          qualifier: prescription.qualifier ?? null,
          raw: prescription.raw ?? item.prescriptionText ?? null
        }));
        continue;
      }
      movements.push({
        sourceRow: row,
        sourceSection: item.section ?? null,
        sourceOrder: item.order ?? null,
        sourceLabel: item.label ?? null,
        sourcePrescriptionText: prescription.raw,
        source: clone(item.source ?? []),
        name: mapping.movementName.trim(),
        executionMetric: "repetitions",
        prescription: {
          sets: { min: prescription.sets.min, max: prescription.sets.max },
          reps: { min: prescription.target.min, max: prescription.target.max }
        },
        reviewStatus: "REVIEW_REQUIRED",
        runnerAuthorized: false,
        persistenceAuthorized: false
      });
    }
  }

  return {
    status: "REVIEW_REQUIRED",
    authority: "none",
    saveAuthorized: false,
    executionAuthorized: false,
    candidate: {
      version: "bfit-training-plan-native-conversion-candidate-v1",
      sourceProgramVersion: program.candidate.version ?? null,
      movements,
      held,
      nativeIdsAllocated: false,
      assignment: null,
      execution: null,
      reviewRequirements: {
        sourcePreservationApprovalRequired: true,
        explicitMovementMappingRequired: true,
        unsupportedPrescriptionsRemainHeld: true,
        nativeRunnerReviewRequired: true
      }
    }
  };
}

export function runTests() {
  const source = row => [{ address: "A" + row, raw: "source-" + row }];
  const program = {
    status: "REVIEW_REQUIRED", authority: "none", saveAuthorized: false,
    executionAuthorized: false,
    candidate: {
      version: "test-v1",
      days: [{
        exerciseCandidates: [
          { sourceRow: 10, section: "Main", order: 1, label: "Squat",
            prescriptionText: "3×5", prescriptionReview: interpretTrainingPlanPrescription("3×5"), source: source(10) },
          { sourceRow: 11, section: "Main", order: 2, label: "Split squat",
            prescriptionText: "1–2×6/leg", prescriptionReview: interpretTrainingPlanPrescription("1–2×6/leg"), source: source(11) },
          { sourceRow: 12, section: "Main", order: 3, label: "Plank",
            prescriptionText: "2×20–30 sec/side", prescriptionReview: interpretTrainingPlanPrescription("2×20–30 sec/side"), source: source(12) },
          { sourceRow: 13, section: "Main", order: 4, label: "Intervals",
            prescriptionText: "40/20", prescriptionReview: interpretTrainingPlanPrescription("40/20"), source: source(13) },
          { sourceRow: 14, section: "Main", order: 5, label: "Total reps",
            prescriptionText: "8 clean total", prescriptionReview: interpretTrainingPlanPrescription("8 clean total"), source: source(14) },
          { sourceRow: 15, section: "Main", order: 6, label: "Conditional",
            prescriptionText: "3×5 — if crisp", prescriptionReview: interpretTrainingPlanPrescription("3×5 — if crisp"), source: source(15) }
        ]
      }]
    }
  };
  const approvals = Object.fromEntries([10,11,12,13,14,15].map(row => [String(row), "approved"]));
  const mappings = Object.fromEntries([10,11,12,13,14,15].map(row => [String(row), {
    status: "approved", executionMetric: "repetitions", movementName: "Mapped " + row
  }]));
  const result = createTrainingPlanNativeConversionCandidate(program, {
    sourceReviewByRow: approvals, movementMappingBySourceRow: mappings
  });
  const converted = result.candidate?.movements ?? [];
  const held = result.candidate?.held ?? [];
  const checks = [
    ["converts only the explicitly mapped plain sets-and-reps row", converted.length === 1 && converted[0].sourceRow === 10 && converted[0].prescription.sets.max === 3 && converted[0].prescription.reps.min === 5],
    ["preserves source row, section, label, prescription and cell provenance", converted[0]?.sourceSection === "Main" && converted[0]?.sourceLabel === "Squat" && converted[0]?.sourcePrescriptionText === "3×5" && converted[0]?.source[0].address === "A10"],
    ["holds per-leg prescriptions", held.some(item => item.sourceRow === 11)],
    ["holds timed holds and per-side prescriptions", held.some(item => item.sourceRow === 12)],
    ["holds work/rest intervals", held.some(item => item.sourceRow === 13)],
    ["holds total repetition targets", held.some(item => item.sourceRow === 14)],
    ["holds conditional prescriptions", held.some(item => item.sourceRow === 15)],
    ["requires source-preservation approval", createTrainingPlanNativeConversionCandidate(program, { movementMappingBySourceRow: mappings }).candidate?.movements.length === 0],
    ["requires explicit approved movement mapping", createTrainingPlanNativeConversionCandidate(program, { sourceReviewByRow: approvals }).candidate?.movements.length === 0],
    ["has no IDs, save, assignment or execution authority", result.status === "REVIEW_REQUIRED" && result.authority === "none" && result.saveAuthorized === false && result.executionAuthorized === false && result.candidate.nativeIdsAllocated === false && result.candidate.assignment === null && result.candidate.execution === null && converted.every(item => item.runnerAuthorized === false && item.persistenceAuthorized === false)],
    ["rejects malformed review maps without throwing", createTrainingPlanNativeConversionCandidate(program, { sourceReviewByRow: null }).status === "HOLD"],
    ["re-parses original prescription text instead of trusting a supplied parsed object", (() => {
      const altered = JSON.parse(JSON.stringify(program));
      altered.candidate.days[0].exerciseCandidates[0].prescriptionReview = { kind: "timed-hold", sets: { min: 1, max: 1 }, target: { min: 99, max: 99 }, status: "REVIEW_REQUIRED" };
      const checked = createTrainingPlanNativeConversionCandidate(altered, { sourceReviewByRow: approvals, movementMappingBySourceRow: mappings });
      return checked.candidate.movements.length === 1 && checked.candidate.movements[0].prescription.reps.min === 5;
    })()],
    ["does not mutate source program", program.candidate.days[0].exerciseCandidates.length === 6]
  ];
  return checks.map(([name, pass]) => ({ name, pass }));
}

if (typeof process !== "undefined" && process.argv[1] &&
    new URL(import.meta.url).pathname.endsWith("/" + process.argv[1].split("/").pop())) {
  const results = runTests();
  console.log(JSON.stringify(results, null, 2));
  if (results.some(result => !result.pass)) process.exitCode = 1;
}
