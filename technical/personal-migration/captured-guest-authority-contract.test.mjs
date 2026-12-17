// Contract test for the exact captured guest source, before private transforms run.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = resolve(process.argv[2] ?? "");
assert(root !== process.cwd(), "Pass the extracted current-guest source directory.");
const read = path => readFileSync(resolve(root, path));
const inventory = JSON.parse(read("app/package-inventory.json"));
const sourceManifest = JSON.parse(read("app/source-manifest.json"));

assert.equal(inventory.releaseAdmission, false, "Captured package must remain non-release-admitted.");
assert.equal(sourceManifest.releaseAdmission, false, "Captured source manifest must remain non-release-admitted.");
assert.equal(inventory.entries.length, inventory.stats.files);

let bytes = 0;
for (const entry of inventory.entries) {
  const content = read(entry.path);
  assert.equal(content.byteLength, entry.bytes, `Captured file size changed: ${entry.path}`);
  assert.equal(createHash("sha256").update(content).digest("hex"), entry.sha256,
    `Captured file hash changed: ${entry.path}`);
  bytes += content.byteLength;
}
assert.equal(bytes, inventory.stats.bytes, "Captured package byte total differs from its seal.");

const { validateFixtureSnapshot } = await import(
  pathToFileURL(resolve(root, "runtime/common-transaction.fixture.mjs")).href
);
const emptyRows = JSON.parse(read("app/empty-records.json").toString("utf8"));
const snapshot = rows => ({ schema: 1, revision: 0, quarantined: false, rows });
assert.equal(validateFixtureSnapshot(snapshot(emptyRows)).rows.length, emptyRows.length,
  "The captured fresh guide seed must remain valid.");

for (const key of ["bfit-personal-programs-v1", "bfit-personal-session-history-v1"]) {
  assert.throws(
    () => validateFixtureSnapshot(snapshot([...emptyRows, [key, "{}"]])),
    undefined,
    `Captured guest authority unexpectedly admitted ${key}`
  );
}

const readModel = read("app/training-read-model.mjs").toString("utf8");
assert(readModel.includes("trainingAuthorized:false"),
  "The captured read model must not grant training write authority.");
assert(!readModel.includes("bfit-personal-programs-v1") &&
  !readModel.includes("bfit-personal-session-history-v1"),
  "The captured guide dashboard must not be silently rewritten as a Personal importer model.");

console.log("CAPTURED_GUEST_AUTHORITY_CONTRACT " + JSON.stringify({
  files: inventory.entries.length,
  bytes,
  releaseAdmission: false,
  freshGuideSeedAccepted: true,
  personalProgramKeyRejected: true,
  personalSessionHistoryKeyRejected: true,
  dashboardRemainsGuideSpecific: true
}));
