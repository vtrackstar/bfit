// Server-only adapter for the existing hashed opaque cookie reference and vault.get contract.
// No new cookie, session store, public route, background renewal or mutation authority.
import {inspectConnectedIdentity} from "./identity-inspection.mjs";
const fields=["ref","account","subject","session","generation","issuedAt","expiresAt","localUntil"];
const uuid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const uint=v=>Number.isSafeInteger(v)&&v>=0;
const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const valid=(b,ref,t)=>b&&Object.keys(b).length===fields.length&&fields.every(k=>Object.hasOwn(b,k))&&b.ref===ref&&
 [b.account,b.subject,b.session].every(uuid)&&b.account!==b.subject&&
 [b.generation,b.issuedAt,b.expiresAt,b.localUntil,t].every(uint)&&b.generation<Number.MAX_SAFE_INTEGER&&
 b.issuedAt<=t&&t-b.issuedAt<=300&&t<Math.min(b.expiresAt,b.localUntil)&&b.expiresAt-b.issuedAt<=3600;
const hold=()=>({status:"identity-review-required",uploadAuthorized:false,releaseAdmission:false});
export function createVaultIdentityInspection({enabled=false,vault,issuer,verifyProvider,inspectSession,admissionMode="restricted-trial",clock=()=>Math.floor(Date.now()/1000)}={}){
 if(enabled!==true)return async()=>hold();
 if(typeof vault?.get!=="function"||typeof verifyProvider!=="function"||typeof inspectSession!=="function"||typeof clock!=="function")throw Error("private identity configuration");
 return async sessionRef=>{
  if(!hex(sessionRef))return hold();
  try{
   const before=await vault.get(sessionRef),t=clock();
   if(!valid(before?.binding,sessionRef,t)||typeof before.authorization!=="string"||
       before.authorization.length>8200||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(before.authorization))return hold();
   const b=Object.freeze(structuredClone(before.binding)),authorization=before.authorization;
   const status=await inspectConnectedIdentity(authorization.slice(7),{isolatedEnabled:true,issuer,verifyProvider,inspectSession,admissionMode,expectedBinding:b,now:clock});
   if(status.status!=="identity-inspected")return hold();
   // Existing encrypted vault get performs durable ready/generation checks.
   // A pending/retired/replaced generation during remote inspection must not leak account state.
   const after=await vault.get(sessionRef),end=clock();
   if(!uint(end)||end<t||!valid(after?.binding,sessionRef,end)||
      !fields.every(k=>after.binding[k]===b[k])||after.authorization!==authorization)return hold();
   return status;
  }catch{return hold();}
 };
}
