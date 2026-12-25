import {prepareScopedInitialMigration} from "./scoped-initial-migration.mjs";
import {reviewInitialPersonalTraining} from "./initial-personal-reconciliation.mjs";
// Isolated browser adapter. Reuse actual guest authority and existing encrypted
// portable export. No new DB, restore, upload, download side effect or durable
// account attachment. The host must supply verified destination reader.
import {inspectGuestAuthority,validateGuestSnapshot} from "../../runtime/guest-record-authority.mjs";
import {createLegacyBrowserExport} from "../personal-migration/browser-legacy-export.mjs";
import {encryptPortableMigrationBundle,decryptPortableMigrationBundle} from "../personal-migration/encrypted-portable-migration.mjs";
import {createGuestMigrationPreview} from "./guest-migration-preview.mjs";
const flags=()=>({uploadAuthorized:false,releaseAdmission:false,localWriteAuthorized:false});
const hold=()=>({status:"checkpoint-review-required",...flags()});
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))),x=>x.toString(16).padStart(2,"0")).join("");
const digest=s=>hash(JSON.stringify([s.schema,s.revision,s.quarantined,s.rows]));
const collection="legacy.indexeddb.bfit-guest-records-v1.authority";
const destination=(d,t)=>d?.status==="identity-inspected"&&d.accountId===t.accountId&&d.identityRevision===t.identityRevision&&d.lifecycle==="active"&&d.uploadAuthorized===false&&d.releaseAdmission===false;
export function createBrowserGuestMigration({enabled=false,indexedDBRef=globalThis.indexedDB,localStorageRef=globalThis.localStorage,readDestination,readPersonalDestination=null,readMigrationScope=null,readMigrationInventory=null,guestNutritionOwner=null,clock=Date.now}={}){
 if(enabled!==true)return Object.freeze({preview:async()=>hold(),review:async()=>hold(),createCheckpoint:async()=>hold(),verifyCheckpoint:async()=>hold(),reconcilePersonal:async()=>hold(),reviewScopedPayload:async()=>hold(),cancel:()=>({status:"canceled",...flags()})});
 if(!indexedDBRef||!localStorageRef||typeof readDestination!=="function")throw Error("private migration browser configuration");
 const readAuthority=()=>inspectGuestAuthority(indexedDBRef);
 const core=createGuestMigrationPreview({enabled:true,readAuthority,validateSnapshot:validateGuestSnapshot,readDestination,guestNutritionOwner,clock});
 let reviewed=null,checkpoint=null,generation=0;
 const cancel=()=>{generation++;reviewed=null;checkpoint=null;core.cancel();return {status:"canceled",...flags()};};
 const live=async(t)=>{
  const a=await readAuthority();if(a.status!=="ready"||a.snapshot.quarantined!==false||a.snapshot.revision!==t.sourceRevision||await digest(a.snapshot)!==t.sourceDigest)return false;
  return destination(await readDestination(),t);
 };
 const matches=async(bundle,t)=>{
  if(bundle?.source?.origin!==globalThis.location?.origin||bundle.source.sourceRevision!==t.sourceRevision||!Array.isArray(bundle.records))return false;
  const rows=bundle.records.filter(r=>r.collection===collection),snap=rows.filter(r=>r.id==="s:snapshot"&&r.payload?.key==="snapshot"),admission=rows.filter(r=>r.id==="s:authority-admission-v1"&&r.payload?.key==="authority-admission-v1");
  if(snap.length!==1||admission.length!==1||rows.length!==2||admission[0].payload.value?.kind!=="fresh-local"||admission[0].payload.value?.releaseAdmission!==false)return false;
  const s=snap[0].payload.value;validateGuestSnapshot(s);
  return s.quarantined===false&&s.revision===t.sourceRevision&&await digest(s)===t.sourceDigest;
 };
 const validTime=(r)=>{const t=clock();return Number.isSafeInteger(t)&&t>=r.created&&t-r.created<300000;};
 return Object.freeze({
  async preview(){cancel();return core.preview();},
  async review(input){const g=generation,result=await core.review(input);if(g!==generation||result.status!=="reviewed-local-only")return result;reviewed={ticket:structuredClone(result.ticket),reviewDigest:result.reviewDigest,selection:structuredClone(result.selection),created:clock()};return result;},
  async createCheckpoint(input){
   if(!exact(input,["reviewDigest","passphrase","explicit"])||input.explicit!==true||typeof input.passphrase!=="string"||!reviewed||input.reviewDigest!==reviewed.reviewDigest||!validTime(reviewed))return hold();
   const r=reviewed,g=++generation;reviewed=null;checkpoint=null;
   try{
    if(!await live(r.ticket))return hold();
    const {bundle}=await createLegacyBrowserExport({indexedDBRef,localStorageRef,sourceOrigin:globalThis.location.origin});
    if(!await matches(bundle,r.ticket))return hold();
    const envelope=await encryptPortableMigrationBundle(bundle,input.passphrase);
    const decoded=await decryptPortableMigrationBundle(envelope,input.passphrase);
    if(decoded.integrity.digest!==bundle.integrity.digest||!await matches(decoded,r.ticket)||!await live(r.ticket)||g!==generation||!validTime(r))return hold();
    const envelopeDigest=await hash(JSON.stringify(envelope));
    if(g!==generation)return hold();
    checkpoint={...r,envelopeDigest,bundleDigest:bundle.integrity.digest,verified:false};
    return {status:"encrypted-checkpoint-generated",envelope,envelopeDigest,sourcePreserved:true,savedFileVerified:false,...flags()};
   }catch{return hold();}
  },
  async verifyCheckpoint(input){
   if(!exact(input,["reviewDigest","fileText","passphrase","explicit"])||input.explicit!==true||typeof input.fileText!=="string"||input.fileText.length>40000000||typeof input.passphrase!=="string"||!checkpoint||checkpoint.reviewDigest!==input.reviewDigest||!validTime(checkpoint))return hold();
   const c=checkpoint,g=generation; c.verified=false;
   try{
    const envelope=JSON.parse(input.fileText);
    if(await hash(JSON.stringify(envelope))!==c.envelopeDigest)return hold();
    const decoded=await decryptPortableMigrationBundle(envelope,input.passphrase);
    if(decoded.integrity.digest!==c.bundleDigest||!await matches(decoded,c.ticket)||!await live(c.ticket)||g!==generation||!validTime(c))return hold();
    // File bytes were independently provided and validated, but this is not
    // evidence of durable filesystem persistence or an admitted restore.
    c.verified=true;
    return {status:"checkpoint-bytes-verified",reviewDigest:c.reviewDigest,envelopeDigest:c.envelopeDigest,sourcePreserved:true,restoreAuthorized:false,...flags()};
   }catch{return hold();}
  },
  async reconcilePersonal(){
   const c=checkpoint,g=generation;
   if(!c?.verified||c.selection?.training!==true||!validTime(c)||typeof readPersonalDestination!=="function")return hold();
   const readVerifiedReview=async()=>{
    if(g!==generation||checkpoint!==c||!c.verified||!validTime(c)||!await live(c.ticket)||g!==generation||checkpoint!==c||!c.verified)return null;
    return {accountId:c.ticket.accountId,identityRevision:c.ticket.identityRevision,sourceRevision:c.ticket.sourceRevision,sourceDigest:c.ticket.sourceDigest,reviewDigest:c.reviewDigest,checkpointDigest:c.envelopeDigest,trainingSelected:true};
   };
   const result=await reviewInitialPersonalTraining({enabled:true,readSource:readAuthority,validateSource:validateGuestSnapshot,readDestination:readPersonalDestination,readVerifiedReview});
   if(!await readVerifiedReview())return hold();
   return result;
  },
  async reviewScopedPayload(){
   const c=checkpoint,g=generation;
   if(!c?.verified||!validTime(c)||typeof readMigrationScope!=="function"||typeof readMigrationInventory!=="function")return hold();
   const readVerifiedReview=async()=>{
    if(g!==generation||checkpoint!==c||!c.verified||!validTime(c)||!await live(c.ticket)||g!==generation||checkpoint!==c||!c.verified)return null;
    return {accountId:c.ticket.accountId,identityRevision:c.ticket.identityRevision,sourceRevision:c.ticket.sourceRevision,sourceDigest:c.ticket.sourceDigest,reviewDigest:c.reviewDigest,checkpointDigest:c.envelopeDigest,selection:structuredClone(c.selection)};
   };
   const result=await prepareScopedInitialMigration({enabled:true,readSource:readAuthority,validateSource:validateGuestSnapshot,readVerifiedReview,readScope:readMigrationScope,readInventory:readMigrationInventory,guestNutritionOwner});
   if(!await readVerifiedReview())return hold();
   return result;
  },
  async selectedTransfer(domain){
   const c=checkpoint,g=generation;
   if(!["training","nutrition"].includes(domain)||!c?.verified||c.selection?.[domain]!==true||!validTime(c)||typeof readMigrationScope!=="function"||typeof readMigrationInventory!=="function")return hold();
   const review=async()=>{
    if(g!==generation||checkpoint!==c||!c.verified||!validTime(c)||!await live(c.ticket))return null;
    return {accountId:c.ticket.accountId,identityRevision:c.ticket.identityRevision,sourceRevision:c.ticket.sourceRevision,sourceDigest:c.ticket.sourceDigest,reviewDigest:c.reviewDigest,checkpointDigest:c.envelopeDigest,selection:{training:domain==="training",nutrition:domain==="nutrition"}};
   };
   const r=await prepareScopedInitialMigration({enabled:true,readSource:readAuthority,validateSource:validateGuestSnapshot,readVerifiedReview:review,readScope:readMigrationScope,readInventory:readMigrationInventory,guestNutritionOwner,includePrivatePacket:true});
   if(r.status!=="scoped-payload-reviewed"||!await review())return hold();
   const x=r.privatePacket;
   return {status:"selected-transfer-ready",proposal:{domain,sourceRevision:x.sourceRevision,sourceDigest:x.sourceDigest,reviewDigest:x.reviewDigest,checkpointDigest:x.checkpointDigest,rows:x[domain].rows},releaseAdmission:false};
  },cancel
 });
}
