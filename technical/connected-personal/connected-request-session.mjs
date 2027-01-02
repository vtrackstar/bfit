const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const hash=async v=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),x=>x.toString(16).padStart(2,"0")).join("");
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function cookies(req){
 // Reject mixed bearer and cookie authentication on this browser-bound route.
 const raw=req.headers.get("cookie")??"";if(raw.length>8192||req.headers.has("authorization"))return null;
 // Do not choose between repeated or malformed authentication cookies.
 const tokens={browserToken:null,sessionToken:null};
 for(const part of raw.split(";")){const s=part.trim(),name=s.split("=")[0],key=name==="__Host-bfit-browser"?"browserToken":name==="__Host-bfit-customer"?"sessionToken":null;if(!key)continue;const value=s.slice(name.length+1);if(tokens[key]!==null||!hex(value))return null;tokens[key]=value;}
 return tokens;
}
export function createConnectedRequestSession({enabled=false,inspectBrowser,browserFence,vault,verifyProvider}={}){
 if(enabled!==true)return async()=>null;
 if(![inspectBrowser,browserFence?.snapshot,vault?.get,verifyProvider].every(v=>typeof v==="function"))throw Error("Connected identity ports required");
 return async req=>{
  try{
   const c=cookies(req);if(!c)return null;
   // A missing account cookie permits only the guest projection; an existing account cookie needs its browser proof.
   if(!c.sessionToken)return {status:"guest"};
   if(!c.browserToken)return null;
   const i=await inspectBrowser(c);if(i?.status!=="identity-inspected")return null;
   // Verify the browser binding and retained vault record independently against the inspected account.
   const ref=await hash(c.sessionToken),before=await browserFence.snapshot(c.browserToken,ref),saved=await vault.get(ref);
   if(!before||!saved||!equal(before.binding,saved.binding)||saved.binding.account!==i.accountId)return null;
   // Revalidate the retained bearer with the provider; forward only the enumerated identity claims.
   const proof=await verifyProvider(saved.authorization.slice(7)),claims=Object.fromEntries(["sub","session_id","iss","aud","role","is_anonymous","iat","exp"].map(k=>[k,proof?.claims?.[k]]));
   if(claims.sub!==saved.binding.subject||claims.session_id!==saved.binding.session||claims.iat!==saved.binding.issuedAt||claims.exp!==saved.binding.expiresAt)return null;
   // Reject browser binding changes that occurred during provider verification.
   const after=await browserFence.snapshot(c.browserToken,ref);
   if(!equal(before,after))return null;
   // Return internal request evidence for subsequent authorization; this projection is not a data-write grant.
   return {status:"connected-session",identity:i,claims,sessionRef:ref,browserToken:c.browserToken,sessionToken:c.sessionToken,browserEpoch:before.epoch,generation:before.binding.generation};
  }catch{return null;}
 };
}
