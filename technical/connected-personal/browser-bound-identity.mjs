// Read-only connected admission, default off. No mutation authorization.
// Browser proof and session cookie must be taken from trusted HTTP parser.
const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
// Compare the entire browser binding, including generation and validity times; an account match alone is insufficient.
const keys=["ref","account","subject","session","generation","issuedAt","expiresAt","localUntil"];
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const valid=(s,ref)=>exact(s,["epoch","binding"])&&Number.isSafeInteger(s.epoch)&&s.epoch>=0&&exact(s.binding,keys)&&s.binding.ref===ref;
// A disabled, stale or unavailable inspection must never grant upload or release admission.
const hold=()=>({status:"identity-review-required",uploadAuthorized:false,releaseAdmission:false});
const hash=async t=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(t))),x=>x.toString(16).padStart(2,"0")).join("");
export function createBrowserBoundIdentityInspection({enabled=false,browserFence,inspectIdentity}={}){
 if(enabled!==true)return async()=>hold();
 if(typeof browserFence?.snapshot!=="function"||typeof inspectIdentity!=="function")throw Error("private browser identity configuration");
 return async input=>{
  try{
   if(!exact(input,["browserToken","sessionToken"])||!hex(input.browserToken)||!hex(input.sessionToken))return hold();
   // Derive the session reference from the opaque cookie; the trusted browser fence owns the binding.
   const browser=input.browserToken,ref=await hash(input.sessionToken);
   const before=await browserFence.snapshot(browser,ref);
   if(!valid(before,ref))return hold();
   // Detach the initial evidence before awaiting the identity inspection so in-place mutation cannot defeat the comparison.
   const snapshot=structuredClone(before);
   const result=await inspectIdentity(ref);
   if(!exact(result,["status","accountId","identityRevision","lifecycle","uploadAuthorized","releaseAdmission"])||result.status!=="identity-inspected"||result.accountId!==snapshot.binding.account||!Number.isSafeInteger(result.identityRevision)||result.identityRevision<1||!["active","paused"].includes(result.lifecycle)||result.uploadAuthorized!==false||result.releaseAdmission!==false)return hold();
   // Recheck the same browser epoch and binding after the asynchronous read; discard a stale result.
   const after=await browserFence.snapshot(browser,ref);
   if(!valid(after,ref)||after.epoch!==snapshot.epoch||!keys.every(k=>after.binding[k]===snapshot.binding[k]))return hold();
   return {...result};
  }catch{return hold();}
 };
}
