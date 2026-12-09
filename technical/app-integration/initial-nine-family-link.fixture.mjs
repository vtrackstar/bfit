// All-nine first-link diagnostic. Only for an independently verified EMPTY
// fictional destination. Existing destination history needs reconciliation.
// No writes, network, live identity or transfer authority.
import {reviewFreshLocalSource} from "./fresh-local-source-review.fixture.mjs";
import {nineSnapshotDigest} from "./nine-family-bound-consent.fixture.mjs";
const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
const int=x=>Number.isSafeInteger(x)&&x>=0;
const boundary={uploadAuthorized:false,restoreAuthorized:false,applyAuthorized:false,trainingAuthorized:false,releaseAdmission:false};
const deny=reason=>({...boundary,status:"review-required",reason});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function createInitialNineLink({inspectLocal,resolveDestination,reviewNative,now=Date.now,maxAgeMs=120000}={}){
 if(![inspectLocal,resolveDestination,reviewNative,now].every(x=>typeof x==="function")||!int(maxAgeMs)||maxAgeMs<1000||maxAgeMs>300000)throw Error("Trusted diagnostic adapters required");
 let generation=0,preview=null;
 const reset=()=>{preview=null;return ++generation;};
 async function destination(){
  const d=structuredClone(await resolveDestination());
  if(!exact(d,["subject","tenant","epoch","verified","fresh","destination"])||!id(d.subject)||!id(d.tenant)||!int(d.epoch)||d.verified!==true||d.fresh!==true||!exact(d.destination,["subject","revision","quarantined","rows"])||d.destination.subject!==d.subject||d.destination.revision!==0||d.destination.quarantined!==false||!Array.isArray(d.destination.rows)||d.destination.rows.length!==0)throw Error("Verified empty destination required");
  return {subject:d.subject,tenant:d.tenant,epoch:d.epoch,destinationDigest:await nineSnapshotDigest(d.destination)};
 }
 async function observe(ticket){
  const a=await destination();
  const s=await inspectLocal();
  if(ticket!==generation)throw Error("Superseded");
  const q=await reviewFreshLocalSource({observation:s,subject:a.subject,reviewNative});
  if(q.status!=="local-candidate-reviewed")throw Error("Local source requires review");
  const candidateDigest=await nineSnapshotDigest(q.candidate),b=await destination();
  if(ticket!==generation||!same(a,b))throw Error("Destination changed");
  return {...a,scope:"self-training-records",sourceRevision:q.sourceRevision,sourceDigest:q.sourceDigest,candidateDigest,recordCount:q.candidate.rows.length,localReceiptCount:q.retainedLocal.receipts};
 }
 function within(issued){
  const t=now();return int(t)&&t>=issued&&t-issued<=maxAgeMs;
 }
 async function review(){
  const ticket=reset(),issuedAt=now();
  try{
   if(!int(issuedAt))throw Error("Clock unavailable");
   const a=await observe(ticket),b=await observe(ticket);
   if(ticket!==generation||!within(issuedAt)||!same(a,b))return deny("Account or local records changed");
   preview={...a,issuedAt,reviewGeneration:ticket};
   return {...boundary,status:"initial-link-preview",preview:structuredClone(preview)};
  }catch{return deny("Local records or empty destination require review");}
 }
 async function confirm(consent){
  const prior=preview,ticket=reset();
  if(!prior||!exact(consent,[...Object.keys(prior),"explicit"])||consent.explicit!==true||Object.keys(prior).some(k=>consent[k]!==prior[k]))return deny("Exact explicit consent required");
  try{
   const {issuedAt,reviewGeneration,...binding}=prior;
   if(!within(issuedAt))return deny("Review expired");
   const a=await observe(ticket),b=await observe(ticket);
   if(ticket!==generation||!within(issuedAt)||!same(a,binding)||!same(a,b))return deny("Account or source changed");
   return {...boundary,status:"initial-link-evidence-reviewed",binding:a};
  }catch{return deny("Account or local records changed");}
 }
 return Object.freeze({review,confirm,reset});
}
