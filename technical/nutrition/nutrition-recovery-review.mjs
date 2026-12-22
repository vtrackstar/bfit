// Read-only recovery qualification for the existing shared account/backup authority.
// No writes, imports, session activation, data disclosure, or restore authorization.
import {inspectBackup,createBackup} from "./nutrition-backup-review.mjs";
import {validateNutritionRow} from "./nutrition-authority-bridge.mjs";
const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,55}$/.test(x);
const rev=x=>Number.isSafeInteger(x)&&x>=0;
const hex=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const exact=(x,keys)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const deny=reason=>({status:"review-required",reason,restoreAuthorized:false,applyAuthorized:false,sessionAuthorized:false,releaseAdmission:false});
function fence(c){
 if(!c||!id(c.owner)||!id(c.tenant)||c.actor!==c.owner||c.verified!==true||c.fresh!==true||c.fictional!==true||c.recoveryReviewAdmitted!==true||c.accountFenced!==false||c.deletionPending!==false||c.independentFenceInventoryVerified!==true||!hex(c.fenceInventoryDigest)||!["verified-present","verified-empty-destination"].includes(c.destinationHistory)||!rev(c.sessionEpoch)||!rev(c.controlRevision)||!rev(c.inventoryRevision)||!rev(c.accessGeneration))throw Error("recovery unavailable");
 return {owner:c.owner,tenant:c.tenant,sessionEpoch:c.sessionEpoch,controlRevision:c.controlRevision,inventoryRevision:c.inventoryRevision,accessGeneration:c.accessGeneration,fenceInventoryDigest:c.fenceInventoryDigest,destinationHistory:c.destinationHistory,favoriteSchemaAdmitted:c.favoriteSchemaAdmitted===true};
}
export function createNutritionRecoveryReview({readContext,inspectAuthority}={}){
 if(typeof readContext!=="function"||typeof inspectAuthority!=="function")throw Error("trusted adapters required");
 let preview=null,generation=0;
 async function observe(raw){
  const binding=fence(await readContext()),key="bfit-nutrition-v1:"+binding.owner;
  const inspected=await inspectAuthority(),s=inspected?.snapshot;
  if(inspected?.status!=="ready"||s?.schema!==1||s.quarantined!==false||!rev(s.revision)||!Array.isArray(s.rows)||s.rows.length>10000)throw Error("authority unavailable");
  const rows=s.rows.filter(r=>Array.isArray(r)&&r[0]===key);
  if(rows.length>1||rows.some(r=>r.length!==2))throw Error("ambiguous owner record");
  // Trusted destination history is distinct from the account-wide deletion fence inventory.
  const current=rows.length?validateNutritionRow(key,rows[0][1]):null;
  if((current===null)!==(binding.destinationHistory==="verified-empty-destination"))throw Error("history missing or inconsistent");
  const meta=await inspectBackup(raw,binding.owner,current);
  if((meta.nutritionSchema===2||current?.nutrition.schema===2)&&!binding.favoriteSchemaAdmitted)throw Error("schema unavailable");
  if(current&&meta.nutritionSchema<current.nutrition.schema)throw Error("schema downgrade");
  // No replacement of current records is permitted by this diagnostic. Even newer copies
  // can contain conflicts or missing data. Missing known history is a recovery incident.
  if(!["identical","no-current-bundle"].includes(meta.status))throw Error("conflicting backup");
  const currentChecksum=current?JSON.parse(await createBackup(current,binding.owner)).sha256:null;
  if(!same(fence(await readContext()),binding))throw Error("account changed");
  return {...binding,sharedRevision:s.revision,currentChecksum,backupChecksum:meta.checksum,backupRevision:meta.revision,nutritionSchema:meta.nutritionSchema,comparison:meta.status,foodEntries:meta.foodEntries,savedMeals:meta.savedMeals,customFoods:meta.customFoods,recipes:meta.recipes,favorites:meta.favorites,habits:meta.habits,habitCheckIns:meta.habitCheckIns};
 }
 return Object.freeze({
  async review(raw){
   const token=++generation;preview=null;
   try{
    const observed=await observe(raw);
    if(token!==generation)return deny("Recovery review replaced");
    preview=observed;
    return {status:"recovery-preview",preview:structuredClone(observed),restoreAuthorized:false,applyAuthorized:false,sessionAuthorized:false,releaseAdmission:false};
   }catch{return deny("Backup, account or record history requires review");}
  },
  async confirm(raw,consent){
   const token=++generation,prior=preview;preview=null;
   if(!prior||!exact(consent,[...Object.keys(prior),"explicit"])||consent.explicit!==true||Object.keys(prior).some(k=>consent[k]!==prior[k]))return deny("Exact recovery confirmation required");
   try{
    const current=await observe(raw);
    if(token!==generation||!same(current,prior))return deny("Recovery evidence changed");
    return {status:current.comparison==="identical"?"identical-no-change":"metadata-ready-for-quarantine-review",recordCount:current.foodEntries,restoreAuthorized:false,applyAuthorized:false,sessionAuthorized:false,releaseAdmission:false};
   }catch{return deny("Recovery evidence changed");}
  },
  reset(){generation++;preview=null;}
 });
}
