// Contract test for the exact captured guest source and private transform boundary.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

const root = resolve(process.argv[2] ?? "");
assert(root !== process.cwd(), "Pass the extracted current-guest source directory.");
const safePath = path => {
  assert.equal(typeof path, "string");
  assert(!isAbsolute(path), "Captured inventory paths must be relative.");
  const target = resolve(root, path);
  const rel = relative(root, target);
  assert(rel && rel !== ".." && !rel.startsWith(".." + sep),
    `Captured inventory path escapes its package: ${path}`);
  return target;
};
const read = path => readFileSync(safePath(path));
const inventory = JSON.parse(read("app/package-inventory.json"));
const sourceManifest = JSON.parse(read("app/source-manifest.json"));

assert.equal(inventory.releaseAdmission, false, "Captured package must remain non-release-admitted.");
assert.equal(sourceManifest.releaseAdmission, false, "Captured source manifest must remain non-release-admitted.");
assert.equal(inventory.entries.length, inventory.stats.files);

let bytes = 0;
const seenPaths = new Set();
for (const entry of inventory.entries) {
  assert(!seenPaths.has(entry.path), `Duplicate captured inventory path: ${entry.path}`);
  seenPaths.add(entry.path);
  const content = read(entry.path);
  assert.equal(content.byteLength, entry.bytes, `Captured file size changed: ${entry.path}`);
  assert.equal(createHash("sha256").update(content).digest("hex"), entry.sha256,
    `Captured file hash changed: ${entry.path}`);
  bytes += content.byteLength;
}
assert.equal(seenPaths.size, inventory.entries.length, "Captured package inventory paths must be unique.");
assert.equal(bytes, inventory.stats.bytes, "Captured package byte total differs from its seal.");

const { validateFixtureSnapshot } = await import(
  pathToFileURL(resolve(root, "runtime/common-transaction.fixture.mjs")).href
);
const emptyRows = JSON.parse(read("app/empty-records.json").toString("utf8"));
const snapshot = rows => ({ schema: 1, revision: 0, quarantined: false, rows });
assert.equal(validateFixtureSnapshot(snapshot(emptyRows)).rows.length, emptyRows.length,
  "The captured fresh guide seed must remain valid.");

const guideKeys = [
  "bfit-first-pushup-v1", "bfit-first-pullup-v1", "bfit-first-pistol-squat-v1",
  "bfit-first-5k-dev-v1", "bfit-glutes-v1", "bfit-mobility-draft-v1",
  "bfit.conditioning.public.v1", "bfit-50plus-v1", "bfit-weekend-warrior-v1"
];
const legacy = new Map(emptyRows);
for (const key of guideKeys) if (!legacy.has(key)) legacy.set(key, "{}");
legacy.set("bfit-safety-v1:ci-contract", "{}");
legacy.set("bfit-fixture-receipt:ci-contract", "{}");
const nutrition = await import(pathToFileURL(resolve(root, "nutrition/nutrition-local-adapter.mjs")).href);
legacy.set("bfit-nutrition-v1:ci-owner",
  nutrition.encodeBundle(nutrition.emptyBundle("ci-owner"), "ci-owner"));
const legacyRows = [...legacy];
assert.equal(validateFixtureSnapshot(snapshot(legacyRows)).rows.length, legacyRows.length,
  "All captured legacy guide, safety, receipt and valid nutrition row families must remain admitted.");

for (const key of ["bfit-personal-programs-v1", "bfit-personal-session-history-v1"]) {
  assert.throws(
    () => validateFixtureSnapshot(snapshot([...legacyRows, [key, "{}"]])),
    undefined,
    `Captured guest authority unexpectedly admitted ${key}`
  );
}

