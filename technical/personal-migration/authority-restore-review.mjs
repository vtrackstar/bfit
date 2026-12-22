// Read-only review. Never imports IndexedDB, writes records, or admits restore.
import { inspectPortableMigrationBundle, sha256 } from "./portable-migration.mjs";
import { decryptPortableMigrationBundle } from "./encrypted-portable-migration.mjs";

const AUTH="legacy.indexeddb.bfit-guest-records-v1.authority";
const exact=(v,keys)=>v && typeof v==="object" && !Array.isArray(v) && Object.keys(v).sort().join(",")===keys.slice().sort().join(",");
const knownSidecars=new Set(["authority-admission-v1","authority-external-conflict-v1"]);
const receiptPrefix="bfit-fixture-receipt:";
const hold=(reason)=>({ready:false,restoreAuthorized:false,reason,insertCount:0,unchangedCount:0,conflicts:[],deferred:[],reviewDigest:null});
async function inspectAuthorityBackup(bundle,{targetOrigin,destination,validateSnapshot}={}){
  if(typeof validateSnapshot!=="function")throw new TypeError("Production snapshot validator required");
  // Clone before the first await so the reviewed data cannot change mid-review.
  const source=structuredClone(bundle), target=structuredClone(destination);
  const inspection=await inspectPortableMigrationBundle(source,{targetOrigin});
  if(!inspection.valid)return hold("invalid-backup");
  if(inspection.crossOrigin)return hold("cross-origin-review-not-admitted");
  if(!target || target.quarantined)return hold("destination-not-ready");
  try{validateSnapshot(target);}catch{return hold("invalid-destination");}
  const auth=source.records.filter(r=>r.collection===AUTH);
  const snapshots=auth.filter(r=>r.id==="s:snapshot");
  if(snapshots.length!==1)return hold("missing-authority-snapshot");
  const record=snapshots[0];
  if(record.schemaVersion!==1||!exact(record.payload,["key","value"])||record.payload.key!=="snapshot")return hold("invalid-authority-record");
  const incoming=record.payload.value;
  try{validateSnapshot(incoming);}catch{return hold("invalid-source-snapshot");}
  if(incoming.quarantined)return hold("quarantined-source");
  if(source.source.sourceRevision!==incoming.revision)return hold("source-revision-mismatch");
  if(auth.some(r=>r!==record&&(!exact(r.payload,["key","value"])||r.schemaVersion!==1||r.id!=="s:"+r.payload.key||!knownSidecars.has(r.payload.key))))return hold("unknown-authority-sidecar");
  if(auth.some(r=>r.payload.key==="authority-external-conflict-v1"))return hold("source-external-conflict");
  // Sidecar admission is destination-specific, never transferred. All other
  // exported collections are explicitly deferred, not silently discarded.
  const deferred=source.records.filter(r=>r.collection!==AUTH).map(r=>({collection:r.collection,id:r.id}));
  const excludedAdmissionCount=auth.filter(r=>r.payload.key==="authority-admission-v1").length;
  let insertedReceiptCount=0;
  const rows=new Map(target.rows), conflicts=[];let unchangedCount=0,insertCount=0;
  for(const [key,value] of incoming.rows){
    if(rows.has(key)){
      if(rows.get(key)===value)unchangedCount++;
      else conflicts.push({key,reason:"same-row-different-content"});
    }else{
      // Preserve historical idempotency receipts, not just visible workout data.
      // Receipt revisions remain valid because the proposed revision exceeds both snapshots.
      if(key.startsWith(receiptPrefix))insertedReceiptCount++;
      rows.set(key,value);insertCount++;
    }
  }
  const baselineRevision=Math.max(target.revision,incoming.revision);
  if(baselineRevision===Number.MAX_SAFE_INTEGER)return hold("destination-revision-exhausted");
  const candidate={schema:1,revision:baselineRevision+1,quarantined:false,rows:[...rows]};
  let semanticValid=false;
  if(!conflicts.length){try{validateSnapshot(candidate);semanticValid=true;}catch{}}
  const ready=semanticValid&&!conflicts.length&&!deferred.length;
  const result={ready,restoreAuthorized:false,reason:conflicts.length?"conflicts":deferred.length?"deferred-records":!semanticValid?"invalid-combined-snapshot":"review-only",insertCount,unchangedCount,insertedReceiptCount,excludedAdmissionCount,proposedRevision:candidate.revision,conflicts,deferred,sourceRevision:incoming.revision,destinationRevision:target.revision,semanticValid,reviewDigest:await sha256({policy:"authority-insert-only-v2",sourceDigest:source.integrity.digest,destinationDigest:await sha256(target),candidateDigest:await sha256(candidate)})};
  return { ...result, candidate:ready?candidate:null, destinationDigest:await sha256(target) };
}
export async function reviewAuthorityBackup(bundle,options){
  const {candidate,destinationDigest,...summary}=await inspectAuthorityBackup(bundle,options);
  return summary;
}
export async function reviewEncryptedAuthorityBackup(envelope,passphrase,options){
  const bundle=await decryptPortableMigrationBundle(structuredClone(envelope),passphrase);
  return reviewAuthorityBackup(bundle,options);
}

// Private transaction preparation: verify both encrypted files, explicit approval,
// the exact destination snapshot, and the full reviewed insert-only candidate.
// Returns data for an eventual atomic authority adapter, never writes storage.
export async function prepareAuthorityRestore({
  incomingEnvelope,incomingPassphrase,preRestoreEnvelope,preRestorePassphrase,
  destination,targetOrigin,validateSnapshot,approvedReviewDigest,confirmed=false
}={}){
  if(confirmed!==true || !/^[a-f0-9]{64}$/.test(approvedReviewDigest??""))throw Error("Explicit restoration review approval required");
  const target=structuredClone(destination);
  const sourceFile=structuredClone(incomingEnvelope), backupFile=structuredClone(preRestoreEnvelope);
  const [incoming,backup]=await Promise.all([
    decryptPortableMigrationBundle(sourceFile,incomingPassphrase),
    decryptPortableMigrationBundle(backupFile,preRestorePassphrase)
  ]);
  const options={destination:target,targetOrigin,validateSnapshot};
  const plan=await inspectAuthorityBackup(incoming,options);
  if(!plan.ready||!plan.candidate||plan.reviewDigest!==approvedReviewDigest)throw Error("Restoration review changed or is not ready");
  const checkpoint=await inspectAuthorityBackup(backup,options);
  const backupRecord=backup.records.find(r=>r.collection===AUTH&&r.id==="s:snapshot");
  // The pre-restore file must represent the exact current authority, not merely
  // a subset or a similarly numbered revision. Non-authority collections may
  // be present in the backup but are never changed by this authority-only plan.
  if(!backupRecord || !checkpoint.semanticValid || checkpoint.conflicts.length ||
     checkpoint.insertCount!==0 || checkpoint.unchangedCount!==target.rows.length ||
     backup.source.sourceRevision!==target.revision ||
     await sha256(backupRecord.payload.value)!==await sha256(target)){
    throw Error("Verified pre-restoration backup does not match current records");
  }
  return {kind:"authority-restore-preparation-v1",expectedRevision:target.revision,
    expectedSnapshot:target,candidate:plan.candidate,reviewDigest:plan.reviewDigest,
    checkpointDigest:backup.integrity.digest,insertCount:plan.insertCount,
    noOp:plan.insertCount===0,restoreAuthorized:false};
}
