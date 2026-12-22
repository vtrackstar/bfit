import { interpretTrainingPlanPrescription } from "./training-plan-prescription-review.mjs";
import { createTrainingPlanNativeConversionCandidate } from "./training-plan-native-conversion-candidate.mjs";
import { createProgramContractCandidate } from "./program-contract-candidate.mjs";

const plainObject = value => !!value && typeof value === "object" && !Array.isArray(value);
const safeText = (value, max = 500) => value === null || value === undefined ||
  typeof value === "string" && value.length <= max && !/[\u0000-\u001f\u007f]/.test(value) ||
  typeof value === "number" && Number.isFinite(value);
// Source schedule cells may legitimately contain multiline coach-authored notes.
// Match the browser XLSX reader's 8,192-character cell bound while rejecting
// non-whitespace control characters; never trim or rewrite the source text.
const safeSourceText = (value, max = 8_192) => value === null || value === undefined ||
  typeof value === "string" && value.length <= max && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/i.test(value) ||
  typeof value === "number" && Number.isFinite(value);
const asText = value => value === null || value === undefined ? null : typeof value === "string" ? value.trim() ? value : null : typeof value === "number" && Number.isFinite(value) ? String(value) : null;
const displaySessionLabel = value => { const text=asText(value); return text ? text.replace(/\s+/g," ").slice(0,120) : null; };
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

