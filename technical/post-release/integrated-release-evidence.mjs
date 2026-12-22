// Candidate-specific, read-only admission review. No deployment, no credentials.
// UX and physical-device evidence remain mandatory; this is NOT a release authorization.
import assert from "node:assert/strict";
export const PINS=Object.freeze({
 sourceRun:51134036915,sourceHead:"edbbb7a343274c6b8906f833c23ab72011f40c14",
 hostRun:51135380681,hostHead:"609d7133cfce28c86979e2cfa80da5c4e58f803a",
 chromium:{id:17579328241,name:"authority-restore-review-chromium",digest:"sha256:1292a9ceaa106371da74d2cc72ae8bf0d095774c5d98883d38004877178b6417"},
 webkit:{id:17579491813,name:"authority-restore-review-webkit",digest:"sha256:2c587ab39aceea69f8cfaca4335e35845db19f8e70c950110662895abc665c61"},
 normal:{seal:"0e31164d824c3ec4ef60f3fe09f091675c676558b1b85a93468cf453249fbddd",cohort:"2d6f8bbf1728f3b887fcf8a7adfbf7615de52b271f74fe51a0dd34528a6dbf21",id:17578893008,name:"integrated-normal-local-host-review",digest:"sha256:ba6c849449f3b044407f5df550b3cc9dff55b1c4a1512cc5a92cefe36c5ee14e"},
 recovery:{seal:"cec6d57493e196e676ebb8c6eb134f61dde2904a559bfee33f1ab39e6288be57",cohort:"0a62b4450ba03cc9cfbb887177e5586cc0c2259808e14ce4c3c39810fb338c2b",id:17580306033,name:"integrated-recovery-local-host-review",digest:"sha256:1eeb0a932671ecb56e4d0876e24b281f44ae527f3949adbf1455cae5e1b71d4b"},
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
 return {evidenceVerified:true,normalSeal:PINS.normal.seal,recoverySeal:PINS.recovery.seal,releaseAdmission:false,deploy:false,remaining:["UX findings disposition","protected production layout and fresh baseline","merged exact source and current main","physical device decision","explicit candidate-specific owner approval"]};
}
