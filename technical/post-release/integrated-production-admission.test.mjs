import assert from "node:assert/strict";
import {evaluateAdmission,APPROVED_CANDIDATE} from "./integrated-production-admission.mjs";
const h=c=>c.repeat(64),commit="a".repeat(40);
const baseline="11111111-1111-4111-8111-111111111111",deployed="22222222-2222-4222-8222-222222222222";
const pin={uxPassed:true,firstUsePassed:true,offlinePassed:true,normal:{seal:h("a"),cohort:h("b")},recovery:{seal:h("c"),cohort:h("d")},baseline:{seal:h("e"),version:baseline}};
const valid={event:"workflow_dispatch",repository:"vtrackstar/bfit",ref:"refs/heads/main",actor:"vtrackstar",triggeringActor:"vtrackstar",expectedMain:commit,checkoutSha:commit,remoteMain:commit,sourceMerged:true,sourceParity:true,evidenceVerified:true,productionLayoutVerified:true,protectedEnvironmentReviewers:true,mode:"normal",candidateSeal:pin.normal.seal,confirmation:"DEPLOY-BFIT-GUEST-BETA",deviceDecision:"physical-device-accepted",expectedVersion:baseline,liveVersion:baseline,liveTrafficPercent:100,liveVersionCount:1,liveSeal:pin.baseline.seal,liveBindingsVerified:true};
assert.equal(APPROVED_CANDIDATE,null);
assert.throws(()=>evaluateAdmission(valid),/No integrated candidate/);
const result=evaluateAdmission(valid,pin);
assert.equal(result.releaseAdmission,"pending-protected-environment");
assert.equal(result.automaticLegacyRollback,false);
assert.equal(result.physicalDeviceAcceptance,true);
assert.equal(result.candidateSeal,pin.normal.seal);
const deferred=evaluateAdmission({...valid,deviceDecision:"owner-approved-closed-beta-device-checks-after-release"},pin);
assert.equal(deferred.physicalDeviceAcceptance,false);
const recovery={...valid,mode:"recovery",candidateSeal:pin.recovery.seal,confirmation:"RECOVER-BFIT-GUEST-BETA",expectedVersion:deployed,liveVersion:deployed,liveSeal:pin.normal.seal};
assert.equal(evaluateAdmission(recovery,pin).candidateSeal,pin.recovery.seal);
const failures=[
 {event:"pull_request"},{repository:"another/repo"},{ref:"refs/heads/review"},{actor:"other"},{triggeringActor:"other"},
 {expectedMain:"b".repeat(40)},{checkoutSha:"b".repeat(40)},{remoteMain:"b".repeat(40)},
 {sourceMerged:false},{sourceParity:false},{evidenceVerified:false},{productionLayoutVerified:false},{protectedEnvironmentReviewers:false},
 {mode:"unknown"},{candidateSeal:pin.recovery.seal},{confirmation:"RECOVER-BFIT-GUEST-BETA"},
 {deviceDecision:"not-reviewed"},{expectedVersion:"invalid"},{liveVersion:deployed},{liveTrafficPercent:99},
 {liveVersionCount:2},{liveSeal:pin.normal.seal},{liveBindingsVerified:false}
];
for(const bad of failures)assert.throws(()=>evaluateAdmission({...valid,...bad},pin),JSON.stringify(bad));
for(const key of ["uxPassed","firstUsePassed","offlinePassed"])assert.throws(()=>evaluateAdmission(valid,{...pin,[key]:false}));
for(const bad of [{confirmation:"DEPLOY-BFIT-GUEST-BETA"},{liveSeal:pin.baseline.seal},{expectedVersion:baseline,liveVersion:baseline},{candidateSeal:pin.normal.seal}])assert.throws(()=>evaluateAdmission({...recovery,...bad},pin));
console.log("BFIT_INTEGRATED_ADMISSION_CONTRACT_PASS",JSON.stringify({negativeCases:failures.length+8,normal:true,recovery:true,deviceDeferralExplicit:true,defaultAdmissionClosed:true,deploy:false}));
