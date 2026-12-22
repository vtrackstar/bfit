import test from "node:test";
import assert from "node:assert/strict";
import {PIN,verifyLibraryEvidence} from "./library-discovery-evidence.mjs";
const now=Date.parse("2026-12-22T20:00:00Z");
const fixture=()=>({
 run:{id:PIN.run,head_sha:PIN.source,head_repository:{full_name:"vtrackstar/bfit"},event:"pull_request",status:"completed",conclusion:"success"},
 artifact:{id:PIN.artifact,name:"exercise-library-app-preflight",digest:PIN.digest,expired:false,expires_at:PIN.expires,workflow_run:{id:PIN.run,head_sha:PIN.source}},
 review:{parentSeal:PIN.parent,candidateSeal:PIN.candidate,stats:{files:236},cohort:{bytes:4496973,entries:Array.from({length:181},(_,i)=>({path:"fixture/"+i}))},changed:["exercise-library/app.js","exercise-library/index.html","install-worker.js","install/download-info.json"],releaseAdmission:false,deploy:false},
 browsers:[{browser:"chromium",upgrade:false,checks:50},{browser:"chromium",upgrade:true,checks:28},{browser:"webkit",upgrade:false,checks:50},{browser:"webkit",upgrade:true,checks:28}],
 host:{candidateSeal:PIN.candidate,parentSeal:PIN.parent,files:236,offlineAssets:181,releaseAdmission:false,deploy:false}
});
test("valid synthetic metadata remains review only",()=>assert.deepEqual(verifyLibraryEvidence(fixture(),now),{evidenceVerified:true,releaseAdmission:false,deploy:false}));
const cases={
 "wrong source":x=>x.run.head_sha="wrong",
 "failed workflow":x=>x.run.conclusion="failure",
 "foreign repo":x=>x.run.head_repository.full_name="foreign/repo",
 "wrong artifact":x=>x.artifact.id++,
 "tampered digest":x=>x.artifact.digest="wrong",
 "expired artifact":x=>x.artifact.expired=true,
 "wrong parent":x=>x.review.parentSeal="wrong",
 "wrong candidate":x=>x.review.candidateSeal="wrong",
 "extra asset":x=>x.review.changed.push("app/shell.mjs"),
 "duplicate path":x=>x.review.cohort.entries[1]=x.review.cohort.entries[0],
 "wrong offline size":x=>x.review.cohort.bytes++,
 "missing browser":x=>x.browsers.pop(),
 "duplicate browser":x=>x.browsers[1]=x.browsers[0],
 "missing assertion":x=>x.browsers[0].checks--,
 "candidate admits deployment":x=>x.review.deploy=true,
 "host admits release":x=>x.host.releaseAdmission=true,
 "wrong host seal":x=>x.host.candidateSeal="wrong"
};
for(const [name,mutate] of Object.entries(cases))test(name,()=>{const f=fixture();mutate(f);assert.throws(()=>verifyLibraryEvidence(f,now));});
test("expired clock",()=>assert.throws(()=>verifyLibraryEvidence(fixture(),Date.parse(PIN.expires))));
