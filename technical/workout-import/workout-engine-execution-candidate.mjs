import { createWorkoutEnginePlan } from "./workout-engine-contract.mjs";
// Review-only execution planner for the shared BFIT workout engine.
// Produces ordered work items and validates actual results without writing to storage.
const object = value => !!value && typeof value === "object" && !Array.isArray(value);
const clone = value => JSON.parse(JSON.stringify(value));
const MAX_EXECUTION_WORK_ITEMS = 10000;
const validStamp = value => typeof value === "string" && Number.isFinite(Date.parse(value));
const quantity = value => {
  if (Number.isFinite(value) && value >= 0) return { value, unit: null };
  if (object(value) && Number.isFinite(value.value) && value.value >= 0 &&
      (value.unit === undefined || value.unit === null || typeof value.unit === "string")) return { value: value.value, unit: value.unit ?? null };
  return null;
};
// Treat common seconds spellings as the same unit while storing results in the
// prescription's spelling. Other units remain exact to avoid unsafe conversion.
const canonicalUnit = unit => unit === "sec" ? "s" : unit;
const sameUnit = (a,b) => canonicalUnit(a) === canonicalUnit(b);
const rangeMaximum = value => {
  if (Number.isSafeInteger(value) && value >= 0) return value;
  if (Array.isArray(value) && value.length === 2 && Number.isSafeInteger(value[1]) && value[1] >= 0) return value[1];
  if (object(value) && Number.isFinite(value.value) && value.value >= 0) return value.value;
  return null;
};
const validRange = (value, integer = false) => Array.isArray(value) && value.length === 2 &&
  value.every(number => Number.isFinite(number) && number >= 0 && (!integer || Number.isSafeInteger(number))) &&
  value[0] <= value[1];
const validatePrescriptionRanges = prescription => {
  const p = prescription ?? {};
  if (p.setsRange !== undefined && !validRange(p.setsRange,true)) throw new Error("Set ranges must be ascending whole-number pairs.");
  if (p.repsRange !== undefined && !validRange(p.repsRange,true)) throw new Error("Rep ranges must be ascending whole-number pairs.");
  if (p.loadRange !== undefined && !validRange(p.loadRange,false)) throw new Error("Load ranges must be ascending numeric pairs.");
  if (p.loadRange !== undefined && (typeof p.loadUnit !== "string" || !p.loadUnit.trim())) throw new Error("A load range requires an explicit load unit.");
};
const validateSetDetailRanges = (base, details) => {
  if (details === undefined) return;
  if (!Array.isArray(details) || !details.length) throw new Error("Set-specific prescription details must be a non-empty list.");
  for (const detail of details) {
    if (!object(detail)) throw new Error("Each set-specific prescription must be an object.");
    const nested = object(detail.prescription) ? detail.prescription : {};
    validatePrescriptionRanges({ ...base, ...nested, ...detail });
  }
};
const setCount = movement => {
  const value = rangeMaximum(movement.prescription?.sets ?? movement.prescription?.setsRange);
  return Number.isSafeInteger(value) && value > 0 ? value : 1;
};
const repCount = movement => {
  const value = rangeMaximum(movement.prescription?.reps ?? movement.prescription?.repsRange);
  return Number.isSafeInteger(value) && value > 0 ? value : 1;
};
const workItemCount = movement => {
  const p = movement.prescription ?? {};
  const kind = movement.kind ?? "other";
  validatePrescriptionRanges(p);
  validateSetDetailRanges(p, p.setDetails);
  validateSetDetailRanges(p, p.setEntries);
  if (p.setDetails !== undefined && p.setEntries !== undefined) {
    throw new Error("A movement cannot contain both setDetails and setEntries; review the source mapping.");
  }
  const explicitSetDetails=p.setDetails??p.setEntries;
  if(Array.isArray(explicitSetDetails)&&explicitSetDetails.length>1){
    const prescribedSets=rangeMaximum(p.sets??p.setsRange);
    if(prescribedSets!==null&&prescribedSets!==explicitSetDetails.length)
      throw new Error("The number of set-specific prescriptions does not match the prescribed set count.");
  }
  if (kind === "circuit" && p.stations !== undefined &&
      (p.protocolSegments !== undefined || p.setDetails !== undefined || p.setEntries !== undefined)) {
    throw new Error("Circuit-level set details and protocol segments are ambiguous; attach prescriptions to the specific station.");
  }
  if (p.protocolSegments !== undefined) {
    if (!Array.isArray(p.protocolSegments) || !p.protocolSegments.length ||
        !p.protocolSegments.every(segment => object(segment) && Number.isSafeInteger(segment.reps) &&
          segment.reps > 0 && quantity(segment.distance))) {
      throw new Error("Protocol segments must each include a positive whole-number rep count and a valid distance.");
    }
    for (const segment of p.protocolSegments) validatePrescriptionRanges(segment);
  }
  if (Array.isArray(p.setDetails)) return p.setDetails.length===1?setCount(movement):p.setDetails.length;
  if (Array.isArray(p.protocolSegments)) return p.protocolSegments.reduce((sum, segment) => sum + segment.reps, 0);
  if (Array.isArray(p.setEntries)) return p.setEntries.length===1?setCount(movement):p.setEntries.length;
  if (["sprint", "endurance", "agility", "throw"].includes(kind) && (p.reps != null || p.repsRange != null)) {
    return setCount(movement) * repCount(movement);
  }
  if (kind === "circuit" && p.stations !== undefined) {
    if (p.protocolSegments !== undefined) {
      throw new Error("Circuit-level protocolSegments are ambiguous; attach sprint segments to the specific station.");
    }
    if (!Array.isArray(p.stations) || !p.stations.length ||
        !p.stations.every(station => typeof station === "string" ||
          (object(station) && typeof station.name === "string" && station.name.trim().length > 0 &&
            (station.prescription === undefined || object(station.prescription))))) {
      throw new Error("Circuit stations must be a non-empty list of names or named station objects with optional prescription objects.");
    }
    const rounds = rangeMaximum(p.rounds ?? p.intervals ?? p.sets);
    if (!Number.isSafeInteger(rounds) || rounds < 1) throw new Error("A circuit with stations requires a positive whole-number round count.");
    const inheritedStationDefaults = { ...p };
    for (const field of ["stations", "rounds", "intervals", "sets", "setDetails", "setEntries"]) {
      delete inheritedStationDefaults[field];
    }
    let workItemsPerRound = 0;
    for (const station of p.stations) {
      const stationPrescription=object(station)?station.prescription??{}:{};
      // Validate the same merged prescription that buildWorkItem will execute.
      const effectiveStationPrescription={ ...inheritedStationDefaults, ...stationPrescription };
      validatePrescriptionRanges(effectiveStationPrescription);
      validateSetDetailRanges(effectiveStationPrescription, effectiveStationPrescription.setDetails);
      validateSetDetailRanges(effectiveStationPrescription, effectiveStationPrescription.setEntries);
      if (effectiveStationPrescription.setDetails !== undefined && effectiveStationPrescription.setEntries !== undefined) {
        throw new Error("A circuit station cannot contain both setDetails and setEntries.");
      }
      const hasSetDetails=effectiveStationPrescription.setDetails !== undefined || effectiveStationPrescription.setEntries !== undefined;
      if (hasSetDetails && effectiveStationPrescription.protocolSegments !== undefined) {
        throw new Error("A circuit station cannot combine set-specific details and protocol segments.");
      }
      for (const field of ["setDetails","setEntries"]) {
        const details=effectiveStationPrescription[field];
        if (details !== undefined && (!Array.isArray(details) || !details.length ||
            (details.length !== 1 && details.length !== rounds))) {
          throw new Error("Circuit station set details must contain one shared prescription or exactly one prescription per round.");
        }
      }
      if (effectiveStationPrescription.protocolSegments !== undefined) {
        const segments=effectiveStationPrescription.protocolSegments;
        if (!Array.isArray(segments) || !segments.length ||
            !segments.every(segment => object(segment) && Number.isSafeInteger(segment.reps) &&
              segment.reps > 0 && quantity(segment.distance))) {
          throw new Error("Circuit station protocol segments must each include a positive whole-number rep count and a valid distance.");
        }
        for (const segment of segments) validatePrescriptionRanges(segment);
        workItemsPerRound += segments.reduce((sum, segment) => sum + segment.reps, 0);
      } else {
        workItemsPerRound += 1;
      }
    }
    return workItemsPerRound * rounds;
  }
  if (kind === "conditioning" || kind === "circuit") {
    const intervals = rangeMaximum(p.intervals ?? p.rounds ?? p.sets);
    if (Number.isSafeInteger(intervals) && intervals > 0) return intervals;
  }
  return setCount(movement);
};
const pairingLabel = movement => {
  const label = movement.group ?? movement.pairingGroup;
  const match = typeof label === "string" ? /^([A-Z]+)([1-9][0-9]*)$/i.exec(label.trim()) : null;
  return match ? { block: match[1].toUpperCase(), position: Number(match[2]) } : null;
};