const admissionPolicy = await import(
  pathToFileURL(resolve(root, "runtime/active-authority-admission-policy.mjs")).href
);
const freshReview = admissionPolicy.reviewFreshAdmission({
  confirmed: true,
  existingRecordsDeclaration: "no-known-previous-bfit-training",
  destinationObservation: "a".repeat(64)
});
assert.equal(freshReview.status, "fresh-candidate-only");
for (const field of ["trainingAuthorized", "restoreAuthorized", "releaseAdmission", "productionWrites", "completeHistoryProven"]) {
  assert.equal(freshReview[field], false, `Fresh admission review must not grant ${field}.`);
}
const incompleteImportReview = admissionPolicy.reviewImportAdmission();
assert.equal(incompleteImportReview.status, "review-required");
for (const field of ["trainingAuthorized", "restoreAuthorized", "releaseAdmission", "productionWrites", "completeHistoryProven"]) {
  assert.equal(incompleteImportReview[field], false, `Incomplete import review must not grant ${field}.`);
}

const readModel = read("app/training-read-model.mjs").toString("utf8");
assert(readModel.includes("trainingAuthorized:false"),
  "The captured read model must not grant training write authority.");
assert(!readModel.includes("bfit-personal-programs-v1") &&
  !readModel.includes("bfit-personal-session-history-v1"),
  "The captured guide dashboard must not be silently rewritten as a Personal importer model.");

const candidatePath = process.argv[3];
if (candidatePath) {
  const candidateRoot = resolve(candidatePath);
  const candidateRead = path => readFileSync(resolve(candidateRoot, path));
  const review = JSON.parse(candidateRead("review.json").toString("utf8"));
  const candidateInventoryBytes = candidateRead("candidate/app/package-inventory.json");
  const candidateInventory = JSON.parse(candidateInventoryBytes.toString("utf8"));
  const candidateAuthority = candidateRead("candidate/runtime/guest-record-authority.mjs").toString("utf8");
  assert.equal(review.kind, "private-personal-import-candidate");
  assert.equal(review.releaseAdmission, false);
  assert.equal(review.deploy, false);
  assert.equal(review.accountSync, false);
  assert.equal(review.paidEntitlements, false);
  assert.equal(candidateInventory.releaseAdmission, false);
  assert.equal(createHash("sha256").update(candidateInventoryBytes).digest("hex"), review.candidateSeal,
    "Private candidate inventory does not match its seal.");
  for (const path of ["app/import.html", "app/programs.html", "shared/workout-import/personal-store-adapter-candidate.mjs"]) {
    assert(candidateInventory.entries.some(entry => entry.path === path),
      `Private candidate is missing expected file: ${path}`);
  }
  for (const key of ["bfit-personal-programs-v1", "bfit-personal-session-history-v1"]) {
    assert(candidateAuthority.includes(key), `Private candidate authority transform is missing ${key}`);
  }
  assert(candidateAuthority.includes('db.transaction(STORE, "readwrite", { durability: "strict" })'),
    "Candidate must use the independent strict IndexedDB authority.");
  assert(candidateAuthority.includes("Guest authority same-transaction readback failed"),
    "Candidate must verify same-transaction readback.");
  assert(!candidateAuthority.includes("common-transaction.fixture.mjs"),
    "Production authority must not import the diagnostic fixture.");
  assert.equal(candidateAuthority, read("runtime/guest-record-authority.mjs").toString("utf8"),
    "UI-only candidate must preserve the exact captured guest authority.");
  assert(!review.changed.some(entry => entry.path === "runtime/guest-record-authority.mjs"),
    "UI-only candidate must not rewrite the production-owned authority.");
}

console.log("CAPTURED_GUEST_AUTHORITY_CONTRACT " + JSON.stringify({
  files: inventory.entries.length,
  bytes,
  releaseAdmission: false,
  freshGuideSeedAccepted: true,
  legacyGuideSafetyReceiptAndNutritionRowsAccepted: true,
  personalProgramKeyRejected: true,
  personalSessionHistoryKeyRejected: true,
  dashboardRemainsGuideSpecific: true,
  privateCandidateSealedAndNonDeployable: Boolean(candidatePath)
}));
