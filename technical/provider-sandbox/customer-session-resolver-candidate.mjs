// Private established-account session resolver. No cookie route, signup,
// credential issuance or renewal side effects. Host must pass only a verified
// opaque reference and configure real vault and live account/session checks.
import {providerAuth} from "./hosted-history-preflight/provider-auth-http.mjs";
const BASE="https://plymigufepnnlzgybpuh.supabase.co";
const F=["ref","account","subject","session","generation","issuedAt","expiresAt","localUntil"];
const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const uuid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const int=Number.isSafeInteger;
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
function valid(v,ref,t){
 const b=v?.binding;
 return exact(v,["binding","authorization"])&&exact(b,F)&&b.ref===ref&&[b.account,b.subject,b.session].every(uuid)&&b.account!==b.subject&&[b.generation,b.issuedAt,b.expiresAt,b.localUntil].every(x=>int(x)&&x>=0)&&b.issuedAt<=t&&t-b.issuedAt<=300&&t<Math.min(b.expiresAt,b.localUntil)&&b.expiresAt-b.issuedAt<=3600&&typeof v.authorization==="string"&&v.authorization.length<=8200&&/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(v.authorization);
}
export function createCustomerSessionResolver({enabled=false,vault,publishableKey,verifyLive,fetcher=fetch,clock=()=>Math.floor(Date.now()/1000)}={}){
 if(enabled!==true)return async()=>null;
 if(![vault?.get,verifyLive,fetcher,clock].every(x=>typeof x==="function")||!/^sb_publishable_[A-Za-z0-9_-]{8,200}$/.test(publishableKey??""))throw Error("private resolver configuration");
 const authenticate=providerAuth({publishableKey,fetcher,clock});
 return async ref=>{
  try{
   if(!hex(ref))return null;
   const before=structuredClone(await vault.get(ref)),t=clock();
   if(!int(t)||!valid(before,ref,t))return null;
   const b=before.binding;
   const proof=await authenticate(new Request(BASE+"/functions/v1/bfit-auth-qualification",{method:"POST",headers:{authorization:before.authorization}}));
   if(proof.status!==200)return null;
   const p=before.authorization.slice(7).split(".")[1];
   const c=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Uint8Array.from(atob(p.replace(/-/g,"+").replace(/_/g,"/")),x=>x.charCodeAt(0))));
   if(c.sub!==b.subject||c.session_id!==b.session||c.iat!==b.issuedAt||c.exp!==b.expiresAt)return null;
   const claims=Object.freeze(Object.fromEntries(["sub","session_id","iss","aud","role","is_anonymous","iat","exp"].map(k=>[k,c[k]])));
   // Provider user verification alone is not live session revocation proof.
   if(await verifyLive(Object.freeze(b),claims)!==true)return null;
   const after=await vault.get(ref),end=clock();
   if(!int(end)||end<t||!valid(after,ref,end)||!F.every(k=>after.binding[k]===b[k])||after.authorization!==before.authorization)return null;
   return {account:b.account,claims};
  }catch{return null;}
 };
}
