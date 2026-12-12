// Private preparation for a SINGLE authoritative partition cutover.
// No database mutation, no migration permission, no client API.
// Legacy history remains independently verifiable; preserve all workout bytes.
import {canonicalMixed} from "./customer-mixed-history-review.mjs";
import {canonical,strict,sha,digest} from "./customer-edge-native-replay.mjs";
import {reconstructNativeDiary,upgradePartitionOrdinals,reconstructStableNativeDiary,verifyStablePartitionDiary} from "./customer-partitioned-diary.mjs";
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const uint=v=>Number.isSafeInteger(v)&&v>=0;
const exact=(v,keys)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const need=v=>{if(!v)throw Error("cutover held");};
const flags={cutoverAuthorized:false,restoreAuthorized:false,applyAuthorized:false,releaseAdmission:false};
const hold=()=>({status:"review-required",...flags});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function contextBinding(c){
 need(c?.fictional===true&&uid(c.subject)&&uid(c.account)&&c.subject!==c.account&&["controlRevision","consentGeneration","sessionEpoch"].every(k=>uint(c[k]))&&c.accountFenced===false&&c.deletionPending===false&&c.syncState==="not-paused");
 return {subject:c.subject,account:c.account,controlRevision:c.controlRevision,consentGeneration:c.consentGeneration,sessionEpoch:c.sessionEpoch};
}
export async function reviewPartitionCutover({context,head,shadow,consent,reviewLegacyHistory,reviewNative,readCurrentContext,readCurrentHead,readCurrentShadow,readWriteFence}={}){
 try{
  need([reviewLegacyHistory,reviewNative,readCurrentContext,readCurrentHead,readCurrentShadow,readWriteFence].every(f=>typeof f==="function"));
  const c=contextBinding(context),{subject,account}=c;
  const h=structuredClone(head),s=structuredClone(shadow);
  need(exact(h,["account","subject","revision","generation","digest","raw"])&&h.account===account&&h.subject===subject&&uint(h.revision)&&h.revision>=1&&h.revision<Number.MAX_SAFE_INTEGER&&h.generation===0&&digest(h.digest));
  const rows=strict(h.raw);need(canonicalMixed(rows,subject)===h.raw&&await sha(h.raw)===h.digest);
  need(exact(s,["account","subject","headRevision","headDigest","manifestRaw","manifestDigest","pages"])&&s.account===account&&s.subject===subject&&s.headRevision===h.revision&&s.headDigest===h.digest&&digest(s.manifestDigest));
  const binding={...c,headRevision:h.revision,headDigest:h.digest,manifestDigest:s.manifestDigest};
  need(exact(consent,[...Object.keys(binding),"explicitTraining","explicitNutrition","explicitPartitionConversion"])&&Object.keys(binding).every(k=>consent[k]===binding[k])&&consent.explicitTraining===true&&consent.explicitNutrition===true&&consent.explicitPartitionConversion===true);
  // Caller must independently verify the original receipt and the whole
  // retained history, not merely trust a digest supplied by the requester.
  need(await reviewLegacyHistory(structuredClone(h))===true);
  const key="bfit-nutrition-v1:"+subject,food=new Map(rows).get(key),workouts=rows.filter(([k])=>k!==key);
  const nativeRaw=canonical(workouts),nativeDigest=await sha(nativeRaw);
  need(await reviewNative({subject,raw:nativeRaw,digest:nativeDigest})===true);
  const part={subject,manifestRaw:s.manifestRaw,pages:s.pages,trustedManifestDigest:s.manifestDigest};
  need(await reconstructNativeDiary(part)===food);
  const upgraded=await upgradePartitionOrdinals(part);need(upgraded.status==="stable-ordinal-upgrade-reviewed");
  const nextPart={subject,manifestRaw:upgraded.manifestRaw,pages:upgraded.pages,trustedManifestDigest:upgraded.manifestDigest};
  need(await reconstructStableNativeDiary(nextPart)===food&&same(upgraded.pages,s.pages));
  need((await verifyStablePartitionDiary(nextPart)).status==="stable-partition-diary-reviewed");
  // This is a future root format, deliberately incompatible with old mixed
  // snapshot readers. Account revision changes; nutrition revision does not.
  const rootRaw=JSON.stringify({domain:"customer-partition-root-v3",subject,account,revision:h.revision+1,generation:1,legacyRevision:h.revision,legacyDigest:h.digest,workouts,workoutDigest:nativeDigest,nutritionManifestDigest:upgraded.manifestDigest});
  const rootDigest=await sha(rootRaw);
  // Trusted server fence must explicitly attest that legacy write lanes
  // are excluded for this account before any future migration transaction.
  const fence={account,subject,headRevision:h.revision,headDigest:h.digest,sessionEpoch:c.sessionEpoch,legacyWritesBlocked:true,partitionWritesBlocked:true};
  need(same(await readWriteFence(),fence));
  need(same(contextBinding(await readCurrentContext()),c)&&same(await readCurrentHead(),h)&&same(await readCurrentShadow(),s)&&same(await readWriteFence(),fence)&&same(contextBinding(await readCurrentContext()),c));
  return {status:"partition-cutover-reviewed",legacyRevision:h.revision,legacyDigest:h.digest,nextRevision:h.revision+1,rootDigest,workoutDigest:nativeDigest,nutritionManifestDigest:upgraded.manifestDigest,pageCount:upgraded.pages.length,...flags};
 }catch{return hold();}
}
