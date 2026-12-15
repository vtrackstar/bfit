// Guard the current private candidate's diagnostic-only boundary.
// This test deliberately fails if a fixture is mislabeled as production-ready.
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import {resolve} from "node:path";
const root=resolve("artifacts/athlete-first-package/candidate");
const read=path=>{const full=resolve(root,path);assert(existsSync(full),"missing candidate file: "+path);return readFileSync(full,"utf8");};
const manifest=JSON.parse(read("app/source-manifest.json"));
assert.equal(manifest.scope,"fictional local-first candidate only","candidate remains a private candidate, not a public release");
assert.equal(manifest.releaseAdmission,false,"fixture candidate cannot claim release admission");
const authority=read("runtime/common-transaction.fixture.mjs");
assert.match(authority,/const\s+REHEARSAL\s*=\s*true\s*;/,"diagnostic authority must remain in rehearsal");
assert.match(authority,/const\s+PUBLIC_WRITE_ADMITTED\s*=\s*false\s*;/,"public writes must remain unadmitted");
assert.match(authority,/trainingAuthorized:result\\.ok&&!quarantined/,"successful local writes must report their actual result");
assert.match(authority,/restoreAuthorized:false/,"fixture must never authorize restore");
assert.match(authority,/releaseAdmission:false/,"fixture must never grant release admission");
const shell=read("app/shell.mjs");
assert.match(shell,/common-transaction\.fixture\.mjs/,"shell must disclose its fixture dependency");
assert.match(shell,/admitFreshFixture/,"fresh initialization must use the guest authority");\nassert.match(authority,/bfit-guest-records-v1/,"guest records must use a new database namespace");\nassert.doesNotMatch(authority,/localStorage|scanLegacy|legacyEpoch|BASELINE/,"guest authority must not inspect or change old QA browser storage");\nassert.match(authority,/kind:"fresh-local"/,"fresh guest database must carry a local admission record");
assert.doesNotMatch(shell,/existingRecordsDeclaration|starting fresh/i,"guest setup must not ask users to declare QA history");
const dashboard=read("app/training-dashboard.mjs");
assert.match(dashboard,/common-transaction\.fixture\.mjs/,"dashboard must disclose fixture reads");
const routines=read("runtime/routine-transaction-runtime.mjs");
assert.match(routines,/common-transaction\.fixture\.mjs/,"routine controllers must disclose fixture writes");
const nutrition=read("nutrition/full-session-preview.mjs");
assert.match(nutrition,/common-transaction\.fixture\.mjs/,"Nutrition must disclose fixture storage");
console.log(JSON.stringify({checks:16,scope:manifest.scope,releaseAdmission:manifest.releaseAdmission,productionWrites:false,productionRestore:false,scopeNote:"candidate is diagnostic only; this guard is not a production admission test"}));
