// Verify the private candidate uses a clean, origin-scoped local guest authority.
// This is not public release admission and never authorizes cloud sync or restore.
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import {resolve} from "node:path";
const root=resolve("artifacts/athlete-first-package/candidate");
const read=path=>{const full=resolve(root,path);assert(existsSync(full),"missing candidate file: "+path);return readFileSync(full,"utf8");};
const manifest=JSON.parse(read("app/source-manifest.json"));
assert.equal(manifest.releaseAdmission,false,"private candidate cannot claim public release admission");
const authority=read("runtime/common-transaction.fixture.mjs");
assert.match(authority,/const\\s+REHEARSAL\\s*=\\s*false\\s*;/,"candidate must use the guest authority, not rehearsal mode");
assert.match(authority,/const\\s+PUBLIC_WRITE_ADMITTED\\s*=\\s*true\\s*;/,"local guest writes must be enabled in this private candidate");
assert.match(authority,/trainingAuthorized:result\\.ok&&!quarantined/,"successful local writes must report their actual result");
assert.match(authority,/restoreAuthorized:false/,"restore must remain disabled");
assert.match(authority,/releaseAdmission:false/,"public release admission must remain false");
assert.match(authority,/bfit-guest-records-v1/,"guest records must use a new database namespace");
assert.doesNotMatch(authority,/localStorage|scanLegacy|legacyEpoch|BASELINE/,"guest authority must not inspect or modify old QA browser storage");
assert.match(authority,/kind:"fresh-local"/,"fresh guest database must carry a local admission record");
const shell=read("app/shell.mjs");
assert.match(shell,/admitFreshFixture/,"fresh initialization must use the guest authority");
assert.doesNotMatch(shell,/existingRecordsDeclaration|starting fresh/i,"guest setup must not ask users to declare QA history");
assert.doesNotMatch(shell,/Found older BFit training records/,"old QA migration workflow must be absent");
assert.match(shell,/Export my BFit records/,"guest must be able to export local records");
for(const path of ["app/training-dashboard.mjs","runtime/routine-transaction-runtime.mjs","nutrition/full-session-preview.mjs"])assert.match(read(path),/common-transaction\\.fixture\\.mjs/,"shared authority dependency missing: "+path);
console.log(JSON.stringify({checks:15,localGuestWrites:true,oldQAScan:false,restore:false,releaseAdmission:false}));
