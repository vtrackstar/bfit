// Private, versioned compact diary history prototype. No persistence or
// transport, no change to the existing database schema or admission gates.
// Exact canonical records, not generic JSON patches. All changes undergo
// native semantic replay before encoding; recovery is integrity-only.
import {canonicalMixed} from "./customer-mixed-history-review.mjs";
import {strict,sha,digest} from "./customer-edge-native-replay.mjs";
import {reviewMixedDiaryAddition} from "./customer-mixed-diary-increment-review.mjs";
export const CHECKPOINT_INTERVAL=128;
export const MAX_RECOVERY_BYTES=8388608;
const enc=new TextEncoder(),prefix="bfit-nutrition-v1:";
const exact=(v,ks)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const revision=n=>Number.isSafeInteger(n)&&n>=1;
const need=v=>{if(!v)throw Error("compact history review held");};
const order=([a],[b])=>a<b?-1:a>b?1:0;
const hold=()=>({status:"review-required",restoreAuthorized:false,applyAuthorized:false,releaseAdmission:false});
const bytes=s=>enc.encode(s).length;
export async function encodeDiaryDelta({subject,priorRaw,nextRaw,baseRevision,baseDigest,nextDigest,sourceDigest,validateNutrition,replayDiary}={}){
 try{
  need(revision(baseRevision)&&baseRevision<Number.MAX_SAFE_INTEGER&&digest(sourceDigest));
  const proof=await reviewMixedDiaryAddition({subject,priorRaw,nextRaw,baseDigest,nextDigest,validateNutrition,replayDiary});
  need(proof.status==="mixed-diary-addition-reviewed");
  const key=prefix+subject,old=new Map(strict(priorRaw)).get(key),next=new Map(strict(nextRaw)).get(key),bundle=strict(next);
  const delta={domain:"customer-mixed-diary-delta-v2",revision:baseRevision+1,key,baseDigest,nextDigest,sourceDigest,oldBlobDigest:await sha(old),newBlobDigest:await sha(next),entryRaw:JSON.stringify(bundle.nutrition.diary.entries.at(-1))};
  need(bytes(delta.entryRaw)<=2000000);
  need(await applyDiaryDelta({subject,priorRaw,baseRevision,delta})===nextRaw);
  return {status:"compact-delta-reviewed",delta,restoreAuthorized:false,applyAuthorized:false,releaseAdmission:false};
 }catch{return hold();}
}
export async function applyDiaryDelta({subject,priorRaw,baseRevision,delta}={}){
 try{
  need(revision(baseRevision)&&baseRevision<Number.MAX_SAFE_INTEGER&&exact(delta,["domain","revision","key","baseDigest","nextDigest","sourceDigest","oldBlobDigest","newBlobDigest","entryRaw"]));
  need(delta.domain==="customer-mixed-diary-delta-v2"&&delta.revision===baseRevision+1&&delta.key===prefix+subject&&[delta.baseDigest,delta.nextDigest,delta.sourceDigest,delta.oldBlobDigest,delta.newBlobDigest].every(digest)&&delta.baseDigest!==delta.nextDigest&&typeof delta.entryRaw==="string"&&bytes(delta.entryRaw)<=2000000);
  const rows=strict(priorRaw);need(canonicalMixed(rows,subject)===priorRaw&&await sha(priorRaw)===delta.baseDigest);
  const map=new Map(rows),old=map.get(delta.key);need(await sha(old)===delta.oldBlobDigest);
  const bundle=strict(old),diary=bundle.nutrition.diary,entry=strict(delta.entryRaw);
  need(exact(entry,["id","date","meal","item"])&&typeof entry.id==="string"&&JSON.stringify(entry)===delta.entryRaw&&Array.isArray(diary.entries)&&diary.entries.length<5000&&!diary.entries.some(x=>x.id===entry.id));
  need(Number.isSafeInteger(bundle.revision+1)&&Number.isSafeInteger(diary.revision+1));
  bundle.revision++;diary.revision++;diary.entries.push(entry);
  const next=JSON.stringify(bundle);need(await sha(next)===delta.newBlobDigest);
  map.set(delta.key,next);
  const raw=canonicalMixed([...map].sort(order),subject);
  need(await sha(raw)===delta.nextDigest);
  return raw;
 }catch{return null;}
}
// A trusted checkpoint receipt must be read independently by the caller;
// packet-provided digests are NOT trust roots. Keep all earlier deltas for
// paginated audit/export, never silently delete them to meet a budget.
export async function reviewCheckpointTail({subject,checkpoint,tail,trustedCheckpoint,trustedHead}={}){
 try{
  need(exact(checkpoint,["subject","revision","digest","raw"])&&checkpoint.subject===subject&&revision(checkpoint.revision)&&(checkpoint.revision-1)%CHECKPOINT_INTERVAL===0);
  need(exact(trustedCheckpoint,["subject","revision","digest"])&&trustedCheckpoint.subject===subject&&trustedCheckpoint.revision===checkpoint.revision&&trustedCheckpoint.digest===checkpoint.digest&&digest(checkpoint.digest));
  need(exact(trustedHead,["subject","revision","digest"])&&trustedHead.subject===subject&&revision(trustedHead.revision)&&digest(trustedHead.digest));
  need(Array.isArray(tail)&&tail.length<CHECKPOINT_INTERVAL&&trustedHead.revision===checkpoint.revision+tail.length);
  need(typeof checkpoint.raw==='string'&&bytes(checkpoint.raw)<=2400000);
  let budget=bytes(checkpoint.raw);
  for(const delta of tail){need(delta&&typeof delta.entryRaw==='string'&&bytes(delta.entryRaw)<=2000000);budget+=bytes(JSON.stringify(delta));need(budget<=MAX_RECOVERY_BYTES);}
  let raw=checkpoint.raw,rev=checkpoint.revision;
  need(canonicalMixed(strict(raw),subject)===raw&&await sha(raw)===checkpoint.digest);
  for(const delta of tail){raw=await applyDiaryDelta({subject,priorRaw:raw,baseRevision:rev,delta});need(raw!==null);rev++;}
  need(await sha(raw)===trustedHead.digest);
  return {status:"compact-tail-integrity-verified",revision:rev,digest:trustedHead.digest,eventsReplayed:tail.length,semanticVerified:false,restoreAuthorized:false,applyAuthorized:false,releaseAdmission:false};
 }catch{return hold();}
}