function buildWorkItem(movementIndex, workIndex, movement) {
  const sourcePrescription = movement.prescription ?? {};
  const circuitStations = movement.kind === "circuit" && Array.isArray(sourcePrescription.stations)
    ? sourcePrescription.stations : null;
  let circuitStationIndex=null, circuitRound=null, circuitLocalWorkIndex=workIndex;
  if (circuitStations) {
    const rounds=rangeMaximum(sourcePrescription.rounds??sourcePrescription.intervals??sourcePrescription.sets);
    const inherited={...sourcePrescription};
    for (const field of ["stations","rounds","intervals","sets","setDetails","setEntries"]) delete inherited[field];
    const stationWorkCounts=circuitStations.map(candidate=>{
      const candidatePrescription=object(candidate)?candidate.prescription??{}:{};
      const effective={...inherited,...candidatePrescription};
      const segments=effective.protocolSegments;
      return Array.isArray(segments)?segments.reduce((sum,segment)=>sum+segment.reps,0):1;
    });
    const perRound=stationWorkCounts.reduce((sum,count)=>sum+count,0);
    circuitRound=Math.floor(workIndex/perRound)+1;
    let offset=workIndex%perRound;
    for(let index=0;index<stationWorkCounts.length;index++){
      if(offset<stationWorkCounts[index]){circuitStationIndex=index;circuitLocalWorkIndex=offset;break;}
      offset-=stationWorkCounts[index];
    }
  }
  const station = circuitStations ? circuitStations[circuitStationIndex] : null;
  // Circuit-level defaults (work/recovery/rest/effort/equipment) apply to
  // each station unless that station supplies an explicit override. Structural
  // circuit fields must not leak into the station's own prescription.
  const inheritedStationPrescription = { ...sourcePrescription };
  for (const field of ["stations", "rounds", "intervals", "sets", "setDetails", "setEntries"]) {
    delete inheritedStationPrescription[field];
  }
  const stationKind = sourcePrescription.work != null ? "conditioning" : "other";
  const stationMovement = station && typeof station === "object"
    ? { ...movement, name:station.name, kind:station.kind ?? stationKind,
        role:station.role ?? movement.role, cues:station.cues ?? movement.cues,
        purpose:station.purpose ?? movement.purpose, sourceDetails:station.sourceDetails ?? movement.sourceDetails,
        prescription:{ ...inheritedStationPrescription, ...(station.prescription ?? {}) } }
    : station ? { ...movement, name:station, kind:stationKind,
        prescription:{ ...inheritedStationPrescription } } : movement;
  const p = station ? stationMovement.prescription ?? {} : sourcePrescription;
  const kind = station ? stationMovement.kind ?? "other" : movement.kind ?? "other";
  const stationWorkIndex = circuitStations ? circuitRound-1 : workIndex;
  const detailIndex = circuitStations ? stationWorkIndex : workIndex;
  const setDetail = Array.isArray(p.setDetails) ? p.setDetails[detailIndex] ?? (p.setDetails.length===1 ? p.setDetails[0] : null) :
    Array.isArray(p.setEntries) ? p.setEntries[detailIndex] ?? (p.setEntries.length===1 ? p.setEntries[0] : null) : null;
  const detailPrescription=object(setDetail?.prescription)?setDetail.prescription:{};
  const effectivePrescription=setDetail?{...p,...detailPrescription,...setDetail}:p;
  const effective=effectivePrescription;
  const protocolSegments = Array.isArray(effective.protocolSegments) ? effective.protocolSegments : [];
  let protocolSegment = null, protocolRepIndex = null;
  if (!setDetail && protocolSegments.length) { let offset=circuitStations?circuitLocalWorkIndex:workIndex; for (const segment of protocolSegments) { if (offset < segment.reps) { protocolSegment=segment; protocolRepIndex=offset+1; break; } offset-=segment.reps; } }
  const rawDetailReps = setDetail?.repsValue ?? setDetail?.reps ?? setDetail?.repsRaw ?? null;
  const detailReps = Number.isFinite(rawDetailReps) ? rawDetailReps :
    typeof rawDetailReps === "string" ? (() => {
      const raw = rawDetailReps.trim();
      const withoutPrefix = raw.toLowerCase().startsWith("x") ? raw.slice(1) : raw;
      const numberText = withoutPrefix.toLowerCase().endsWith("e") ? withoutPrefix.slice(0, -1) : withoutPrefix;
      const parsed = Number(numberText);
      return Number.isFinite(parsed) ? parsed : null;
    })() : null;
  const repeatedEfforts = !setDetail && !protocolSegment && ["sprint", "endurance", "agility", "throw"].includes(kind) && (effective.reps != null || effective.repsRange != null);
  const repsPerSet = repeatedEfforts ? repCount(movement) : null;
  const setNumber = circuitStations ? circuitRound : protocolSegment ? protocolSegments.indexOf(protocolSegment)+1 : repeatedEfforts ? Math.floor(workIndex / repsPerSet) + 1 : workIndex + 1;
  const repNumber = protocolSegment ? protocolRepIndex : repeatedEfforts ? workIndex % repsPerSet + 1 : null;
  let measure = "reps";
  let target = protocolSegment ? protocolSegment.distance : Number.isFinite(detailReps) ? detailReps : effective.reps ?? effective.repsRange ?? null;
  if (protocolSegment) { measure="distance"; target=protocolSegment.distance;
  } else if (["sprint", "endurance", "agility", "throw"].includes(kind) && effective.distance != null && effective.time != null) {
    measure = "distance-and-time"; target = { distance: effective.distance, time: effective.time };
  } else if (["sprint", "endurance", "agility", "throw"].includes(kind) && effective.distance != null) {
    measure = "distance"; target = effective.distance;
  } else if (["sprint", "endurance", "agility", "throw"].includes(kind) && effective.time != null) {
    measure = "duration"; target = effective.time;
  } else if (["jump", "plyometric"].includes(kind) && effective.contacts != null) {
    measure = "contacts"; target = effective.contacts;
  } else if (["isometric", "mobility"].includes(kind) && effective.hold != null) {
    measure = "duration"; target = effective.hold;
  } else if (["conditioning", "circuit"].includes(kind) && effective.work != null) {
    measure = "interval"; target = { work: effective.work, recovery: effective.recovery ?? null };
  } else if (effective.time != null && target == null) {
    measure = "duration"; target = effective.time;
  }
  return {
    movementIndex, setIndex: setNumber - 1, setNumber, repNumber, workIndex,
    movementName: stationMovement.name, kind, role:stationMovement.role??null, cues:stationMovement.cues??null, purpose:stationMovement.purpose??null,
    circuitRound, circuitStationIndex, circuitStationNumber:circuitStationIndex===null?null:circuitStationIndex+1,
    measure, target: clone(target), prescription:clone(effective), sourceDetails:clone(stationMovement.sourceDetails??null),
    protocolSegmentIndex: protocolSegment ? protocolSegments.indexOf(protocolSegment) : null,
    protocolSegmentNotes: protocolSegment?.notes ?? null,
    // Set-level prescription overrides movement defaults; retain the raw detail too
    // so future runner surfaces can render workbook-specific fields without loss.
    rest: clone(setDetail?.rest ?? protocolSegment?.rest ?? effective.rest ?? effective.recovery ?? null),
    tempo: clone(setDetail?.tempo ?? protocolSegment?.tempo ?? effective.tempo ?? null),
    hold: clone(setDetail?.hold ?? protocolSegment?.hold ?? effective.hold ?? null),
    intensity: clone(setDetail?.intensity ?? protocolSegment?.intensity ?? effective.intensity ?? null),
    effort: clone(setDetail?.effort ?? protocolSegment?.effort ?? effective.effort ?? null),
    cadence: clone(setDetail?.cadence ?? protocolSegment?.cadence ?? effective.cadence ?? null),
    notes: clone(setDetail?.notes ?? protocolSegment?.notes ?? effective.notes ?? null),
    prescribedLoad: setDetail?.loadValue != null ? setDetail.loadValue :
      protocolSegment?.loadValue != null ? protocolSegment.loadValue :
      clone(setDetail?.load ?? protocolSegment?.load ?? effective.load ?? null),
    prescribedLoadRaw: setDetail?.loadRaw ?? setDetail?.load ?? protocolSegment?.loadRaw ?? protocolSegment?.load ?? effective.loadRaw ?? null,
    prescribedLoadRange: clone(setDetail?.loadRange ?? protocolSegment?.loadRange ?? effective.loadRange ?? null),
    prescribedLoadUnit: setDetail?.loadUnit ?? protocolSegment?.loadUnit ?? effective.loadUnit ?? setDetail?.load?.unit ?? protocolSegment?.load?.unit ?? effective.load?.unit ?? null,
    loadBasis: setDetail?.loadBasis ?? protocolSegment?.loadBasis ?? effective.loadBasis ?? null,
    sourceSetDetail: clone(setDetail), group: movement.group ?? null, circuitName:circuitStations?movement.name:null
  };
}

