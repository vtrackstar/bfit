// Pure receipt transition contract for a future durable transaction adapter.
// Not persistence, authentication, network transport or permission to apply training records.
const hex=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
const exact=(o,keys)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const validBinding=b=>exact(b,["subject","intent","baseDigest","localDigest","remoteDigest"])&&id(b.subject)&&id(b.intent)&&[b.baseDigest,b.localDigest,b.remoteDigest].every(hex);
const same=(a,b)=>validBinding(a)&&validBinding(b)&&Object.keys(a).every(k=>a[k]===b[k]);
export function reviewReceiptTransition({subject,binding,existing=null,operation}={}){
 const deny=reason=>({status:"review-required",reason,writeAuthorized:false,applyAuthorized:false});
 if(!id(subject)||!validBinding(binding)||binding.subject!==subject||!["reserve","readback","abandon"].includes(operation))return deny("Invalid receipt request");
 if(existing===null){
  if(operation!=="reserve")return {status:"receipt-unknown",writeAuthorized:false,applyAuthorized:false};
  return {status:"reservation-candidate",next:{binding:structuredClone(binding),state:"open"},writeAuthorized:false,applyAuthorized:false};
 }
 if(!exact(existing,["binding","state"])||!same(existing.binding,binding)||!["open","committed","abandoned"].includes(existing.state))return deny("Conflicting receipt");
 if(existing.state==="committed")return {status:"already-committed",writeAuthorized:false,applyAuthorized:false};
 if(existing.state==="abandoned")return {status:"already-abandoned",writeAuthorized:false,applyAuthorized:false};
 if(operation==="abandon")return {status:"abandon-candidate",next:{binding:structuredClone(binding),state:"abandoned"},writeAuthorized:false,applyAuthorized:false};
 return {status:"open-unconfirmed",writeAuthorized:false,applyAuthorized:false};
}