const rangeValue = value => !value ? null : value.min === value.max ? value.min : [value.min,value.max];
const sectionRole = section => {
  const value=String(section??"").toLowerCase();
  if(value.includes("warm"))return "warmup";
  if(value.includes("main"))return "main";
  if(value.includes("accessory")||value.includes("supplemental"))return "accessory";
  if(value.includes("cool"))return "cooldown";
  if(value.includes("hip")||value.includes("recovery"))return "recovery";
  return null;
};
const engineKind = (row, review) => {
  const name=String(row.label??"").toLowerCase();
  if(row.kind==="mobility-candidate")return "mobility";
  if(review?.kind==="work-rest-interval")return "conditioning";
  if(review?.kind==="timed-hold")return /plank|hold|squeeze|wall sit|bridge|iso/.test(name)?"isometric":"mobility";
  if(/med.?ball|throw|shot put|slam/.test(name))return "throw";
  if(/jump|plyo|pogo|bound|hop|hurdle|depth drop/.test(name))return "plyometric";
  if(/sprint|run|tempo|shuttle|skierg|bike|rower|conditioning|battle rope/.test(name))return "endurance";
  if(review?.kind==="sets-and-repetitions"||review?.kind==="total-repetitions")return "strength";
  return "other";
};
const buildEnginePrescription = (row, kind) => {
  const review=row.prescriptionReview??interpretTrainingPlanPrescription(row.prescriptionText);
  const prescription={protocol:review.raw??row.prescriptionText??null};
  if(review.kind==="sets-and-repetitions"){
    prescription.sets=rangeValue(review.sets);
    prescription.reps=rangeValue(review.target);
  } else if(review.kind==="timed-hold"){
    prescription.sets=rangeValue(review.sets);
    prescription.hold=rangeValue(review.target);
  } else if(review.kind==="work-rest-interval"){
    prescription.work={value:review.workSeconds,unit:"s"};
    prescription.recovery={value:review.restSeconds,unit:"s"};
  } else if(review.kind==="total-repetitions"){
    prescription.sets=1;
    prescription.reps=rangeValue(review.reps);
    prescription.notes="Total repetitions; the source does not specify a set structure.";
  } else if(review.kind==="freeform"||review.kind==="missing"){
    prescription.notes=review.reason??"No structured prescription was supplied; complete this activity as written.";
  }
  if(review.sideBasis)prescription.sideBasis=review.sideBasis;
  if(Number.isFinite(review.atValue)){
    const unit=review.atUnit==="lbs"?"lb":review.atUnit==="inches"?"in":review.atUnit==="sec"?"s":review.atUnit;
    if(review.atDimension==="load")prescription.load={value:review.atValue,unit};
    else if(review.atDimension==="length"&&kind==="plyometric")prescription.height={value:review.atValue,unit};
    else if(review.atDimension==="length"&&["sprint","endurance","throw","agility"].includes(kind))prescription.distance={value:review.atValue,unit};
    else if(review.atDimension==="intensity")prescription.effort={value:review.atValue,unit:"%"};
    else if(review.atDimension==="effort")prescription.effort={value:review.atValue,unit:"RPE"};
    else if(review.atDimension==="time")prescription.time={value:review.atValue,unit};
    else prescription.sourceQualifier={value:review.atValue,unit};
  }
  if(row.contactCounts!==null&&row.contactCounts!==undefined&&Number.isSafeInteger(row.contactCounts))prescription.contacts=row.contactCounts;
  if(row.plyometricPrescription)prescription.landingNotes=asText(row.plyometricPrescription);
    return prescription;
};
// Keep compound daily instructions together only after a separate explicit decision.
function dailyBlockProtocol(row){
  const fields=["Primary Session","Ankle / Lower Leg","Sprint Work","Jump / Plyo","Optional Dunk","Recovery","Contacts","Guardrail"];
  return fields.map((field,index)=>{
    const value=row.source.find(cell=>cell.column===index+5)?.raw;
    return value===null||value===undefined||value===""?null:field+": "+String(value);
  }).filter(Boolean).join("\n");
}
function createTrainingPlanEngineProgramCandidate(program, {
  name, sourceReviewByRow = {}, categoryReviewBySourceRow = {}, movementMappingBySourceRow = {}, manualBlockAcceptedSourceRows = []
} = {}) {
  const sessions=[];
  for(const day of program.candidate.days){
    const schedule=program.candidate.schedule.find(item=>item.date===day.date);
    const rows=dayRows(day).filter(row=>sourceReviewByRow[String(row.sourceRow)]==="approved");
    if(!rows.length)continue;
    const movements=[];
    for(const row of rows){
      const isExercise=row.kind==="exercise-candidate";
      const isMobility=row.kind==="mobility-candidate";
      const manualBlock=program.candidate.source?.profile==="daily-column-training-plan-v1"&&row.kind==="unclassified-session-content"&&manualBlockAcceptedSourceRows.includes(row.sourceRow);
      if(manualBlock&&categoryReviewBySourceRow[String(row.sourceRow)]==="approved"){
        const protocol=dailyBlockProtocol(row);
        movements.push({sourceRow:row.sourceRow,exercise:"Reviewed daily workout block",metric:null,role:null,kind:"other",group:null,dayType:"training",
          prescription:{protocol,notes:"Follow the original instructions and guardrail; optional work remains optional. Record completion or skip; no numeric targets inferred."},
          sourceDetails:{sourceRow:row.sourceRow,manualBlockAcceptedAsWorkoutBlock:true}});
        continue;
      }
      if(!isExercise&&!isMobility)continue;
      if(categoryReviewBySourceRow[String(row.sourceRow)]!=="approved")continue;
      const mapping=movementMappingBySourceRow[String(row.sourceRow)];
      if(isExercise&&(!mapping||mapping.status!=="approved"||!safeText(mapping.movementName,160)))continue;
      const nameForMovement=isExercise?mapping.movementName.trim():asText(row.label);
      if(!nameForMovement)continue;
      const review=row.prescriptionReview??{};
      const kind=engineKind(row,review);
      const prescription=buildEnginePrescription(row,kind);
      movements.push({
        sourceRow:row.sourceRow,exercise:nameForMovement,metric:null,role:sectionRole(row.section),
        kind,group:null,dayType:"training",prescription,cues:asText(row.keyCue),purpose:asText(row.purpose),
        sourceDetails:{
          sourceRow:row.sourceRow,section:asText(row.section),sourceLabel:asText(row.label),
          plannedPrescription:asText(row.prescriptionText),keyCue:asText(row.keyCue),
          purpose:asText(row.purpose),lookupKey:asText(row.lookupKey),
          plyometricPrescription:asText(row.plyometricPrescription),
          contactCounts:clone(row.contactCounts??null),additionalFields:clone(row.additionalFields??{}),
          prescriptionReview:clone(review),source:clone(row.source??[])
        }
      });
    }
    sessions.push({
      sourceContext:{phase:asText(schedule?.phase),week:asText(schedule?.trainingWeek),day:asText(schedule?.day),date:day.date},
      sourceSessionLabel:displaySessionLabel(schedule?.plannedMainSession)||displaySessionLabel(schedule?.day)||"Training session",
      dayType:movements.length?"training":"incomplete",
      sourceRows:rows.map(row=>({sourceRow:row.sourceRow,sourceId:null,source:clone(row.source??[]),dayType:movements.length?"training":"incomplete"})).sort((a,b)=>a.sourceRow-b.sourceRow),
      movements
    });
  }
  if(!sessions.length)return null;
  const draft={version:"bfit-import-draft-v1",requiresReview:true,requiresSessionBoundaryReview:false,
    unassignedRows:[],blankRows:[],sourceKind:"xlsx",sourceNotes:[],sessions};
  const candidate=createProgramContractCandidate(draft,{name});
  return candidate.status==="REVIEW_REQUIRED"&&candidate.candidate?candidate:null;
}

