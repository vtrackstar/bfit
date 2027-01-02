// Read-only reconsent preparation. No permission mutation or local overwrite.
import {reviewConflictFromVerifiedHistory} from "./scoped-history-review.mjs";
import {canonicalJson,sha256} from "../personal-migration/portable-migration.mjs";
const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v),uint=v=>Number.isSafeInteger(v)&&v>=0;
const same=(a,b)=>canonicalJson(a)===canonicalJson(b),need=v=>{if(!v)throw Error("reconsent held");};
const flags=()=>({consentAuthorized:false,uploadAuthorized:false,localWriteAuthorized:false,releaseAdmission:false}),hold=()=>({status:"review-required",...flags()});
export async function prepareScopedReconsent({enabled=false,explicit=false,domain,readScope,readConsent,readAttachment,readBackup,readHead,readHistory,readCheckpoint,readLocal}={}){
 // Review requires both an enabled host path and explicit user choice; neither alone restores consent.
 if(enabled!==true||explicit!==true)return hold();
 try{
  need(["training","nutrition"].includes(domain)&&[readScope,readConsent,readAttachment,readBackup,readHead,readHistory,readCheckpoint,readLocal].every(v=>typeof v==="function"));
  const read=async()=>structuredClone(await Promise.all([readScope(),readConsent(),readAttachment(),readBackup(),readCheckpoint(),readLocal()]));
  // Capture detached evidence from the scope, consent, attachment, backup, checkpoint and local record readers.
  const [s,c,a,b,k,l]=await read();
  need(exact(s,["status","accountId","subject","identityRevision","releaseAdmission"])&&s.status==="scope-verified"&&uint(s.identityRevision)&&s.identityRevision>0&&s.releaseAdmission===false);
  // Each recovered artifact must belong to the exact account, subject and selected domain.
  const bound=v=>v.accountId===s.accountId&&v.subject===s.subject&&v.domain===domain;
  // This candidate addresses the revoked revision-two/epoch-two state only; it is not general automatic reenrollment.
  need(exact(c,["status","accountId","subject","domain","identityRevision","revision","epoch","enabled","lifecycle","releaseAdmission"])&&c.status==="scope-consent-verified"&&bound(c)&&c.identityRevision===s.identityRevision&&c.lifecycle==="active"&&c.enabled===false&&c.revision===2&&c.epoch===2&&c.releaseAdmission===false);
  // An earlier attachment revision is admissible only as verified recovery evidence for the same scope.
  need(exact(a,["status","accountId","subject","domain","identityRevision","attachmentDigest","backupVerified","releaseAdmission"])&&a.status==="recovery-attachment-verified"&&bound(a)&&uint(a.identityRevision)&&a.identityRevision>0&&a.identityRevision<=s.identityRevision&&hex(a.attachmentDigest)&&a.backupVerified===true&&a.releaseAdmission===false);
  // Bind the verified backup to the exact local digest before considering a recovery merge.
  need(exact(b,["status","accountId","subject","domain","localDigest","backupDigest","releaseAdmission"])&&b.status==="recovery-backup-verified"&&bound(b)&&hex(b.backupDigest)&&hex(b.localDigest)&&b.localDigest===l.digest&&b.releaseAdmission===false);
  // A local proposal and its checkpoint must refer to the same scope and revision.
  need(bound(k)&&bound(l)&&k.revision===l.revision);
  // Special read-only revoked-scope recovery adapter is a prerequisite.
  // Normal sync history readers intentionally refuse revoked consent.
  // Pin every nested review read to the exact outer snapshot. A temporary
  // replacement that later reverts must not produce a mixed-snapshot proof.
  const pinned=(reader,expected)=>async()=>{const value=structuredClone(await reader());need(same(value,expected));return value;};
  const result=await reviewConflictFromVerifiedHistory({enabled:true,domain,readScope:pinned(readScope,s),readHead,readHistory,readCheckpoint:pinned(readCheckpoint,k),readLocal:pinned(readLocal,l)});
  need(["cloud-already-matches","merge-preview-reviewed"].includes(result.status)&&hex(result.historyProofDigest)&&hex(result.nextDigest)&&same([s,c,a,b,k,l],await read()));
  // Bind the outer evidence and verified merge result to the review digest; this still grants no consent or write authority.
  const reviewDigest=await sha256(["bfit-scoped-reconsent-review-v1",s,c,a,b,k,l.digest,result.historyProofDigest,result.nextDigest]);
  return {status:"reconsent-reviewed",domain,reviewDigest,scopeRevision:c.revision,scopeEpoch:c.epoch,baseRevision:result.baseRevision,nextDigest:result.nextDigest,counts:result.counts,...flags()};
 }catch{return hold();}
}
