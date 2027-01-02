// Read-only recovery review for an already matching verified local snapshot.
// No consent grant, upload, local write or authorization to fetch revoked history.
import {validateScopedSnapshot} from "./scoped-conflict-review.mjs";
import {canonicalJson,sha256} from "../personal-migration/portable-migration.mjs";
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[a-f0-9]{12}$/.test(v);
const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const positive=v=>Number.isSafeInteger(v)&&v>=1;
const need=v=>{if(!v)throw Error("recovery held");};
const flags=()=>({consentAuthorized:false,uploadAuthorized:false,localWriteAuthorized:false,releaseAdmission:false});
const hold=()=>({status:"review-required",...flags()});
export async function reviewMatchingRecoveryHead({enabled=false,explicit=false,domain,readScope,readConsent,readRecoveryHead,readAttachment,readBackup,readCheckpoint,readLocal}={}){
 // Recovery is an explicit review action and is disabled by default.
 if(enabled!==true||explicit!==true)return hold();
 try{
  need(["training","nutrition"].includes(domain)&&[readScope,readConsent,readRecoveryHead,readAttachment,readBackup,readCheckpoint,readLocal].every(v=>typeof v==="function"));
  const read=async()=>structuredClone(await Promise.all([readScope(),readConsent(),readRecoveryHead(),readAttachment(),readBackup(),readCheckpoint(),readLocal()]));
  // Review independently supplied scope, consent, recovery head, attachment, verified backup, checkpoint and local evidence together.
  const [s,c,h,a,b,k,l]=await read();
  need(exact(s,["status","accountId","subject","identityRevision","releaseAdmission"])&&s.status==="scope-verified"&&uid(s.accountId)&&uid(s.subject)&&s.accountId!==s.subject&&positive(s.identityRevision)&&s.releaseAdmission===false);
  const bound=v=>v.accountId===s.accountId&&v.subject===s.subject&&v.domain===domain;
  // The matching recovery path requires a currently disabled scope at an even consent revision; it does not re-enable consent.
  need(exact(c,["status","accountId","subject","domain","identityRevision","revision","epoch","enabled","lifecycle","releaseAdmission"])&&c.status==="scope-consent-verified"&&bound(c)&&c.identityRevision===s.identityRevision&&positive(c.revision)&&c.revision>=2&&c.revision<Number.MAX_SAFE_INTEGER&&c.revision%2===0&&c.epoch===c.revision&&c.enabled===false&&c.lifecycle==="active"&&c.releaseAdmission===false);
  need(exact(h,["status","accountId","subject","domain","identityRevision","scopeRevision","scopeEpoch","revision","digest","consentAuthorized","uploadAuthorized","releaseAdmission"])&&h.status==="recovery-head-reviewed"&&bound(h)&&h.identityRevision===s.identityRevision&&h.scopeRevision===c.revision&&h.scopeEpoch===c.epoch&&positive(h.revision)&&h.revision<=64&&hex(h.digest)&&h.consentAuthorized===false&&h.uploadAuthorized===false&&h.releaseAdmission===false);
  need(exact(a,["status","accountId","subject","domain","identityRevision","attachmentDigest","backupVerified","releaseAdmission"])&&a.status==="recovery-attachment-verified"&&bound(a)&&positive(a.identityRevision)&&a.identityRevision<=s.identityRevision&&hex(a.attachmentDigest)&&a.backupVerified===true&&a.releaseAdmission===false);
  // Later recovery epochs require backup evidence bound to the current consent epoch and identity revision.
  need(exact(b,["status","accountId","subject","domain","localDigest","backupDigest","releaseAdmission",...(c.epoch>=4?["scopeEpoch","identityRevision"]:[])])&&b.status==="recovery-backup-verified"&&bound(b)&&hex(b.backupDigest)&&b.localDigest===h.digest&&(c.epoch===2||(b.scopeEpoch===c.epoch&&b.identityRevision===s.identityRevision))&&b.releaseAdmission===false);
  // The reviewed checkpoint must already equal the exact retained head.
  need(exact(k,["accountId","subject","domain","revision","digest"])&&bound(k)&&k.revision===h.revision&&k.digest===h.digest);
  await validateScopedSnapshot(l,s,domain);
  // Local validated bytes must already match the head; this review never copies cloud records onto the device.
  need(l.revision===h.revision&&l.digest===h.digest);
  // Reobserve every independent evidence source before returning the review digest.
  need(canonicalJson([s,c,h,a,b,k,l])===canonicalJson(await read()));
  const reviewDigest=await sha256(["bfit-matching-recovery-head-v1",s,c,h,a,b,k,l.digest]);
  return {status:"matching-recovery-reviewed",domain,scopeRevision:c.revision,scopeEpoch:c.epoch,baseRevision:h.revision,baseDigest:h.digest,reviewDigest,...flags()};
 }catch{return hold();}
}
