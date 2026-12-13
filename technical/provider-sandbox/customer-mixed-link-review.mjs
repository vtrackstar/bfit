// Private preview/confirm of a possible initial account link. The optional
// reviewed-row handoff is for the trusted server/CI writer boundary only; never
// enable it in a browser-facing response. No write or
// account admission; the device-local nutrition row is never replaced here.
// Only a verified empty destination is considered; existing history requires
// independent reconciliation. The account subject and internal account ID differ.
import {reviewMixedGuestSource,mixedGuestSourceDigest} from "./customer-mixed-guest-source-review.mjs";
import {nativeKeys} from "../app-integration/connected-family-coverage.mjs";
const allowedNative=new Set(nativeKeys);
const uuid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const rev=v=>Number.isSafeInteger(v)&&v>=0;
const exact=(v,ks)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const hash=async v=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
const deny=()=>({status:"review-required",uploadAuthorized:false,restoreAuthorized:false,applyAuthorized:false,releaseAdmission:false});
const flags={uploadAuthorized:false,restoreAuthorized:false,applyAuthorized:false,releaseAdmission:false};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function destination(d,c){
 if(!exact(d,["subject","account","verified","fresh","history","revision","rows"])||d.subject!==c.subject||!uuid(d.account)||d.verified!==true||d.fresh!==true||d.history!=="verified-empty"||d.revision!==0||!Array.isArray(d.rows)||d.rows.length!==0)throw Error("destination");
 return structuredClone(d);
}
const fence=c=>{if(!c||c.fictional!==true||!uuid(c.subject)||!uuid(c.account)||!rev(c.controlRevision)||!rev(c.sessionEpoch)||!rev(c.consentGeneration)||c.accountFenced!==false||c.deletionPending!==false||c.syncState!=="not-paused")throw Error("context");return {subject:c.subject,account:c.account,deviceOwner:c.deviceOwner,controlRevision:c.controlRevision,sessionEpoch:c.sessionEpoch,consentGeneration:c.consentGeneration};};
export function createMixedLinkReview({readContext,readSnapshot,readDestination,reviewNative,validateNutrition,includeReviewedRows=false}={}){
 if(![readContext,readSnapshot,readDestination,reviewNative,validateNutrition].every(f=>typeof f==="function"))throw Error("trusted adapters required");
 let generation=0,preview=null;
 async function observe(){
  const c=structuredClone(await readContext()),binding=fence(c),s=structuredClone(await readSnapshot()),d=destination(await readDestination(),c);
  if(d.account!==c.account)throw Error("account");
  const sourceDigest=await mixedGuestSourceDigest(s);
  // Validate both lanes for preview; these internal review flags are not user
  // consent and cannot authorize transport or mutation.
  const proof=await reviewMixedGuestSource({context:c,snapshot:s,consent:{subject:c.subject,deviceOwner:c.deviceOwner,controlRevision:c.controlRevision,sessionEpoch:c.sessionEpoch,consentGeneration:c.consentGeneration,sourceRevision:s.revision,sourceDigest,explicitTraining:true,explicitNutrition:true},reviewNative,validateNutrition,readCurrentSnapshot:readSnapshot,readCurrentContext:readContext});
  if(proof.status!=="mixed-guest-source-reviewed")throw Error("source");
  const sourceKey="bfit-nutrition-v1:"+c.deviceOwner,targetKey="bfit-nutrition-v1:"+c.subject,raw=s.rows.find(([k])=>k===sourceKey)[1];
  const original=await validateNutrition(sourceKey,raw);
  const mapped=structuredClone(original);
  mapped.owner=c.subject;mapped.nutrition.owner=c.subject;
  const targetRaw=JSON.stringify(mapped),target=await validateNutrition(targetKey,targetRaw);
  if(JSON.stringify(target)!==targetRaw)throw Error("target");
  const roundtrip=structuredClone(target);roundtrip.owner=c.deviceOwner;roundtrip.nutrition.owner=c.deviceOwner;
  if(JSON.stringify(roundtrip)!==raw)throw Error("record preservation");
  const nutritionTargetDigest=await hash(JSON.stringify([targetKey,targetRaw]));
  if(!same(fence(await readContext()),binding)||!same(destination(await readDestination(),c),d)||await mixedGuestSourceDigest(await readSnapshot())!==sourceDigest)throw Error("stale");
  const info={...binding,sourceRevision:s.revision,sourceDigest,workoutDigest:proof.workoutDigest,nutritionSourceDigest:proof.nutritionDigest,nutritionTargetDigest,workoutRecords:proof.workoutRecords,nutritionRecords:1,destinationRevision:d.revision,destinationHistory:d.history};
  // The existing semantic reviewer has already accounted for every source row.
  // Derive the SQL payload from exactly those reviewed rows, not another caller
  // snapshot; retain the original native strings and lossless mapped food row.
  const order=([a],[b])=>a<b?-1:a>b?1:0;
  const native=s.rows.filter(([k])=>allowedNative.has(k)).sort(order);
  if(native.length!==proof.workoutRecords||await hash(JSON.stringify(native))!==proof.workoutDigest)throw Error("native bytes");
  const reviewedRows=JSON.stringify([...native,[targetKey,targetRaw]].sort(order));
  if(new TextEncoder().encode(reviewedRows).length>2400000)throw Error("mixed capacity");
  const nextDigest=await hash(reviewedRows);
  if(!same(fence(await readContext()),binding)||!same(destination(await readDestination(),c),d)||await mixedGuestSourceDigest(await readSnapshot())!==sourceDigest)throw Error("stale payload");
  return {info,reviewedRows,nextDigest};
 }
 return Object.freeze({
  async review(){
   const ticket=++generation;preview=null;
   try{const next=await observe();if(ticket!==generation)return deny();preview={...next.info,reviewGeneration:ticket};return {status:"mixed-link-preview",preview:structuredClone(preview),...flags};}catch{return deny();}
  },
  async confirm(consent){
   const prior=preview,ticket=++generation;preview=null;
   if(!prior||!exact(consent,[...Object.keys(prior),"explicitTraining","explicitNutrition"])||consent.explicitTraining!==true||consent.explicitNutrition!==true||Object.keys(prior).some(k=>consent[k]!==prior[k]))return deny();
   try{const next=await observe();const {reviewGeneration,...expected}=prior;if(ticket!==generation||!same(next.info,expected))return deny();return {status:"mixed-link-evidence-reviewed",binding:next.info,...flags,...(includeReviewedRows===true?{reviewedRows:next.reviewedRows,nextDigest:next.nextDigest}:{})};}catch{return deny();}
  },
  reset(){generation++;preview=null;}
 });
}
