import assert from "node:assert/strict";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";

const temp = mkdtempSync(join(tmpdir(), "bfit-production-authority-"));
try {
  const archive = join(process.cwd(), "bfit-current-guest-source.zip");
  assert(existsSync(archive), "captured guest source archive must be present before authority validation");
  execFileSync("python3", ["-c", "import sys,zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])", archive, temp]);
  mkdirSync(join(temp, "runtime"), { recursive: true });
  mkdirSync(join(temp, "technical", "workout-import"), { recursive: true });
  copyFileSync(join(process.cwd(), "runtime", "guest-record-authority.mjs"), join(temp, "runtime", "guest-record-authority.mjs"));
  copyFileSync(join(process.cwd(), "technical", "workout-import", "personal-records.mjs"), join(temp, "technical", "workout-import", "personal-records.mjs"));
  copyFileSync(join(process.cwd(), "technical", "workout-import", "workout-engine-execution-candidate.mjs"), join(temp, "technical", "workout-import", "workout-engine-execution-candidate.mjs"));
  copyFileSync(join(process.cwd(), "technical", "workout-import", "workout-engine-contract.mjs"), join(temp, "technical", "workout-import", "workout-engine-contract.mjs"));
  copyFileSync(join(process.cwd(), "technical", "workout-import", "guest-authority-snapshot-validator.mjs"), join(temp, "technical", "workout-import", "guest-authority-snapshot-validator.mjs"));
  globalThis.isSecureContext = true;
  globalThis.location = { origin: "https://bfit-app.trainwithbfit.workers.dev", pathname: "/bfit/app/test.html" };
  globalThis.BFitSafetyLedger = createRequire(import.meta.url)(join(temp, "shared", "safety-ledger.js"));
  const { validateGuestSnapshot, projectGuestShellRows } = await import(pathToFileURL(join(temp, "runtime", "guest-record-authority.mjs")).href);

  const authoritySource = readFileSync(join(process.cwd(), "runtime", "guest-record-authority.mjs"), "utf8");
  assert(authoritySource.includes("new Proxy(store"), "all authority writes must be tracked for transaction readback");
  assert(authoritySource.includes("Guest authority same-transaction readback failed"), "snapshot and sidecars must be read back before commit");
  assert(authoritySource.includes("[ADMISSION, expectedWrites.has(ADMISSION) ? expectedWrites.get(ADMISSION) : admission]"), "admission sidecar must be read back in the same transaction");
  assert(authoritySource.includes("[CONFLICT, expectedWrites.has(CONFLICT) ? expectedWrites.get(CONFLICT) : conflict]"), "external-conflict sidecar must be read back in the same transaction");
  assert(authoritySource.includes('!key.startsWith("bfit-safety-v1:") || map.has(key)'), "stale Safety writes must be new Safety rows only");
  assert(authoritySource.includes('if (allowStaleSafety) fail("Safety ledger events are append-only")'), "stale Safety mode must reject deletion");
  assert(authoritySource.includes("Preserve the last validated rows"), "failed mutations must roll back staged partial rows before quarantine");

  const program = {
    schema: 1, id: "program_0001", name: "Test Plan",
    createdAt: "2026-12-17T12:00:00.000Z", updatedAt: "2026-12-17T12:00:00.000Z",
    source: { kind: "manual", sourceRowCount: 1 },
    sessions: [{
      id: "session_01", order: 0,
      sourceContext: { phase: null, week: null, day: null, date: null },
      sourceSessionLabel: "Monday", dayType: "training",
      sourceRows: [{ sourceRow: 2, sourceId: null, cells: [], dayType: "training" }],
      movements: [{
        id: "movement_01", sourceRow: 2, order: 0, name: "Squat", sourceMetric: null,
        executionMetric: "repetitions",
        target: { sets: { min: 3, max: 3 }, reps: { min: 5, max: 5 }, metric: "repetitions", rest: null, tempo: null, load: null, loadBasis: null, sideBasis: null }
      }]
    }]
  };
  const programs = { schema: 1, programs: [program] };
  const history = { schema: 1, attempts: [] };
  const rows = [
    ["bfit-first-pushup-v1", `{"version":1,"profile":null,"plan":{"targets":[5,5,5],"top":0,"loweringStreak":0,"check":false,"paused":false,"milestone":false},"history":[],"draft":null}`],
    ["bfit-safety-v1:hold:abcdefghijklmnop", JSON.stringify({ version: 1, id: "abcdefghijklmnop", source: "first-push-up", scope: "local", day: "2026-12-17" })],
    ["bfit-personal-session-history-v1", JSON.stringify(history)],
    ["bfit-personal-programs-v1", JSON.stringify(programs)],
    ["bfit-fixture-cutover-baseline-v1", JSON.stringify({ version: 1, sha256: "a".repeat(64) })],
    ["bfit-fixture-receipt:00000000-0000-4000-8000-000000000001", JSON.stringify({ id: "00000000-0000-4000-8000-000000000001", action: "test", revision: 1 })]
  ];
  const snapshot = { schema: 1, revision: 7, quarantined: false, rows };

  assert.equal(validateGuestSnapshot(snapshot), snapshot, "valid snapshot with guide, safety, legacy receipt and Personal rows is admitted");
  const projection = projectGuestShellRows(snapshot);
  assert.equal(projection.revision, 7);
  assert(projection.rows.some(([key]) => key === "bfit-personal-programs-v1"));
  assert(projection.rows.some(([key]) => key === "bfit-personal-session-history-v1"));
  assert(projection.rows.some(([key]) => key.startsWith("bfit-safety-v1:")));
  assert(!projection.rows.some(([key]) => key === "bfit-fixture-cutover-baseline-v1"), "internal baseline markers stay out of the shell projection");

  assert.throws(() => validateGuestSnapshot({ ...snapshot, rows: [...rows, ["unrecognized-key", "{}"]] }), /Unknown, duplicate, or malformed authority row/);
  assert.throws(() => validateGuestSnapshot({ ...snapshot, rows: [...rows, rows[0]] }), /Unknown, duplicate, or malformed authority row/);
  assert.throws(() => validateGuestSnapshot({ ...snapshot, rows: rows.map(([key, value]) => key === "bfit-personal-programs-v1" ? [key, "{broken"] : [key, value]) }));
  assert.throws(() => validateGuestSnapshot({ ...snapshot, rows: rows.map(([key, value]) => key === "bfit-personal-session-history-v1" ? [key, JSON.stringify({ schema: 1, attempts: [{ id: "attempt_01", programId: "missing_01", sessionId: "missing_01", startedAt: "2026-12-17T12:00:00Z", completedAt: null, status: "active", entries: [], skipped: [], remainingMovementIds: [] }] })] : [key, value]) }), /unknown or non-training session/i);
  assert.throws(() => validateGuestSnapshot({ ...snapshot, rows: rows.map(([key, value]) => key === "bfit-fixture-receipt:00000000-0000-4000-8000-000000000001" ? [key, "not-json"] : [key, value]) }));

  console.log("PASS independent guest authority row validation: existing guide/safety rows, Personal rows, legacy receipts, shell projection and fail-closed malformed data");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
