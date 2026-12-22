// Fail closed until a successful complete recovery run and package artifact are pinned.
import assert from "node:assert/strict";
export const RELEASE_PIN=Object.freeze({run:51159773357,head:"73ff79f6a48d678c771ce8a49de468937f963421",artifact:17590687098,digest:"sha256:963e5340660b28a3567bc9cc608b808b4ab17fd37bae5403590eac3880bf9892",expires:"2027-01-21T20:20:07Z",browserExpires:"2027-01-05T20:20:05Z"});
export const SEALS=Object.freeze({normal:"192848349d68f7e70696ddbb384af80ad32b1e6775da74418e9be24ffe399cca",recovery:"0e0f2291fdeb234b6e46ddb487737f01b29189709bd39d276667e4d19a3d12e6"});
export function checkAdmission(x,pin=RELEASE_PIN,now=Date.now()){
 assert(pin,"Release remains locked pending exact package evidence and owner review");
 assert.equal(x.event,"workflow_dispatch");assert.equal(x.repo,"vtrackstar/bfit");assert.equal(x.ref,"refs/heads/main");
 assert.equal(x.actor,"vtrackstar");assert.equal(x.triggeringActor,"vtrackstar");
 assert.match(x.main,/^[a-f0-9]{40}$/);assert.equal(x.main,x.expectedMain);assert.equal(x.main,x.remoteMain);
 assert.equal(x.sourceMerged,true);assert.equal(x.sourceParity,true);assert.equal(x.protectedEnvironment,true);
 assert(["normal","recovery"].includes(x.mode));assert.equal(x.seal,SEALS[x.mode]);
 assert.equal(x.confirmation,x.mode==="normal"?"DEPLOY-BFIT-LIBRARY-BETA":"RECOVER-BFIT-LIBRARY-BETA");
 assert(["physical-device-accepted","owner-approved-closed-beta-device-checks-after-release"].includes(x.deviceDecision));
 assert.equal(x.run.id,pin.run);assert.equal(x.run.head_sha,pin.head);assert.equal(x.run.head_repository.full_name,"vtrackstar/bfit");assert.equal(x.run.conclusion,"success");
 assert.equal(x.artifact.id,pin.artifact);assert.equal(x.artifact.digest,pin.digest);assert.equal(x.artifact.expired,false);
 assert.equal(x.artifact.name,"library-exact-normal-and-recovery-packages");
 assert.equal(x.artifact.workflow_run.id,pin.run);assert.equal(x.artifact.workflow_run.head_sha,pin.head);
 assert(Number.isFinite(now)&&now<Date.parse(pin.expires)&&(!pin.browserExpires||now<Date.parse(pin.browserExpires)));assert.equal(x.artifact.expires_at,pin.expires);
 assert.equal(x.archiveVerified,true);assert.equal(x.packageVerified,true);assert.equal(x.recoveryBrowserVerified,true);
 assert.equal(x.liveSeal,x.mode==="normal"?SEALS.recovery:SEALS.normal);
 assert.match(x.expectedVersion,/^[0-9a-f-]{36}$/);assert.equal(x.liveVersion,x.expectedVersion);assert.equal(x.liveVersionCount,1);assert.equal(x.liveTraffic,100);
 if(x.mode==="normal")assert.equal(x.liveVersion,"b019ee97-33d7-449f-b55a-db23403d2f7e");
 assert.equal(x.bindingsVerified,true);
 return {mode:x.mode,candidateSeal:x.seal,admitted:true,automaticRollback:false};
}
