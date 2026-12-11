// Candidate local export review; reuses existing backup format and owner row validation.
// No file download, account lookup, network, restore or deletion here.
import {validateNutritionRow} from "./nutrition-authority-bridge.mjs";
import {createBackup,inspectBackup} from "./nutrition-backup-review.mjs";
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(x);
const rev=x=>Number.isSafeInteger(x)&&x>=0;
const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(v=>Object.hasOwn(x,v));
const deny=reason=>({status:"review-required",reason,downloaded:false,transmitted:false,completeAccountExport:false,restoreAuthorized:false,releaseAdmission:false});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function fence(c){
 if(!c||!id(c.owner)||!id(c.tenant)||c.actor!==c.owner||c.verified!==true||c.fresh!==true||c.ownerExportAdmitted!==true||c.accountFenced!==false||!rev(c.sessionEpoch)||!rev(c.accessGeneration))throw Error("owner-export-unavailable");
 // Deliberately no membership, sync state, coaching or nutrition-write capability requirement.
 // The shared lifecycle authority separately determines whether owner access remains permitted during deletion review.
 return {owner:c.owner,tenant:c.tenant,sessionEpoch:c.sessionEpoch,accessGeneration:c.accessGeneration};
}
export function createNutritionExportReview({readContext,inspectAuthority}={}){
 if(typeof readContext!=="function"||typeof inspectAuthority!=="function")throw Error("trusted adapters required");
 let preview=null,generation=0;
 async function observe(){
  const identity=fence(await readContext()),key="bfit-nutrition-v1:"+identity.owner;
  const inspected=await inspectAuthority();
  const s=inspected?.snapshot;
  if(inspected?.status!=="ready"||s?.schema!==1||s.quarantined!==false||!rev(s.revision)||!Array.isArray(s.rows)||s.rows.length>10000)throw Error("authority unavailable");
  const rows=s.rows.filter(r=>Array.isArray(r)&&r[0]===key);
  if(rows.length!==1||rows[0].length!==2)throw Error("owner record unavailable");
  const bundle=validateNutritionRow(key,rows[0][1]);
  const raw=await createBackup(bundle,identity.owner),meta=await inspectBackup(raw,identity.owner,bundle);
  if(meta.status!=="identical"||!same(fence(await readContext()),identity))throw Error("owner access changed");
  const summary={...identity,sharedRevision:s.revision,bundleRevision:bundle.revision,checksum:meta.checksum,foodEntries:meta.foodEntries,savedMeals:meta.savedMeals,customFoods:meta.customFoods,recipes:meta.recipes,favorites:meta.favorites,habits:meta.habits,habitCheckIns:meta.habitCheckIns,scope:"current-local-nutrition-snapshot",unencrypted:true};
  return {summary,raw};
 }
 return Object.freeze({
  async review(){
   const token=++generation;preview=null;
   try{
    const observation=await observe();
    if(token!==generation)return deny("Export review replaced");
    preview=observation.summary;
    return {status:"export-preview",preview:structuredClone(preview),downloaded:false,transmitted:false,completeAccountExport:false,restoreAuthorized:false,releaseAdmission:false};
   }catch{return deny("Local records or owner access require review");}
  },
  async confirm(consent){
   const token=++generation,prior=preview;preview=null;
   if(!prior||!exact(consent,[...Object.keys(prior),"explicit"])||consent.explicit!==true||Object.keys(prior).some(k=>consent[k]!==prior[k]))return deny("Exact export confirmation required");
   try{
    const current=await observe();
    if(token!==generation||!same(current.summary,prior))return deny("Records or owner access changed");
    return {status:"owner-export-candidate",format:"bfit-nutrition-backup-candidate-v1",raw:current.raw,scope:prior.scope,unencrypted:true,downloaded:false,transmitted:false,completeAccountExport:false,restoreAuthorized:false,releaseAdmission:false};
   }catch{return deny("Records or owner access changed");}
  },
  reset(){generation++;preview=null;}
 });
}
