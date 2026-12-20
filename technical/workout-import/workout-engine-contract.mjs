// Shared BFIT workout-engine contract.
// Importers and future manual/coach builders should emit this same movement shape.
// This module normalizes meaning; it does not authorize persistence or execution.
const clone = value => JSON.parse(JSON.stringify(value));
const object = value => !!value && typeof value === "object" && !Array.isArray(value);
const cleanText = (value, max = 500) =>
  typeof value === "string" && value.trim().length > 0 && value.length <= max &&
  !/[\u0000-\u001f\u007f]/.test(value);

const profiles = {
  strength: ["sets", "reps", "load", "rest", "tempo", "effort"],
  sprint: ["distance", "time", "rest", "effort", "surface", "equipment", "protocol"],
  endurance: ["distance", "time", "rest", "effort", "surface", "protocol"],
  jump: ["sets", "reps", "contacts", "height", "rest", "effort", "landingNotes"],
  plyometric: ["sets", "reps", "contacts", "height", "rest", "effort", "landingNotes"],
  isometric: ["sets", "hold", "rest", "effort", "sideBasis"],
  mobility: ["sets", "reps", "hold", "sideBasis", "notes"],
  conditioning: ["intervals", "work", "recovery", "rounds", "distance", "time", "effort"],
  throw: ["sets", "reps", "distance", "implement", "rest", "effort"],
  skill: ["sets", "reps", "time", "rest", "notes"],
  circuit: ["stations", "rounds", "work", "recovery", "rest"],
  agility: ["sets", "reps", "distance", "time", "rest", "effort"],
  other: []
};

const hasValue = value => value !== undefined && value !== null && value !== "";
function validateQuantity(value, field) {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) return;
  if (object(value) && Number.isFinite(value.value) && value.value >= 0 &&
      (value.unit === undefined || cleanText(value.unit, 24))) return;
  if (Array.isArray(value) && value.length === 2 &&
      value.every(n => Number.isFinite(n) && n >= 0) && value[0] <= value[1]) return;
  throw new Error(field + " must be a non-negative number, quantity with unit, or ascending range.");
}

function validateRange(value, field, integer = false) {
  if (!Array.isArray(value) || value.length !== 2 ||
      !value.every(number => Number.isFinite(number) && number >= 0) ||
      value[0] > value[1] || (integer && !value.every(Number.isSafeInteger))) {
    throw new Error(field + " must be an ascending two-value range" + (integer ? " of whole numbers." : "."));
  }
}

export function normalizeWorkoutMovement(input, order = 0) {
  if (!object(input) || !cleanText(input.name ?? input.exercise, 160) ||
      !object(input.prescription)) throw new Error("A named movement with a prescription object is required.");
  const name = (input.name ?? input.exercise).trim();
  const kind = cleanText(input.kind, 40) ? input.kind.toLowerCase() : "other";
  if (!Object.hasOwn(profiles, kind)) throw new Error("Unsupported movement kind: " + kind);
  const prescription = clone(input.prescription);
  const allowed = profiles[kind];
  const typed = {};
  for (const [key, value] of Object.entries(prescription)) {
    if (!hasValue(value)) continue;
    if (["sets", "reps", "contacts", "rounds", "distance", "time", "hold", "work", "recovery", "height"].includes(key)) {
      validateQuantity(value, key);
    }
    if (["setsRange", "repsRange", "loadRange"].includes(key)) {
      validateRange(value, key, key !== "loadRange");
    }
    if (key === "loadUnit" && !cleanText(value, 24)) {
      throw new Error("loadUnit must be a valid unit label.");
    }
    // Preserve recognized and future coach-authored fields. The profile tells
    // the UI which controls to foreground; it never discards source detail.
    typed[key] = clone(value);
  }
  if (typed.loadRange && !cleanText(typed.loadUnit, 24)) {
    throw new Error("A load range requires an explicit loadUnit.");
  }
  return {
    schema: "bfit-workout-movement-v1",
    id: cleanText(input.id, 120) ? input.id : null,
    order,
    name,
    kind,
    role: cleanText(input.role, 60) ? input.role : null,
    group: cleanText(input.pairingGroup ?? input.group, 40) ? (input.pairingGroup ?? input.group) : null,
    prescription: typed,
    prescriptionFields: [...allowed],
    cues: cleanText(input.cues, 1000) ? input.cues : null,
    purpose: cleanText(input.purpose, 1000) ? input.purpose : null,
    sourceDetails: input.sourceDetails == null ? null : clone(input.sourceDetails)
  };
}

