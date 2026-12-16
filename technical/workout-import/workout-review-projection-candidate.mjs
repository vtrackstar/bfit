import { createWorkoutSourceIR, validateWorkoutSourceIR } from "./workout-source-ir-candidate.mjs";

// Shared, loss-aware review projection for every source adapter.
// This is an inspection surface, not a program definition or executable workout.
const clone = value => JSON.parse(JSON.stringify(value));
const object = value => !!value && typeof value === "object" && !Array.isArray(value);
const allowedDisposition = ["mapped", "note", "held", "ignored"];

const hold = (reason, details = []) => ({
  status: "HOLD",
  reason,
  details,
  projection: null,
  authority: "none",
  saveAuthorized: false,
  executionAuthorized: false
});

function fieldPath(target, value, fields) {
  const parts = target.split(".");
  if (parts.length < 2 || parts.length > 6 || parts.some(part => !/^[a-zA-Z][a-zA-Z0-9_]{0,47}$/.test(part))) {
    throw new Error("invalid mapped field path");
  }
  let cursor = value;
  for (const part of parts) {
    if (!object(cursor[part])) cursor[part] = {};
    cursor = cursor[part];
  }
  if (Object.hasOwn(cursor, "__value")) throw new Error("duplicate mapped field path");
  cursor.__value = clone(fields);
}

