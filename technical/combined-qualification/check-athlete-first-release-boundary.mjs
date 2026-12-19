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
for(const token of ["const DB=\"bfit-guest-records-v1\"","const REHEARSAL=false;","const PUBLIC_WRITE_ADMITTED=true;","trainingAuthorized:result.ok&&!quarantined","restoreAuthorized:false","releaseAdmission:false",'kind:"fresh-local"'])assert(authority.includes(token),"missing guest authority contract: "+token);
assert(!/localStorage|scanLegacy|legacyEpoch|BASELINE/.test(authority),"guest authority must not inspect or modify old QA browser storage");
const shell=read("app/shell.mjs");
for(const token of ["admitFreshFixture","Export my BFit records"])assert(shell.includes(token),"missing guest shell behavior: "+token);
for(const token of ["existingRecordsDeclaration","starting fresh","Found older BFit training records"])assert(!shell.toLowerCase().includes(token.toLowerCase()),"obsolete QA migration UI remains: "+token);
for(const path of ["app/training-dashboard.mjs","runtime/routine-transaction-runtime.mjs","nutrition/full-session-preview.mjs"])assert(read(path).includes("guest-record-authority.mjs"),"production guest authority dependency missing: "+path);\nconst productionAuthority=read("runtime/guest-record-authority.mjs");\nassert(productionAuthority.includes("createGuestAuthoritySnapshotValidator")&&productionAuthority.includes("mutateFixture")&&productionAuthority.includes("inspectFixture"),"production guest authority contract missing");\nassert(!productionAuthority.includes("common-transaction.fixture.mjs"),"production authority must not depend on diagnostic fixture");
console.log(JSON.stringify({checks:15,localGuestWrites:true,oldQAScan:false,restore:false,releaseAdmission:false}));
