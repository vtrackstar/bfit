// Explicit consent boundary for restored native increments. Review only; no
// transport, storage write, provider authority, or production admission.
import {reviewRestoredIncrement} from "./restored-increment-review.fixture.mjs";
const exact=(o,keys)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
const int=x=>Number.isSafeInteger(x)&&x>=0;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const boundary={uploadAuthorized:false,restoreAuthorized:false,applyAuthorized:false,trainingAuthorized:false,releaseAdmission:false};
const deny=()=>({...boundary,status:"review-required"});
export function createRestoredIncrementConsent({observe,reviewNative,resolveCheckpoint,reviewTransition,now=Date.now,maxAgeMs=120000}={}){
 if(typeof observe!=="function"||typeof reviewNative!=="function"||typeof now!=="function"||!int(maxAgeMs)||maxAgeMs<1000||maxAgeMs>300000)throw Error("Fixture adapters required");
 let generation=0,pending=null;
 function reset(){pending=null;return ++generation;}
 function fresh(t){const n=now();return int(n)&&n>=t&&n-t<=maxAgeMs;}
 async function gather(g){
  const q=structuredClone(await observe());
  if(g!==generation||!exact(q,["identity","observation","admission","base","remote"]))throw Error("Review changed");
  const a=q.identity;
  if(!exact(a,["subject","tenant","epoch","intent","verified","fresh","sessionActive"])||![a.subject,a.tenant,a.intent].every(id)||!int(a.epoch)||a.verified!==true||a.fresh!==true||a.sessionActive!==true)throw Error("Session unavailable");
  const r=await reviewRestoredIncrement({observation:q.observation,admission:q.admission,base:q.base,remote:q.remote,subject:a.subject,reviewNative,resolveCheckpoint,reviewTransition,fictional:true});
  if(g!==generation||r.status!=="restored-increment-reviewed")throw Error("Native review required");
  return {identity:a,binding:r.binding};
 }
 async function review(){
  const g=reset(),issuedAt=now();
  try{
   if(!int(issuedAt))return deny();
   const a=await gather(g),b=await gather(g);
   if(g!==generation||!fresh(issuedAt)||!same(a,b))return deny();
   pending={...b,issuedAt,generation:g};
   return {...boundary,status:"increment-consent-preview",preview:structuredClone(pending)};
  }catch{return deny();}
 }
 async function confirm(consent){
  const p=pending,g=reset();
  if(!p||!exact(consent,[...Object.keys(p),"explicit"])||consent.explicit!==true||Object.keys(p).some(k=>!same(p[k],consent[k])))return deny();
  try{
   if(!fresh(p.issuedAt))return deny();
   const a=await gather(g),b=await gather(g);
   if(g!==generation||!fresh(p.issuedAt)||!same(a,b)||!same(a,{identity:p.identity,binding:p.binding}))return deny();
   return {...boundary,status:"increment-consent-reviewed",identity:b.identity,binding:b.binding};
  }catch{return deny();}
 }
 return Object.freeze({review,confirm,reset});
}
