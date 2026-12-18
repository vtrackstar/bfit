import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html=readFileSync(".github/bfit-private-app/import.html","utf8");
const script=readFileSync(".github/bfit-private-app/import.mjs","utf8");
const workflow=readFileSync(".github/workflows/bfit-workout-import-foundation.yml","utf8");
const builder=readFileSync("technical/combined-qualification/build-personal-import-private-package.mjs","utf8");

for(const id of ["coach-reference","recipient-reference","review-revision","compatibility-reviewed","holds-resolved","recipient-content-reviewed","source-privacy-reviewed","export-transfer"])
  assert.match(html,new RegExp('id="'+id+'"'),"Coach export is missing "+id);
assert.match(html,/file for you to send manually/);
assert.match(html,/not verified identities or proof of payment/);
assert.match(html,/does not verify payment/);
assert.match(script,/createApprovedProgramRelease/);
assert.match(script,/createRecipientTransferPackage/);
assert.match(script,/prepareRecipientTransferDownload/);
assert.match(script,/downloadRecipientTransfer/);
assert.match(script,/nativeCompatibilityReviewed:byId\("compatibility-reviewed"\)\.checked/);
assert.match(script,/heldItemsResolved:byId\("holds-resolved"\)\.checked/);
assert.match(script,/recipientContentReviewed:byId\("recipient-content-reviewed"\)\.checked/);
assert.match(script,/sourceContentPrivacyReviewed:byId\("source-privacy-reviewed"\)\.checked/);
assert.match(script,/currentPrepared\.candidate/);
assert.match(script,/assignmentRef="assignment_"\+crypto\.randomUUID\(\)/);
assert.match(script,/does not authenticate either person or assign an online account/);
assert.match(builder,/app\/import\.html/);
assert.match(builder,/app\/import\.mjs/);
assert.match(workflow,/node --check \.github\/bfit-private-app\/import\.mjs/);
console.log("Coach export UI, explicit review/privacy attestations, manual-download boundary, private package inclusion and CI syntax gate passed.");
