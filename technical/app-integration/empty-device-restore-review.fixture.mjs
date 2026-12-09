// Review-only empty-device restoration. Trusted current account/export and
// device observation adapters required. No storage writes, activation or restore.
import {reviewNineFamilySync} from "./nine-family-sync-review.fixture.mjs";
import {nineSnapshotDigest} from "./nine-family-bound-consent.fixture.mjs";
const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x),int=x=>Number.isSafeInteger(x)&&x>=0,hex=x=>typeof x==="string"&&/^[0-9a-f]{64}$/.test(x);
const boundary={uploadAuthorized:false,restoreAuthorized:false,applyAuthorized:false,trainingAuthorized:false,releaseAdmission:false};
const deny=reason=>({...boundary,status:"review-required",reason});
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const digest=async value=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(value)))),b=>b.toString(16).padStart(2,"0")).join("");
const exportFields=["status","format","scope","record","completeAccountExport",...Object.keys(boundary)];
export function createEmptyDeviceRestoreReview({resolveExport,inspectDestination,reviewNative,now=Date.now,maxAgeMs=120000}={}){
 if(![resolveExport,inspectDestination,reviewNative,now].every(x=>typeof x==="function")||!int(maxAgeMs)||maxAgeMs<1000||maxAgeMs>300000)throw Error("Trusted diagnostic adapters required");
 let generation=0,preview=null;
 const reset=()=>{preview=null;return ++generation;};
 async function observe(ticket){
  const a=structuredClone(await resolveExport());
  if(ticket!==generation||!exact(a,["subject","tenant","epoch","verified","fresh","sessionActive","export"])||!id(a.subject)||!id(a.tenant)||!int(a.epoch)||a.verified!==true||a.fresh!==true||a.sessionActive!==true)throw Error("Verified owner required");
  const e=a.export,r=e?.record;
  if(!exact(e,exportFields)||e.status!=="fictional-initial-export"||e.format!=="bfit-fictional-initial-training-export-v1"||e.scope!=="initial-synchronized-training-only"||e.completeAccountExport!==false||Object.keys(boundary).some(k=>e[k]!==false)||!exact(r,["revision","digest","payload"])||r.revision!==1||!hex(r.digest)||!Array.isArray(r.payload)||r.payload.length<1||r.payload.length>9)throw Error("Initial export required");
  const source={subject:a.subject,revision:r.revision,quarantined:false,rows:r.payload};
  const sourceDigest=await nineSnapshotDigest(source);
  if(await digest(r.payload)!==r.digest)throw Error("Export digest mismatch");
  const d=structuredClone(await inspectDestination());
  if(ticket!==generation||!exact(d,["device","authority","legacy","existingRecordsDeclaration","observationDigest"])||!id(d.device)||d.authority!=="missing"||d.legacy!=="verified-empty"||d.existingRecordsDeclaration!=="no-known-earlier-records"||!hex(d.observationDigest))throw Error("Destination needs record review");
  const review=await reviewNineFamilySync({base:structuredClone(source),local:structuredClone(source),remote:structuredClone(source),expectedSubject:a.subject,consent:{subject:a.subject,explicit:true,scope:"self-training-records"}},reviewNative);
  if(ticket!==generation||review.status!=="nine-family-candidate-reviewed"||review.recordCount!==r.payload.length)throw Error("Native review failed");
  return {subject:a.subject,tenant:a.tenant,epoch:a.epoch,device:d.device,scope:"restore-initial-self-training-records",sourceRevision:r.revision,sourceDigest,exportDigest:r.digest,destinationDigest:d.observationDigest,recordCount:r.payload.length};
 }
 function within(t){const n=now();return int(n)&&n>=t&&n-t<=maxAgeMs;}
 async function review(){
  const ticket=reset(),issuedAt=now();
  try{
   if(!int(issuedAt))return deny("Clock unavailable");
   const a=await observe(ticket),b=await observe(ticket);
   if(ticket!==generation||!within(issuedAt)||!equal(a,b))return deny("Account or destination changed");
   preview={...b,issuedAt,reviewGeneration:ticket};
   return {...boundary,status:"restore-consent-preview",preview:structuredClone(preview)};
  }catch{return deny("Account export or destination needs review");}
 }
 async function confirm(consent){
  const prior=preview,ticket=reset();
  if(!prior||!exact(consent,[...Object.keys(prior),"explicit"])||consent.explicit!==true||Object.keys(prior).some(k=>consent[k]!==prior[k]))return deny("Exact explicit confirmation required");
  try{
   const {issuedAt,reviewGeneration,...binding}=prior;
   if(!within(issuedAt))return deny("Review expired");
   const a=await observe(ticket),b=await observe(ticket);
   if(ticket!==generation||!within(issuedAt)||!equal(a,b)||!equal(a,binding))return deny("Account or destination changed");
   return {...boundary,status:"restore-evidence-reviewed",binding:b};
  }catch{return deny("Account or destination changed");}
 }
 return Object.freeze({review,confirm,reset});
}
