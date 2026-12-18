import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(".github/bfit-private-app/transfer.html", "utf8");
const script = readFileSync(".github/bfit-private-app/transfer.mjs", "utf8");
const library = readFileSync(".github/bfit-private-app/programs.html", "utf8");
const builder = readFileSync("technical/combined-qualification/build-personal-import-private-package.mjs", "utf8");
const workflow = readFileSync(".github/workflows/bfit-workout-import-foundation.yml", "utf8");

for (const id of [
  "transfer-file", "review-transfer", "review-panel", "movement-review",
  "recipient-acceptance", "prepare-transfer", "save-panel", "save-transfer", "status"
]) assert.match(html, new RegExp('id="' + id + '"'), "recipient page is missing " + id);

assert.match(html, /accept="\.bfitprogram,application\/vnd\.bfit\.program\+json"/);
assert.match(html, /not proof of purchase or an authenticated account assignment/);
assert.match(html, /Nothing is saved until you press Save/);

assert.match(script, /readRecipientTransferFile/);
assert.match(script, /decodeRecipientTransferPackage/);
assert.match(script, /prepareRecipientTransferFileForPersonalImport/);
assert.match(script, /recipientAccepted:true/);
assert.match(script, /executionMetricBySourceRow/);
assert.match(script, /savePreparedBrowserPersonalImport/);
assert.match(script, /inspectAuthority/);
assert.match(script, /mutateAuthority/);
assert.match(script, /The transfer file itself cannot verify your identity or purchase/);

assert.match(library, /href="\.\/transfer\.html"/);
for (const path of [
  "app/transfer.html", "app/transfer.mjs",
  "shared/workout-import/program-lifecycle-candidate.mjs",
  "shared/workout-import/recipient-transfer-personal-adapter.mjs",
  "shared/workout-import/recipient-transfer-browser.mjs"
]) assert.match(builder, new RegExp(path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
assert.match(workflow, /node --check \.github\/bfit-private-app\/transfer\.mjs/);

console.log("Recipient transfer page structure, consent, explicit save, package inclusion and CI wiring passed.");
