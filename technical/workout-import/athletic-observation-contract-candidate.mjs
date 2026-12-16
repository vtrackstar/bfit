// Review-only typed athletic observation contract. No persistence or execution authority.
// Distances and times retain their source units; conversion belongs in a separately reviewed analysis layer.
const object = value => !!value && typeof value === "object" && !Array.isArray(value);
const finite = value => typeof value === "number" && Number.isFinite(value) && value >= 0;
const stamp = value => typeof value === "string" && Number.isFinite(Date.parse(value));
const hold = reason => ({ status: "HOLD", reason, observation: null });
const DISTANCE_UNITS = ["m", "km", "cm", "mm", "ft", "in", "yd", "mi"];
const TIME_UNITS = ["ms", "s", "sec", "min", "h"];

function range(value, units, field) {
  if (!object(value) || Object.keys(value).sort().join(",") !== "max,min,unit" ||
      !finite(value.min) || !finite(value.max) || value.min > value.max || !units.includes(value.unit)) {
    throw new Error(field + " needs finite min/max values and an explicit supported unit.");
  }
  return { min: value.min, max: value.max, unit: value.unit };
}
function quantity(value, units, field) {
  if (!object(value) || Object.keys(value).sort().join(",") !== "unit,value" ||
      !finite(value.value) || !units.includes(value.unit)) {
    throw new Error(field + " needs a finite value and an explicit supported unit.");
  }
  return { value: value.value, unit: value.unit };
}
function targetFor(metric, prescription) {
  if (!object(prescription)) throw new Error("Typed prescription is required.");
  if (metric === "distance") return { distance: range(prescription.distance, DISTANCE_UNITS, "Distance target") };
  if (metric === "elapsed-time" || metric === "hold-duration") {
    const field = metric === "elapsed-time" ? "time" : "duration";
    return { [field]: range(prescription[field], TIME_UNITS, field + " target") };
  }
  if (metric === "sprint-time") {
    const distance = quantity(prescription.distance, DISTANCE_UNITS, "Sprint distance");
    const time = range(prescription.time, TIME_UNITS, "Sprint time target");
    return { distance, time };
  }
  throw new Error("Unsupported athletic metric: " + String(metric));
}

export function prepareAthleticObservation({ metric, prescription, sourceRow = null, protocol = null } = {}) {
  try {
    if (!["distance", "elapsed-time", "hold-duration", "sprint-time"].includes(metric)) {
      throw new Error("Choose an explicit distance, elapsed-time, hold-duration or sprint-time metric.");
    }
    if (sourceRow !== null && (!Number.isSafeInteger(sourceRow) || sourceRow < 1)) throw new Error("Source row must be a positive integer.");
    if (protocol !== null && (!object(protocol) ||
        Object.keys(protocol).some(key => !["name", "surface", "device", "wind", "notes"].includes(key)) ||
        Object.values(protocol).some(value => value !== null &&
          (typeof value !== "string" || value.trim().length === 0 || value.length > 240 || /[\u0000-\u001f\u007f]/.test(value))))) {
      throw new Error("Protocol context contains unsupported fields or invalid text.");
    }
    const target = targetFor(metric, prescription);
    return {
      status: "READY_FOR_REVIEW",
      observation: {
        schema: "bfit-athletic-observation-v1",
        metric, target, sourceRow,
        protocol: protocol === null ? null : structuredClone(protocol)
      }
    };
  } catch (error) {
    return hold(String(error.message ?? error));
  }
}

export function recordAthleticObservation(reviewed, actual, { recordedAt } = {}) {
  if (!object(reviewed) || reviewed.schema !== "bfit-athletic-observation-v1" ||
      !["distance", "elapsed-time", "hold-duration", "sprint-time"].includes(reviewed.metric) ||
      !object(actual) || !stamp(recordedAt)) {
    throw new Error("A reviewed athletic metric, actual result and timestamp are required.");
  }
  const checked=prepareAthleticObservation({
    metric:reviewed.metric,prescription:reviewed.target,
    sourceRow:reviewed.sourceRow??null,protocol:reviewed.protocol??null
  });
  if(checked.status!=="READY_FOR_REVIEW" ||
      JSON.stringify(checked.observation.target)!==JSON.stringify(reviewed.target)) {
    throw new Error("The reviewed athletic target or protocol is invalid.");
  }
  const metric = reviewed.metric;
  let result;
  if (metric === "distance") {
    const value = quantity(actual.distance, DISTANCE_UNITS, "Actual distance");
    if (value.unit !== reviewed.target.distance.unit) throw new Error("Actual distance unit must match the reviewed target.");
    result = { distance: value };
  } else if (metric === "elapsed-time") {
    const value = quantity(actual.time, TIME_UNITS, "Actual time");
    if (value.unit !== reviewed.target.time.unit) throw new Error("Actual time unit must match the reviewed target.");
    result = { time: value };
  } else if (metric === "hold-duration") {
    const value = quantity(actual.duration, TIME_UNITS, "Actual hold duration");
    if (value.unit !== reviewed.target.duration.unit) throw new Error("Actual duration unit must match the reviewed target.");
    result = { duration: value };
  } else {
    const distance = quantity(actual.distance, DISTANCE_UNITS, "Actual sprint distance");
    const time = quantity(actual.time, TIME_UNITS, "Actual sprint time");
    if (distance.unit !== reviewed.target.distance.unit || distance.value !== reviewed.target.distance.value) {
      throw new Error("Sprint result must use the exact reviewed distance and unit.");
    }
    if (time.unit !== reviewed.target.time.unit) throw new Error("Sprint time unit must match the reviewed target.");
    result = { distance, time };
  }
  const target = metric === "distance" ? reviewed.target.distance :
    metric === "elapsed-time" ? reviewed.target.time :
    metric === "hold-duration" ? reviewed.target.duration : reviewed.target.time;
  const measured = metric === "distance" ? result.distance.value :
    metric === "elapsed-time" ? result.time.value :
    metric === "hold-duration" ? result.duration.value : result.time.value;
  return {
    schema: "bfit-athletic-result-v1",
    metric, target: structuredClone(reviewed.target), actual: result,
    belowRange: measured < target.min,
    aboveRange: measured > target.max,
    withinRange: measured >= target.min && measured <= target.max,
    sourceRow: reviewed.sourceRow,
    protocol: reviewed.protocol === null ? null : structuredClone(reviewed.protocol),
    recordedAt
  };
}

