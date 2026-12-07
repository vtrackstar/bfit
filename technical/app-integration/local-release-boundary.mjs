// Release readiness review only, never a deploy action.
export const localGates=Object.freeze([
 "current-source-reconciliation","production-origin-and-writer-isolation",
 "public-byte-allowlist-and-cache-closure","native-training-and-safety-regression",
 "native-data-recovery-and-interruption","privacy-and-local-data-controls",
 "physical-device-and-accessibility","update-and-rollback","owner-approval"
]);
const exact=(v,keys)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const commit=v=>typeof v==="string"&&/^[a-f0-9]{40}$/.test(v);
const digest=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
export function reviewLocalRelease(candidate,evidence){
 const blocked=reason=>({status:"blocked",reason,releaseAdmission:false,deploy:false});
 if(!exact(candidate,["commit","artifact","scope","origin","basePath"])||!commit(candidate.commit)||!digest(candidate.artifact)||candidate.scope!=="local-public")return blocked("Unrecognized candidate");
 let origin;try{origin=new URL(candidate.origin);}catch{return blocked("Invalid origin");}
 if(origin.protocol!=="https:"||origin.origin!==candidate.origin||origin.hostname!=="vtrackstar.github.io"||candidate.basePath!=="/bfit/app/")return blocked("Proposed hosting boundary not matched");
 if(!Array.isArray(evidence)||evidence.length>localGates.length)return blocked("Unexpected evidence");
 const seen=new Map();
 for(const row of evidence){
  if(!exact(row,["gate","commit","artifact","status","verified","reference"])||!localGates.includes(row.gate)||seen.has(row.gate)||row.commit!==candidate.commit||row.artifact!==candidate.artifact||!["pass","fail","pending","not-run"].includes(row.status)||typeof row.verified!=="boolean"||typeof row.reference!=="string"||!row.reference.trim()||row.reference.length>300)return blocked("Conflicting or stale release evidence");
  seen.set(row.gate,row);
 }
 const outstanding=localGates.filter(g=>seen.get(g)?.status!=="pass"||seen.get(g)?.verified!==true);
 return {status:outstanding.length?"blocked":"ready-for-owner-release-review",outstanding,releaseAdmission:false,deploy:false};
}