export function buildWorkoutExecutionQueue(plan) {
  if (!object(plan) || plan.schema !== "bfit-workout-engine-plan-v1" ||
      !Array.isArray(plan.sessions) || !plan.sessions.length) {
    throw new Error("A reviewed shared-engine workout plan is required.");
  }
  const estimatedWorkItems = plan.sessions.reduce((total, session) => {
    const movements = session.movements ?? [];
    const sessionCount = movements.reduce((subtotal, movement) => {
      const count = workItemCount(movement);
      if (!Number.isSafeInteger(count) || count < 1 || subtotal + count > MAX_EXECUTION_WORK_ITEMS) {
        throw new Error("This workout expands beyond the 10,000-item execution limit. Split it into smaller sessions or review its set, rep, and interval prescriptions.");
      }
      return subtotal + count;
    }, 0);
    if (total + sessionCount > MAX_EXECUTION_WORK_ITEMS) {
      throw new Error("This workout expands beyond the 10,000-item execution limit. Split it into smaller sessions or review its set, rep, and interval prescriptions.");
    }
    return total + sessionCount;
  }, 0);
  if (!Number.isSafeInteger(estimatedWorkItems) || estimatedWorkItems < 1) {
    throw new Error("A workout must contain at least one valid execution item.");
  }
  const queue = [];
  const sessionSummaries = [];
  for (const [sessionIndex, session] of plan.sessions.entries()) {
    const movements = session.movements ?? [];
    const parsed = movements.map((movement, index) => ({ movement, index, pair: pairingLabel(movement) }));
    // Pair only adjacent source rows. Reusing a label later in the session must
    // not pull a movement forward across an intervening block or exercise.
    for (let cursor = 0; cursor < parsed.length;) {
      const item = parsed[cursor];
      const block = item.pair ? [item] : [];
      let next = cursor + 1;
      while (item.pair && next < parsed.length && parsed[next].pair?.block === item.pair.block) {
        block.push(parsed[next]);
        next += 1;
      }
      if (block.length > 1) {
        const ordered = [...block].sort((a,b) => a.pair.position - b.pair.position || a.index - b.index);
        const maxSets = Math.max(...ordered.map(x => workItemCount(x.movement)));
        for (let setIndex = 0; setIndex < maxSets; setIndex += 1) {
          for (const member of ordered) {
            if (setIndex < workItemCount(member.movement)) {
              queue.push({ sessionIndex, ...buildWorkItem(member.index, setIndex, member.movement), pairingBlock: item.pair.block, executionMode: "alternating" });
            }
          }
        }
        cursor = next;
      } else {
        for (let setIndex = 0; setIndex < workItemCount(item.movement); setIndex += 1) {
          queue.push({ sessionIndex, ...buildWorkItem(item.index, setIndex, item.movement), pairingBlock: null, executionMode: "sequential" });
        }
        cursor += 1;
      }
    }
    sessionSummaries.push({ sessionIndex, label: session.label, workItemCount: queue.filter(item => item.sessionIndex === sessionIndex).length });
  }
  return {
    schema: "bfit-execution-queue-v1",
    items: queue,
    sessions: sessionSummaries,
    authority: "review-only",
    persistenceAuthorized: false,
    executionAuthorized: false
  };
}

export function recordWorkoutResult(queue, state, actual, { recordedAt } = {}) {
  if (!object(queue) || queue.schema !== "bfit-execution-queue-v1" ||
      !object(state) || state.schema !== "bfit-execution-state-v1" ||
      state.status !== "active" || !validStamp(recordedAt) || !object(actual)) {
    throw new Error("An active review-only run, result, and valid timestamp are required.");
  }
  const item = queue.items[state.activeIndex];
  if (!item) throw new Error("There is no remaining work item.");
  const countUnit=actual.unit===item.measure&&["reps","contacts"].includes(item.measure);
  const scalarActual = actual.unit != null && !object(actual.value) && !countUnit
    ? { value: actual.value, unit: actual.unit } : actual.value;
  const compare = (value, targetValue) => {
    const measured = quantity(value);
    const prescribed = Array.isArray(targetValue) && targetValue.length === 2 &&
      targetValue.every(number => Number.isFinite(number) && number >= 0) && targetValue[0] <= targetValue[1]
      ? { min: targetValue[0], max: targetValue[1], unit: null }
      : object(targetValue) && Number.isFinite(targetValue.min) && targetValue.min >= 0 &&
        Number.isFinite(targetValue.max) && targetValue.max >= targetValue.min &&
        (targetValue.unit === undefined || typeof targetValue.unit === "string")
        ? { min: targetValue.min, max: targetValue.max, unit: targetValue.unit ?? null }
        : (() => { const q = quantity(targetValue); return q ? { min: q.value, max: q.value, unit: q.unit } : null; })();
    if (!measured || !prescribed) throw new Error("Actual result must match the prescribed numeric target or range.");
    if (prescribed.unit && !sameUnit(measured.unit,prescribed.unit)) throw new Error("Actual result unit must match the prescription unit.");
    if (!prescribed.unit && measured.unit != null) throw new Error("Do not add a unit when the prescription has none.");
    return { actual: { value: measured.value, unit: prescribed.unit ?? measured.unit ?? null },
      belowTarget: measured.value < prescribed.min, aboveTarget: measured.value > prescribed.max };
  };
  let actualResult, belowTarget = null, aboveTarget = null;
  if (item.measure === "distance-and-time") {
    if (!object(actual.distance) || !object(actual.time)) throw new Error("Record both sprint distance and time.");
    const distance = compare(actual.distance, item.target.distance);
    const time = compare(actual.time, item.target.time);
    actualResult = { distance: distance.actual, time: time.actual };
    belowTarget = distance.belowTarget || time.aboveTarget;
    aboveTarget = distance.aboveTarget || time.belowTarget;
  } else if (item.measure === "interval") {
    const workTarget = item.target?.work ?? null;
    if (workTarget === null) throw new Error("The interval work target is missing.");
    const result = compare(scalarActual, workTarget);
    actualResult = result.actual; belowTarget = result.belowTarget; aboveTarget = result.aboveTarget;
    if (actual.recovery !== undefined && actual.recovery !== null) {
      if (item.target?.recovery == null) throw new Error("This interval has no prescribed recovery target to compare.");
      const recovery = compare(actual.recovery, item.target.recovery);
      actualResult = { ...actualResult, recovery: recovery.actual };
    }
  } else {
    const result = compare(scalarActual, item.target);
    if (["reps", "contacts"].includes(item.measure) && !Number.isSafeInteger(result.actual.value)) {
      throw new Error("Repetitions and contacts must be whole numbers.");
    }
    actualResult = result.actual; belowTarget = result.belowTarget; aboveTarget = result.aboveTarget;
  }
  if (actual.load !== undefined && actual.load !== null) {
    const measuredLoad = quantity(actual.load);
    if (!measuredLoad) throw new Error("Actual load must be a non-negative numeric value with an optional unit.");
    const prescribedUnit = item.prescribedLoad?.unit ?? item.prescribedLoadUnit ?? null;
    if (prescribedUnit && !sameUnit(measuredLoad.unit,prescribedUnit)) throw new Error("Actual load unit must match the prescribed load unit.");
    if (!prescribedUnit && measuredLoad.unit != null) throw new Error("Do not add a unit when the prescribed load has none.");
    const loadRange=item.prescribedLoadRange;
    if(Array.isArray(loadRange)&&(measuredLoad.value<loadRange[0]||measuredLoad.value>loadRange[1]))
      throw new Error("Actual load must fall within the prescribed load range.");
    actualResult = object(actualResult) ? { ...actualResult, load:{ value:measuredLoad.value, unit:prescribedUnit ?? measuredLoad.unit } }
      : { value:actualResult.value, unit:actualResult.unit, load:{ value:measuredLoad.value, unit:prescribedUnit ?? measuredLoad.unit } };
  }
  if (actual.height !== undefined && actual.height !== null) {
    const measuredHeight=quantity(actual.height);
    if(!measuredHeight)throw new Error("Actual height must be a non-negative numeric value with an optional unit.");
    const prescribedUnit=item.prescription?.height?.unit??null;
    if(prescribedUnit&&!sameUnit(measuredHeight.unit,prescribedUnit))throw new Error("Actual height unit must match the prescribed height unit.");
    if(!prescribedUnit&&measuredHeight.unit!=null)throw new Error("Do not add a unit when the prescribed height has none.");
    actualResult=object(actualResult)?{...actualResult,height:{value:measuredHeight.value,unit:prescribedUnit??measuredHeight.unit}}:
      {value:actualResult.value,unit:actualResult.unit,height:{value:measuredHeight.value,unit:prescribedUnit??measuredHeight.unit}};
  }
  let substitution = null;
  const requestedSubstitution=actual.substitution ?? item.substitution ?? null;
  if (requestedSubstitution !== null) {
    const change = requestedSubstitution;
    if (!object(change) || typeof change.selectedExercise !== "string" ||
        !change.selectedExercise.trim() || change.selectedExercise.trim().length > 120 ||
        typeof change.reason !== "string" || !change.reason.trim() || change.reason.trim().length > 240 ||
        change.selectedExercise.trim().toLowerCase() === (item.originalMovementName??item.movementName).toLowerCase()) {
      throw new Error("Exercise substitutions need a different exercise name and a short reason.");
    }
    substitution = {
      originalExercise: item.originalMovementName ?? item.movementName,
      selectedExercise: change.selectedExercise.trim(),
      reason: change.reason.trim()
    };
  }
  const entry = {
    ...clone(item), actual: actualResult, recordedAt, belowTarget, aboveTarget,
    ...(substitution ? { substitution } : {}),
    effort: actual.effort ?? null,
    notes: typeof actual.notes === "string" ? actual.notes.slice(0, 1000) : null
  };
  const next = clone(state);
  next.entries.push(entry);
  next.activeIndex += 1;
  if (next.activeIndex >= queue.items.length) {
    next.status = "completed";
    next.completedAt = recordedAt;
  }
  return next;
}


