// Private three-way mixed reconciliation review, not a merge/write authority.
// Exact confirmed base is mandatory. Never choose between divergent writes
// to the same record, interpret a missing row as deletion, or overwrite a
// confirmed newer remote history. Trusted lane reviewers are server adapters.
import {canonicalMixed} from "./customer-mixed-history-review.mjs";
import {strict,sha,digest} from "./customer-edge-native-replay.mjs";
const uid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const rev=v=>Number.isSafeInteger(v)&&v>=0;
const exact=(v,ks)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const flags={uploadAuthorized:false,applyAuthorized:false,restoreAuthorized:false,releaseAdmission:false};
const hold=()=>({status:"review-required",...flags});
function fence(c){
 if(!c||c.fictional!==true||!uid(c.subject)||!uid(c.account)||c.subject===c.account||!["controlRevision","sessionEpoch","consentGeneration"].every(k=>rev(c[k]))||c.accountFenced!==false||c.deletionPending!==false||c.syncState!=="not-paused")throw Error("context");
 return {subject:c.subject,account:c.account,controlRevision:c.controlRevision,sessionEpoch:c.sessionEpoch,consentGeneration:c.consentGeneration};
}
async function snapshot(s,subject){
 if(!exact(s,["subject","revision","raw","digest"])||s.subject!==subject||!rev(s.revision)||s.revision<1||!digest(s.digest))throw Error("snapshot");
 const rows=strict(s.raw);
 if(canonicalMixed(rows,subject)!==s.raw||await sha(s.raw)!==s.digest)throw Error("bytes");
 return new Map(rows);
}
export async function reviewMixedReconciliation({context,base,local,remote,receipt,consent,reviewBranch,reviewCandidate,readCurrentContext,readCurrentLocal,readCurrentRemote}={}){
 try{
  if(![reviewBranch,reviewCandidate,readCurrentContext,readCurrentLocal,readCurrentRemote].every(x=>typeof x==="function"))return hold();
  const binding=fence(context),subject=binding.subject;
  // Capture the review inputs before yielding to hashing or native review.
  // Later caller mutations cannot rewrite the consent or baseline binding.
  receipt=structuredClone(receipt);consent=structuredClone(consent);
  const [b,l,r]=[base,local,remote].map(x=>structuredClone(x));
  const [bm,lm,rm]=await Promise.all([b,l,r].map(s=>snapshot(s,subject)));
  // Receipt comes from trusted verified baseline storage, never request data.
  if(!exact(receipt,["subject","account","baseRevision","baseDigest"])||receipt.subject!==subject||receipt.account!==binding.account||receipt.baseRevision!==b.revision||receipt.baseDigest!==b.digest)return hold();
  if(!exact(consent,[...Object.keys(binding),"baseDigest","localDigest","remoteDigest","explicitTraining","explicitNutrition"])||Object.keys(binding).some(k=>consent[k]!==binding[k])||consent.baseDigest!==b.digest||consent.localDigest!==l.digest||consent.remoteDigest!==r.digest||consent.explicitTraining!==true||consent.explicitNutrition!==true)return hold();
  // Local and remote revisions are branch-specific, not interchangeable.
  for(const s of [l,r])if(s.revision<b.revision||(s.revision===b.revision)!==(s.digest===b.digest))return hold();
  const proposed=[],conflicts=[],keys=[...new Set([...bm.keys(),...lm.keys(),...rm.keys()])].sort();
  for(const k of keys){
   const old=bm.get(k),left=lm.get(k),right=rm.get(k);
   if(old!==undefined&&(left===undefined||right===undefined)){conflicts.push(k);continue;}
   if(left===right){if(left!==undefined)proposed.push([k,left]);continue;}
   if(left===old){proposed.push([k,right]);continue;}
   if(right===old){proposed.push([k,left]);continue;}
   conflicts.push(k);
  }
  // Conflict counts also describe private account records. Do not expose
  // counts from stale context or either superseded branch, even on a hold.
  const stillCurrent=async()=>{
   if(!same(fence(await readCurrentContext()),binding))return false;
   const observe=async read=>structuredClone(await read());
   const [nowLocal,nowRemote]=await Promise.all([observe(readCurrentLocal),observe(readCurrentRemote)]);
   await Promise.all([snapshot(nowLocal,subject),snapshot(nowRemote,subject)]);
   return same(nowLocal,l)&&same(nowRemote,r)&&same(fence(await readCurrentContext()),binding);
  };
  if(conflicts.length)return await stillCurrent()?{...hold(),conflictCount:conflicts.length}:hold();
  for(const s of [l,r]){
   if(s.digest!==b.digest&&await reviewBranch({subject,base:structuredClone(b),branch:structuredClone(s)})!==true)return hold();
  }
  const candidateRaw=canonicalMixed(proposed,subject),candidateDigest=await sha(candidateRaw);
  if(await reviewCandidate({subject,raw:candidateRaw,digest:candidateDigest})!==true)return hold();
  if(!await stillCurrent())return hold();
  // No candidate record bytes returned and no automatic local or server apply.
  return {status:"mixed-reconciliation-reviewed",baseDigest:b.digest,localDigest:l.digest,remoteDigest:r.digest,candidateDigest,recordCount:proposed.length,...flags};
 }catch{return hold();}
}
