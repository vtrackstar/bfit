// Pure admission contract for future protected production workflow.
// Owner approved source merge and deferred physical-device acceptance for closed beta.
// This pin is not publication authorization; explicit owner dispatch and environment review are still mandatory.
import assert from "node:assert/strict";
import {PINS} from "./integrated-release-evidence.mjs";
export const APPROVED_CANDIDATE=Object.freeze({
 uxPassed:true,firstUsePassed:true,offlinePassed:true,
 normal:Object.freeze({seal:PINS.normal.seal,cohort:PINS.normal.cohort}),
 recovery:Object.freeze({seal:PINS.recovery.seal,cohort:PINS.recovery.cohort}),
 baseline:Object.freeze({...PINS.baseline}),
 ownerDeviceDecision:"owner-approved-closed-beta-device-checks-after-release",
 qualifiedSource:"51d651da32369acb9da3b8910d708d47f731979b",
 mergedSource:"9034868044760d33fe35718c6ed6baadafb90392"
});
const sha40=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
const sha64=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const uuid=x=>typeof x==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
export function evaluateAdmission(input,pin=APPROVED_CANDIDATE){
 assert(pin,"No integrated candidate has been admitted");
 assert.equal(input.event,"workflow_dispatch");
 assert.equal(input.repository,"vtrackstar/bfit");assert.equal(input.ref,"refs/heads/main");
 assert.equal(input.actor,"vtrackstar");assert.equal(input.triggeringActor,"vtrackstar");
 assert(sha40(input.expectedMain)&&input.expectedMain===input.checkoutSha&&input.expectedMain===input.remoteMain,"Exact reviewed current main required");
 assert.equal(input.sourceMerged,true);assert.equal(input.sourceParity,true);
 assert.equal(input.evidenceVerified,true);assert.equal(input.productionLayoutVerified,true);
 assert.equal(input.protectedEnvironmentReviewers,true);
 assert.equal(pin.uxPassed,true);assert.equal(pin.firstUsePassed,true);assert.equal(pin.offlinePassed,true);
 assert(["normal","recovery"].includes(input.mode));
 const recovery=input.mode==="recovery",selected=pin[input.mode];
 assert(sha64(selected.seal)&&sha64(selected.cohort));
 assert.equal(input.candidateSeal,selected.seal);
 assert.equal(input.confirmation,recovery?"RECOVER-BFIT-GUEST-BETA":"DEPLOY-BFIT-GUEST-BETA");
 assert(["physical-device-accepted","owner-approved-closed-beta-device-checks-after-release"].includes(input.deviceDecision),"Explicit owner device decision required");
 if(pin.ownerDeviceDecision && input.deviceDecision!=="physical-device-accepted")assert.equal(input.deviceDecision,pin.ownerDeviceDecision);
 assert(uuid(input.expectedVersion));assert.equal(input.expectedVersion,input.liveVersion);
 assert.equal(input.liveTrafficPercent,100);assert.equal(input.liveVersionCount,1);
 assert.equal(input.liveSeal,recovery?pin.normal.seal:pin.baseline.seal);
 if(!recovery)assert.equal(input.liveVersion,pin.baseline.version);
 else assert.notEqual(input.liveVersion,pin.baseline.version);
 assert.equal(input.liveBindingsVerified,true);
 return {candidateSeal:selected.seal,cohort:selected.cohort,mode:input.mode,main:input.expectedMain,expectedCurrentVersion:input.expectedVersion,expectedLiveSeal:input.liveSeal,physicalDeviceAcceptance:input.deviceDecision==="physical-device-accepted",releaseAdmission:"pending-protected-environment",automaticLegacyRollback:false};
}
