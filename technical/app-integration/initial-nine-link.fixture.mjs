// Initial guest-to-empty-account review. No network, storage writes, provider
// authentication, enrollment, upload or restore. Distinct from incremental merge.
import {reviewFreshLocalSource} from "./fresh-local-source-review.fixture.mjs";
import {nineSnapshotDigest} from "./nine-family-bound-consent.fixture.mjs";
const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x),int=x=>Number.isSafeInteger(x)&&x>=0;
const boundary={uploadAuthorized:false,restoreAuthorized:false,applyAuthorized:false,trainingAuthorized:false,releaseAdmission:false};
const deny=reason=>({...boundary,status:"review-required",reason});
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function createInitialNineLink({inspectLocal,resolveAccount,reviewNative,now=Date.now,maxAgeMs=120000}={}){
 if(![inspectLocal,resolveAccount,reviewNative,now].every(f=>typeof f==="function")||!int(maxAgeMs)||maxAgeMs<1000||maxAgeMs>300000)throw Error("Diagnostic adapters required");
 let generation=0,preview=null;
 const reset=()=>{preview=null;return ++generation;};
 async function account(){
  const a=structuredClone(await resolveAccount());
  if(!exact(a,["subject","tenant","epoch","verified","fresh","sessionActive","destination","intent"])||!id(a.subject)||!id(a.tenant)||!id(a.intent)||!int(a.epoch)||a.verified!==true||a.fresh!==true||a.sessionActive!==true||!exact(a.destination,["subject","revision","quarantined","rows"])||a.destination.subject!==a.subject||a.destination.revision!==0||a.destination.quarantined!==false||!Array.isArray(a.destination.rows)||a.destination.rows.length!==0)throw Error("Verified empty account required");
  const {subject,tenant,epoch,intent}=a;
  return {subject,tenant,epoch,intent,destinationRevision:0,destinationDigest:await nineSnapshotDigest(a.destination)};
 }
 async function observe(ticket){
  const a=await account(),observation=await inspectLocal();
  if(ticket!==generation)throw Error("Review superseded");
  const local=await reviewFreshLocalSource({observation,subject:a.subject,reviewNative});
  if(ticket!==generation||local.status!=="local-candidate-reviewed")throw Error("Local history requires review");
  const localDigest=await nineSnapshotDigest(local.candidate);
  const final=await account();
  if(ticket!==generation||!equal(a,final))throw Error("Account changed");
  return {...a,scope:"initial-self-training-records",sourceRevision:local.sourceRevision,sourceDigest:local.sourceDigest,localDigest,recordCount:local.candidate.rows.length,retainedLocal:local.retainedLocal};
 }
 function fresh(issued){const t=now();return int(t)&&t>=issued&&t-issued<=maxAgeMs;}
 async function review(){
  const ticket=reset(),issuedAt=now();
  try{
   if(!int(issuedAt))return deny("Clock unavailable");
   const a=await observe(ticket),b=await observe(ticket);
   if(ticket!==generation||!fresh(issuedAt)||!equal(a,b))return deny("Account or local records changed");
   preview={...b,issuedAt,reviewGeneration:ticket};
   return {...boundary,status:"initial-consent-preview",preview:structuredClone(preview)};
  }catch{return deny("Account or local records require review");}
 }
 async function confirm(consent){
  const prior=preview,ticket=reset();
  if(!prior||!exact(consent,[...Object.keys(prior),"explicit"])||consent.explicit!==true||Object.keys(prior).some(k=>!equal(consent[k],prior[k])))return deny("Exact explicit consent required");
  try{
   const {issuedAt,reviewGeneration,...binding}=prior;
   if(!fresh(issuedAt))return deny("Review expired");
   const a=await observe(ticket),b=await observe(ticket);
   if(ticket!==generation||!fresh(issuedAt)||!equal(a,b)||!equal(a,binding))return deny("Account or local records changed");
   return {...boundary,status:"initial-link-evidence-reviewed",binding:b};
  }catch{return deny("Account or local records changed");}
 }
 return Object.freeze({review,confirm,reset});
}
