// Private intercepted HTTPS rehearsal, not a production migration API.
// Two explicit source exports are observations only; neither proves completeness
// nor that the source cannot change later. Never assert authenticity of a file.
import {reviewTransferReadback,reviewTransferPlan} from "./portable-transfer-contract.mjs";
import {reviewBackup,reviewNativeBackup,stageProtectedBackup,parseBackup} from "./local-record-backup.fixture.mjs";
import {inspectFixture} from "./common-transaction.fixture.mjs";
const LIMIT=32*1024*1024;
const denied=reason=>({status:"review-required",reason,trainingAuthorized:false,restoreAuthorized:false,writeAuthorized:false,deploy:false});
const sha=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
async function bytes(file){
 if(!(file instanceof Blob)||file.size<1||file.size>LIMIT)throw Error("File size unsupported");
 const b=await file.arrayBuffer();return {digest:await sha(b),length:b.byteLength};
}
function exactDestination(plan){
 return globalThis.isSecureContext===true&&location.origin===plan.destination.origin&&location.pathname.startsWith(plan.destination.basePath)&&!/[\\%]/.test(location.pathname);
}
async function inspectFiles(idb,plan,original,recheck){
 if(reviewTransferPlan(plan).status==="blocked"||!exactDestination(plan))throw Error("Transfer endpoint not admitted for review");
 const first=await bytes(original),second=await bytes(recheck);
 if(first.digest!==second.digest||first.length!==second.length)throw Error("Source exports differ; retain both");
 const a=await reviewBackup(idb,original),n=await reviewNativeBackup(idb,original);
 if(a.status!=="destination-missing"||n.disposition!=="archive-review-only"||a.digest!==n.digest)throw Error("Destination or native evidence needs review");
 const p=reviewTransferReadback(plan,{...plan,backupDigest:first.digest,readbackDigest:second.digest,byteLength:first.length,readbackLength:second.length,destinationState:"missing",nativeReview:"reviewed",sourceObservation:"unchanged-observation",confirmed:true});
 if(p.status!=="protected-review-eligible")throw Error("Transfer contract requires review");
 return {fileDigest:first.digest,length:first.length,nativeDigest:a.digest,revision:a.revision,recordCount:a.recordCount,sourceObservation:"matching-explicit-exports-only"};
}
export async function reviewProtectedTransfer(idb,plan,original,recheck){
 try{
  const review=await inspectFiles(idb,plan,original,recheck);
  return {...denied("Protected copy only; training remains unavailable"),status:"protected-review-eligible",review,plan:structuredClone(plan),completeHistoryProven:false,legacyWriterExclusionProven:false};
 }catch{return denied("File, destination or source evidence needs review; keep originals");}
}
export async function stageReviewedTransfer(idb,plan,original,recheck,{confirmed=false,review=null}={}){
 if(confirmed!==true||!review)return denied("Explicit confirmation and matching review required");
 try{
  const fresh=await reviewProtectedTransfer(idb,plan,original,recheck);
  if(fresh.status!=="protected-review-eligible"||JSON.stringify(fresh)!==JSON.stringify(review))return denied("Transfer review changed; review again");
  const {snapshot,digest}=await parseBackup(original);
  const result=await stageProtectedBackup(idb,original,{confirmed:true,reviewDigest:digest});
  // Existing authority performs its own atomic empty-destination check. Exact
  // persisted row readback is required before claiming a protected copy.
  const stored=await inspectFixture(idb);
  if(result.status!=="staged-protected-copy"||stored.status!=="quarantined"||stored.snapshot?.quarantined!==true||stored.snapshot.revision!==snapshot.revision+1||stored.snapshot.revision!==result.revision||JSON.stringify(stored.snapshot.rows)!==JSON.stringify(snapshot.rows))return denied("Copy not confirmed; inspect destination before retry");
  return {...denied("Protected copy confirmed; no active restoration"),status:"protected-copy-confirmed",revision:stored.snapshot.revision,recordCount:stored.snapshot.rows.length,completeHistoryProven:false,legacyWriterExclusionProven:false};
 }catch{return denied("Copy not confirmed; retain both exports and inspect before retry");}
}
