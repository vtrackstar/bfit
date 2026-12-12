// Private orchestration contract only. No provider endpoint, admin credential,
// or real deletion call is installed by this module. Never report full erasure.
// A durable, independently reviewed job must survive loss of the customer session.
import {sha} from "./customer-edge-native-replay.mjs";
const hold=()=>({status:"review-required",releaseAdmission:false});
const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const uint=v=>Number.isSafeInteger(v)&&v>=0;
const digest=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const dbComplete=v=>exact(v,["status","trainingDataPurged","credentialsRetired","identityRetained","providerRevoked","providerErasureComplete","releaseAdmission"])&&v.status==="reviewed-database-deletion-complete"&&v.trainingDataPurged===true&&v.credentialsRetired===true&&v.identityRetained===true&&v.providerRevoked===false&&v.providerErasureComplete===false&&v.releaseAdmission===false;
// All dependencies are private trusted adapters. The job lookup must verify
// committed database deletion, exact subject, owner review and current fence;
// it must not trust a browser-supplied receipt or an arbitrary subject ID.
export function createReviewedProviderRevocation({enabled=false,loadReviewedJob,readDatabaseProof,revokeProviderSessions,verifyProviderRevocation,recordVerifiedRevocation}={}){
 return async function process(jobId){
  try{
   if(enabled!==true||!uid(jobId)||![loadReviewedJob,readDatabaseProof,revokeProviderSessions,verifyProviderRevocation,recordVerifiedRevocation].every(f=>typeof f==="function"))return hold();
   const readJob=async()=>{
    const job=structuredClone(await loadReviewedJob(jobId));
    if(!exact(job,["jobId","account","subject","identityRevision","consentRevision","epoch","reviewDigest","state"])||job.jobId!==jobId||!uid(job.account)||!uid(job.subject)||job.account===job.subject||![job.identityRevision,job.consentRevision,job.epoch].every(uint)||job.identityRevision<1||job.epoch<1||!digest(job.reviewDigest)||!["database-complete","revocation-verified"].includes(job.state))return null;
    const binding={jobId,account:job.account,subject:job.subject,identityRevision:job.identityRevision,consentRevision:job.consentRevision,epoch:job.epoch,reviewDigest:job.reviewDigest};
    return {binding,state:job.state};
   };
   const initial=await readJob();if(!initial)return hold();
   const binding=Object.freeze(initial.binding),raw=JSON.stringify(binding);
   const current=async(previous)=>{
    const next=await readJob();
    return next&&JSON.stringify(next.binding)===raw&&!(previous==="revocation-verified"&&next.state!=="revocation-verified")?next.state:null;
   };
   const bindingDigest=await sha(JSON.stringify(binding));
   const proof=await readDatabaseProof(binding);
   if(!exact(proof,["bindingDigest","result"])||proof.bindingDigest!==bindingDigest||!dbComplete(proof.result))return hold();
   // Retry must be idempotent at the provider adapter. Never return success
   // from a request acknowledgement alone or repeat revocation for a verified job.
   // Reobserve the durable job after asynchronous database proof. Another
   // worker may have finished in the meantime. This does not replace provider
   // idempotency or authorize any actual provider operation.
   const before=await current(initial.state);if(!before)return hold();
   if(before==="database-complete"){
    const ack=await revokeProviderSessions(binding);
    if(!exact(ack,["bindingDigest","accepted"])||ack.bindingDigest!==bindingDigest||ack.accepted!==true)return hold();
   }
   const verified=await verifyProviderRevocation(binding);
   if(!exact(verified,["bindingDigest","sessionsRevoked","credentialRefreshBlocked"])||verified.bindingDigest!==bindingDigest||verified.sessionsRevoked!==true||verified.credentialRefreshBlocked!==true)return hold();
   if(!await current(before))return hold();
   if(await recordVerifiedRevocation(binding)!==true)return hold();
   return {status:"provider-session-revocation-verified",providerRevoked:true,providerErasureComplete:false,backupErasureComplete:false,identityRetained:true,releaseAdmission:false};
  }catch{return hold();}
 };
}

// Only the private worker can provide these adapters. Coalesce simultaneous
// retries within this instance. Cross-process retries require provider idempotency.
export function createTransactionRevocationWorker({enabled=false,transactions,
 readDatabaseProof,revokeProviderSessions,verifyProviderRevocation}={}){
 const pending=new Map();
 const process=createReviewedProviderRevocation({enabled,readDatabaseProof,
  revokeProviderSessions,verifyProviderRevocation,
  loadReviewedJob:jobId=>transactions.deletionWorkerRead({jobId}),
  recordVerifiedRevocation:binding=>{
   const expected=JSON.stringify(binding);
   return transactions.deletionWorkerRecord(binding,bytes=>bytes===expected);
  }
 });
 return async jobId=>{
  if(enabled!==true||!uid(jobId)||typeof transactions?.deletionWorkerRead!=="function"||
     typeof transactions?.deletionWorkerRecord!=="function")return hold();
  if(!pending.has(jobId))pending.set(jobId,process(jobId).finally(()=>pending.delete(jobId)));
  return pending.get(jobId);
 };
}
