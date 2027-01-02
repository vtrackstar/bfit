// Server-only, default-off provider erasure stage. No credentials stored here.
// A trusted durable one-use claim must have already authorized this exact job
// after BFIT dependency cleanup, retention approval and provider sign-in fencing.
// No production route or claim implementation is mounted by this module.
// Supabase Auth Admin: deleteUser(subject,false), getUserById(subject).
import {canonicalJson,sha256} from "../personal-migration/portable-migration.mjs";
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v),hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const need=v=>{if(!v)throw Error("provider erasure held");};
const held=()=>({status:"review-required",releaseAdmission:false,accountDeletionComplete:false});
const uncertain=()=>({status:"provider-erasure-review-required",releaseAdmission:false,accountDeletionComplete:false});
const keys=["status","jobId","subject","attemptId","retentionDigest","dependencyDigest","signInFenceDigest","validUntil","releaseAdmission"];
// Only the explicit user-not-found response establishes absence here; arbitrary provider errors are inconclusive.
const missing=r=>r?.error?.status===404&&r.error.code==="user_not_found"&&!r.data?.user;
export function createProviderAdminErasure({enabled=false,admin,claimAttempt,readClaim,readProviderCounts,clock=()=>Math.floor(Date.now()/1000)}={}){
 if(enabled!==true)return async()=>held();
 // Keep privileged provider administration outside browser execution and require trusted evidence ports.
 if(typeof window!=="undefined"||![claimAttempt,readClaim,readProviderCounts,clock].every(v=>typeof v==="function")||typeof admin?.getUserById!=="function"||typeof admin?.deleteUser!=="function")throw Error("private provider erasure configuration");
 return async({jobId,explicit=false}={})=>{
  let claimed=false;
  try{
   if(explicit!==true||!uid(jobId))return held();
   // Claim is durable and non-reusable; never infer authority from caller input.
   // A durable claim supplies the exact subject and attempt; the caller cannot choose an arbitrary provider identity.
   const permit=structuredClone(await claimAttempt(jobId));
   if(!permit)return held();claimed=true;
   const valid=()=>Number.isSafeInteger(permit.validUntil)&&Number.isSafeInteger(clock())&&clock()<permit.validUntil;
   need(exact(permit,keys)&&permit.status==="provider-erasure-attempt-claimed"&&permit.jobId===jobId&&uid(permit.subject)&&uid(permit.attemptId)&&[permit.retentionDigest,permit.dependencyDigest,permit.signInFenceDigest].every(hex)&&permit.releaseAdmission===false&&valid());
   // Require the same unexpired claim before the destructive call and after independent readback.
   const current=async()=>canonicalJson(await readClaim(jobId,permit.attemptId))===canonicalJson(permit)&&valid();
   const counts=async()=>{const v=await readProviderCounts(permit.subject,jobId);need(exact(v,["subject","jobId","users","identities","sessions","refreshTokens"])&&v.subject===permit.subject&&v.jobId===jobId&&["users","identities","sessions","refreshTokens"].every(k=>Number.isSafeInteger(v[k])&&v[k]>=0));return v;};
   // Require exactly one current provider user and no active sessions or refresh tokens before erasure.
   const before=await counts();need(before.users===1&&before.sessions===0&&before.refreshTokens===0);
   // Verify the provider lookup matches the claimed subject rather than relying only on inventory counts.
   const user=await admin.getUserById(permit.subject);need(!user?.error&&user?.data?.user?.id===permit.subject);
   need(await current());
   // Only one destructive invocation; a timeout or ambiguous response does
   // not cause a retry. Independent reconciliation must own any follow-up.
   // The reviewed stage requests hard deletion of this one identity; no automatic retry follows an uncertain result.
   const result=await admin.deleteUser(permit.subject,false);
   need(!result?.error&&result?.data?.user?.id===permit.subject);
   const after=await admin.getUserById(permit.subject);need(missing(after));
   // Provider response success alone is insufficient: independently observe absence of identity and session records.
   const observed=await counts();need(["users","identities","sessions","refreshTokens"].every(k=>observed[k]===0));
   need(await current());
   // Provider identity erasure is one stage; the response deliberately does not claim complete BFIT account deletion.
   return {status:"provider-identity-erasure-verified",jobId,attemptId:permit.attemptId,releaseAdmission:false,accountDeletionComplete:false};
  }catch{return claimed?uncertain():held();}
 };
}

// Independently reconcile a claimed attempt, including after its execution
// window expires. This path never calls deleteUser or renews authorization.
// recordObservation must atomically compare the exact pending claim, consume
// it, and write the minimized receipt. Its response alone is not proof.
export function createProviderErasureVerifier({enabled=false,admin,readPending,readProviderCounts,recordObservation,readReceipt}={}){
 if(enabled!==true)return async()=>held();
 if(typeof window!=="undefined"||typeof admin?.getUserById!=="function"||![readPending,readProviderCounts,recordObservation,readReceipt].every(v=>typeof v==="function"))throw Error("private provider verifier configuration");
 return async({jobId,attemptId,explicit=false}={})=>{
  try{
   need(explicit===true&&uid(jobId)&&uid(attemptId));
   // Reconciliation observes the existing claimed attempt without issuing a new destructive permit.
   const permit=structuredClone(await readPending(jobId,attemptId));
   need(exact(permit,keys)&&permit.status==="provider-erasure-attempt-claimed"&&permit.jobId===jobId&&permit.attemptId===attemptId&&uid(permit.subject)&&[permit.retentionDigest,permit.dependencyDigest,permit.signInFenceDigest].every(hex)&&Number.isSafeInteger(permit.validUntil)&&permit.validUntil>0&&permit.releaseAdmission===false);
   const absent=async()=>{
    const v=await readProviderCounts(permit.subject,jobId);
    return exact(v,["subject","jobId","users","identities","sessions","refreshTokens"])&&v.subject===permit.subject&&v.jobId===jobId&&["users","identities","sessions","refreshTokens"].every(k=>v[k]===0);
   };
   const same=async()=>canonicalJson(await readPending(jobId,attemptId))===canonicalJson(permit);
   need(await absent());
   need(missing(await admin.getUserById(permit.subject)));
   // Recheck both the durable claim and provider absence before constructing the minimized verification digest.
   need(await same()&&await absent());
   const proof=await sha256(["bfit-provider-absence-observation-v1",jobId,attemptId,permit.retentionDigest,permit.dependencyDigest,permit.signInFenceDigest,{users:0,identities:0,sessions:0,refreshTokens:0}]);
   need(await same());
   let accepted=false;
   try{accepted=await recordObservation({permit,verificationDigest:proof})===true;}catch{}
   // A lost acknowledgement is not retried. Read the independent receipt.
   // Require the independent retained receipt even if the recording call acknowledged success.
   const receipt=await readReceipt(jobId,attemptId);
   need(exact(receipt,["jobId","attemptId","verificationDigest"])&&receipt.jobId===jobId&&receipt.attemptId===attemptId&&receipt.verificationDigest===proof);
   // A verified observation must also have consumed the exact pending claim.
   need(await readPending(jobId,attemptId)===null);
   return {status:"provider-erasure-observation-verified",jobId,attemptId,verificationDigest:proof,acknowledged:accepted,releaseAdmission:false,accountDeletionComplete:false};
  }catch{return uncertain();}
 };
}
