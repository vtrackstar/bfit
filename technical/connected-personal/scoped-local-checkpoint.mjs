// Private local checkpoint proof. The existing authority's atomic apply
// marker is the durable record; no second checkpoint store or record copies.
import {inspectGuestAuthority} from "../../runtime/guest-record-authority.mjs";
import {assertDurableTrainingAttachment} from "./scoped-local-attachment.mjs";
import {assertDurableNutritionAttachment,projectAttachedNutrition} from "./scoped-local-nutrition-attachment.mjs";
import {GUEST_AUTHORITY_ROW_KEYS as K} from "../workout-import/guest-authority-snapshot-validator.mjs";
import {sha256,canonicalJson} from "../personal-migration/portable-migration.mjs";
const need=v=>{if(!v)throw Error("checkpoint held");},same=(a,b)=>canonicalJson(a)===canonicalJson(b);
const keys=new Set([...K.native,...K.routines,...K.personal]);
const action=i=>JSON.stringify(["bfit-scoped-local-apply-v1",i.account,i.subject,i.request,i.identityRevision,i.consentRevision,i.epoch,i.baseRevision+1,i.nextDigest,i.sourceDigest]);
export function createLocalTrainingCheckpointVerifier({indexedDBRef=globalThis.indexedDB,readAttachment}={}){
 if(!indexedDBRef||typeof readAttachment!=="function")throw Error("private checkpoint configuration");
 return async(intent,scope)=>{
  try{
   need(intent.domain==="training"&&intent.account===scope.accountId&&intent.subject===scope.subject&&intent.identityRevision===scope.identityRevision);
   const a=structuredClone(await readAttachment());need(a?.status==="local-attachment-verified"&&a.accountId===intent.account&&a.subject===intent.subject&&a.identityRevision===intent.identityRevision&&a.backupVerified===true&&a.releaseAdmission===false);
   const o=await inspectGuestAuthority(indexedDBRef);need(o.status==="ready");
   const s=o.snapshot;assertDurableTrainingAttachment(s,a);
   const row=s.rows.find(([k])=>k==="bfit-fixture-receipt:"+intent.request);need(row);
   const marker=JSON.parse(row[1]);need(marker.id===intent.request&&marker.action===action(intent)&&marker.revision>a.attachmentRevision&&marker.revision<=s.revision);
   const raw=JSON.stringify(s.rows.filter(([k])=>keys.has(k)).sort(([x],[y])=>x<y?-1:x>y?1:0));
   need(await sha256(raw)===intent.nextDigest);
   const after=await inspectGuestAuthority(indexedDBRef);need(after.status==="ready"&&same(s,after.snapshot)&&same(a,await readAttachment()));
   return {status:"local-checkpoint-verified",accountId:intent.account,subject:intent.subject,domain:"training",request:intent.request,revision:intent.baseRevision+1,digest:intent.nextDigest,localRevision:marker.revision,releaseAdmission:false};
  }catch{return null;}
 };
}

 // Nutrition has its own attachment and apply marker, not training consent.
export function createLocalNutritionCheckpointVerifier({indexedDBRef=globalThis.indexedDB,readNutritionAttachment}={}){
 if(!indexedDBRef||typeof readNutritionAttachment!=="function")throw Error("private nutrition checkpoint configuration");
 return async(intent,scope)=>{
  try{
   need(intent.domain==="nutrition"&&intent.account===scope.accountId&&intent.subject===scope.subject&&intent.identityRevision===scope.identityRevision);
   const a=structuredClone(await readNutritionAttachment());need(a?.status==="nutrition-attachment-verified"&&a.accountId===intent.account&&a.subject===intent.subject&&a.identityRevision===intent.identityRevision&&a.backupVerified===true&&a.releaseAdmission===false);
   const o=await inspectGuestAuthority(indexedDBRef);need(o.status==="ready");
   const s=o.snapshot;assertDurableNutritionAttachment(s,a);
   const row=s.rows.find(([k])=>k==="bfit-fixture-receipt:"+intent.request);need(row);
   const marker=JSON.parse(row[1]),expected=JSON.stringify(["bfit-scoped-local-nutrition-apply-v1",intent.account,intent.subject,intent.request,intent.identityRevision,intent.consentRevision,intent.epoch,intent.baseRevision+1,intent.nextDigest,intent.sourceDigest]);
   need(marker.id===intent.request&&marker.action===expected&&marker.revision>a.attachmentRevision&&marker.revision<=s.revision);
   const raw=projectAttachedNutrition(s,a.localOwner,intent.subject);need(await sha256(raw)===intent.nextDigest);
   const after=await inspectGuestAuthority(indexedDBRef);need(after.status==="ready"&&same(s,after.snapshot)&&same(a,await readNutritionAttachment()));
   return {status:"local-checkpoint-verified",accountId:intent.account,subject:intent.subject,domain:"nutrition",request:intent.request,revision:intent.baseRevision+1,digest:intent.nextDigest,localRevision:marker.revision,releaseAdmission:false};
  }catch{return null;}
 };
}