export function createExecutionQueueFromPersonalProgramRecord(programRecord) {
  const plan=programRecord?.source?.enginePlan;
  if(!object(programRecord)||programRecord.schema!==1||!object(plan)||
     plan.schema!=="bfit-workout-engine-plan-v1"||plan.authority!=="review-only"||
     plan.persistenceAuthorized!==false||plan.executionAuthorized!==false||
     !Array.isArray(plan.sessions)){
    return {status:"HOLD",reason:"A saved Personal program with its canonical review-only engine plan is required.",
      plan:null,queue:null,authority:"none",persistenceAuthorized:false,executionAuthorized:false};
  }
  try{
    const queue=buildWorkoutExecutionQueue(plan);
    return {status:"REVIEW_REQUIRED",plan,queue,authority:"none",
      persistenceAuthorized:false,executionAuthorized:false};
  }catch(error){
    return {status:"HOLD",reason:String(error?.message??error).slice(0,500),
      plan:null,queue:null,authority:"none",persistenceAuthorized:false,executionAuthorized:false};
  }
}

export function completeWorkoutWorkItem(queue, state, { status = "completed", notes = null, recordedAt } = {}) {
  if (!object(queue) || queue.schema !== "bfit-execution-queue-v1" ||
      !object(state) || state.schema !== "bfit-execution-state-v1" ||
      state.status !== "active" || !validStamp(recordedAt) ||
      !["completed","skipped"].includes(status) ||
      (notes !== null && (typeof notes !== "string" || notes.length > 1000))) {
    throw new Error("An active review-only run, completion status and valid timestamp are required.");
  }
  const item=queue.items[state.activeIndex];
  if(!item)throw new Error("There is no remaining work item.");
  if(status==="completed"&&item.target!==null&&item.target!==undefined)throw new Error("A numeric result is required for this prescribed work item.");
  const next=clone(state);
  next.entries.push({...clone(item),actual:null,status,recordedAt,belowTarget:null,aboveTarget:null,effort:null,notes});
  next.activeIndex+=1;
  if(next.activeIndex>=queue.items.length){next.status=next.entries.some(entry=>entry.status==="skipped")?"completed-with-skips":"completed";next.completedAt=recordedAt;}
  return next;
}

export function createExecutionQueueFromProgramContract(programContract) {
  if (!object(programContract) || programContract.version !== "bfit-program-contract-candidate-v1" ||
      !Array.isArray(programContract.sessions) || programContract.sessions.length > 500) {
    return { status:"HOLD", reason:"A reviewed BFIT program contract is required.", plan:null, queue:null,
      authority:"none", persistenceAuthorized:false, executionAuthorized:false };
  }
  try {
    const plan = createWorkoutEnginePlan({
      name: programContract.name,
      source: { kind: programContract.source?.kind ?? null, notes: clone(programContract.source?.notes ?? []) },
      sessions: programContract.sessions.map(session => ({
        phase: session.sourceContext?.phase ?? null, week: session.sourceContext?.week ?? null,
        day: session.sourceContext?.day ?? null, date: session.sourceContext?.date ?? null,
        sessionType: session.sourceSessionLabel ?? null,
        movements: (session.movements ?? []).map(movement => ({
          id: String(movement.sourceRow), order: movement.order, name: movement.name,
          role: movement.role, kind: movement.kind, group: movement.pairingGroup,
          prescription: movement.prescription, sourceDetails: movement.sourceDetails
        }))
      }))
    });
    // Rest-only programs are valid records even though they have no runnable
    // queue. Keep the canonical plan; the runner will remain unavailable.
    const hasWorkItems=plan.sessions.some(session=>session.movements.length>0);
    const queue=hasWorkItems?buildWorkoutExecutionQueue(plan):null;
    return { status:"REVIEW_REQUIRED", plan, queue, authority:"none",
      persistenceAuthorized:false, executionAuthorized:false };
  } catch (error) {
    return { status:"HOLD", reason:String(error?.message ?? error).slice(0,500),
      plan:null, queue:null, authority:"none", persistenceAuthorized:false, executionAuthorized:false };
  }
}

export function createExecutionQueueFromNativeSession(nativePlan) {
  if (!object(nativePlan) || nativePlan.version !== "bfit-native-session-candidate-v1" ||
      !Array.isArray(nativePlan.movements) || !nativePlan.movements.length) {
    throw new Error("A reviewed native session candidate is required.");
  }
  const movements = nativePlan.movements.map(item => {
    const source = item.sourceMovement ?? {};
    return {
      ...source,
      name: item.name,
      kind: item.kind ?? source.kind ?? "other",
      group: item.group ?? source.pairingGroup ?? source.group ?? null,
      prescription: source.prescription ?? {}
    };
  });
  const plan = createWorkoutEnginePlan({
    name: nativePlan.sourceSessionLabel ?? "Imported workout",
    source: { source: "native-session-candidate", sourceContext: nativePlan.sourceContext ?? {} },
    sessions: [{ label: nativePlan.sourceSessionLabel ?? "Session 1", movements }]
  });
  return buildWorkoutExecutionQueue(plan);
}

export function startWorkoutExecution(queue, startedAt) {
  if (!object(queue) || queue.schema !== "bfit-execution-queue-v1" ||
      !Array.isArray(queue.items) || !queue.items.length || !validStamp(startedAt)) {
    throw new Error("A non-empty reviewed execution queue and valid start time are required.");
  }
  return { schema: "bfit-execution-state-v1", status: "active", startedAt,
    completedAt: null, activeIndex: 0, entries: [], authority: "review-only",
    persistenceAuthorized: false };
}

