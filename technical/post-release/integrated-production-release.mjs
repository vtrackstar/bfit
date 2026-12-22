// Production admission inputs are derived from verified receipts and live provider
// observations; only the explicit owner inputs are supplied through dispatch.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {PINS,verifyRetainedEvidence} from "./integrated-release-evidence.mjs";
import {evaluateAdmission,APPROVED_CANDIDATE} from "./integrated-production-admission.mjs";
const read=p=>JSON.parse(readFileSync(p,"utf8"));
const e=process.env,mode=e.BFIT_MODE;
assert(["normal","recovery"].includes(mode));
assert(APPROVED_CANDIDATE,"Candidate admission remains locked until final owner review");
const pin=APPROVED_CANDIDATE;
assert.equal(pin.normal.seal,PINS.normal.seal);assert.equal(pin.recovery.seal,PINS.recovery.seal);
const evidence=verifyRetainedEvidence(read("integrated-evidence-input.json"));
const layout=read("local-beta-host/production-layout-review.json"),host=read("layout-evidence/production-host-readback.json");
assert.equal(layout.mode,mode);assert.equal(layout.targetWorker,"bfit-app");assert.equal(layout.candidateSeal,PINS[mode].seal);
assert.equal(host.mode,mode);assert.equal(host.candidateSeal,layout.candidateSeal);
for(const key of ["inventoryVerified","securityHeaders","apiDenied","encodedApiDenied","missingRoute404"])assert.equal(host[key],true,key);
assert.equal(host.deploy,false);assert.equal(host.releaseAdmission,false);
const live=read("integrated-live-baseline.json");assert.equal(live.mode,mode);assert.equal(live.inventoryVerified,true);
const deployment=read("provider-deployment.json").result.deployments[0];
const settings=read("provider-settings.json").result;
assert.equal(settings.compatibility_date,"2026-12-08");
assert.deepEqual(settings.bindings.map(({name,type})=>({name,type})).sort((a,b)=>a.name.localeCompare(b.name)),[{name:"ASSETS",type:"assets"},{name:"BFIT_CUSTOMER_PUBLISHABLE_KEY",type:"secret_text"},{name:"BFIT_PROXY_SECRET",type:"secret_text"}].sort((a,b)=>a.name.localeCompare(b.name)));
const env=read("production-environment.json");assert.equal(env.name,"production");
const result=evaluateAdmission({
 event:e.GITHUB_EVENT_NAME,repository:e.GITHUB_REPOSITORY,ref:e.GITHUB_REF,actor:e.GITHUB_ACTOR,triggeringActor:e.GITHUB_TRIGGERING_ACTOR,
 expectedMain:e.BFIT_EXPECTED_MAIN,checkoutSha:e.GITHUB_SHA,remoteMain:e.BFIT_REMOTE_MAIN,
 sourceMerged:e.BFIT_SOURCE_MERGED==="true",sourceParity:e.BFIT_SOURCE_PARITY==="true",evidenceVerified:evidence.evidenceVerified,
 productionLayoutVerified:true,protectedEnvironmentReviewers:env.protection_rules.some(x=>x.type==="required_reviewers"&&x.reviewers.length>0),
 mode,candidateSeal:e.BFIT_CANDIDATE_SEAL,confirmation:e.BFIT_CONFIRMATION,deviceDecision:e.BFIT_DEVICE_DECISION,
 expectedVersion:e.BFIT_EXPECTED_VERSION,liveVersion:deployment.versions[0].version_id,liveTrafficPercent:deployment.versions[0].percentage,liveVersionCount:deployment.versions.length,liveSeal:live.liveSeal,liveBindingsVerified:true
});
writeFileSync("integrated-production-admission.json",JSON.stringify(result,null,2)+"\n");
console.log("BFIT_INTEGRATED_PRODUCTION_ADMISSION_PASS",JSON.stringify(result));
