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

// Explicit keep-both review for two distinct single diary additions.
// No generic merge, deletion, apply, upload or release authority.
export async function reviewMixedDiaryRebase(args={}){
 try{
  const {reviewBranch,reviewCandidate,readCurrentContext,readCurrentLocal,readCurrentRemote,replayDiary,reviewRebased}=args;
  if(![reviewBranch,reviewCandidate,readCurrentContext,readCurrentLocal,readCurrentRemote,replayDiary,reviewRebased].every(x=>typeof x==="function"))return hold();
  const {context,base,local,remote,receipt,consent,decision}=structuredClone(Object.fromEntries(["context","base","local","remote","receipt","consent","decision"].map(k=>[k,args[k]])));
  const subject=fence(context).subject;
  if(!exact(decision,["choice","baseDigest","localDigest","remoteDigest","explicit"])||decision.choice!=="keep-both-diary-additions"||decision.explicit!==true||
   decision.baseDigest!==base.digest||decision.localDigest!==local.digest||decision.remoteDigest!==remote.digest)return hold();
  const check=()=>reviewMixedReconciliation({context,base,local,remote,receipt,consent,reviewBranch,reviewCandidate,readCurrentContext,readCurrentLocal,readCurrentRemote});
  const checked=await check();
  if(checked.status!=="review-required"||checked.conflictCount!==1)return hold();
  const [bm,lm,rm]=await Promise.all([base,local,remote].map(s=>snapshot(s,subject)));
  const key="bfit-nutrition-v1:"+subject;
  if(!bm.has(key)||!lm.has(key)||!rm.has(key)||bm.size!==lm.size||bm.size!==rm.size||
   [...bm].some(([k,v])=>k!==key&&(lm.get(k)!==v||rm.get(k)!==v)))return hold();
  const b=strict(bm.get(key)),l=strict(lm.get(key)),r=strict(rm.get(key));
  const prior=b.nutrition.diary.entries;
  const append=value=>{
   const entries=value.nutrition.diary.entries;
   if(!Array.isArray(prior)||!Array.isArray(entries)||entries.length!==prior.length+1||!same(entries.slice(0,-1),prior)||
    value.revision!==b.revision+1||value.nutrition.diary.revision!==b.nutrition.diary.revision+1)return null;
   const copy=structuredClone(value);
   copy.revision=b.revision;copy.nutrition.diary.revision=b.nutrition.diary.revision;copy.nutrition.diary.entries=prior;
   const entry=entries.at(-1);
   return same(copy,b)&&typeof entry?.id==="string"&&entry.id.length>0&&!prior.some(x=>x.id===entry.id)?entry:null;
  };
  const left=append(l),right=append(r);
  if(!left||!right||left.id===right.id||remote.revision>=1025)return hold();
  for(const branch of [local,remote])if(await reviewBranch({subject,base:structuredClone(base),branch:structuredClone(branch)})!==true)return hold();
  const rebased=await replayDiary(structuredClone(r),subject,structuredClone(left));
  if(!rebased||rebased.revision!==r.revision+1||rebased.nutrition.diary.revision!==r.nutrition.diary.revision+1||
   !same(rebased.nutrition.diary.entries,[...r.nutrition.diary.entries,left]))return hold();
  const untouched=structuredClone(rebased);
  untouched.revision=r.revision;untouched.nutrition.diary.revision=r.nutrition.diary.revision;untouched.nutrition.diary.entries=r.nutrition.diary.entries;
  if(!same(untouched,r))return hold();
  const raw=canonicalMixed([...rm].map(([k,v])=>[k,k===key?JSON.stringify(rebased):v]),subject),candidateDigest=await sha(raw);
  if(await reviewRebased({subject,priorRaw:remote.raw,nextRaw:raw,baseDigest:remote.digest,nextDigest:candidateDigest})!==true)return hold();
  const final=await check();
  if(final.status!=="review-required"||final.conflictCount!==1)return hold();
  return {status:"mixed-diary-rebase-reviewed",choice:decision.choice,baseDigest:base.digest,localDigest:local.digest,remoteDigest:remote.digest,candidateDigest,proposedRevision:remote.revision+1,retainedEntries:rebased.nutrition.diary.entries.length,...flags};
 }catch{return hold();}
}

// Two independent native adds after one initial entry. Reconstruct only
// exact known branches and the intermediate local append. No writer here.
export async function reviewKeepBothDevice({subject,chain,beforeDigest,emptyBundle,transition}){
 if(!Array.isArray(chain)||chain.length!==3||!digest(beforeDigest))return null;
 const entries=strict(chain[2]).nutrition.diary.entries;
 if(entries.length!==3||new Set(entries.map(e=>e.id)).size!==3)return null;
 function replay(order){
  let bundle=emptyBundle(subject);
  for(const i of order)bundle=transition(bundle,subject,bundle.revision,{type:"diary",action:{type:"add",entry:entries[i]}});
  return JSON.stringify(bundle);
 }
 // Prove every remote byte, including metadata, from the native adapter.
 for(let i=0;i<3;i++)if(replay([0,1,2].slice(0,i+1))!==chain[i])return null;
 for(const order of [[0,1],[0,2],[1],[2],[1,0],[2,0]]){
  const prior=replay(order);
  if(await sha(prior)!==beforeDigest)continue;
  return {prior,next:replay([...order,[0,1,2].find(i=>!order.includes(i))])};
 }
 return null;
}
