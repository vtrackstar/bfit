// Conservative production admission policy, not release permission.
// Native review is generated from exact file bytes by the calling authority.
// A complete, conflict-free review does not prove global source completeness.
import {reviewImported5K} from "../native-reliability/review-imported-5k-disposition.mjs";
const milestones=new Map([["first-push-up","bfit-first-pushup-v1"],["first-pull-up","bfit-first-pullup-v1"],["first-pistol-squat","bfit-first-pistol-squat-v1"],["first-5k","bfit-first-5k-dev-v1"]]);
const routines=new Map([["build-glutes","bfit-glutes-v1"],["build-mobility","bfit-mobility-draft-v1"],["build-conditioning","bfit.conditioning.public.v1"],["keep-moving","bfit-50plus-v1"],["weekend-warrior","bfit-weekend-warrior-v1"]]);
const hex=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const deny=(reasons)=>({status:"review-required",reasons,trainingAuthorized:false,restoreAuthorized:false,releaseAdmission:false,productionWrites:false,completeHistoryProven:false});
export function reviewFreshAdmission({confirmed=false,existingRecordsDeclaration,destinationObservation}={}){
 if(confirmed!==true||existingRecordsDeclaration!=="no-known-previous-bfit-training"||!hex(destinationObservation))return deny(["fresh-setup-review-required"]);
 return {...deny([]),status:"fresh-candidate-only",destinationObservation};
}
export function reviewImportAdmission({snapshot,review,sourceFirst,sourceLatest,draftState="unknown",safety}={}){
 try{
  if(snapshot?.schema!==1||!Array.isArray(snapshot.rows)||!Array.isArray(review?.native?.guides)||!Array.isArray(review?.routines?.records)||!Array.isArray(safety))throw Error();
  const rows=new Map(snapshot.rows),reasons=new Set();
  if(rows.size!==snapshot.rows.length||review.native.guides.length!==4||review.routines.records.length!==5||safety.length!==9)throw Error();
  if(!hex(sourceFirst)||!hex(sourceLatest)||sourceFirst!==sourceLatest)reasons.add("source-observation-changed-or-unavailable");
  if(draftState!=="observed-none")reasons.add("unconfirmed-source-actions-require-review");
  if(review.disposition==="invalid-native-evidence"||review.native.attempt==="invalid")reasons.add("invalid-native-evidence");
  for(const [guide,key] of milestones){
   const matches=review.native.guides.filter(g=>g.guide===guide);if(matches.length!==1)throw Error();
   const g=matches[0];if(g.status!==(rows.has(key)?"native-valid":"absent")||!["held","no-recorded-hold"].includes(g.safety))reasons.add("invalid-native-evidence");
   if(g.safety==="held")reasons.add("recorded-safety-hold");
   if(g.interrupted)reasons.add("unfinished-milestone-requires-disposition");
  }
  for(const [source,key] of routines){
   const matches=review.routines.records.filter(g=>g.key===key);if(matches.length!==1)throw Error();
   const g=matches[0];if(g.semanticStatus!==(rows.has(key)?"semantic-checks-passed":"absent"))reasons.add("invalid-native-evidence");
   if(g.recoveryRequired)reasons.add("routine-recovery-requires-disposition");
  }
  for(const source of [...milestones.keys(),...routines.keys()]){
   const matches=safety.filter(g=>g.source===source);if(matches.length!==1||matches[0].ok!==true||typeof matches[0].blocked!=="boolean")reasons.add("safety-evidence-unavailable");
   else if(matches[0].blocked)reasons.add("recorded-safety-hold");
  }
  const run=reviewImported5K(snapshot,review.native);
  if(!["absent","review-only"].includes(run.status))reasons.add("imported-5k-requires-disposition");
  if(![...milestones.values(),...routines.values()].some(k=>rows.has(k)))reasons.add("no-training-records");
  // A conservative first integration: hold or interruption blocks the entire
  // mixed file. No partial family omission, fake draft clearance or auto-return.
  return {...deny([...reasons]),status:reasons.size?"review-required":"import-candidate-only"};
 }catch{return deny(["evidence-unavailable-or-inconsistent"]);}
}