function runTests() {
  const results = [];
  const test = (name, fn) => { try { if (!fn()) throw new Error("assertion failed"); results.push({ name, pass: true }); } catch (error) { results.push({ name, pass: false, error: String(error) }); } };
  const at = "2026-12-16T12:00:00.000Z";
  const sprint = prepareAthleticObservation({
    metric: "sprint-time", sourceRow: 12,
    prescription: { distance: { value: 30, unit: "m" }, time: { min: 3.8, max: 4.2, unit: "s" } },
    protocol: { name: "three-point start", surface: "track", device: "timing gates", wind: null }
  });
  test("prepares a sprint as distance plus elapsed time, not repetitions", () => sprint.status === "READY_FOR_REVIEW" && sprint.observation.target.distance.value === 30 && sprint.observation.target.time.unit === "s");
  const sprintResult = recordAthleticObservation(sprint.observation, { distance: { value: 30, unit: "m" }, time: { value: 4.01, unit: "s" } }, { recordedAt: at });
  test("records sprint time only at the reviewed distance and preserves protocol", () => sprintResult.actual.distance.value === 30 && sprintResult.actual.time.value === 4.01 && sprintResult.protocol.device === "timing gates");
  test("rejects a sprint result measured over a different distance", () => { try { recordAthleticObservation(sprint.observation, { distance: { value: 40, unit: "m" }, time: { value: 4.01, unit: "s" } }, { recordedAt: at }); return false; } catch { return true; } });
  const jump = prepareAthleticObservation({ metric: "distance", prescription: { distance: { min: 5.8, max: 6.2, unit: "m" } } });
  test("records jump/throw distance with explicit unit", () => recordAthleticObservation(jump.observation, { distance: { value: 6.05, unit: "m" } }, { recordedAt: at }).actual.distance.value === 6.05);
  const run = prepareAthleticObservation({ metric: "elapsed-time", prescription: { time: { min: 60, max: 75, unit: "s" } } });
  test("records timed work without inventing a distance", () => recordAthleticObservation(run.observation, { time: { value: 68.4, unit: "s" } }, { recordedAt: at }).actual.time.value === 68.4);
  test("labels numeric range position neutrally so faster-than-target times are not called worse", () => { const fast = recordAthleticObservation(run.observation, { time: { value: 58, unit: "s" } }, { recordedAt: at }); return fast.belowRange && !fast.withinRange && !fast.aboveRange; });
  const holdPlan = prepareAthleticObservation({ metric: "hold-duration", prescription: { duration: { min: 20, max: 40, unit: "s" } } });
  test("distinguishes an isometric hold from a timed run", () => recordAthleticObservation(holdPlan.observation, { duration: { value: 32, unit: "s" } }, { recordedAt: at }).metric === "hold-duration");
  test("rejects silent unit conversion", () => { try { recordAthleticObservation(jump.observation, { distance: { value: 20, unit: "ft" } }, { recordedAt: at }); return false; } catch { return true; } });
  test("holds unsupported or inferred metrics", () => prepareAthleticObservation({ metric: "sprint", prescription: { distance: { value: 20, unit: "m" } } }).status === "HOLD");
  test("holds missing units instead of assuming a default", () => prepareAthleticObservation({ metric: "distance", prescription: { distance: { min: 5, max: 6 } } }).status === "HOLD");
  test("does not mutate the reviewed source contract", () => { const before = JSON.stringify(sprint.observation); recordAthleticObservation(sprint.observation, { distance: { value: 30, unit: "m" }, time: { value: 4.01, unit: "s" } }, { recordedAt: at }); return JSON.stringify(sprint.observation) === before; });
  return results;
}
export { runTests };
if (typeof process !== "undefined" && process.argv[1] && new URL(import.meta.url).pathname.endsWith("/" + process.argv[1].split("/").pop())) {
  const results = runTests(); console.log(JSON.stringify(results, null, 2)); if (results.some(result => !result.pass)) process.exitCode = 1;
}
