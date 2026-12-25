// Default-off local recovery backup adapter. Only the selected scoped
// projection is encrypted, not a complete device backup or restore file.
// Never persists passphrases, writes authority, or grants consent/upload.
// Current scope, attachment and cloud checkpoint must be trusted readers.
import {inspectGuestAuthority} from "../../runtime/guest-record-authority.mjs";
import {assertDurableTrainingAttachment} from "./scoped-local-attachment.mjs";
import {assertDurableNutritionAttachment,projectAttachedNutrition} from "./scoped-local-nutrition-attachment.mjs";
import {validateScopedSnapshot} from "./scoped-conflict-review.mjs";
import {GUEST_AUTHORITY_ROW_KEYS as K} from "../workout-import/guest-authority-snapshot-validator.mjs";
import {createPortableMigrationBundle,canonicalJson,sha256} from "../personal-migration/portable-migration.mjs";
import {encryptPortableMigrationBundle,decryptPortableMigrationBundle} from "../personal-migration/encrypted-portable-migration.mjs";
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const uid=v=>typeof v==="string"&&/^[a-f0-9-]{36}$/.test(v),hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v),positive=v=>Number.isSafeInteger(v)&&v>0;
const need=v=>{if(!v)throw Error("recovery backup held");},same=(a,b)=>canonicalJson(a)===canonicalJson(b);
const flags={consentAuthorized:false,uploadAuthorized:false,localWriteAuthorized:false,releaseAdmission:false};
const hold=()=>({status:"review-required",...flags});
const keys=new Set([...K.native,...K.routines,...K.personal]),collection="bfit.recovery.scoped-projection.v1";
export function createScopedRecoveryBackup({enabled=false,domain,indexedDBRef=globalThis.indexedDB,readScope,readConsent,readAttachment,readCheckpoint}={}){
 if(enabled!==true)return Object.freeze({create:async()=>hold(),verify:async()=>hold()});
 if(!["training","nutrition"].includes(domain)||!indexedDBRef||![readScope,readConsent,readAttachment,readCheckpoint].every(x=>typeof x==="function"))throw Error("private recovery backup configuration");
 const read=async()=>structuredClone(await Promise.all([readScope(),readConsent(),readAttachment(),readCheckpoint()]));
 async function derive(){
  const [s,c,a,k]=await read();
  need(exact(s,["status","accountId","subject","identityRevision","releaseAdmission"])&&s.status==="scope-verified"&&uid(s.accountId)&&uid(s.subject)&&s.accountId!==s.subject&&positive(s.identityRevision)&&s.releaseAdmission===false);
  const bound={accountId:s.accountId,subject:s.subject,domain};
  need(exact(c,["status","accountId","subject","domain","identityRevision","revision","epoch","enabled","lifecycle","releaseAdmission"])&&c.status==="scope-consent-verified"&&c.accountId===s.accountId&&c.subject===s.subject&&c.domain===domain&&c.identityRevision===s.identityRevision&&positive(c.revision)&&c.revision>=2&&c.revision<Number.MAX_SAFE_INTEGER&&c.revision%2===0&&c.epoch===c.revision&&c.enabled===false&&c.lifecycle==="active"&&c.releaseAdmission===false);
  need(a?.status===(domain==="training"?"local-attachment-verified":"nutrition-attachment-verified")&&a.accountId===s.accountId&&a.subject===s.subject&&positive(a.identityRevision)&&a.identityRevision<=s.identityRevision&&a.backupVerified===true&&a.releaseAdmission===false);
  need(exact(k,["accountId","subject","domain","revision","digest"])&&k.accountId===s.accountId&&k.subject===s.subject&&k.domain===domain&&positive(k.revision)&&k.revision<=64&&hex(k.digest));
  const observed=await inspectGuestAuthority(indexedDBRef);need(observed.status==="ready");const snapshot=observed.snapshot;
  if(domain==="training")assertDurableTrainingAttachment(snapshot,a);else assertDurableNutritionAttachment(snapshot,a);
  const raw=domain==="training"?JSON.stringify(snapshot.rows.filter(([key])=>keys.has(key)).sort(([x],[y])=>x<y?-1:x>y?1:0)):projectAttachedNutrition(snapshot,a.localOwner,s.subject);
  const local={...bound,revision:k.revision,digest:await sha256(raw),raw};
  await validateScopedSnapshot(local,s,domain);need(local.digest===k.digest);
  const attachmentDigest=await sha256(["bfit-scoped-recovery-attachment-v1",a]);
  const proof={status:"recovery-attachment-verified",...bound,identityRevision:a.identityRevision,attachmentDigest,backupVerified:true,releaseAdmission:false};
  const payload={schema:1,scope:s,consent:c,attachmentDigest,checkpoint:k,local,localRevision:snapshot.revision};
  const pin=await sha256(["bfit-scoped-recovery-backup-v1",payload]);
  need(same([s,c,a,k],await read()));
  const after=await inspectGuestAuthority(indexedDBRef);need(after.status==="ready"&&same(snapshot,after.snapshot));
  return {payload,pin,proof,local,k};
 }
 return Object.freeze({
  async create({explicit=false,passphrase}={}){
   if(explicit!==true)return hold();
   try{
    const x=await derive(),origin=globalThis.location.origin;
    const bundle=await createPortableMigrationBundle({sourceOrigin:origin,sourceRevision:x.payload.localRevision,records:[{collection,id:"scoped-recovery",schemaVersion:1,updatedAt:new Date().toISOString(),payload:x.payload}]});
    const envelope=await encryptPortableMigrationBundle(bundle,passphrase);
    need((await derive()).pin===x.pin);
    return {status:"scoped-recovery-backup-created",envelope,envelopeDigest:await sha256(envelope),savedFileVerified:false,...flags};
   }catch{return hold();}
  },
  async verify({explicit=false,fileText,passphrase}={}){
   if(explicit!==true||typeof fileText!=="string"||fileText.length>40000000)return hold();
   try{
    const x=await derive(),envelope=JSON.parse(fileText),bundle=await decryptPortableMigrationBundle(envelope,passphrase);
    need(bundle.source.origin===globalThis.location.origin&&bundle.source.sourceRevision===x.payload.localRevision&&bundle.records.length===1);
    const row=bundle.records[0];need(row.collection===collection&&row.id==="scoped-recovery"&&row.schemaVersion===1&&same(row.payload,x.payload));
    need((await derive()).pin===x.pin);
    const backup={status:"recovery-backup-verified",accountId:x.local.accountId,subject:x.local.subject,domain,localDigest:x.local.digest,backupDigest:await sha256(envelope),...(x.payload.consent.epoch>=4?{scopeEpoch:x.payload.consent.epoch,identityRevision:x.payload.scope.identityRevision}:{}),releaseAdmission:false};
    // Caller can feed this read-only evidence to the matching recovery
    // review; no plaintext backup content is returned beyond scoped local.
    return {status:"scoped-recovery-backup-verified",attachment:x.proof,backup,checkpoint:x.k,local:x.local,...flags};
   }catch{return hold();}
  }
 });
}
