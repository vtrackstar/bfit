// Fictional, read-only mixed-source review. Reuse the native reviewer and the
// sealed nutrition validator; no new writer, rekey, transport or authorization.
// Trusted fixture adapters only; device namespace is not account identity.
import {reviewCustomerNativeSource} from "./customer-native-source-subset-review.mjs";
const prefix="bfit-nutrition-v1:",enc=new TextEncoder();
const exact=(v,ks)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const rev=v=>Number.isSafeInteger(v)&&v>=0;
const uuid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const device=v=>typeof v==="string"&&/^device-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
const hash=async v=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
const order=([a],[b])=>a<b?-1:a>b?1:0;
const deny=()=>({status:"review-required",uploadAuthorized:false,restoreAuthorized:false,applyAuthorized:false,releaseAdmission:false});
const bindingKeys=["subject","deviceOwner","controlRevision","sessionEpoch","consentGeneration"];
function binding(c){
 if(!c||c.fictional!==true||!uuid(c.subject)||!device(c.deviceOwner)||!["controlRevision","sessionEpoch","consentGeneration"].every(k=>rev(c[k]))||c.accountFenced!==false||c.deletionPending!==false||c.syncState!=="not-paused")throw Error("context");
 return Object.fromEntries(bindingKeys.map(k=>[k,c[k]]));
}
export async function mixedGuestSourceDigest(s){
 if(!exact(s,["schema","revision","quarantined","rows"])||s.schema!==1||!rev(s.revision)||s.revision<1||s.quarantined!==false||!Array.isArray(s.rows)||s.rows.length>10000)throw Error("source");
 const seen=new Set();
 for(const row of s.rows){
  if(!Array.isArray(row)||row.length!==2||typeof row[0]!=="string"||typeof row[1]!=="string"||seen.has(row[0]))throw Error("row");
  seen.add(row[0]);
 }
 const raw=JSON.stringify({schema:1,revision:s.revision,quarantined:false,rows:s.rows.slice().sort(order)});
 if(enc.encode(raw).length>8000000)throw Error("capacity");
 return hash(raw);
}
export async function reviewMixedGuestSource({context,consent,snapshot,reviewNative,validateNutrition,readCurrentContext,readCurrentSnapshot}={}){
 try{
  if(typeof reviewNative!=="function"||typeof validateNutrition!=="function"||typeof readCurrentContext!=="function"||typeof readCurrentSnapshot!=="function")return deny();
  const fence=binding(context),s=structuredClone(snapshot),sourceDigest=await mixedGuestSourceDigest(s);
  if(!exact(consent,[...bindingKeys,"sourceRevision","sourceDigest","explicitTraining","explicitNutrition"])||bindingKeys.some(k=>consent[k]!==fence[k])||consent.sourceRevision!==s.revision||consent.sourceDigest!==sourceDigest||consent.explicitTraining!==true||consent.explicitNutrition!==true)return deny();
  const food=s.rows.filter(([k])=>k.startsWith(prefix));
  if(food.length!==1||food[0][0]!==prefix+fence.deviceOwner)return deny();
  const [key,raw]=food[0];
  const bundle=await validateNutrition(key,raw);
  // Retain exact stored bytes. Reject any normalization that would drop or
  // rewrite a field; no namespace conversion or consent to upload is implied.
  if(!bundle||bundle.owner!==fence.deviceOwner||!rev(bundle.revision)||JSON.stringify(bundle)!==raw)return deny();
  const workout={...s,rows:s.rows.filter(([k])=>k!==key)};
  const proof=await reviewCustomerNativeSource({subject:fence.subject,snapshot:workout,reviewNative});
  if(proof.status!=="source-subset-reviewed"||proof.uploadAuthorized!==false||proof.restoreAuthorized!==false||proof.releaseAdmission!==false)return deny();
  if(proof.recordCount+proof.retainedLocal.baseline+proof.retainedLocal.receipts+1!==s.rows.length)return deny();
  const current=await readCurrentSnapshot();
  if(await mixedGuestSourceDigest(current)!==sourceDigest||JSON.stringify(binding(await readCurrentContext()))!==JSON.stringify(fence))return deny();
  // No record contents returned; full source and per-lane digests are evidence
  // only. The current backend cannot commit this review or apply it to a device.
  return {status:"mixed-guest-source-reviewed",sourceRevision:s.revision,sourceDigest,workoutDigest:proof.nextDigest,nutritionDigest:await hash(JSON.stringify(food[0])),workoutRecords:proof.recordCount,nutritionRecords:1,retainedLocal:proof.retainedLocal,uploadAuthorized:false,restoreAuthorized:false,applyAuthorized:false,releaseAdmission:false};
 }catch{return deny();}
}
