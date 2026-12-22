// Candidate-specific, read-only admission review. No deployment, no credentials.
// UX and physical-device evidence remain mandatory; this is NOT a release authorization.
import assert from "node:assert/strict";
export const PINS=Object.freeze({
 sourceRun:51138084816,sourceHead:"c507fc3a512ad83842fbc7fa31c7ace9899bbcf8",
 hostRun:51139355122,hostHead:"16f47bfd5e660eb6ad3fd898152c2627eb578f87",
 chromium:{id:17580378075,name:"authority-restore-review-chromium",digest:"sha256:a80ac94f5f3465b5ff2e9e4887e36476285245e94f127ac7ac224728c800423f"},
 webkit:{id:17580577940,name:"authority-restore-review-webkit",digest:"sha256:54d0c2e7592049283b72b5fcf7ece890a3b1d9095ae9f2c3bc1532a4774090e9"},
 normal:{seal:"0e0f2291fdeb234b6e46ddb487737f01b29189709bd39d276667e4d19a3d12e6",cohort:"7112ccb68a7245b6491886d58ba3c9ccfbcc5e3621d7a831a5441094181b655b",id:17581207412,name:"integrated-normal-local-host-review",digest:"sha256:20c49af1a344a62f92f95d19b8b5b141eca6b7b88babedee8b5b3fc99902c85c"},
 recovery:{seal:"d9c840124d49f40dfe7a6d1ef3b59d15965e7a3661275bce28ae0b610d4d7fb5",cohort:"63179be56b00265d198f28e8819a664442f075e007ad392cf09b093913ae6efb",id:17582461252,name:"integrated-recovery-local-host-review",digest:"sha256:6748c32148c0574def063afa856b132618bea909126721a360f1bccb4c13a985"},
 baseline:{version:"461fe12e-48a2-42af-b917-86d71adf320b",seal:"74b33d2cd38e3f9ee36b6285a5384969090dcb1a90053131a7ea3b51b0553e0b"}
});
export function verifyRetainedEvidence({sourceRun,hostRun,artifacts}){
 for(const [run,id,head,name] of [[sourceRun,PINS.sourceRun,PINS.sourceHead,"BFIT real authority restoration review"],[hostRun,PINS.hostRun,PINS.hostHead,"BFIT integrated restore local Worker review"]]){
  assert.equal(run.id,id);assert.equal(run.head_sha,head);assert.equal(run.name,name);assert.equal(run.conclusion,"success");assert.equal(run.head_repository.full_name,"vtrackstar/bfit");
 }
 for(const key of ["chromium","webkit","normal","recovery"]){
  const pin=PINS[key],a=artifacts[key];
  assert.equal(a.id,pin.id);assert.equal(a.name,pin.name);assert.equal(a.digest,pin.digest);assert.equal(a.expired,false);
  assert.equal(a.workflow_run.id,["chromium","webkit"].includes(key)?PINS.sourceRun:PINS.hostRun);
 }
 return {evidenceVerified:true,normalSeal:PINS.normal.seal,recoverySeal:PINS.recovery.seal,releaseAdmission:false,deploy:false,remaining:["protected production layout and fresh baseline","merged exact source and current main","physical device decision","explicit candidate-specific owner approval"]};
}