export function runTests() {
  const results = [];
  const test = (name, fn) => { try { if (!fn()) throw new Error("assertion failed"); results.push({name,pass:true}); } catch(error) { results.push({name,pass:false,error:String(error)}); } };
  const plan = { schema:"bfit-workout-engine-plan-v1", sessions:[{label:"Monday",movements:[
    {name:"Squat",kind:"strength",group:"A1",prescription:{sets:2,reps:5,load:{value:100,unit:"lb"}}},
    {name:"Row",kind:"strength",group:"A2",prescription:{sets:2,reps:8}},
    {name:"Sprint",kind:"sprint",prescription:{sets:2,distance:{value:20,unit:"m"}}},
    {name:"Split squat hold",kind:"isometric",prescription:{sets:1,hold:{value:30,unit:"sec"}}}
  ]}]};
  const queue = buildWorkoutExecutionQueue(plan);
  test("alternates paired A1/A2 sets before proceeding to next exercise", () =>
    queue.items.slice(0,4).map(x=>x.movementName+":"+x.setIndex).join("|")==="Squat:0|Row:0|Squat:1|Row:1");
  test("preserves per-exercise targets and unequal work types", () =>
    queue.items[4].measure==="distance" && queue.items[4].target.unit==="m" &&
    queue.items[6].measure==="duration" && queue.items[6].target.value===30);
  test("does not pair non-adjacent blocks across an intervening movement", () => {
    const ordered=buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Mixed blocks",movements:[
      {name:"Squat",kind:"strength",group:"A1",prescription:{sets:2,reps:5}},
      {name:"Sprint",kind:"sprint",group:"B1",prescription:{sets:1,distance:{value:20,unit:"m"}}},
      {name:"Row",kind:"strength",group:"A2",prescription:{sets:2,reps:8}}
    ]}]});
    return ordered.items.map(item=>item.movementName+":"+item.setNumber).join("|")===
      "Squat:1|Squat:2|Sprint:1|Row:1|Row:2" &&
      ordered.items.every(item=>item.executionMode==="sequential");
  });
  test("records typed actual results and completes the queue", () => {
    let state=startWorkoutExecution(queue,"2026-12-18T12:00:00Z");
    for (let i=0;i<queue.items.length;i++) {
      const item=queue.items[i];
      const prescribed=item.measure==="interval"?item.target?.work:item.target;
      const measured=quantity(prescribed);
      const unit=measured?.unit ?? null;
      state=recordWorkoutResult(queue,state,{value:item.measure==="reps"?5:(measured?.value ?? 1),unit},{recordedAt:"2026-12-18T12:01:00Z"});
    }
    return state.status==="completed" && state.entries.length===queue.items.length && state.entries[4].actual.unit==="m";
  });
  test("accepts the Personal runner's explicit null unit for scalar actual results", () => {
    const queue=buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Typed",movements:[
      {name:"Squat",kind:"strength",prescription:{sets:1,reps:5}}
    ]}]});
    const state=startWorkoutExecution(queue,"2026-12-18T12:00:00Z");
    const next=recordWorkoutResult(queue,state,{value:{value:5,unit:null}},{recordedAt:"2026-12-18T12:01:00Z"});
    return queue.items[0].target===5&&next.entries[0].actual.value===5&&
      next.entries[0].actual.unit===null&&next.entries[0].belowTarget===false&&next.entries[0].aboveTarget===false;
  });
  test("accepts canonical object-shaped rep ranges used by Personal program records", () => {
    const rangedQueue=buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Range",movements:[
      {name:"Squat",kind:"strength",prescription:{sets:1,reps:{min:5,max:7}}}
    ]}]});
    const item=rangedQueue.items[0];
    const state=startWorkoutExecution(rangedQueue,"2026-12-18T12:00:00Z");
    const next=recordWorkoutResult(rangedQueue,state,{value:6},{recordedAt:"2026-12-18T12:01:00Z"});
    return item.target.min===5&&item.target.max===7&&next.entries[0].actual.value===6&&
      next.entries[0].belowTarget===false&&next.entries[0].aboveTarget===false;
  });
  test("records an exercise substitution without changing its original planned name", () => {
    const queue=buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Strength",movements:[
      {name:"Back squat",kind:"strength",prescription:{sets:2,reps:5}}
    ]}]});
    const state=startWorkoutExecution(queue,"2026-12-18T12:00:00Z");
    const next=recordWorkoutResult(queue,state,{value:5,substitution:{selectedExercise:"Goblet squat",reason:"No barbell available"}},{recordedAt:"2026-12-18T12:01:00Z"});
    return queue.items[0].movementName==="Back squat"&&next.entries[0].movementName==="Back squat"&&
      next.entries[0].substitution.originalExercise==="Back squat"&&
      next.entries[0].substitution.selectedExercise==="Goblet squat";
  });
  test("records an already-applied Personal runner substitution with the selected name", () => {
    const queue=buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Strength",movements:[
      {name:"Back squat",kind:"strength",prescription:{sets:2,reps:5}}
    ]}]});
    for(const item of queue.items){
      item.originalMovementName="Back squat";item.movementName="Goblet squat";
      item.substitution={originalExercise:"Back squat",selectedExercise:"Goblet squat",reason:"No rack"};
    }
    const state=startWorkoutExecution(queue,"2026-12-18T12:00:00Z");
    const next=recordWorkoutResult(queue,state,{value:5},{recordedAt:"2026-12-18T12:01:00Z"});
    return next.entries[0].movementName==="Goblet squat"&&
      next.entries[0].substitution.originalExercise==="Back squat"&&
      next.entries[0].substitution.selectedExercise==="Goblet squat";
  });
  test("rejects a substitution without a reason or different exercise", () => {
    const queue=buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Strength",movements:[
      {name:"Back squat",kind:"strength",prescription:{sets:1,reps:5}}
    ]}]});
    const state=startWorkoutExecution(queue,"2026-12-18T12:00:00Z");
    try { recordWorkoutResult(queue,state,{value:5,substitution:{selectedExercise:"Back squat",reason:""}},{recordedAt:"2026-12-18T12:01:00Z"}); return false; }
    catch { return true; }
  });
  test("accepts equivalent seconds spellings and stores the prescribed unit consistently", () => {
    const secQueue=buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Intervals",movements:[
      {name:"Bike",kind:"conditioning",prescription:{intervals:1,work:{value:30,unit:"sec"}}}
    ]}]});
    const secState=startWorkoutExecution(secQueue,"2026-12-18T12:00:00Z");
    const secResult=recordWorkoutResult(secQueue,secState,{value:{value:28,unit:"s"}},{recordedAt:"2026-12-18T12:01:00Z"});
    const sQueue=buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Intervals",movements:[
      {name:"Bike",kind:"conditioning",prescription:{intervals:1,work:{value:30,unit:"s"}}}
    ]}]});
    const sState=startWorkoutExecution(sQueue,"2026-12-18T12:00:00Z");
    const sResult=recordWorkoutResult(sQueue,sState,{value:{value:28,unit:"sec"}},{recordedAt:"2026-12-18T12:01:00Z"});
    return secResult.entries[0].actual.unit==="sec"&&sResult.entries[0].actual.unit==="s";
  });
  test("rejects mismatched units", () => {
    try { const state=startWorkoutExecution(queue,"2026-12-18T12:00:00Z"); recordWorkoutResult(queue,state,{value:20,unit:"ft"},{recordedAt:"2026-12-18T12:01:00Z"}); return false; } catch { return true; }
  });

  test("rebuilds the shared execution queue from a saved Personal record engine plan", () => {
    const plan=createWorkoutEnginePlan({name:"Saved program",sessions:[{label:"Track",movements:[
      {name:"Sprint",kind:"sprint",prescription:{sets:2,reps:2,distance:{value:20,unit:"m"},time:{value:3,unit:"s"}}}
    ]}]});
    const result=createExecutionQueueFromPersonalProgramRecord({schema:1,id:"program_12345678",source:{enginePlan:plan}});
    return result.status==="REVIEW_REQUIRED"&&result.queue.items.length===4&&
      result.queue.items[0].measure==="distance-and-time"&&
      result.queue.items[0].prescription.distance.value===20;
  });
  test("allows completion of source-described sessions without inventing numeric targets", () => {
    const descriptionQueue=buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Week 1 Tuesday",movements:[
      {name:"600-800-1000-800-600 @ 5K pace",kind:"other",prescription:{protocol:"600-800-1000-800-600 @ 5K pace w/ 2min rest"}}
    ]}]});
    const state=startWorkoutExecution(descriptionQueue,"2026-12-18T12:00:00Z");
    const next=completeWorkoutWorkItem(descriptionQueue,state,{status:"completed",notes:"Completed as written",recordedAt:"2026-12-18T12:10:00Z"});
    return descriptionQueue.items[0].target===null&&next.status==="completed"&&
      next.entries[0].actual===null&&next.entries[0].status==="completed";
  });
  test("records scalar actual load and rejects an unprescribed unit", () => {
    const loadQueue=buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Strength",movements:[
      {name:"Power clean",kind:"strength",prescription:{sets:1,reps:2,load:185}}
    ]}]});
    const state=startWorkoutExecution(loadQueue,"2026-12-18T12:00:00Z");
    const next=recordWorkoutResult(loadQueue,state,{value:2,load:185},{recordedAt:"2026-12-18T12:01:00Z"});
    let rejected=false;
    try{recordWorkoutResult(loadQueue,state,{value:2,load:{value:185,unit:"lb"}},{recordedAt:"2026-12-18T12:01:00Z"});}catch{rejected=true;}
    return next.entries[0].actual.load.value===185&&next.entries[0].actual.load.unit===null&&rejected;
  });
  test("retains plyometric height targets and validates recorded height units", () => {
    const heightQueue=buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Jumps",movements:[
      {name:"Depth drop to hurdle hop",kind:"plyometric",prescription:{sets:3,reps:4,height:{value:30,unit:"in"}}}
    ]}]});
    const state=startWorkoutExecution(heightQueue,"2026-12-18T12:00:00Z");
    const next=recordWorkoutResult(heightQueue,state,{value:4,unit:"reps",height:{value:30,unit:"in"}},{recordedAt:"2026-12-18T12:02:00Z"});
    let rejected=false;try{recordWorkoutResult(heightQueue,state,{value:4,unit:"reps",height:{value:30,unit:"cm"}},{recordedAt:"2026-12-18T12:02:00Z"});}catch{rejected=true;}
    const scalarQueue=buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Jumps",movements:[
      {name:"Broad jump",kind:"plyometric",prescription:{sets:1,reps:3,height:250}}
    ]}]});
    const scalarState=startWorkoutExecution(scalarQueue,"2026-12-18T12:00:00Z");
    const scalarNext=recordWorkoutResult(scalarQueue,scalarState,{value:3,height:250},{recordedAt:"2026-12-18T12:02:00Z"});
    let scalarUnitRejected=false;
    try{recordWorkoutResult(scalarQueue,scalarState,{value:3,height:{value:250,unit:"cm"}},{recordedAt:"2026-12-18T12:02:00Z"});}catch{scalarUnitRejected=true;}
    return heightQueue.items[0].prescription.height.value===30&&next.entries[0].actual.height.unit==="in"&&rejected&&
      scalarNext.entries[0].actual.height.value===250&&scalarNext.entries[0].actual.height.unit===null&&scalarUnitRejected;
  });
  test("program-contract adapter carries imported load ranges into Personal execution",()=>{
    const adapted=createExecutionQueueFromProgramContract({
      version:"bfit-program-contract-candidate-v1",name:"Ranged load import",
      source:{kind:"csv",notes:[]},
      sessions:[{sourceSessionLabel:"Monday AM",sourceContext:{week:"1",day:"Monday"},
        movements:[{sourceRow:2,order:0,name:"Squat",kind:"strength",pairingGroup:null,
          prescription:{sets:1,reps:5,loadRange:[100,110],loadUnit:"lb",loadBasis:"per-implement"},
          sourceDetails:{worksheet:"Imported CSV",sourceRow:2}}]}]
    });
    return adapted.status==="REVIEW_REQUIRED"&&adapted.queue.items.length===1&&
      adapted.queue.items[0].prescribedLoadRange.join(",")==="100,110"&&
      adapted.queue.items[0].prescribedLoadUnit==="lb";
  });
  test("program contract enters the shared workout engine without losing set details", () => {
    const result=createExecutionQueueFromProgramContract({
      version:"bfit-program-contract-candidate-v1",name:"Legacy athlete program",
      source:{kind:"xlsx",notes:[]},
      sessions:[{sourceContext:{phase:null,week:"1",day:"Workout 1",date:null},sourceSessionLabel:"Week 1 / Workout 1",
        movements:[{sourceRow:2,order:0,name:"Hang Clean",role:null,kind:"strength",pairingGroup:null,
          prescription:{sets:2,setDetails:[{setNumber:1,reps:3,loadValue:185,loadRaw:185},{setNumber:2,reps:2,loadValue:205,loadRaw:205}]},
          sourceDetails:{worksheet:"Mirocke",week:"Week 1"}}]}]
    });
    return result.status==="REVIEW_REQUIRED"&&result.plan.schema==="bfit-workout-engine-plan-v1"&&
      result.queue.items.length===2&&result.queue.items[0].target===3&&
      result.queue.items[0].prescribedLoad===185&&result.queue.items[1].target===2&&
      result.queue.items[1].prescribedLoad===205&&result.executionAuthorized===false;
  });
  test("adapts the existing native-session candidate into the shared engine", () => {
    const native = {version:"bfit-native-session-candidate-v1",sourceSessionLabel:"AM",sourceContext:{week:1},movements:[
      {name:"Squat",kind:"strength",group:"A1",sourceMovement:{name:"Squat",kind:"strength",pairingGroup:"A1",prescription:{sets:2,reps:5}}},
      {name:"Row",kind:"strength",group:"A2",sourceMovement:{name:"Row",kind:"strength",pairingGroup:"A2",prescription:{sets:2,reps:8}}}
    ]};
    const adapted=createExecutionQueueFromNativeSession(native);
    return adapted.items.length===4 && adapted.items[0].movementName==="Squat" && adapted.items[1].movementName==="Row";
  });
  test("expands sprint sets by reps and keeps distance plus time together", () => {
    const sprintPlan = { schema:"bfit-workout-engine-plan-v1", sessions:[{label:"Track",movements:[
      {name:"Flying sprint",kind:"sprint",prescription:{sets:4,reps:3,distance:{value:30,unit:"m"},time:{value:3.2,unit:"s"},rest:{value:3,unit:"min"}}}
    ]}]};
    const sprintQueue = buildWorkoutExecutionQueue(sprintPlan);
    return sprintQueue.items.length===12 && sprintQueue.items[0].setNumber===1 &&
      sprintQueue.items[0].repNumber===1 && sprintQueue.items[3].setNumber===2 &&
      sprintQueue.items[0].measure==="distance-and-time" &&
      sprintQueue.items[0].target.distance.value===30 && sprintQueue.items[0].target.time.value===3.2;
  });
  test("records sprint distance and time as separate typed actuals", () => {
    const sprintQueue=buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Track",movements:[
      {name:"Sprint",kind:"sprint",prescription:{sets:1,reps:1,distance:{value:30,unit:"m"},time:{value:3.2,unit:"s"}}}
    ]}]});
    const state=startWorkoutExecution(sprintQueue,"2026-12-18T12:00:00Z");
    const next=recordWorkoutResult(sprintQueue,state,{distance:{value:30,unit:"m"},time:{value:3.3,unit:"s"}},{recordedAt:"2026-12-18T12:01:00Z"});
    return next.entries[0].actual.distance.unit==="m" && next.entries[0].actual.time.unit==="s";
  });
  test("set-specific rest, tempo, hold, intensity and notes override movement defaults", () => {
    const detailQueue=buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Strength",movements:[
      {name:"Paused squat",kind:"strength",prescription:{sets:2,reps:5,rest:{value:90,unit:"sec"},tempo:"2-0-X-1",intensity:"RPE 7",setDetails:[
        {reps:5,rest:{value:120,unit:"sec"},tempo:"3-2-X-1",intensity:"RPE 8",notes:"Pause below parallel"},
        {reps:3,hold:{value:4,unit:"sec"},effort:"80%",cadence:"controlled",notes:"Top set"}
      ]}}
    ]}]});
    const first=detailQueue.items[0], second=detailQueue.items[1];
    return first.rest.value===120&&first.tempo==="3-2-X-1"&&first.intensity==="RPE 8"&&
      first.notes==="Pause below parallel"&&second.rest.value===90&&second.tempo==="2-0-X-1"&&
      second.hold.value===4&&second.effort==="80%"&&second.cadence==="controlled"&&second.notes==="Top set"&&
      second.prescribedLoad===null;
  });
  test("set-specific loads and repetitions survive into separate work items", () => {
    const setQueue=buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Strength",movements:[
      {name:"Clean",kind:"strength",prescription:{sets:2,setDetails:[
        {setNumber:1,reps:3,loadValue:100,loadRaw:100},
        {setNumber:2,reps:2,loadValue:110,loadRaw:110}
      ]}}
    ]}]});
    return setQueue.items.length===2 && setQueue.items[0].target===3 &&
      setQueue.items[0].prescribedLoad===100 &&
      setQueue.items[1].target===2 && setQueue.items[1].prescribedLoad===110;
  });
  test("horizontal athlete set rows retain their individual loads in execution items", () => {
    const athletePlan={schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Strength",movements:[
      {name:"Power Clean",kind:"other",prescription:{sets:3,setDetails:[
        {loadRaw:"185",loadValue:185,repsRaw:"x3",repsValue:3},
        {loadRaw:"205",loadValue:205,repsRaw:"x3",repsValue:3},
        {loadRaw:"225",loadValue:225,repsRaw:"x2",repsValue:2}
      ]}}
    ]}]};
    const athleteQueue=buildWorkoutExecutionQueue(athletePlan);
    return athleteQueue.items.length===3&&athleteQueue.items[0].prescribedLoad===185&&
      athleteQueue.items[1].prescribedLoad===205&&athleteQueue.items[2].prescribedLoad===225&&
      athleteQueue.items[0].target===3&&athleteQueue.items[1].target===3&&athleteQueue.items[2].target===2;
  });
  test("repetition target ranges are compared without collapsing the prescription", () => {
    const rangeQueue=buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Strength",movements:[
      {name:"Squat",kind:"strength",prescription:{sets:1,reps:[6,8]}}
    ]}]});
    const state=startWorkoutExecution(rangeQueue,"2026-12-18T12:00:00Z");
    const next=recordWorkoutResult(rangeQueue,state,{value:7},{recordedAt:"2026-12-18T12:01:00Z"});
    return next.entries[0].belowTarget===false && next.entries[0].aboveTarget===false &&
      JSON.stringify(next.entries[0].target)==="[6,8]";
  });
  test("expands mixed sprint-distance segments in source order", () => {
    const segmented=buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Hill sprints",movements:[{name:"Hill sprints",kind:"sprint",prescription:{protocolSegments:[{reps:5,distance:{value:10,unit:"m"}},{reps:4,distance:{value:20,unit:"m"}}]}}]}]});
    return segmented.items.length===9&&segmented.items[0].target.value===10&&segmented.items[4].target.value===10&&segmented.items[5].target.value===20&&segmented.items[5].setNumber===2&&segmented.items[8].repNumber===4;
  });
  test("holds malformed protocol segments instead of silently falling back to ordinary sets", () => {
    try {
      buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Hill sprints",movements:[
        {name:"Hill sprints",kind:"sprint",prescription:{sets:4,protocolSegments:[{reps:5,distance:{value:10,unit:"m"}},{reps:0,distance:{value:20,unit:"m"}}]}}
      ]}]});
      return false;
    } catch (error) {
      return String(error.message).includes("Protocol segments must each include");
    }
  });
  test("rejects malformed set, rep and load ranges instead of defaulting to one work item", () => {
    const badPlans=[
      {name:"Squat",kind:"strength",prescription:{setsRange:[1.5,3],reps:5}},
      {name:"Squat",kind:"strength",prescription:{sets:3,repsRange:[8,4]}},
      {name:"Squat",kind:"strength",prescription:{sets:3,reps:5,loadRange:[200,100]}}
    ];
    return badPlans.every(movement=>{
      try{buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Review",movements:[movement]}]});return false;}
      catch{return true;}
    });
  });
  test("rejects competing set-detail representations rather than choosing one", () => {
    try {
      buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Strength",movements:[
        {name:"Clean",kind:"strength",prescription:{setDetails:[{reps:3}],setEntries:[{reps:2}]}}
      ]}]});
      return false;
    } catch (error) {
      return String(error.message).includes("both setDetails and setEntries");
    }
  });
  test("protocol segment load ranges require their own explicit unit", () => {
    const make = segment => ({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Sprint",movements:[
      {name:"Sprint",kind:"sprint",prescription:{protocolSegments:[{reps:2,distance:{value:20,unit:"m"},...segment}]}}
    ]}]});
    let rejected=false;
    try { buildWorkoutExecutionQueue(make({loadRange:[10,20]})); } catch { rejected=true; }
    const valid=buildWorkoutExecutionQueue(make({loadRange:[10,20],loadUnit:"kg"}));
    return rejected && valid.items.length===2 &&
      valid.items[0].prescribedLoadRange.join(",")==="10,20" &&
      valid.items[0].prescribedLoadUnit==="kg";
  });
  test("protocol segments retain segment-specific intensity, tempo and load", () => {
    const segmented=buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Track",movements:[
      {name:"Resisted sprint",kind:"sprint",prescription:{protocolSegments:[
        {reps:2,distance:{value:10,unit:"m"},tempo:"explosive",intensity:"heavy",load:20,loadBasis:"sled"},
        {reps:1,distance:{value:20,unit:"m"},tempo:"fast",intensity:"maximal",load:30,loadBasis:"sled"}
      ]}}
    ]}]});
    return segmented.items.length===3&&segmented.items[0].tempo==="explosive"&&
      segmented.items[1].intensity==="heavy"&&segmented.items[2].tempo==="fast"&&
      segmented.items[2].intensity==="maximal"&&segmented.items[2].prescribedLoad===30&&
      segmented.items[2].loadBasis==="sled";
  });
  test("mixed sprint segments retain segment-specific recovery and notes", () => {
    const segmented=buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Track",movements:[{name:"Sprint",kind:"sprint",prescription:{protocolSegments:[{reps:2,distance:{value:10,unit:"m"},rest:{value:60,unit:"sec"},notes:"Full recovery"},{reps:1,distance:{value:20,unit:"m"},rest:{value:120,unit:"sec"},notes:"Longer acceleration"}]}}]}]});
    return segmented.items.length===3&&segmented.items[0].protocolSegmentIndex===0&&
      segmented.items[0].rest.value===60&&segmented.items[1].protocolSegmentNotes==="Full recovery"&&
      segmented.items[2].protocolSegmentIndex===1&&segmented.items[2].rest.value===120;
  });
  test("records actual interval work and recovery as separate typed values", () => {
    const intervalQueue=buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Intervals",movements:[
      {name:"Bike intervals",kind:"conditioning",prescription:{intervals:2,work:{value:30,unit:"sec"},recovery:{value:60,unit:"sec"}}}
    ]}]});
    const state=startWorkoutExecution(intervalQueue,"2026-12-18T12:00:00Z");
    const next=recordWorkoutResult(intervalQueue,state,{value:{value:28,unit:"sec"},recovery:{value:62,unit:"sec"}},{recordedAt:"2026-12-18T12:01:00Z"});
    let invalid=false;
    try{recordWorkoutResult(intervalQueue,state,{value:{value:28,unit:"sec"},recovery:{value:62,unit:"min"}},{recordedAt:"2026-12-18T12:01:00Z"});}catch{invalid=true;}
    return next.entries[0].actual.value===28&&next.entries[0].actual.recovery.value===62&&
      next.entries[0].actual.recovery.unit==="sec"&&invalid;
  });
  test("expands multi-station circuits in round order with station-specific prescriptions", () => {
    const circuit=buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Circuit",movements:[
      {name:"Field circuit",kind:"circuit",prescription:{rounds:2,work:{value:30,unit:"sec"},recovery:{value:15,unit:"sec"},stations:[
        {name:"Bike",kind:"conditioning",prescription:{work:{value:30,unit:"sec"},recovery:{value:15,unit:"sec"}}},
        {name:"Push-ups",kind:"strength",prescription:{reps:12}},
        {name:"Carry",kind:"other",prescription:{protocol:"Down and back"}}]}}
    ]}]});
    return circuit.items.length===6&&circuit.items.map(x=>x.movementName).join("|")==="Bike|Push-ups|Carry|Bike|Push-ups|Carry"&&
      circuit.items[0].circuitRound===1&&circuit.items[2].circuitStationNumber===3&&
      circuit.items[3].circuitRound===2&&circuit.items[0].measure==="interval"&&
      circuit.items[1].target===12&&circuit.items[2].target===null;
  });
  test("applies circuit station set details to the matching round", () => {
    const circuit=buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Circuit",movements:[
      {name:"Strength circuit",kind:"circuit",prescription:{rounds:2,stations:[
        {name:"Goblet squat",kind:"strength",prescription:{reps:8,setDetails:[
          {reps:8,loadValue:40,rest:{value:30,unit:"sec"}},
          {reps:6,loadValue:50,rest:{value:45,unit:"sec"}}
        ]}},
        {name:"Bike",kind:"conditioning",prescription:{work:{value:20,unit:"sec"}}}
      ]}}
    ]}]});
    return circuit.items.length===4&&circuit.items[0].target===8&&circuit.items[0].prescribedLoad===40&&
      circuit.items[2].target===6&&circuit.items[2].prescribedLoad===50&&circuit.items[2].rest.value===45&&
      circuit.items[2].circuitRound===2;
  });
  test("preserves load ranges through execution and enforces actual load bounds and units",()=>{
    const queue=buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Strength",movements:[
      {name:"Squat",kind:"strength",prescription:{sets:1,reps:5,loadRange:[100,110],loadUnit:"lb",loadBasis:"per-implement"}}
    ]}]});
    const state=startWorkoutExecution(queue,"2026-12-18T12:00:00Z");
    const accepted=recordWorkoutResult(queue,state,{value:5,load:{value:105,unit:"lb"}},{recordedAt:"2026-12-18T12:01:00Z"});
    let low=false,high=false,unit=false;
    try{recordWorkoutResult(queue,state,{value:5,load:{value:95,unit:"lb"}},{recordedAt:"2026-12-18T12:01:00Z"});}catch{low=true;}
    try{recordWorkoutResult(queue,state,{value:5,load:{value:115,unit:"lb"}},{recordedAt:"2026-12-18T12:01:00Z"});}catch{high=true;}
    try{recordWorkoutResult(queue,state,{value:5,load:{value:105,unit:"kg"}},{recordedAt:"2026-12-18T12:01:00Z"});}catch{unit=true;}
    return queue.items[0].prescribedLoad===null&&queue.items[0].prescribedLoadUnit==="lb"&&
      accepted.entries[0].actual.load.value===105&&low&&high&&unit;
  });
  test("repeats one shared set detail across the prescribed set count", () => {
    const queue=buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Strength",movements:[
      {name:"Bench press",kind:"strength",prescription:{sets:3,reps:8,setDetails:[{reps:8,load:{value:135,unit:"lb"},rest:{value:90,unit:"sec"}}]}}
    ]}]});
    let mismatchRejected=false;
    try{buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Strength",movements:[
      {name:"Bench press",kind:"strength",prescription:{sets:3,reps:8,setDetails:[{reps:8},{reps:6}]}}
    ]}]});}catch{mismatchRejected=true;}
    return queue.items.length===3&&queue.items.every(item=>item.target===8&&item.prescribedLoad.value===135&&item.rest.value===90)&&mismatchRejected;
  });
  test("applies per-set target, distance, duration, recovery and load overrides", () => {
    const plan={schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Variable sprint",movements:[
      {name:"Sprint",kind:"sprint",prescription:{sets:2,reps:1,distance:{value:20,unit:"m"},time:{value:4,unit:"sec"},
        rest:{value:60,unit:"sec"},setDetails:[
          {distance:{value:20,unit:"m"},time:{value:4,unit:"sec"},rest:{value:60,unit:"sec"},load:{value:0,unit:"kg"}},
          {distance:{value:30,unit:"m"},time:{value:5,unit:"sec"},rest:{value:90,unit:"sec"},load:{value:5,unit:"kg"}}
        ]}}
    ]}]};
    const queue=buildWorkoutExecutionQueue(plan);
    return queue.items.length===2&&queue.items[0].target.distance.value===20&&queue.items[0].target.time.value===4&&
      queue.items[1].target.distance.value===30&&queue.items[1].target.time.value===5&&
      queue.items[1].rest.value===90&&queue.items[1].prescribedLoad.value===5;
  });
  test("validates circuit station ranges against inherited defaults and station protocol segments", () => {
    const make=prescription=>({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Circuit",movements:[
      {name:"Circuit",kind:"circuit",prescription:{rounds:2,loadUnit:"kg",stations:[
        {name:"Resisted sprint",kind:"sprint",prescription}
      ]}}
    ]}]});
    const inheritedUnit=buildWorkoutExecutionQueue(make({loadRange:[10,20]}));
    const inheritedSetUnit=buildWorkoutExecutionQueue(make({setDetails:[{reps:8,loadRange:[10,20]}]}));
    let badRange=false,badSegmentUnit=false,badSegmentShape=false;
    try{buildWorkoutExecutionQueue(make({loadRange:[20,10],loadUnit:"kg"}));}catch{badRange=true;}
    try{buildWorkoutExecutionQueue(make({protocolSegments:[{reps:2,distance:{value:10,unit:"m"},loadRange:[10,20]}]}));}catch{badSegmentUnit=true;}
    try{buildWorkoutExecutionQueue(make({protocolSegments:[{reps:0,distance:{value:10,unit:"m"}}]}));}catch{badSegmentShape=true;}
    return inheritedUnit.items.length===2&&inheritedUnit.items[0].prescribedLoadUnit==="kg"&&
      inheritedSetUnit.items.length===2&&inheritedSetUnit.items.every(item=>
        item.prescribedLoadRange.join(",")==="10,20"&&item.prescribedLoadUnit==="kg")&&
      badRange&&badSegmentUnit&&badSegmentShape;
  });
  test("expands circuit sprint station protocol reps inside each round", () => {
    const queue=buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Track circuit",movements:[
      {name:"Track circuit",kind:"circuit",prescription:{rounds:2,stations:[
        {name:"Sprint series",kind:"sprint",prescription:{protocolSegments:[
          {reps:2,distance:{value:10,unit:"m"},rest:{value:30,unit:"sec"}},
          {reps:1,distance:{value:20,unit:"m"},rest:{value:60,unit:"sec"}}
        ]}},
        {name:"Push-ups",kind:"strength",prescription:{reps:8}}
      ]}}
    ]}]});
    const names=queue.items.map(item=>item.movementName);
    return queue.items.length===8&&names.join("|")==="Sprint series|Sprint series|Sprint series|Push-ups|Sprint series|Sprint series|Sprint series|Push-ups"&&
      queue.items[0].circuitRound===1&&queue.items[1].repNumber===2&&queue.items[2].protocolSegmentIndex===1&&
      queue.items[2].target.value===20&&queue.items[2].rest.value===60&&queue.items[4].circuitRound===2&&
      queue.items[4].repNumber===1&&queue.items[7].circuitStationNumber===2;
  });
  test("rejects circuit station set details combined with protocol segments", () => {
    try{
      buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Circuit",movements:[
        {name:"Circuit",kind:"circuit",prescription:{rounds:2,stations:[
          {name:"Sprint",kind:"sprint",prescription:{setDetails:[{reps:1}],protocolSegments:[{reps:2,distance:{value:10,unit:"m"}}]}}
        ]}}
      ]}]});
      return false;
    }catch(error){return String(error.message).includes("cannot combine set-specific details and protocol segments");}
  });
  test("rejects circuit station set details that do not match one or every round", () => {
    try {
      buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Circuit",movements:[
        {name:"Strength circuit",kind:"circuit",prescription:{rounds:3,stations:[
          {name:"Squat",kind:"strength",prescription:{setDetails:[{reps:8},{reps:6}]}}
        ]}}
      ]}]});
      return false;
    } catch(error) {
      return String(error.message).includes("exactly one prescription per round");
    }
  });
  test("rejects circuit station lists without a positive round count", () => {
    try { buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Circuit",movements:[
      {name:"Bad circuit",kind:"circuit",prescription:{stations:["Bike"]}}
    ]}]}); return false; } catch { return true; }
  });
  test("plyometric contacts use a distinct whole-number target", () => {
    const jumpQueue=buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Jump",movements:[
      {name:"Pogos",kind:"plyometric",prescription:{sets:2,contacts:10}}
    ]}]});
    return jumpQueue.items.length===2 && jumpQueue.items[0].measure==="contacts" && jumpQueue.items[0].target===10;
  });
  test("holds an oversized execution queue before expanding work items", () => {
    try {
      buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Oversized",movements:[
        {name:"Excessive intervals",kind:"conditioning",prescription:{intervals:10001,work:{value:30,unit:"sec"}}}
      ]}]});
      return false;
    } catch (error) {
      return String(error.message).includes("10,000-item execution limit");
    }
  });
  test("accepts a queue exactly at the execution-item limit", () => {
    const bounded=buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Bounded",movements:[
      {name:"Intervals",kind:"conditioning",prescription:{intervals:10000,work:{value:30,unit:"sec"}}}
    ]}]});
    return bounded.items.length===10000;
  });
  test("keeps execution and persistence authority disabled", () => !queue.executionAuthorized && !queue.persistenceAuthorized);
  test("inherits circuit-level work, recovery and rest while allowing station overrides", () => {
    const circuit=buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Circuit",movements:[
      {name:"Conditioning circuit",kind:"circuit",prescription:{
        rounds:2,work:{value:30,unit:"s"},recovery:{value:15,unit:"s"},rest:{value:60,unit:"s"},
        stations:[
          {name:"Bike",kind:"conditioning",prescription:{work:{value:20,unit:"s"}}},
          {name:"Push-up",kind:"strength",prescription:{reps:10}}
        ]
      }}
    ]}]});
    const bike=circuit.items[0],pushup=circuit.items[1];
    return circuit.items.length===4&&bike.measure==="interval"&&bike.target.work.value===20&&
      bike.target.recovery.value===15&&bike.rest.value===60&&
      pushup.measure==="reps"&&pushup.target===10&&pushup.rest.value===60&&
      circuit.items[2].circuitRound===2&&circuit.items[3].circuitRound===2;
  });
  test("rejects invalid load ranges inside station and set-level prescriptions", () => {
    const make=prescription=>({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Circuit",movements:[
      {name:"Circuit",kind:"circuit",prescription:{rounds:2,stations:[
        {name:"Squat",kind:"strength",prescription}
      ]}}
    ]}]});
    let stationRejected=false,setDetailRejected=false;
    try{buildWorkoutExecutionQueue(make({loadRange:[120,100],loadUnit:"lb"}));}catch{stationRejected=true;}
    try{buildWorkoutExecutionQueue({schema:"bfit-workout-engine-plan-v1",sessions:[{label:"Strength",movements:[
      {name:"Squat",kind:"strength",prescription:{sets:1,setDetails:[{reps:5,loadRange:[100,110]}]}}
    ]}]});}catch{setDetailRejected=true;}
    return stationRejected&&setDetailRejected;
  });
  return {passed:results.filter(x=>x.pass).length,failed:results.filter(x=>!x.pass).length,results};
}
