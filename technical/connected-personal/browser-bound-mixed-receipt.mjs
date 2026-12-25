// Receipt-only server adapter. No write retries, restore, upload or route mount.
// All cookie inputs are supplied by a trusted HTTP parser, never request JSON.
import {inspectConnectedIdentity} from "./identity-inspection.mjs";
import {mixedInitialReviewDigest} from "./mixed-initial-transactions.mjs";
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const keys=["ref","account","subject","session","generation","issuedAt","expiresAt","localUntil"];
const fields=["sub","session_id","iss","aud","role","is_anonymous","iat","exp"];
const hold=()=>({status:"review-required",uploadAuthorized:false,releaseAdmission:false});
const hash=async t=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(t))),x=>x.toString(16).padStart(2,"0")).join("");
export function createBrowserBoundMixedReceipt({enabled=false,issuer,browserFence,vault,verifyProvider,inspectSession,readReceipt,admit,clock=()=>Math.floor(Date.now()/1000)}={}){
 if(enabled!==true)return async()=>hold();
 if(browserFence?.atomicPublication!==true||![browserFence.snapshot,vault?.get,verifyProvider,inspectSession,readReceipt,admit,clock].every(v=>typeof v==="function"))throw Error("private receipt configuration");
 return async(input,review)=>{
  try{
   if(!exact(input,["browserToken","sessionToken"])||!hex(input.browserToken)||!hex(input.sessionToken))return hold();
   input=Object.freeze(structuredClone(input));review=Object.freeze(structuredClone(review));if(!await mixedInitialReviewDigest(review)||await admit()!==true)return hold();
   const ref=await hash(input.sessionToken),before=structuredClone(await browserFence.snapshot(input.browserToken,ref));
   if(!exact(before,["epoch","binding"])||!Number.isSafeInteger(before.epoch)||before.epoch<0||!exact(before.binding,keys)||before.binding.ref!==ref||before.binding.account!==review.account)return hold();
   const b=before.binding,entry=await vault.get(ref);
   const sameBinding=x=>exact(x,keys)&&keys.every(k=>x[k]===b[k]);
   if(!sameBinding(entry?.binding)||typeof entry.authorization!=="string"||!entry.authorization.startsWith("Bearer "))return hold();
   const authorization=entry.authorization;
   // inspectConnectedIdentity owns validation of claims and live account/session.
   // Capture only the claims which actually pass its validation.
   let verified=null;
   const inspect=async()=>{
    verified=null;
    return inspectConnectedIdentity(authorization.slice(7),{isolatedEnabled:true,issuer,verifyProvider,expectedBinding:b,now:clock,inspectSession:async(binding,claims)=>{const s=await inspectSession(binding,claims);verified=Object.freeze(Object.fromEntries(fields.map(k=>[k,claims[k]])));return s;}});
   };
   const status=await inspect();
   const validIdentity=s=>s?.status==="identity-inspected"&&s.accountId===review.account&&["active","paused"].includes(s.lifecycle)&&s.uploadAuthorized===false&&s.releaseAdmission===false;
   if(!validIdentity(status)||!verified)return hold();
   const current=async()=>{
    const e=await vault.get(ref),s=await browserFence.snapshot(input.browserToken,ref);
    return sameBinding(e?.binding)&&e.authorization===authorization&&s?.epoch===before.epoch&&sameBinding(s.binding);
   };
   if(!await current()||await admit()!==true)return hold();
   const receipt=await readReceipt(verified,review);
   if(!exact(receipt,["status","subject","account","request","sourceDigest","revision","digest","uploadAuthorized","releaseAdmission"])||receipt.status!=="receipt-verified"||receipt.subject!==b.subject||receipt.account!==review.account||receipt.request!==review.request||receipt.sourceDigest!==review.sourceDigest||receipt.revision!==1||receipt.digest!==review.nextDigest||receipt.uploadAuthorized!==false||receipt.releaseAdmission!==false)return hold();
   const after=await inspect();
   if(!validIdentity(after)||after.identityRevision!==status.identityRevision||after.lifecycle!==status.lifecycle||!await current()||await admit()!==true)return hold();
   return {...receipt,operation:"mixed-initial-receipt"};
  }catch{return hold();}
 };
}
