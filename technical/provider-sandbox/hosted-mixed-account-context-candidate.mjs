// Server-only QA admission context using the existing real provider endpoints.
// Not a deployed endpoint or signer. The returned context is NOT write authority;
// the database writer must independently lock and verify session/account/head.
import {createHostedSessionContext} from "./hosted-session-context-candidate.mjs";
import {boundedAdmissionWindow} from "./hosted-admission-window-candidate.mjs";
const BASE="https://plymigufepnnlzgybpuh.supabase.co";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const EXACT=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const int=x=>Number.isSafeInteger(x)&&x>=0;
const valid=(v,exportOnly)=>EXACT(v,["status","lifecycle","identityRevision","consentRevision","epoch","enabled","uploadAuthorized","releaseAdmission"])&&v.status==="account-state"&&(exportOnly===true?["active","paused"].includes(v.lifecycle)&&typeof v.enabled==="boolean"&&(v.lifecycle!=="paused"||v.enabled===false):v.lifecycle==="active"&&v.enabled===true)&&int(v.identityRevision)&&v.identityRevision>=1&&int(v.consentRevision)&&int(v.epoch)&&v.epoch>=1&&v.uploadAuthorized===false&&v.releaseAdmission===false;
async function readBounded(r){
 if(!r.ok||!r.headers.get("content-type")?.includes("application/json")||!r.body)throw Error("response");
 const reader=r.body.getReader();let size=0,raw="";const decoder=new TextDecoder("utf-8",{fatal:true});
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>4096){await reader.cancel();throw Error("bound");}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();}finally{reader.releaseLock();}
 return JSON.parse(raw);
}
export function createHostedMixedAccountContext({publishableKey,fetcher=fetch,clock=Date.now,exportOnly=false}={}){
 const sessionContext=createHostedSessionContext({publishableKey,fetcher,clock:()=>Math.floor(clock()/1000)});
 // Account ID is a lookup locator, never authority. Existing control RPC
 // derives subject from the same verified provider bearer and checks mapping.
 return async (authorization,account)=>{
  try{
   if(typeof account!=="string"||!UUID.test(account))return null;
   const session=await sessionContext(authorization);if(!session)return null;
   async function inspect(){
    const r=await fetcher(BASE+"/rest/v1/rpc/bfit_account_control",{method:"POST",headers:{apikey:publishableKey,authorization,"content-type":"application/json",accept:"application/json"},body:JSON.stringify({p_account:account,p_operation:"inspect",p_identity_revision:null,p_consent_revision:null,p_epoch:null,p_explicit:false}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(5000)});
    const v=await readBounded(r);if(!valid(v,exportOnly))return null;
    return {account,identityRevision:v.identityRevision,consentRevision:v.consentRevision,consentEpoch:v.epoch,...(exportOnly===true?{lifecycle:v.lifecycle,enabled:v.enabled}:{})};
   }
   const first=await inspect();if(!first)return null;
   async function refresh(){
    const window=await boundedAdmissionWindow(session,{clock});if(!window)return null;
    const next=await inspect();if(!next||Object.keys(first).some(k=>first[k]!==next[k]))return null;
    // Recheck after inspect, within original window, never extend stale proof.
    const fresh=await session.recheck(),t=clock();
    if(!fresh||!int(t)||t<window.issuedAt||t>=window.expiresAt||fresh.checkedAt!==Math.floor(t/1000))return null;
    return Object.freeze({...first,subject:window.subject,session:window.session,issuedAt:t,expiresAt:window.expiresAt,qaSessionVerified:true,writeAuthorized:false,releaseAdmission:false});
   }
   const context=await refresh();if(!context)return null;
   return Object.freeze({context,async recheck(){try{return await refresh();}catch{return null;}}});
  }catch{return null;}
 };
}
