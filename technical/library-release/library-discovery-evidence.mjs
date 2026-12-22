// Read-only evidence validation. No deploy action, credentials or release permission.
import assert from "node:assert/strict";
export const PIN=Object.freeze({
 source:"fdca1d638e619f805e7e5e9220616fc4f7db690f",
 run:51155234498, artifact:17585914937,
 digest:"sha256:5f3ff3587bd50f4b324141234f6d1ce1d972cd55e05ed30cc446bf98200e9d7a",
 expires:"2027-01-05T19:58:42Z",
 parent:"0e0f2291fdeb234b6e46ddb487737f01b29189709bd39d276667e4d19a3d12e6",
 candidate:"192848349d68f7e70696ddbb384af80ad32b1e6775da74418e9be24ffe399cca",
 version:"b019ee97-33d7-449f-b55a-db23403d2f7e"
});
const changed=["exercise-library/app.js","exercise-library/index.html","install-worker.js","install/download-info.json"].sort();
export function verifyLibraryEvidence({run,artifact,review,browsers,host},now=Date.now()){
 assert(Number.isFinite(now)&&now<Date.parse(PIN.expires),"Evidence expired");
 assert.equal(run.id,PIN.run);assert.equal(run.head_sha,PIN.source);
 assert.equal(run.head_repository.full_name,"vtrackstar/bfit");
 assert.equal(run.event,"pull_request");assert.equal(run.status,"completed");assert.equal(run.conclusion,"success");
 assert.equal(artifact.id,PIN.artifact);assert.equal(artifact.name,"exercise-library-app-preflight");
 assert.equal(artifact.digest,PIN.digest);assert.equal(artifact.expired,false);
 assert.equal(artifact.expires_at,PIN.expires);assert.equal(artifact.workflow_run.id,PIN.run);assert.equal(artifact.workflow_run.head_sha,PIN.source);
 assert.equal(review.parentSeal,PIN.parent);assert.equal(review.candidateSeal,PIN.candidate);
 assert.equal(review.stats.files,236);assert.equal(review.cohort.entries.length,181);assert.equal(review.cohort.bytes,4496973);
 assert.equal(new Set(review.cohort.entries.map(x=>x.path)).size,181);
 assert.deepEqual(review.changed.map(x=>typeof x==="string"?x:x.path).sort(),changed);
 assert.equal(review.releaseAdmission,false);assert.equal(review.deploy,false);
 assert.equal(browsers.length,4);
 const actual=browsers.map(x=>[x.browser,x.upgrade,x.checks]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
 const expected=[["chromium",false,50],["chromium",true,28],["webkit",false,50],["webkit",true,28]].sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
 assert.deepEqual(actual,expected);
 assert.equal(host.candidateSeal,PIN.candidate);assert.equal(host.parentSeal,PIN.parent);
 assert.equal(host.files,236);assert.equal(host.offlineAssets,181);assert.equal(host.releaseAdmission,false);assert.equal(host.deploy,false);
 return Object.freeze({evidenceVerified:true,releaseAdmission:false,deploy:false});
}
