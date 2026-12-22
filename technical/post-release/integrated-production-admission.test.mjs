import assert from "node:assert/strict";
import {evaluateAdmission,APPROVED_CANDIDATE} from "./integrated-production-admission.mjs";
const h=c=>c.repeat(64),commit="a".repeat(40);
const baseline="11111111-1111-4111-8111-111111111111",deployed="22222222-2222-4222-8222-222222222222";
const pin={uxPassed:true,firstUsePassed:true,offlinePassed:true,normal:{seal:h("a"),cohort:h("b")},recovery:{seal:h("c"),cohort:h("d")},baseline:{seal:h("e"),version:baseline}};
const valid={event:"workflow_dispatch",repository:"vtrackstar/bfit",ref:"refs/heads/main",actor:"vtrackstar",triggeringActor:"vtrackstar",expectedMain:commit,checkoutSha:commit,remoteMain:commit,sourceMerged:true,sourceParity:true,evidenceVerified:true,productionLayoutVerified:true,protectedEnvironmentReviewers:true,mode:"normal",candidateSeal:pin.normal.seal,confirmation:"DEPLOY-BFIT-GUEST-BETA",deviceDecision:"physical-device-accepted",expectedVersion:baseline,liveVersion:baseline,liveTrafficPercent:100,liveVersionCount:1,liveSeal:pin.baseline.seal,liveBindingsVerified:true};
assert.throws(()=>evaluateAdmission(valid,null),/No integrated candidate/);
assert.equal(APPROVED_CANDIDATE.qualifiedSource,"51d651da32369acb9da3b8910d708d47f731979b");
assert.equal(APPROVED_CANDIDATE.normal.seal,"0e0f2291fdeb234b6e46ddb487737f01b29189709bd39d276667e4d19a3d12e6");
assert.equal(APPROVED_CANDIDATE.recovery.seal,"d9c840124d49f40dfe7a6d1ef3b59d15965e7a3661275bce28ae0b610d4d7fb5");
const reviewed={...valid,candidateSeal:APPROVED_CANDIDATE.normal.seal,expectedVersion:APPROVED_CANDIDATE.baseline.version,liveVersion:APPROVED_CANDIDATE.baseline.version,liveSeal:APPROVED_CANDIDATE.baseline.seal,deviceDecision:APPROVED_CANDIDATE.ownerDeviceDecision};
assert.equal(evaluateAdmission(reviewed).physicalDeviceAcceptance,false);
assert.throws(()=>evaluateAdmission({...reviewed,confirmation:""}));
assert.throws(()=>evaluateAdmission({...reviewed,protectedEnvironmentReviewers:false}));
assert.throws(()=>evaluateAdmission({...reviewed,event:"push"}));
assert.throws(()=>evaluateAdmission(valid));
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
console.log("BFIT_INTEGRATED_ADMISSION_CONTRACT_PASS",JSON.stringify({negativeCases:failures.length+8,normal:true,recovery:true,deviceDeferralExplicit:true,defaultAdmissionRequiresOwnerDispatch:true,deploy:false}));
