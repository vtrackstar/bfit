// Browser orchestration for an already attached training/nutrition scope.
// Existing IndexedDB authority, outbox, merge apply and checkpoint verifier
// remain the only record writers. Initial attachment/checkpoint evidence
// must come from the existing verified migration flow, not UI input.
import {inspectGuestAuthority} from "../../runtime/guest-record-authority.mjs";
import {GUEST_AUTHORITY_ROW_KEYS as K} from "../workout-import/guest-authority-snapshot-validator.mjs";
import {canonicalJson,sha256} from "../personal-migration/portable-migration.mjs";
import {projectAttachedNutrition} from "./scoped-local-nutrition-attachment.mjs";
import {createScopedReceiptOutbox} from "./scoped-receipt-outbox.mjs";
import {createDurableDeviceCheckpointReader} from "./durable-device-checkpoint.mjs";
import {createScopedLocalTrainingApply} from "./scoped-local-training-apply.mjs";
import {createScopedLocalNutritionApply} from "./scoped-local-nutrition-apply.mjs";
const need=v=>{if(!v)throw Error("sync review required");};
const same=(a,b)=>canonicalJson(a)===canonicalJson(b),hold=()=>({status:"review-required",releaseAdmission:false});
const training=new Set([...K.native,...K.routines,...K.personal]);
export async function callConnectedSync(action,args){
 const r=await fetch("/bfit/api/connected-sync",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,args})});
 if(!r.ok)throw Error("Connected sync unavailable");
 return r.json();
}
export function createConnectedDeviceSync({enabled=false,indexedDBRef=globalThis.indexedDB,scope,readTrainingAttachment,readNutritionAttachment,readCheckpoint,call=callConnectedSync}={}){
 if(enabled!==true)return Object.freeze({prepare:async()=>hold(),commit:async()=>hold(),recover:async()=>hold(),apply:async()=>hold(),inspect:async()=>hold()});
 scope=structuredClone(scope);
 if(scope?.status!=="scope-verified"||!indexedDBRef||![readTrainingAttachment,readNutritionAttachment,call].every(v=>typeof v==="function"))throw Error("verified attached device required");
 if(readCheckpoint===undefined)readCheckpoint=createDurableDeviceCheckpointReader({enabled:true,indexedDBRef,scope,readTrainingAttachment,readNutritionAttachment});
 if(typeof readCheckpoint!=="function")throw Error("checkpoint reader required");
 // Require the exact pinned scope and a current enabled consent epoch before proceeding.
 const head=async domain=>{
  const v=await call("head",{domain});need(v?.status==="sync-head-ready"&&same(v.scope,scope)&&Number.isSafeInteger(v.scopeEpoch)&&v.scopeEpoch>=1&&v.scopeEpoch%2===1);return v;
 };
 const readScope=async()=>{try{await head(activeDomain);return scope;}catch{return null;}};
 // Derive consent evidence from the verified domain head rather than a remembered UI toggle.
 const readConsent=async domain=>{try{const v=await head(domain);return {status:"scope-consent-verified",accountId:scope.accountId,subject:scope.subject,domain,identityRevision:scope.identityRevision,revision:v.scopeEpoch,epoch:v.scopeEpoch,enabled:true,lifecycle:"active",releaseAdmission:false};}catch{return null;}};
 const receipt=async intent=>call("receipt",{domain:intent.domain,intent});
 const cloud=async v=>{const {domain,revision,digest}=v;return call("cloud",{domain,revision,digest,scopeEpoch:v.scopeEpoch??1});};
 let activeDomain="training",ticket=null,busy=false;
 // Use the existing receipt outbox as the pending-write authority, not a second sync queue.
 const box=createScopedReceiptOutbox({enabled:true,indexedDBRef,subject:scope.subject,account:scope.accountId,readScope,readConsent,readReceipt:receipt,readAttachment:readTrainingAttachment,readNutritionAttachment,retirementEnabled:true,nutritionRetirementEnabled:true});
 const attachment=domain=>domain==="training"?readTrainingAttachment():readNutritionAttachment();
 const applyFor=domain=>(domain==="training"?createScopedLocalTrainingApply:createScopedLocalNutritionApply)({enabled:true,indexedDBRef,readScope,readConsent,readAttachment:()=>attachment(domain),readPending:()=>box.readPending(),readCloudRevision:cloud});
 async function select(domain){need(["training","nutrition"].includes(domain));activeDomain=domain;await head(domain);}
 // Construct the reviewed proposal from durable attachment, checkpoint and current local authority evidence.
 async function proposal(domain,request){
  const a=await attachment(domain),c=await readCheckpoint(domain),o=await inspectGuestAuthority(indexedDBRef);
  // Bind attachment and checkpoint to the same account, subject, identity revision where present, and domain before projecting local data.
  need(a?.status===(domain==="training"?"local-attachment-verified":"nutrition-attachment-verified")&&a.accountId===scope.accountId&&a.subject===scope.subject&&a.identityRevision===scope.identityRevision&&a.backupVerified===true&&c?.accountId===scope.accountId&&c.subject===scope.subject&&c.domain===domain&&o.status==="ready");
  const raw=domain==="training"?JSON.stringify(o.snapshot.rows.filter(([k])=>training.has(k)).sort(([x],[y])=>x<y?-1:x>y?1:0)):projectAttachedNutrition(o.snapshot,a.localOwner,scope.subject);
  return {domain,request,checkpoint:structuredClone(c),local:{...c,raw,digest:await sha256(raw)}};
 }
 async function run(fn){if(busy)return hold();busy=true;try{return await fn();}catch{return hold();}finally{busy=false;}}
 return Object.freeze({
  inspect:domain=>run(async()=>{await select(domain);return box.inspect();}),
  prepare:domain=>run(async()=>{
   // Do not prepare another remote write while a prior receipt remains unresolved.
   ticket=null;await select(domain);need((await box.inspect()).status==="empty");
   const request=crypto.randomUUID(),p=await proposal(domain,request),v=await call("prepare",p);
   need(v?.status==="scoped-update-reviewed"&&v.intent?.request===request&&v.intent.domain===domain&&v.intent.account===scope.accountId&&v.intent.subject===scope.subject&&v.intent.localDigest===p.local.digest);
   ticket={p,v:structuredClone(v)};return {status:"device-sync-reviewed",request,counts:v.counts,releaseAdmission:false};
  }),
  commit:({request,explicit=false}={})=>run(async()=>{
   need(explicit===true&&ticket?.p.request===request);const {p,v}=ticket;ticket=null;await select(p.domain);
   // Rebuild the proposed facts at confirmation; a local edit after review invalidates the ticket.
   need(same(p,await proposal(p.domain,request)));
   // Reserve the reviewed intent durably before making its single remote commit attempt.
   const reserved=await box.reserveNew(v.intent,true);need(reserved.status==="reserved-for-single-attempt");
   try{await call("commit",{...p,intent:v.intent,confirmed:true});}catch{}
   // Only independent receipt recovery, even after a lost response.
   // After the attempt, recover independent receipt evidence instead of retrying the write.
   const recovered=await box.recover();
   return recovered.status==="receipt-verified-awaiting-local-apply"?recovered:{status:"sync-receipt-pending",request,releaseAdmission:false};
  }),
  recover:domain=>run(async()=>{await select(domain);const v=await box.recover();if(v.domain!==domain)return v.status==="empty"?v:hold();if(v.status!=="receipt-verified-awaiting-local-apply")return v;return applyFor(domain).prepare();}),
  apply:({domain,reviewDigest,explicit=false}={})=>run(async()=>{
   need(explicit===true);await select(domain);
   // Local apply requires the receipt for the selected domain, not merely a successful remote call.
   const pending=await box.readPending();need(pending?.intent.domain===domain&&pending.receipt);
   const a=applyFor(domain),review=await a.prepare();
   if(review.status==="local-apply-reviewed"){
    need(review.reviewDigest===reviewDigest);need((await a.apply({reviewDigest,explicit:true})).status==="local-apply-readback-verified");
   }else need(review.status==="local-already-applied");
   // Retire the receipt and advance checkpoint only after the local result is verified or already applied.
   const retired=await box.retire({request:pending.intent.request,explicit:true});need(retired.status==="receipt-retired");
   return {status:"device-sync-complete",checkpoint:retired.checkpoint,releaseAdmission:false};
  })
 });
}