// Builds two views from the reviewed 56-day plan: a backward-compatible Personal
// record candidate and a full typed engine candidate. Unmapped coaching/source rows
// remain attached to the program rather than being discarded.
export function createTrainingPlanPersonalProgramCandidate(program, {
  name,
  sourceReviewByRow = {},
  categoryReviewBySourceRow = {},
  movementMappingBySourceRow = {},
  manualBlockAcceptedSourceRows = []
} = {}) {
  if (!program || program.status !== "REVIEW_REQUIRED" ||
      program.authority !== "none" || program.saveAuthorized !== false ||
      program.executionAuthorized !== false || !plainObject(program.candidate) ||
      !Array.isArray(program.candidate.schedule) || program.candidate.schedule.length !== 56 ||
      !Array.isArray(program.candidate.days) || program.candidate.days.length !== 56 ||
      !plainObject(sourceReviewByRow) || !plainObject(categoryReviewBySourceRow) ||
      !plainObject(movementMappingBySourceRow) ||
      !Array.isArray(manualBlockAcceptedSourceRows) || manualBlockAcceptedSourceRows.some(row=>!Number.isSafeInteger(row)||row<1) ||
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
        !safeSourceText(entry.day, 120) || !safeSourceText(entry.trainingWeek, 120) ||
        !safeSourceText(entry.phase) || !safeSourceText(entry.plannedMainSession) ||
        !safeSourceText(entry.plannedMobility) || !safeSourceText(entry.footballStudy) ||
        !safeSourceText(entry.guardrail)) {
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

  const manualBlockRows=new Set(manualBlockAcceptedSourceRows);
  if(manualBlockRows.size&&(program.candidate.source?.profile!=="daily-column-training-plan-v1"||
      [...manualBlockRows].some(id=>!allDetailRows.some(({row})=>row.sourceRow===id&&row.kind==="unclassified-session-content"&&categoryReviewBySourceRow[String(id)]==="approved"&&dailyBlockProtocol(row)&&safeSourceText(dailyBlockProtocol(row)))))){
    return blocked("Manual workout blocks require explicit approval of a retained daily-column source row with bounded instructions.");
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
      sourceSessionLabel: displaySessionLabel(schedule.plannedMainSession) || displaySessionLabel(schedule.day) || "Day " + (sessions.length + 1),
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

  const engineCandidate=createTrainingPlanEngineProgramCandidate(program,{name,sourceReviewByRow,categoryReviewBySourceRow,movementMappingBySourceRow,manualBlockAcceptedSourceRows});
  const manualWorkoutBlocks=engineCandidate?.candidate.sessions.reduce((n,session)=>n+session.movements.filter(m=>m.sourceDetails?.manualBlockAcceptedAsWorkoutBlock===true).length,0)??0;
  if(manualWorkoutBlocks!==manualBlockRows.size)return blocked("Reviewed manual workout blocks did not all survive engine conversion.");
  return {
    status: "REVIEW_REQUIRED",
    candidate: contract.candidate,
    engineCandidate,
    conversionSummary: {
      scheduleDays: sessions.length,
      sourceDetailRows: allDetailRows.length,
      executableMovements: conversion.candidate.movements.length,
      manualWorkoutBlocks,
      unsupportedExerciseRows: nonExecutableRows.filter(row => row.kind === "exercise-candidate" && row.disposition === "preserved-unmapped-source").length,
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
    ["creates a full typed engine candidate alongside the legacy Personal record candidate", result.engineCandidate?.status==="REVIEW_REQUIRED"&&result.engineCandidate.candidate?.version==="bfit-program-contract-candidate-v1"&&result.engineCandidate.candidate.sessions.length===3],
    ["engine candidate retains timed mobility holds instead of reducing them to repetitions", result.engineCandidate?.candidate.sessions[0].movements.some(m=>m.kind==="mobility"&&m.prescription.hold?.[0]===20&&m.prescription.hold?.[1]===30&&m.prescription.sideBasis==="per-side")],
    ["engine candidate retains movement cues and original prescription context", result.engineCandidate?.candidate.sessions[0].movements.some(m=>m.cues==="row-101"||m.sourceDetails?.plannedPrescription==="2×20–30 sec/side")],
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
    ["maps explicit 30-inch plyometric qualifiers into the typed engine plan", (() => { const altered=clone(program); const row=altered.candidate.days[0].exerciseCandidates.find(item=>item.sourceRow===100); row.label="Box jump"; row.prescriptionText="3×4 @ 30in"; row.prescriptionReview=interpretTrainingPlanPrescription(row.prescriptionText); const result=createTrainingPlanPersonalProgramCandidate(altered,{name:"Plan",sourceReviewByRow:sourceReview,categoryReviewBySourceRow:categoryReview,movementMappingBySourceRow:mappings}); const movement=result.engineCandidate?.candidate.sessions[0].movements.find(item=>item.sourceDetails?.sourceRow===100); return result.status==="REVIEW_REQUIRED"&&movement?.kind==="plyometric"&&movement.prescription.height?.value===30&&movement.prescription.height?.unit==="in"; })()],
    ["preserves unsupported prescriptions as source-only rows instead of blocking the 56-day import", (() => { const altered=clone(program);const row=altered.candidate.days[0].exerciseCandidates[0];row.prescriptionText="1–2×6/leg";row.prescriptionReview=interpretTrainingPlanPrescription(row.prescriptionText);const result=createTrainingPlanPersonalProgramCandidate(altered,{name:"Plan",sourceReviewByRow:sourceReview,categoryReviewBySourceRow:categoryReview,movementMappingBySourceRow:mappings});const pass=result.status==="REVIEW_REQUIRED"&&result.conversionSummary.unsupportedExerciseRows===1&&result.candidate.source.trainingPlan.nonExecutableRows.some(item=>item.sourceRow===100&&item.kind==="exercise-candidate"&&item.disposition==="preserved-unmapped-source");if(!pass)throw new Error(JSON.stringify({status:result.status,reason:result.reason,summary:result.conversionSummary,nonExecutableRows:result.candidate?.source?.trainingPlan?.nonExecutableRows,held:result.conversion?.candidate?.held}));return true;})()],
    ["preserves long multiline coach-authored schedule cells within the browser reader's source-cell limit", (() => {
      const altered=clone(program);
      const lineBreak=String.fromCharCode(10);
      const main="STRENGTH A — RE-ENTRY"+lineBreak+"Barbell split squat 2×4/leg"+lineBreak+"Coach cue: keep every rep controlled. ".repeat(12);
      const mobility="Supported 90/90 switches"+lineBreak+"Adductor rockback and controlled Cossack work. ".repeat(8);
      altered.candidate.schedule[0].plannedMainSession=main;
      altered.candidate.schedule[0].plannedMobility=mobility;
      const result=createTrainingPlanPersonalProgramCandidate(altered,{name:"Plan",sourceReviewByRow:sourceReview,categoryReviewBySourceRow:categoryReview,movementMappingBySourceRow:mappings});
      const saved=result.candidate?.source?.trainingPlan?.schedule?.[0];
      return result.status==="REVIEW_REQUIRED"&&saved?.plannedMainSession===main&&saved?.plannedMobility===mobility;
    })()],
    ["rejects non-whitespace control characters in source schedule cells", (() => {
      const altered=clone(program);altered.candidate.schedule[0].plannedMainSession="Unsafe"+String.fromCharCode(0)+"source";
      return createTrainingPlanPersonalProgramCandidate(altered,{name:"Plan",sourceReviewByRow:sourceReview,categoryReviewBySourceRow:categoryReview,movementMappingBySourceRow:mappings}).status==="HOLD";
    })()],
    ["rejects source schedule cells larger than the browser reader's 8,192-character limit", (() => {
      const altered=clone(program);altered.candidate.schedule[0].plannedMainSession="x".repeat(8193);
      return createTrainingPlanPersonalProgramCandidate(altered,{name:"Plan",sourceReviewByRow:sourceReview,categoryReviewBySourceRow:categoryReview,movementMappingBySourceRow:mappings}).status==="HOLD";
    })()],
    ["daily-column manual blocks require explicit approval and preserve the original categories without numeric inference",(()=>{
      const daily=clone(program);daily.candidate.source={profile:"daily-column-training-plan-v1"};
      const row=daily.candidate.days[0].unclassified[0];
      row.source=[{address:"E103",column:5,raw:"Squat 3×5; sprint as written",formula:null,kind:"literal"},{address:"G103",column:7,raw:"3 × 20 m",formula:null,kind:"literal"},{address:"I103",column:9,raw:"Optional only",formula:null,kind:"literal"},{address:"L103",column:12,raw:"Stop if painful",formula:null,kind:"literal"}];
      const opts={name:"Daily plan",sourceReviewByRow:sourceReview,categoryReviewBySourceRow:{...categoryReview,"103":"approved"},movementMappingBySourceRow:mappings};
      const sourceOnly=createTrainingPlanPersonalProgramCandidate(daily,opts);
      const approved=createTrainingPlanPersonalProgramCandidate(daily,{...opts,manualBlockAcceptedSourceRows:[103]});
      const block=approved.engineCandidate?.candidate.sessions[0].movements.find(m=>m.sourceDetails?.manualBlockAcceptedAsWorkoutBlock);
      return sourceOnly.conversionSummary?.manualWorkoutBlocks===0&&approved.conversionSummary?.manualWorkoutBlocks===1&&block?.kind==="other"&&
        block.prescription.protocol==="Primary Session: Squat 3×5; sprint as written\nSprint Work: 3 × 20 m\nOptional Dunk: Optional only\nGuardrail: Stop if painful"&&
        block.prescription.sets===undefined&&block.prescription.reps===undefined&&approved.saveAuthorized===false&&
        createTrainingPlanPersonalProgramCandidate(daily,{...opts,categoryReviewBySourceRow:categoryReview,manualBlockAcceptedSourceRows:[103]}).status==="HOLD"&&
        createTrainingPlanPersonalProgramCandidate(daily,{...opts,sourceReviewByRow:{...sourceReview,"103":"rejected"},manualBlockAcceptedSourceRows:[103]}).status==="HOLD"&&
        createTrainingPlanPersonalProgramCandidate(program,{...opts,manualBlockAcceptedSourceRows:[103]}).status==="HOLD";
    })()],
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
