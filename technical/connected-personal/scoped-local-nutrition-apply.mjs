import {scopeEpochFields,validIntentEpoch,matchingReceiptEpoch,readCurrentLocalConsent,scopedLocalAction} from "./scoped-local-consent.mjs";
import {assertDurableNutritionAttachment,projectAttachedNutrition} from "./scoped-local-nutrition-attachment.mjs";
import {encodeBundle} from "../nutrition/nutrition-local-adapter.mjs";
// Private, default-off additive nutrition diary apply candidate. The host
// must supply independent authenticated scope, durable attachment, verified
// pending receipt and verified historical cloud revision readers. No guest
// account attachment is inferred from a receipt; no route mounts this module.
import {inspectGuestAuthority,mutateGuestAuthority,validateGuestSnapshot} from "../../runtime/guest-record-authority.mjs";
import {validateScopedSnapshot,replayNutritionAdditions} from "./scoped-conflict-review.mjs";
import {canonicalJson,sha256} from "../personal-migration/portable-migration.mjs";
const N="bfit-nutrition-v1:";
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v),requestId=v=>uid(v)&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v),hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const need=v=>{if(!v)throw Error("local apply held");},same=(a,b)=>canonicalJson(a)===canonicalJson(b);
const flags=()=>({uploadAuthorized:false,releaseAdmission:false,localWriteAuthorized:false}),hold=()=>({status:"review-required",...flags()});
const snapDigest=s=>sha256(JSON.stringify([s.schema,s.revision,s.quarantined,s.rows]));
const keys=["account","subject","request","identityRevision","consentRevision","epoch","sourceDigest","nextDigest","domain","baseDigest","baseRevision","historyProofDigest","localDigest","explicit"];
export function createScopedLocalNutritionApply({enabled=false,indexedDBRef=globalThis.indexedDB,readScope,readAttachment,readPending,readCloudRevision,readConsent}={}){
 if(enabled!==true)return Object.freeze({prepare:async()=>hold(),apply:async()=>hold()});
 if(!indexedDBRef||![readScope,readAttachment,readPending,readCloudRevision].every(v=>typeof v==="function"))throw Error("private local apply configuration");
 async function derive(){
  const scope=structuredClone(await readScope()),attachment=structuredClone(await readAttachment()),pending=structuredClone(await readPending());
  need(exact(scope,["status","accountId","subject","identityRevision","releaseAdmission"])&&scope.status==="scope-verified"&&uid(scope.accountId)&&uid(scope.subject)&&scope.accountId!==scope.subject&&Number.isSafeInteger(scope.identityRevision)&&scope.identityRevision>=1&&scope.releaseAdmission===false);
  need(exact(attachment,["status","accountId","subject","identityRevision","backupVerified","releaseAdmission","request","action","attachmentRevision","localOwner"])&&attachment.status==="nutrition-attachment-verified"&&attachment.accountId===scope.accountId&&attachment.subject===scope.subject&&attachment.identityRevision===scope.identityRevision&&attachment.backupVerified===true&&attachment.releaseAdmission===false);
  need(exact(pending,["schema","intent","receipt"])&&pending.schema==="bfit-scoped-receipt-v1");
  const i=pending.intent,r=pending.receipt;
  need(exact(i,[...keys,...scopeEpochFields(i??{})])&&validIntentEpoch(i)&&i.account===scope.accountId&&i.subject===scope.subject&&i.identityRevision===scope.identityRevision&&i.domain==="nutrition"&&i.explicit===true&&requestId(i.request)&&Number.isSafeInteger(i.baseRevision)&&i.baseRevision>=1&&i.baseRevision<=63&&Number.isSafeInteger(i.consentRevision)&&i.consentRevision>=0&&Number.isSafeInteger(i.epoch)&&i.epoch>=1&&[i.sourceDigest,i.nextDigest,i.baseDigest,i.historyProofDigest,i.localDigest].every(hex)&&i.nextDigest!==i.baseDigest&&i.sourceDigest===await sha256(JSON.stringify(["bfit-scoped-update-source-v1",i.historyProofDigest,i.localDigest])));
  need(exact(r,["status","subject","account","domain","request","sourceDigest","baseDigest","revision","digest","uploadAuthorized","releaseAdmission",...scopeEpochFields(i)])&&matchingReceiptEpoch(r,i)&&r.status==="receipt-verified"&&r.subject===i.subject&&r.account===i.account&&r.domain===i.domain&&r.request===i.request&&r.sourceDigest===i.sourceDigest&&r.baseDigest===i.baseDigest&&r.revision===i.baseRevision+1&&r.digest===i.nextDigest&&r.uploadAuthorized===false&&r.releaseAdmission===false);
  const consent=await readCurrentLocalConsent(readConsent,scope,i);
  let cloud=structuredClone(await readCloudRevision({accountId:i.account,subject:i.subject,domain:i.domain,revision:r.revision,digest:r.digest,...(Object.hasOwn(i,"scopeEpoch")?{scopeEpoch:i.scopeEpoch}: {})}));
  if(Object.hasOwn(i,"scopeEpoch")){need(cloud?.scopeEpoch===i.scopeEpoch&&cloud.scopeRevision===i.scopeEpoch);const {scopeEpoch,scopeRevision,...snapshot}=cloud;cloud=snapshot;}
  need(cloud?.revision===r.revision&&cloud.digest===r.digest);
  const c=await validateScopedSnapshot(cloud,scope,"nutrition");
  const observed=await inspectGuestAuthority(indexedDBRef);need(observed.status==="ready");
  const snapshot=observed.snapshot;assertDurableNutritionAttachment(snapshot,attachment);
  const localRaw=projectAttachedNutrition(snapshot,attachment.localOwner,i.subject),localDigest=await sha256(localRaw);
  const local=await validateScopedSnapshot({accountId:i.account,subject:i.subject,domain:"nutrition",revision:i.baseRevision,digest:localDigest,raw:localRaw},scope,"nutrition");
  const action=scopedLocalAction(i,r.revision,r.digest);
  const key="bfit-fixture-receipt:"+i.request,old=new Map(snapshot.rows),prior=old.get(key);
  need(same(scope,await readScope())&&same(attachment,await readAttachment())&&same(pending,await readPending())&&same(consent,await readCurrentLocalConsent(readConsent,scope,i)));
  const after=await inspectGuestAuthority(indexedDBRef);need(after.status==="ready"&&same(snapshot,after.snapshot));
  if(prior!==undefined){
   const v=JSON.parse(prior);need(v.id===i.request&&v.action===action&&localDigest===r.digest);
   return {already:true,revision:snapshot.revision,request:i.request,cloudRevision:r.revision,digest:r.digest};
  }
  need(localDigest===i.localDigest);
  const added=replayNutritionAdditions(local.bundle,c.bundle);
  const mapped=structuredClone(c.bundle);mapped.owner=attachment.localOwner;mapped.nutrition.owner=attachment.localOwner;
  const foodKey=N+attachment.localOwner,foodRaw=encodeBundle(mapped,attachment.localOwner);
  const next=new Map(old);need(next.has(foodKey));next.set(foodKey,foodRaw);
  next.set(key,JSON.stringify({id:i.request,action,revision:snapshot.revision+1}));
  const candidate=validateGuestSnapshot({schema:1,revision:snapshot.revision+1,quarantined:false,rows:[...next]});
  need(await sha256(projectAttachedNutrition(candidate,attachment.localOwner,i.subject))===r.digest);
  const reviewDigest=await sha256(["bfit-scoped-local-nutrition-review-v1",scope,attachment,i,r,await snapDigest(snapshot),await snapDigest(candidate)]);
  return {snapshot,candidate,scope,attachment,pending,consent,reviewDigest,action,request:i.request,cloudRevision:r.revision,digest:r.digest,foodKey,foodRaw,counts:{diaryEntriesAdded:added}};
 }
 return Object.freeze({
  async prepare(){
   try{const v=await derive();return v.already?{status:"local-already-applied",request:v.request,cloudRevision:v.cloudRevision,digest:v.digest,retirementAuthorized:false,...flags()}:{status:"local-apply-reviewed",reviewDigest:v.reviewDigest,counts:v.counts,retirementAuthorized:false,...flags()};}catch{return hold();}
  },
  async apply({reviewDigest,explicit=false}={}){
   try{
    need(explicit===true&&hex(reviewDigest));const v=await derive();need(!v.already&&v.reviewDigest===reviewDigest);need(same(v.consent,await readCurrentLocalConsent(readConsent,v.scope,v.pending.intent)));
    // Existing authority CAS compares every byte inside its synchronous
    // transaction; no separate guest DB or unchecked partial mutation.
    const result=await mutateGuestAuthority(indexedDBRef,{expectedRevision:v.snapshot.revision,receipt:{id:v.request,action:v.action},decide(s){
     const current=Array.from({length:s.length},(_,j)=>{const k=s.key(j);return [k,s.getItem(k)];});
     if(JSON.stringify(current)!==JSON.stringify(v.snapshot.rows))return {ok:false};
     s.setItem(v.foodKey,v.foodRaw);return {ok:true};
    }});
    need(result.ok===true&&result.revision===v.candidate.revision);
    const after=await inspectGuestAuthority(indexedDBRef);
    need(after.status==="ready"&&same(after.snapshot,v.candidate)&&same(v.scope,await readScope())&&same(v.attachment,await readAttachment())&&same(v.pending,await readPending())&&same(v.consent,await readCurrentLocalConsent(readConsent,v.scope,v.pending.intent)));
    return {status:"local-apply-readback-verified",request:v.request,cloudRevision:v.cloudRevision,digest:v.digest,retirementAuthorized:false,...flags()};
   }catch{return hold();}
  }
 });
}
