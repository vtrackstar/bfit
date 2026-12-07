// Diagnostic bridge to the same native recovery validators used for website migration.
// No writes, uploads, restoration or training authorization.
import {reviewBoundSync} from "../app-integration/training-sync-contract.mjs";
export async function reviewNativeSync(input,receipt,reviewNativeSnapshot){
 const deny=reason=>({status:"review-required",reason,trainingAuthorized:false,uploadAuthorized:false,applyAuthorized:false});
 if(globalThis.location?.origin!=="http://127.0.0.1:8765"||typeof reviewNativeSnapshot!=="function")return deny("Diagnostic native review required");
 try{
  const copy=structuredClone(input),result=await reviewBoundSync(copy,receipt);
  if(result.status!=="candidate-for-native-review")return result;
  const review=s=>reviewNativeSnapshot({schema:1,revision:s.revision,quarantined:false,rows:s.rows});
  const sources=[copy.base,copy.local,copy.remote].map(review);
  const candidate=review({revision:Math.max(copy.local.revision,copy.remote.revision),rows:result.rows});
  const reviews=[...sources,candidate];
  if(reviews.some(r=>!Array.isArray(r?.guides)||r.guides.length!==4||r.guides.some(g=>!["native-valid","absent"].includes(g.status)||!["held","no-recorded-hold"].includes(g.safety))||r.attempt==="invalid"))return deny("Native or safety evidence invalid");
  if(reviews.some(r=>r.attempt!=="absent"||r.guides.some(g=>g.interrupted||g.safety==="held")))return deny("Safety or interrupted workout requires review");
  // Native-valid snapshots alone do not prove all earlier confirmed sessions
  // survived. Do not infer preservation from counts or authorize applying rows.
  return {status:"native-evidence-reviewed",binding:result.binding,recordCount:result.recordCount,native:candidate,historyPreservationProven:false,trainingAuthorized:false,uploadAuthorized:false,applyAuthorized:false};
 }catch{return deny("Unable to review native synchronization evidence");}
}
