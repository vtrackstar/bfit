// Pure transfer planning/review contract; no storage, fetch, deployment or write admission.
// Reuse the existing backup byte format and native reviewers; this binds a transfer to
// its endpoints and evidence. A checksum is not authenticity or complete safety history.
const exact=(v,keys)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const commit=v=>typeof v==="string"&&/^[a-f0-9]{40}$/.test(v);
const deny=reason=>({status:"blocked",reason,deploy:false,writeAuthorized:false,restoreAuthorized:false,trainingAuthorized:false});
function endpoint(v){
 if(!exact(v,["origin","basePath","authority","schema"])||typeof v.origin!=="string"||typeof v.basePath!=="string"||typeof v.authority!=="string"||!/^bfit-[a-z0-9-]{1,96}$/.test(v.authority)||!Number.isSafeInteger(v.schema)||v.schema<1)return false;
 try{const u=new URL(v.origin);if(u.protocol!=="https:"||u.origin!==v.origin||u.username||u.password)return false;}catch{return false;}
 return /^\/(?:[a-z0-9][a-z0-9-]*\/)*$/.test(v.basePath);
}
const same=(a,b)=>a.origin===b.origin&&a.basePath===b.basePath&&a.authority===b.authority&&a.schema===b.schema;
export function reviewTransferPlan(plan){
 if(!exact(plan,["version","source","destination","candidate","inventory","adapterDigest"])||plan.version!==1||!endpoint(plan.source)||!endpoint(plan.destination)||!commit(plan.candidate)||!hex(plan.inventory)||!hex(plan.adapterDigest))return deny("Invalid transfer contract");
 const a=plan.source,b=plan.destination,sameOrigin=a.origin===b.origin,sameAuthority=sameOrigin&&a.authority===b.authority&&a.schema===b.schema;
 return {status:"review-required",mode:same(a,b)?"same-endpoint":sameAuthority?"same-origin-route-change":sameOrigin?"same-origin-authority-or-schema-change":"cross-origin-transfer",sameOrigin,sameAuthority,explicitRecordReviewRequired:!sameAuthority,legacyWriterExclusionProven:false,completeHistoryProven:false,deploy:false,writeAuthorized:false,restoreAuthorized:false,trainingAuthorized:false};
}
// Only metadata about explicitly exported existing backup bytes. No raw record content,
// no customer identifier and no source/target automatic storage access in this contract.
// readback digest is calculated by the caller on actual bytes, not copied from the header.
export function reviewTransferReadback(plan,proof){
 const p=reviewTransferPlan(plan);if(p.status==="blocked")return p;
 if(!exact(proof,["version","source","destination","candidate","inventory","adapterDigest","backupDigest","readbackDigest","byteLength","readbackLength","destinationState","nativeReview","sourceObservation","confirmed"])||proof.version!==1||!endpoint(proof.source)||!endpoint(proof.destination)||!same(plan.source,proof.source)||!same(plan.destination,proof.destination)||proof.candidate!==plan.candidate||proof.inventory!==plan.inventory||proof.adapterDigest!==plan.adapterDigest||!hex(proof.backupDigest)||!hex(proof.readbackDigest)||!Number.isSafeInteger(proof.byteLength)||proof.byteLength<1||proof.byteLength>32*1024*1024||!Number.isSafeInteger(proof.readbackLength))return deny("Transfer evidence does not match contract");
 if(proof.confirmed!==true)return deny("Explicit review required");
 if(proof.backupDigest!==proof.readbackDigest||proof.byteLength!==proof.readbackLength)return deny("Transfer bytes differ; retain original");
 if(proof.destinationState!=="missing")return deny("Destination already exists or cannot be verified; never overwrite");
 if(proof.nativeReview!=="reviewed")return deny("Native record review required");
 if(proof.sourceObservation!=="unchanged-observation")return deny("Source changed or unavailable; repeat review");
 // Even a matching file and empty destination cannot prove missing newer records,
 // later safety holds, or actual writer exclusion. This is a review disposition only.
 return {...p,status:"protected-review-eligible",requiresAtomicDestinationCheck:true,requiresSeparateSafetyAndAuthorityQualification:true};
}