export function createWorkoutEnginePlan({ name, sessions, source = {} } = {}) {
  if (!cleanText(name, 120) || !Array.isArray(sessions) || !sessions.length || sessions.length > 500) {
    throw new Error("A named workout program with 1–500 sessions is required.");
  }
  const seen = new Set();
  const normalizedSessions = sessions.map((session, sessionIndex) => {
    if (!object(session) || !Array.isArray(session.movements) || session.movements.length > 100) {
      throw new Error("Session " + (sessionIndex + 1) + " has an invalid movement list.");
    }
    const label = session.label ?? session.sourceSessionLabel ?? "Session " + (sessionIndex + 1);
    if (!cleanText(label, 120)) throw new Error("Every session needs a valid label.");
    const movements = session.movements.map((movement, index) => normalizeWorkoutMovement(movement, index));
    for (const movement of movements) {
      const sourceRow = movement.sourceDetails?.sourceRow;
      if (Number.isSafeInteger(sourceRow)) {
        if (seen.has(sourceRow)) throw new Error("Duplicate source row provenance.");
        seen.add(sourceRow);
      }
    }
    return {
      id: cleanText(session.id, 120) ? session.id : null,
      label,
      phase: session.phase ?? session.sourceContext?.phase ?? null,
      week: session.week ?? session.sourceContext?.week ?? null,
      day: session.day ?? session.sourceContext?.day ?? null,
      date: session.date ?? session.sourceContext?.date ?? null,
      sessionType: session.sessionType ?? "training",
      order: sessionIndex,
      movements
    };
  });
  return {
    schema: "bfit-workout-engine-plan-v1",
    name: name.trim(),
    source: clone(source),
    sessions: normalizedSessions,
    authority: "review-only",
    persistenceAuthorized: false,
    executionAuthorized: false
  };
}

export function runTests() {
  const results = [];
  const test = (name, fn) => {
    try { if (!fn()) throw new Error("assertion failed"); results.push({ name, pass: true }); }
    catch (error) { results.push({ name, pass: false, error: String(error) }); }
  };
  test("normalizes strength and retains load/rest/tempo", () => {
    const m = normalizeWorkoutMovement({ name: "Squat", kind: "strength", prescription: { sets: 3, reps: 5, load: { value: 185, unit: "lb" }, rest: { value: 120, unit: "sec" }, tempo: "3-1-X-0" } });
    return m.kind === "strength" && m.prescription.load.value === 185 && m.prescription.tempo === "3-1-X-0";
  });
  test("normalizes sprint and retains surface/protocol", () => {
    const m = normalizeWorkoutMovement({ name: "Acceleration", kind: "sprint", prescription: { distance: { value: 20, unit: "m" }, rest: { value: 90, unit: "sec" }, surface: "grass", protocol: "sled" } });
    return m.prescription.distance.value === 20 && m.prescription.surface === "grass" && m.prescriptionFields.includes("distance");
  });
  test("normalizes plyometric contacts and isometric holds", () => {
    const jump = normalizeWorkoutMovement({ name: "Pogo", kind: "plyometric", prescription: { sets: 2, contacts: 20 } });
    const hold = normalizeWorkoutMovement({ name: "Split squat hold", kind: "isometric", prescription: { sets: 3, hold: { value: 30, unit: "sec" }, effort: "moderate" } });
    return jump.prescription.contacts === 20 && hold.prescription.hold.value === 30;
  });
  test("keeps custom prescription fields rather than dropping coach context", () => {
    const m = normalizeWorkoutMovement({ name: "Custom drill", kind: "other", prescription: { coachDefinedMetric: "quality", note: "crisp reps" } });
    return m.prescription.coachDefinedMetric === "quality" && m.prescription.note === "crisp reps";
  });
  test("preserves a ranged load with its unit without inventing a scalar load",()=>{
    const movement=normalizeWorkoutMovement({name:"Squat",kind:"strength",prescription:{sets:3,reps:5,loadRange:[100,110],loadUnit:"lb",loadBasis:"per-implement"}});
    return movement.prescription.load===undefined&&movement.prescription.loadRange.join(",")==="100,110"&&
      movement.prescription.loadUnit==="lb";
  });
  test("requires an explicit unit for a load range",()=>{
    try{normalizeWorkoutMovement({name:"Squat",kind:"strength",prescription:{loadRange:[100,110]}});return false;}
    catch(error){return String(error.message).includes("requires an explicit loadUnit");}
  });
  test("rejects a malformed load-range unit",()=>{
    try{normalizeWorkoutMovement({name:"Squat",kind:"strength",prescription:{loadRange:[100,110],loadUnit:""}});return false;}
    catch{return true;}
  });
  test("creates one shared multi-session plan with review-only authority", () => {
    const plan = createWorkoutEnginePlan({ name: "Test", sessions: [{ label: "AM", movements: [{ name: "Squat", kind: "strength", prescription: { sets: 3, reps: 5 } }] }, { label: "PM", movements: [{ name: "Sprint", kind: "sprint", prescription: { distance: { value: 20, unit: "m" } } }] }] });
    return plan.schema === "bfit-workout-engine-plan-v1" && plan.sessions.length === 2 && plan.sessions[0].movements[0].kind === "strength" && plan.sessions[1].movements[0].kind === "sprint" && !plan.executionAuthorized;
  });
  test("rejects invalid ranges instead of guessing", () => {
    try { normalizeWorkoutMovement({ name: "Bad", kind: "strength", prescription: { reps: [8, 4] } }); return false; }
    catch { return true; }
  });
  return { passed: results.filter(r => r.pass).length, failed: results.filter(r => !r.pass).length, results };
}
