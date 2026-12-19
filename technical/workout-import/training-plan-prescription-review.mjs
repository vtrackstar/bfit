// Conservative parser for the recognized Training Plan prescription notation.
// This only describes source text. It never authorizes a runner metric or save.
const hold = (raw, reason) => ({ status: "REVIEW_REQUIRED", kind: "freeform", raw, reason, executionMetric: null, executionAuthorized: false });
const integer = value => Number.isSafeInteger(value) && value > 0;
const pair = (a, b) => ({ min: Number(a), max: Number(b ?? a) });

export function interpretTrainingPlanPrescription(value) {
  if (value === null || value === undefined || String(value).trim() === "") {
    return { status: "REVIEW_REQUIRED", kind: "missing", raw: value ?? null, executionMetric: null, executionAuthorized: false };
  }
  const raw = String(value).trim();
  if (raw.length > 500 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(raw)) return hold(raw, "Prescription text is outside the supported safe-text boundary.");

  const notation = raw.replace(/\.$/, "").trimEnd();
  const interval = notation.match(/^(\d{1,3})\s*\/\s*(\d{1,3})(?:\s*(?:sec|secs|seconds))?(?:\s*(?:[—–-]\s*)?(.*))?$/i);
  if (interval) {
    return {
      status: "REVIEW_REQUIRED", kind: "work-rest-interval", raw,
      workSeconds: Number(interval[1]), restSeconds: Number(interval[2]),
      qualifier: interval[3]?.trim() || null,
      executionMetric: null, executionAuthorized: false,
      reason: "Work/rest intervals need an explicit interval protocol and runner mapping."
    };
  }

  const total = notation.match(/^(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?(?:\s+(clean\s+)?total)$/i);
  if (total) return {
    status: "REVIEW_REQUIRED", kind: "total-repetitions", raw,
    reps: pair(total[1], total[2]), qualifier: total[3] ? "clean" : null,
    executionMetric: null, executionAuthorized: false,
    reason: "Total repetitions do not specify sets or a completion protocol."
  };

  const pattern = /^(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?\s*[x×]\s*(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?(?:\s*(sec(?:onds?)?|s))?(?:\s*\/\s*(side|leg|arm))?(?:\s*@\s*(\d+(?:\.\d+)?)\s*(in|inch(?:es)?|cm|mm|m|lb|lbs|kg|%|rpe|sec|s))?(?:\s*[—–-]\s*(.*))?$/i;
  const match = notation.match(pattern);
  if (!match) return hold(raw, "Notation is not an unambiguous supported set/target expression; preserve it for manual review.");
  const sets = pair(match[1], match[2]);
  const target = pair(match[3], match[4]);
  if (!integer(sets.min) || !integer(sets.max) || sets.max > 20 || !integer(target.min) || !integer(target.max) || target.max > 1000) {
    return hold(raw, "Set or target bounds exceed the supported review range.");
  }
  const timed = Boolean(match[5]);
  const side = match[6]?.toLowerCase() ?? null;
  const atValue = match[7] === undefined ? null : Number(match[7]);
  const atUnit = match[8]?.toLowerCase() ?? null;
  const atDimension = atUnit ? (["in","inch","inches","cm","mm","m"].includes(atUnit) ? "length" :
    ["lb","lbs","kg"].includes(atUnit) ? "load" : atUnit === "%" ? "intensity" :
    atUnit === "rpe" ? "effort" : "time") : null;
  const qualifier = match[9]?.trim() || null;
  return {
    status: "REVIEW_REQUIRED",
    kind: timed ? "timed-hold" : "sets-and-repetitions",
    raw,
    sets,
    target,
    targetUnit: timed ? "seconds" : "repetitions",
    sideBasis: side ? "per-" + side : null,
    atValue, atUnit, atDimension,
    qualifier,
    executionMetric: null,
    executionAuthorized: false,
    reason: timed
      ? "Timed holds need a supported duration metric and explicit runner mapping."
      : side
        ? "Per-side/per-leg/per-arm prescriptions must not be collapsed into total or left/right side basis."
        : "Parsed source targets still require explicit BFit execution-metric and movement review."
  };
}

export function runTests() {
  const cases = [
    ["3×5", "sets-and-repetitions", 3, 3, 5, 5, null],
    ["2×10–15", "sets-and-repetitions", 2, 2, 10, 15, null],
    ["1–2×6/leg", "sets-and-repetitions", 1, 2, 6, 6, "per-leg"],
    ["2×20–30 sec/side", "timed-hold", 2, 2, 20, 30, "per-side"],
    ["2×2/arm — crisp", "sets-and-repetitions", 2, 2, 2, 2, "per-arm"],
    ["40/20 — controlled", "work-rest-interval", null, null, null, null, null],
    ["8 clean total", "total-repetitions", null, null, null, null, null],
    ["4–6 clean total", "total-repetitions", null, null, null, null, null],
    ["2×20 sec.", "timed-hold", 2, 2, 20, 20, null],
    ["40/20 (~2–3/arm; moderate/crisp)", "work-rest-interval", null, null, null, null, null]
  ];
  const results = cases.map(([raw, kind, sMin, sMax, tMin, tMax, side]) => {
    const result = interpretTrainingPlanPrescription(raw);
    const pass = result.kind === kind &&
      (sMin === null || result.sets.min === sMin && result.sets.max === sMax) &&
      (tMin === null || result.target.min === tMin && result.target.max === tMax) &&
      (side === null || result.sideBasis === side) &&
      result.executionMetric === null && result.executionAuthorized === false && result.raw === raw;
    return { name: "conservatively interprets " + raw, pass };
  });
  const height = interpretTrainingPlanPrescription("3×4 @ 30in");
  results.push({ name:"retains plyometric height qualifier as a typed source value",pass:height.kind==="sets-and-repetitions"&&height.sets.min===3&&height.target.min===4&&height.atValue===30&&height.atUnit==="in"&&height.atDimension==="length" });
  const load = interpretTrainingPlanPrescription("3×5 @ 185lb");
  results.push({ name:"retains load qualifier as a typed source value",pass:load.kind==="sets-and-repetitions"&&load.atValue===185&&load.atDimension==="load" });
  const ambiguous = ["Comfortable pace", "2×20 sec/side OR controlled hanging knee raise 2×6–10", "Walk backward 3–5 yd, then turn and walk out."];
  for (const raw of ambiguous) {
    const result = interpretTrainingPlanPrescription(raw);
    results.push({ name: "holds ambiguous prescription " + raw.slice(0, 32), pass: result.kind === "freeform" && result.executionAuthorized === false && result.raw === raw });
  }
  const empty = interpretTrainingPlanPrescription("");
  results.push({ name: "preserves missing prescription as a review state", pass: empty.kind === "missing" && empty.executionAuthorized === false });
  const unsafe = interpretTrainingPlanPrescription("3×5\u0000");
  results.push({ name: "rejects control characters", pass: unsafe.status === "REVIEW_REQUIRED" && unsafe.kind === "freeform" });
  return results;
}

if (typeof process !== "undefined" && process.argv[1] && new URL(import.meta.url).pathname.endsWith("/" + process.argv[1].split("/").pop())) {
  const results = runTests();
  console.log(JSON.stringify(results, null, 2));
  if (results.some(result => !result.pass)) process.exitCode = 1;
}
