// Server-only foreground renewal. No browser-supplied account/epoch/generation.
// The HTTP host must derive cookie tokens and foreground intent, enforce CSRF,
// admission and rate limiting. This module is not a mounted route.
const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const state=status=>({status,uploadAuthorized:false,releaseAdmission:false});
const hash=async t=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(t))),x=>x.toString(16).padStart(2,"0")).join("");
export function createBrowserBoundRenewal({enabled=false,browserFence,lifecycle,admit}={}){
 if(enabled!==true)return async()=>state("review-required");
 if(browserFence?.atomicPublication!==true||typeof browserFence.renewalSnapshot!=="function"||typeof lifecycle?.renew!=="function"||typeof admit!=="function")throw Error("private renewal configuration");
 return async input=>{
  try{
   if(!exact(input,["browserToken","sessionToken","foreground","online"])||!hex(input.browserToken)||!hex(input.sessionToken))return state("review-required");
   if(input.foreground!==true||input.online!==true)return state("local-only");
   if(await admit()!==true)return state("review-required");
   const ref=await hash(input.sessionToken),before=await browserFence.renewalSnapshot(input.browserToken,ref);
   if(!before||before.binding.ref!==ref||!Number.isSafeInteger(before.epoch))return state("review-required");
   const result=await lifecycle.renew(before.binding,{foreground:true,online:true,browserContext:{browserToken:input.browserToken,epoch:before.epoch}});
   if(!["renewed","renewal-not-needed"].includes(result?.status)||result.uploadAuthorized!==false||result.releaseAdmission!==false)return state("review-required");
   const after=await browserFence.snapshot(input.browserToken,ref);
   if(!after||after.epoch!==before.epoch||after.binding.account!==before.binding.account||after.binding.subject!==before.binding.subject||after.binding.session!==before.binding.session||after.binding.generation!==before.binding.generation+(result.status==="renewed"?1:0)||await admit()!==true)return state("review-required");
   return state(result.status);
  }catch{return state("review-required");}
 };
}
