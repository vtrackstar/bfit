// Test-only admission contract. A browser-supplied flag is never authentication.
// Server integration must independently verify the session before serving private assets.
export const requiredGates=Object.freeze(["combined-regression","offline-regression","catalog-distribution","owner-identity","private-host-access","local-record-isolation","rollback"]);
const validId=v=>typeof v==="string"&&/^[a-zA-Z0-9_-]{1,128}$/.test(v);
const digest=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
export function reviewRestrictedNutrition({candidate,identity,evidence,now}={}){
 const blocked=reason=>({status:"blocked",reason,releaseAdmission:false,deploy:false,writeAuthorized:false});
 if(!candidate||candidate.scope!=="owner-device-test"||!digest(candidate.artifact)||!validId(candidate.owner)||candidate.cloudSync!==false||candidate.coachShare!==false||candidate.push!==false||candidate.publicCatalog!==false)return blocked("candidate");
 if(!Number.isSafeInteger(now)||!identity||identity.serverVerified!==true||identity.subject!==candidate.owner||identity.role!=="owner"||identity.revoked!==false||!Number.isSafeInteger(identity.expiresAt)||identity.expiresAt<=now)return blocked("identity");
 if(!Array.isArray(evidence)||evidence.length!==requiredGates.length)return blocked("evidence");
 const seen=new Set();
 for(const e of evidence){if(!e||!requiredGates.includes(e.gate)||seen.has(e.gate)||e.artifact!==candidate.artifact||e.status!=="pass"||e.verified!==true)return blocked("gate");seen.add(e.gate);}
 return {status:"ready-for-server-admission-review",releaseAdmission:false,deploy:false,writeAuthorized:false};
}
