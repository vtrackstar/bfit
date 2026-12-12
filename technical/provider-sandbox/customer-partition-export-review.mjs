// Private current-state account export reviewer. No restore, download,
// provider call, authorization grant, or historical-deletion claim.
// The caller must independently authenticate the subject and trusted head,
// use account-scoped readers, and recheck lifecycle immediately before delivery.
import {strict,sha,digest,canonical} from "./customer-edge-native-replay.mjs";
import {verifyStablePartitionDiary} from "./customer-partitioned-diary.mjs";
const exact=(v,ks)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const need=v=>{if(!v)throw Error("export held");};
const flags={restoreAuthorized:false,deliveryAuthorized:false,releaseAdmission:false};
const bytes=s=>new TextEncoder().encode(s).length;
export async function reviewCurrentPartitionExport({subject,account,trustedHead,readCurrent,readContext,expectedContext}={}){
 try{
  need(uid(subject)&&uid(account)&&subject!==account&&typeof readCurrent==="function"&&typeof readContext==="function");
  need(exact(trustedHead,["revision","generation","digest","manifestDigest"])&&trustedHead.generation===1&&Number.isSafeInteger(trustedHead.revision)&&trustedHead.revision>=2&&trustedHead.revision<=5001&&digest(trustedHead.digest)&&digest(trustedHead.manifestDigest));
  const validContext=c=>exact(c,["subject","account","session","identityRevision","epoch","lifecycle"])&&c.subject===subject&&c.account===account&&uid(c.session)&&Number.isSafeInteger(c.identityRevision)&&c.identityRevision>=0&&Number.isSafeInteger(c.epoch)&&c.epoch>=0&&["active","paused"].includes(c.lifecycle);
  need(validContext(expectedContext));
  const same=async()=>{const c=await readContext();return validContext(c)&&Object.keys(expectedContext).every(k=>c[k]===expectedContext[k]);};
  need(await same());
  const head=await readCurrent(-1);
  need(exact(head,["status","revision","generation","rootRaw","manifestRaw","releaseAdmission"])&&head.status==="partition-current-root-ready"&&head.revision===trustedHead.revision&&head.generation===1&&head.releaseAdmission===false);
  need(typeof head.rootRaw==="string"&&bytes(head.rootRaw)<=300000&&await sha(head.rootRaw)===trustedHead.digest&&typeof head.manifestRaw==="string"&&bytes(head.manifestRaw)<=2000000&&await sha(head.manifestRaw)===trustedHead.manifestDigest);
  const root=strict(head.rootRaw),manifest=strict(head.manifestRaw);
  need(exact(root,["domain","subject","account","revision","generation","legacyRevision","legacyDigest","workouts","workoutDigest","nutritionManifestDigest"])&&root.domain==="customer-partition-root-v3"&&root.subject===subject&&root.account===account&&root.revision===trustedHead.revision&&root.generation===1&&root.legacyRevision===1&&digest(root.legacyDigest)&&root.nutritionManifestDigest===trustedHead.manifestDigest);
  need(Array.isArray(root.workouts)&&canonical(root.workouts)===JSON.stringify(root.workouts)&&await sha(JSON.stringify(root.workouts))===root.workoutDigest);
  need(Array.isArray(manifest.pages)&&manifest.pages.length<=4096);
  const pages=[];
  let total=bytes(head.rootRaw)+bytes(head.manifestRaw);
  for(const [ordinal,d] of manifest.pages.entries()){
   need(digest(d.digest)&&Number.isSafeInteger(d.bytes)&&d.bytes>0&&d.bytes<=262144);
   const p=await readCurrent(ordinal);
   need(exact(p,["status","ordinal","digest","raw","releaseAdmission"])&&p.status==="partition-page-ready"&&p.ordinal===ordinal&&p.releaseAdmission===false&&p.digest===d.digest&&typeof p.raw==="string"&&bytes(p.raw)===d.bytes&&await sha(p.raw)===d.digest);
   total+=d.bytes;need(total<=67108864+2300000);pages.push([p.digest,p.raw]);
  }
  const verified=await verifyStablePartitionDiary({subject,manifestRaw:head.manifestRaw,pages,trustedManifestDigest:trustedHead.manifestDigest});
  need(verified.status==="stable-partition-diary-reviewed"&&await same());
  const final=await readCurrent(-1);need(JSON.stringify(final)===JSON.stringify(head)&&await same());
  // Current logical records only. Prior versions, auth identity metadata,
  // receipts, retired entry IDs and lifecycle internals are not a full export.
  const shell=strict(manifest.shellRaw);
  const records=pages.flatMap(([,raw])=>strict(raw).records).sort((a,b)=>a.sequence-b.sequence);
  shell.nutrition.diary.entries=records.map(r=>r.entry);
  const archive={schema:"bfit-current-training-nutrition-export-v1",revision:root.revision,workouts:root.workouts.map(([key,raw])=>({key,state:strict(raw)})),nutrition:shell.nutrition,habits:shell.habits};
  return {status:"current-partition-export-reviewed",archive,entryCount:records.length,workoutCount:root.workouts.length,historyComplete:false,...flags};
 }catch{return {status:"review-required",...flags};}
}
