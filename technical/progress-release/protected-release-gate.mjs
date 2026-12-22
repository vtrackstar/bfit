// Fail-closed, pure admission contract. This module never deploys or mutates a provider.
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
import {writeFileSync,appendFileSync} from "node:fs";
export const BASELINE={version:"df3320fd-0607-4939-add2-b6ba125b378b",seal:"5ad8223014d82b2edd14245066154d1c8e808b4c8ed9cf727ccf7d0dba16c2e1"};
export const PINS={
 normal:{seal:"74b33d2cd38e3f9ee36b6285a5384969090dcb1a90053131a7ea3b51b0553e0b",artifact:"bfit-unified-progress-qualified-package",artifactId:17504859233,digest:"sha256:984f699675b33f2c8545802d37157106c86e5f08c8a73f11f1ea1d9d6f9570c4",layoutArtifact:"bfit-progress-normal-production-layout-review",layoutId:17506570599,layoutDigest:"sha256:cca07266f2927873c0ba2146f297e5c11dbe8ca2f380df5c78439d89e1f909b6",confirmation:"DEPLOY-BFIT-GUEST-BETA"},
 recovery:{seal:"d46e688eb090688490269a2986357a492367fc2348a9c29b025442a58e43719d",artifact:"bfit-unified-progress-compatible-recovery",artifactId:17503959978,digest:"sha256:ae88ecc044914ebb1adf5e0f003274b80afe7b772c6f9bc206734a8c92a4542f",layoutArtifact:"bfit-progress-recovery-production-layout-review",layoutId:17506600550,layoutDigest:"sha256:dc1b65af961ac9d90cd8eea3f9c397846ba19f180607330d57956620a999f648",confirmation:"RECOVER-BFIT-GUEST-BETA"}
};
const sha=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
const uuid=x=>typeof x==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
export function admit(x){
 assert.equal(x.event,"workflow_dispatch","Explicit manual release only");
 assert.equal(x.repo,"vtrackstar/bfit");assert.equal(x.ref,"refs/heads/main");
 assert.equal(x.actor,"vtrackstar","Repository owner must initiate");assert.equal(x.triggeringActor,"vtrackstar","Owner must initiate rerun");
 assert(sha(x.expectedMain)&&x.expectedMain===x.checkoutSha&&x.expectedMain===x.remoteMain,"Exact approved current main required");
 assert(Object.hasOwn(PINS,x.mode),"Unknown release action");const pin=PINS[x.mode];
 assert.equal(x.confirmation,pin.confirmation);assert.equal(x.seal,pin.seal);
 assert(["physical-device-accepted","owner-approved-closed-beta-device-checks-after-release"].includes(x.deviceDecision),"Explicit device gate decision required");
 assert(uuid(x.currentVersion),"Exact provider version required");
 if(x.mode==="normal")assert.equal(x.currentVersion,BASELINE.version,"Normal release requires qualified baseline");
 else assert.notEqual(x.currentVersion,BASELINE.version,"Recovery cannot be used as initial release");
 return {mode:x.mode,main:x.expectedMain,expectedCurrentVersion:x.currentVersion,expectedLiveSeal:x.mode==="normal"?BASELINE.seal:PINS.normal.seal,deviceDecision:x.deviceDecision,artifact:pin.artifact,artifactId:pin.artifactId,digest:pin.digest,layoutArtifact:pin.layoutArtifact,layoutId:pin.layoutId,layoutDigest:pin.layoutDigest,candidateSeal:pin.seal,sourceRun:50957984298,layoutRun:50959806672,preflightRun:50959256493,automaticLegacyRollback:false};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 const e=process.env;
 const a=admit({event:e.GITHUB_EVENT_NAME,repo:e.GITHUB_REPOSITORY,ref:e.GITHUB_REF,actor:e.GITHUB_ACTOR,triggeringActor:e.GITHUB_TRIGGERING_ACTOR,expectedMain:e.BFIT_EXPECTED_MAIN,checkoutSha:e.GITHUB_SHA,remoteMain:e.BFIT_REMOTE_MAIN,mode:e.BFIT_MODE,confirmation:e.BFIT_CONFIRMATION,seal:e.BFIT_CANDIDATE_SEAL,deviceDecision:e.BFIT_DEVICE_DECISION,currentVersion:e.BFIT_EXPECTED_VERSION});
 writeFileSync("protected-release-admission.json",JSON.stringify({...a,authorization:"explicit-owner-request",releaseAdmission:"pending-protected-environment",physicalDeviceAcceptance:a.deviceDecision==="physical-device-accepted"},null,2)+"\n");
 if(e.GITHUB_OUTPUT)for(const k of ["mode","artifact","artifactId","digest","layoutArtifact","layoutId","layoutDigest","candidateSeal","expectedLiveSeal"])appendFileSync(e.GITHUB_OUTPUT,k+"="+a[k]+"\n");
 console.log("BFIT_PROTECTED_RELEASE_INPUTS_PASS",a.mode,a.candidateSeal);
}
