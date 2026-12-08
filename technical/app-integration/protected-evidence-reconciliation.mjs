// Read-only reconciliation of already parsed local evidence. No merge, database
// mutation, authority admission, clinical clearance or automatic conflict repair.
const nativeKeys=new Set(["bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1","bfit-glutes-v1","bfit-mobility-draft-v1","bfit.conditioning.public.v1","bfit-50plus-v1","bfit-weekend-warrior-v1"]);
const kind=k=>nativeKeys.has(k)?"training":k.startsWith("bfit-safety-v1:hold:")?"hold":k.startsWith("bfit-safety-v1:return:")?"return":k.startsWith("bfit-fixture-receipt:")?"receipt":k==="bfit-fixture-5k-attempt"?"attempt":k==="bfit-fixture-cutover-baseline-v1"?"baseline":"other";
const exact=(o,keys)=>o!==null&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const denied={trainingAuthorized:false,restoreAuthorized:false,writeAuthorized:false,deploy:false,legacyWriterExclusionProven:false,completeHistoryProven:false};
function mapSnapshot(s){
 if(!exact(s,["schema","revision","quarantined","rows"])||s.schema!==1||!Number.isSafeInteger(s.revision)||s.revision<0||typeof s.quarantined!=="boolean"||!Array.isArray(s.rows)||s.rows.length>10000)throw Error("Invalid snapshot");
 const m=new Map();let size=0;
 for(const p of s.rows){if(!Array.isArray(p)||p.length!==2||typeof p[0]!=="string"||typeof p[1]!=="string"||m.has(p[0]))throw Error("Invalid rows");size+=p[0].length+p[1].length;if(size>8000000)throw Error("Record review limit");m.set(p[0],p[1]);}
 return m;
}
function differences(a,b){
 const counts=Object.fromEntries(["training","hold","return","receipt","attempt","baseline","other"].map(k=>[k,{added:0,removed:0,changed:0}]));
 for(const [k,v] of a){if(!b.has(k))counts[kind(k)].removed++;else if(b.get(k)!==v)counts[kind(k)].changed++;}
 for(const k of b.keys())if(!a.has(k))counts[kind(k)].added++;
 return counts;
}
const any=c=>Object.values(c).some(x=>x.added||x.removed||x.changed);
export function reconcileProtectedEvidence({original,latest,destination,sourceObservation,latestObservation,sourceKind,draftState="unknown"}={}){
 try{
  const a=mapSnapshot(original),b=mapSnapshot(latest),d=mapSnapshot(destination);
  if(!["legacy","transactional"].includes(sourceKind)||!["unknown","observed-none","pending"].includes(draftState))throw Error("Unknown evidence scope");
  const sourceChanges=differences(a,b),destinationChanges=differences(a,d);
  const reasons=[];
  if(destination.quarantined!==true||original.revision===Number.MAX_SAFE_INTEGER||destination.revision!==original.revision+1||any(destinationChanges)||JSON.stringify(destination.rows)!==JSON.stringify(original.rows))reasons.push("protected-copy-mismatch");
  if(!hex(sourceObservation)||!hex(latestObservation))reasons.push("source-observation-unavailable");
  else if(sourceObservation!==latestObservation)reasons.push("source-observation-changed");
  if(any(sourceChanges)||original.revision!==latest.revision||original.quarantined!==latest.quarantined||JSON.stringify(original.rows)!==JSON.stringify(latest.rows))reasons.push("source-evidence-changed");
  if(["hold","return"].some(k=>Object.values(sourceChanges[k]).some(Boolean)))reasons.push("safety-lineage-review-required");
  if(Object.values(sourceChanges.receipt).some(Boolean))reasons.push("receipt-lineage-review-required");
  if(Object.values(sourceChanges.attempt).some(Boolean))reasons.push("interrupted-attempt-review-required");
  if(sourceKind==="legacy"&&(original.revision!==0||latest.revision!==0||[...a.keys(),...b.keys()].some(k=>kind(k)==="receipt")))reasons.push("legacy-transaction-history-not-established");
  if(draftState!=="observed-none")reasons.push("unconfirmed-actions-need-review");
  if([...a.keys(),...b.keys(),...d.keys()].some(k=>kind(k)==="other"))reasons.push("unsupported-evidence-review");
  // Neither an observed absence of drafts nor matching exports excludes an old
  // writer or establishes safety completeness; only an external, independently
  // qualified authority transition can ever consider activation.
  return {...denied,status:reasons.length?"conflict-review-required":"matching-protected-evidence",reasons,sourceChanges,destinationChanges,requiresAuthorityQualification:true,requiresNativeSafetyReview:true};
 }catch{return {...denied,status:"conflict-review-required",reasons:["evidence-unavailable-or-invalid"],requiresAuthorityQualification:true,requiresNativeSafetyReview:true};}
}