export function projectWorkoutSourceIRForReview(ir) {
  try {
    if (!object(ir) || ir.schema !== "bfit-workout-source-ir-v1" ||
        validateWorkoutSourceIR(ir) !== ir || !Array.isArray(ir.rows) ||
        !object(ir.source) || !object(ir.accounting)) {
      return hold("a valid workout source IR is required");
    }

    const rows = [];
    const mappedFieldCounts = {};
    const totals = { mapped: 0, note: 0, held: 0, ignored: 0 };
    for (const [rowIndex, sourceRow] of ir.rows.entries()) {
      const fields = {};
      const cells = [];
      for (const [cellIndex, cell] of sourceRow.cells.entries()) {
        if (!allowedDisposition.includes(cell.disposition)) {
          return hold("source cell has an unsupported review disposition", [{ rowIndex, cellIndex }]);
        }
        totals[cell.disposition]++;
        const projectedCell = {
          id: cell.id,
          locator: clone(cell.locator),
          header: cell.header,
          raw: cell.raw,
          rawType: cell.rawType,
          disposition: cell.disposition,
          reason: cell.reason ?? null,
          ...(cell.formula === undefined ? {} : {formula:cell.formula}),
          ...(cell.formulaCachedValue === undefined ? {} : {formulaCachedValue:cell.formulaCachedValue}),
          field: cell.field ?? null,
          value: cell.disposition === "mapped" ? clone(cell.value) : null
        };
        if (cell.disposition === "mapped") {
          const parts = cell.field.split(".");
          if (parts.length < 2 || parts.length > 6 ||
              parts.some(part => !/^[a-zA-Z][a-zA-Z0-9_]{0,47}$/.test(part))) {
            return hold("mapped source field path is invalid", [{ rowIndex, cellIndex, field: cell.field }]);
          }
          let cursor = fields;
          for (let i = 0; i < parts.length - 1; i++) {
            const part = parts[i];
            if (Object.hasOwn(cursor, part) && !object(cursor[part])) {
              return hold("mapped source fields have a parent/child path conflict", [{ rowIndex, cellIndex, field: cell.field }]);
            }
            if (!Object.hasOwn(cursor, part)) cursor[part] = {};
            cursor = cursor[part];
          }
          const leaf = parts.at(-1);
          if (Object.hasOwn(cursor, leaf)) {
            return hold("multiple source cells map to the same or conflicting field in one row", [{ rowIndex, cellIndex, field: cell.field }]);
          }
          cursor[leaf] = clone(cell.value);
          mappedFieldCounts[cell.field] = (mappedFieldCounts[cell.field] ?? 0) + 1;
        }
        cells.push(projectedCell);
      }
      rows.push({
        id: sourceRow.id,
        kind: sourceRow.kind,
        locator: clone(sourceRow.locator),
        disposition: sourceRow.disposition,
        reason: sourceRow.reason ?? null,
        fields,
        cells,
        notes: clone(sourceRow.notes ?? [])
      });
    }

    const projection = {
      schema: "bfit-workout-review-projection-v1",
      source: clone(ir.source),
      rows,
      accounting: {
        sourceRows: rows.length,
        sourceCells: ir.accounting.cells,
        mappedCells: totals.mapped,
        noteCells: totals.note,
        heldCells: totals.held,
        ignoredCells: totals.ignored,
        mappedFieldCounts
      },
      reviewRequired: totals.held > 0 || rows.some(row => row.disposition === "held"),
      activationBlocked: true,
      authority: "none",
      saveAuthorized: false,
      executionAuthorized: false
    };
    return {
      status: projection.reviewRequired ? "REVIEW_REQUIRED" : "READY_FOR_REVIEW",
      projection,
      authority: "none",
      saveAuthorized: false,
      executionAuthorized: false
    };
  } catch (error) {
    return hold("invalid workout source review projection", [{ message: String(error?.message ?? error) }]);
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
  const source = {
    kind: "xlsx", fileName: "week-1.xlsx", sha256: "a".repeat(64),
    importedAt: "2026-12-16T10:00:00.000Z", extractor: "xlsx-reader-v1", sizeBytes: 100
  };
  const baseRow = {
    id: "Week 1:r2", kind: "row", locator: { sheet: "Week 1", row: 2 },
    disposition: "held", reason: "Unknown source column",
    cells: [
      { id: "c1", locator: { sheet: "Week 1", row: 2, column: 1, address: "A2" },
        header: "Exercise", raw: "Back squat", rawType: "string", disposition: "mapped",
        field: "movement.name", value: "Back squat" },
      { id: "c2", locator: { sheet: "Week 1", row: 2, column: 2, address: "B2" },
        header: "Sets", raw: "3", rawType: "number", disposition: "mapped",
        field: "prescription.sets", value: 3 },
      { id: "c3", locator: { sheet: "Week 1", row: 2, column: 9, address: "I2" },
        header: "Coach note", raw: "Stop if mechanics deteriorate", rawType: "string",
        disposition: "held", reason: "Needs review" }
    ]
  };
  const makeIR = (rows = [baseRow]) => {
    const result = createWorkoutSourceIR({ source, rows: clone(rows) });
    if (!result.ir) throw new Error("test fixture did not satisfy the canonical source IR contract");
    return result.ir;
  };
  test("projects explicit fields while preserving every source cell and locator", () => {
    const result = projectWorkoutSourceIRForReview(makeIR());
    const row = result.projection.rows[0];
    return result.status === "REVIEW_REQUIRED" &&
      row.fields.movement.name === "Back squat" &&
      row.fields.prescription.sets === 3 &&
      row.cells.length === 3 &&
      row.cells[2].raw === "Stop if mechanics deteriorate" &&
      row.cells[2].locator.address === "I2";
  });
  test("keeps held source content visible and blocks activation", () => {
    const result = projectWorkoutSourceIRForReview(makeIR());
    return result.projection.activationBlocked &&
      result.projection.accounting.heldCells === 1 &&
      result.projection.authority === "none" &&
      result.saveAuthorized === false && result.executionAuthorized === false;
  });
  test("retains note and ignored dispositions in the review inventory", () => {
    const row = clone(baseRow);
    row.cells.push({ id: "c4", locator: { sheet: "Week 1", row: 2, column: 4, address: "D2" },
      header: "Spacer", raw: "", rawType: "blank", disposition: "note" });
    row.cells.push({ id: "c5", locator: { sheet: "Week 1", row: 2, column: 5, address: "E2" },
      header: "Legacy", raw: "old", rawType: "string", disposition: "ignored", reason: "User explicitly ignored" });
    const result = projectWorkoutSourceIRForReview(makeIR([row]));
    return result.projection.accounting.noteCells === 1 &&
      result.projection.accounting.ignoredCells === 1 &&
      result.projection.rows[0].cells[3].disposition === "note" &&
      result.projection.rows[0].cells[4].disposition === "ignored";
  });
  test("preserves formula text and cached display value as inert source provenance", () => {
    const row=clone(baseRow);
    row.cells.push({id:"formula-cell",locator:{sheet:"Week 1",row:2,column:10,address:"J2"},
      header:"Calculated load",raw:"SUM(B2:C2)",rawType:"formula",disposition:"held",
      reason:"Formula requires review",formula:"SUM(B2:C2)",formulaCachedValue:"185"});
    const result=projectWorkoutSourceIRForReview(makeIR([row]));
    const formula=result.projection?.rows?.[0]?.cells?.find(cell=>cell.id==="formula-cell");
    return result.status==="REVIEW_REQUIRED"&&formula?.raw==="SUM(B2:C2)"&&
      formula?.formula==="SUM(B2:C2)"&&formula?.formulaCachedValue==="185";
  });
  test("holds duplicate mapped field targets instead of overwriting", () => {
    const row = clone(baseRow);
    row.cells.push({ ...clone(row.cells[0]), id: "c6", locator: { sheet: "Week 1", row: 2, column: 6, address: "F2" }, raw: "Squat", value: "Squat" });
    return projectWorkoutSourceIRForReview(makeIR([row])).status === "HOLD";
  });
  test("holds parent/child field path collisions instead of replacing mapped values", () => {
    const row = clone(baseRow);
    row.cells[0].field = "movement";
    row.cells[0].value = "Back squat";
    row.cells[1].field = "movement.name";
    return projectWorkoutSourceIRForReview(makeIR([row])).status === "HOLD";
  });
  test("rejects malformed mapped field paths", () => {
    const row = clone(baseRow);
    row.cells[0].field = "movement.__proto__.polluted";
    return projectWorkoutSourceIRForReview(makeIR([row])).status === "HOLD";
  });
  test("does not invent sessions or program structure from row order", () => {
    const result = projectWorkoutSourceIRForReview(makeIR());
    return !Object.hasOwn(result.projection, "sessions") &&
      !Object.hasOwn(result.projection.rows[0], "session") &&
      !Object.hasOwn(result.projection.rows[0], "day");
  });
  test("rejects malformed IR before projection", () => {
    const invalid = makeIR();
    invalid.rows[0].cells[0].value = undefined;
    return projectWorkoutSourceIRForReview(invalid).status === "HOLD";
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
