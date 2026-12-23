import assert from "node:assert/strict";
import {evaluateSuccessor,pins,verifyHostReceipt} from "./personal-successor-release-gate.mjs";
const main="a".repeat(40),device="owner-approved-closed-beta-device-checks-after-release";
const input={event:"workflow_dispatch",repository:"vtrackstar/bfit",ref:"refs/heads/main",actor:"vtrackstar",triggeringActor:"vtrackstar",expectedMain:main,checkoutSha:main,remoteMain:main,sourceMerged:true,sourceParity:true,evidenceVerified:true,productionLayoutVerified:true,protectedEnvironmentReviewers:true,mode:"normal",candidateSeal:pins.normal.seal,confirmation:"DEPLOY-BFIT-GUEST-BETA",deviceDecision:device,expectedVersion:pins.baseline.version,liveVersion:pins.baseline.version,liveTrafficPercent:100,liveVersionCount:1,liveSeal:pins.baseline.seal,liveBindingsVerified:true,providerVerified:true,recoveryCompatibilityVerified:true};
assert.equal(evaluateSuccessor(input).candidateSeal,pins.normal.seal);
assert.equal(evaluateSuccessor(input).physicalDeviceAcceptance,false);
assert.equal(evaluateSuccessor({...input,deviceDecision:"physical-device-accepted"}).physicalDeviceAcceptance,true);
for(const bad of [{event:"pull_request"},{actor:"other"},{triggeringActor:"other"},{ref:"refs/heads/review"},{repository:"other/repo"},{sourceMerged:false},{sourceParity:false},{protectedEnvironmentReviewers:false},{evidenceVerified:false},{productionLayoutVerified:false},{providerVerified:false},{recoveryCompatibilityVerified:false},{liveBindingsVerified:false},{confirmation:""},{deviceDecision:"not-reviewed"},{remoteMain:"b".repeat(40)},{liveTrafficPercent:99},{liveVersionCount:2},{liveSeal:pins.normal.seal},{candidateSeal:pins.recovery.seal}]){
 assert.throws(()=>evaluateSuccessor({...input,...bad}),JSON.stringify(bad));
}
const next="22222222-2222-4222-8222-222222222222";
const recovery={...input,mode:"recovery",candidateSeal:pins.recovery.seal,confirmation:"RECOVER-BFIT-GUEST-BETA",expectedVersion:next,liveVersion:next,liveSeal:pins.normal.seal,priorSuccessorReleaseVerified:true};
assert.equal(evaluateSuccessor(recovery).candidateSeal,pins.recovery.seal);
assert.equal(evaluateSuccessor(recovery).automaticLegacyRollback,false);
for(const bad of [{priorSuccessorReleaseVerified:false},{confirmation:"DEPLOY-BFIT-GUEST-BETA"},{liveSeal:pins.baseline.seal},{liveVersion:pins.baseline.version,expectedVersion:pins.baseline.version}]){
 assert.throws(()=>evaluateSuccessor({...recovery,...bad}));
}
const receipt={mode:"normal",origin:"http://127.0.0.1:8787",candidateSeal:pins.normal.seal,files:241,inventoryVerified:true,securityHeaders:true,apiDenied:true,encodedApiDenied:true,missingRoute404:true,releaseAdmission:false,deploy:false};
verifyHostReceipt(receipt,"normal",receipt.origin);
for(const bad of [{files:240},{securityHeaders:false},{apiDenied:false},{candidateSeal:pins.recovery.seal},{deploy:true},{releaseAdmission:true}])assert.throws(()=>verifyHostReceipt({...receipt,...bad},"normal",receipt.origin));
console.log("BFIT_SUCCESSOR_GATE_CONTRACT_PASS",{normal:true,recoveryRequiresSeparateReceipt:true,negativeCases:30,deploy:false});
