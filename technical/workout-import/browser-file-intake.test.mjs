import { readDelimitedWorkoutFile, BFitImportLimits } from "./browser-file-intake.mjs";
import { createProgramContractCandidate } from "./program-contract-candidate.mjs";
import { createPersonalProgramRecord, validatePersonalProgramRecord } from "./personal-records-candidate.mjs";

const makeFile = (name, value, override = {}) => {
  const bytes = new TextEncoder().encode(value);
  return {
    name, size: bytes.byteLength,
    async arrayBuffer() { return bytes.buffer.slice(0); },
    ...override
  };
};
const rows = [
  ["CSV file enters shared preview and review assembler", async () => {
    const r = await readDelimitedWorkoutFile(makeFile("plan.csv",
      "id,day,session,exercise,sets,reps\na,Monday,AM,squat,3,5"));
    const pass = r.status === "REVIEW_REQUIRED" && r.preview?.records?.length === 1 &&
      r.draft?.draft?.sessions?.length === 1 && r.draft.draft.sessions[0].movements[0].exercise === "squat";
    if (!pass) throw Error(JSON.stringify({status:r.status,reason:r.reason,diagnostic:r.diagnostic,issues:r.preview?.issues,draft:r.draft}));
    return true;
  }],
  ["TSV delimiter is selected from extension", async () => {
    const r = await readDelimitedWorkoutFile(makeFile("plan.tsv",
      "day\tsession\texercise\tsets\treps\trole\tkind\nMonday\tPM\tSplit squat\t3\t8\tmain\tstrength"));
    return r.status === "REVIEW_REQUIRED" && r.preview.records[0].exercise === "Split squat";
  }],
  ["unassigned session stays held for user review", async () => {
    const r = await readDelimitedWorkoutFile(makeFile("plan.csv",
      "id,day,exercise,sets,reps\na,Monday,squat,3,5"));
    const pass = r.status === "REVIEW_REQUIRED" && r.draft?.draft?.unassignedRows?.length === 1 &&
      r.draft.draft.requiresSessionBoundaryReview && r.saveAuthorized === false;
    if (!pass) throw Error(JSON.stringify({status:r.status,reason:r.reason,diagnostic:r.diagnostic,issues:r.preview?.issues,draft:r.draft}));
    return true;
  }],
  ["explicit session label permits review draft, not save authority", async () => {
    const r = await readDelimitedWorkoutFile(makeFile("plan.csv",
      "day,exercise,sets,reps\nMonday,Squat,3,5"),
      { defaultSessionLabel: "Monday AM" });
    const pass = r.status === "REVIEW_REQUIRED" && r.draft?.draft?.sessions?.length === 1 &&
      r.draft.draft.sessions[0].sourceSessionLabel === "Monday AM" &&
      r.authority === "none" && r.saveAuthorized === false && r.executionAuthorized === false;
    if (!pass) throw Error(JSON.stringify({status:r.status,reason:r.reason,diagnostic:r.diagnostic,issues:r.preview?.issues,draft:r.draft}));
    return true;
  }],
  ["browser file review converts to a validated Personal program record", async () => {
    const r = await readDelimitedWorkoutFile(makeFile("personal.csv",
      "id,day,session,exercise,sets,reps\\na,Monday,AM,Squat,3,5"));
    if (r.status !== "REVIEW_REQUIRED" || !r.draft?.draft) return false;
    const candidate = createProgramContractCandidate(r.draft.draft, { name: "Imported Personal Plan" });
    let id = 0;
    const program = createPersonalProgramRecord(candidate, {
      name: "Imported Personal Plan",
      createdAt: "2026-12-15T18:00:00.000Z",
      idFactory: () => "bfit-csv-" + String(++id).padStart(8, "0"),
      executionMetricBySourceRow: { "2": "repetitions" }
    });
    return validatePersonalProgramRecord(program) === program &&
      program.source.kind === "delimited-text" &&
      program.sessions[0].sourceRows[0].cells[0].raw === "a";
  }],
  ["native File API object follows the same local intake path", async () => {
    if (typeof File !== "function") return true;
    const file = new File(["id,day,exercise,sets,reps\na,Monday,Squat,3,5"], "native.csv", { type: "text/csv" });
    const r = await readDelimitedWorkoutFile(file, { defaultSessionLabel: "Monday AM" });
    const pass = r.status === "REVIEW_REQUIRED" && r.source.bytes === file.size &&
      r.draft?.draft?.sessions?.length === 1;
    if (!pass) throw Error(JSON.stringify({status:r.status,reason:r.reason,diagnostic:r.diagnostic,issues:r.preview?.issues,draft:r.draft}));
    return true;
  }],
  ["UTF-8 byte-order mark is accepted without corrupting the first header", async () => {
    const r = await readDelimitedWorkoutFile(makeFile("bom.csv",
      "\uFEFFid,day,exercise,sets,reps\na,Monday,Squat,3,5"));
    const pass = r.status === "REVIEW_REQUIRED" && r.preview?.records?.length === 1;
    if (!pass) throw Error(JSON.stringify({status:r.status,reason:r.reason,diagnostic:r.diagnostic,issues:r.preview?.issues,draft:r.draft}));
    return true;
  }],
  ["unsupported formats are not misread as delimited text", async () => {
    const r = await readDelimitedWorkoutFile(makeFile("plan.xlsx", "not a workbook"));
    return r.status === "HOLD" && r.preview === null;
  }],
  ["size limit enforced before file read", async () => {
    let read = false;
    const r = await readDelimitedWorkoutFile({ name: "large.csv", size: BFitImportLimits.maxBytes + 1,
      async arrayBuffer() { read = true; return new ArrayBuffer(0); } });
    return r.status === "HOLD" && !read;
  }],
  ["invalid UTF-8 is held without replacement decoding", async () => {
    const r = await readDelimitedWorkoutFile({ name: "bad.csv", size: 2,
      async arrayBuffer() { return new Uint8Array([0xc3, 0x28]).buffer; } });
    return r.status === "HOLD";
  }],
  ["changed file size is held", async () => {
    const r = await readDelimitedWorkoutFile({ name: "changed.csv", size: 3,
      async arrayBuffer() { return new Uint8Array([1,2]).buffer; } });
    return r.status === "HOLD";
  }],
  ["no persistence or execution authority is exposed", async () => {
    const r = await readDelimitedWorkoutFile(makeFile("plan.csv",
      "id,day,session,exercise,sets,reps\na,Monday,AM,squat,3,5"));
    return r.authority === "none" && r.saveAuthorized === false && r.executionAuthorized === false;
  }]
];
const results = [];
for (const [name, test] of rows) {
  try { results.push({ name, pass: !!(await test()) }); }
  catch (error) { results.push({ name, pass: false, error: String(error) }); }
}
console.log(JSON.stringify({ limits: BFitImportLimits, results }, null, 2));
if (results.some(x => !x.pass)) process.exitCode = 1;
