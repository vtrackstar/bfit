// Candidate RPC contract only. No actual endpoint is deployed.
// Same verified bearer, explicit QA account, bounded response, no caller history.
import {verifyInventory,verifyLegacyInventory} from "./portable-mixed-head-candidate.mjs";
import {sha} from "./portable-mixed-codec-candidate.mjs";
const BASE="https://plymigufepnnlzgybpuh.supabase.co";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const nat=x=>Number.isSafeInteger(x)&&x>=0;
const fields=["account","subject","session","identityRevision","consentRevision","consentEpoch"];
export function createMixedInventoryLoader({publishableKey,authorization,qaAccount,qaSubject,fetcher=fetch,includeVerifiedReceipts=false,legacyOnly=false}={}){
 if(typeof publishableKey!=="string"||!publishableKey.startsWith("sb_publishable_")||typeof authorization!=="string"||!authorization.startsWith("Bearer ")||!UUID.test(qaAccount??"")||!UUID.test(qaSubject??""))throw Error("configuration");
 return async context=>{
  try{
   if(!exact(context,fields)||context.account!==qaAccount||context.subject!==qaSubject||!UUID.test(context.session??"")||!["identityRevision","consentRevision","consentEpoch"].every(k=>nat(context[k])))return null;
   const r=await fetcher(BASE+"/rest/v1/rpc/bfit_fixture_mixed_inventory",{method:"POST",headers:{apikey:publishableKey,authorization,"content-type":"application/json",accept:"application/json"},body:JSON.stringify({p_account:qaAccount,p_identity_revision:context.identityRevision,p_consent_revision:context.consentRevision,p_epoch:context.consentEpoch}),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(5000)});
   if(!r.ok||!r.headers.get("content-type")?.includes("application/json")||!r.body)return null;
   const stream=r.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let raw="",n=0;
   try{for(;;){const {done,value}=await stream.read();if(done)break;n+=value.byteLength;if(n>4194304){await stream.cancel();return null;}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();}finally{stream.releaseLock();}
   const v=JSON.parse(raw);
   if(!exact(v,["status",...fields,"head","anchors","events","releaseAdmission"])||v.status!=="qa-inventory"||v.releaseAdmission!==false||fields.some(k=>context[k]!==v[k])||!nat(v.head?.generation))return null;
   if(legacyOnly===true){
    const inventory={account:qaAccount,subject:qaSubject,head:v.head,anchors:v.anchors,events:v.events};
    await verifyLegacyInventory(inventory);
    return inventory;
   }
   const scope={tenant:"fixture-bfit-personal",subject:"fixture-"+(await sha(JSON.stringify(["bfit-workspace-scope-v1",qaAccount,v.head.generation]))).slice(0,48),epoch:1};
   const verified=await verifyInventory({account:qaAccount,subject:qaSubject,scope,head:v.head,anchors:v.anchors,events:v.events});
   // Private server-only option; never forward inventory to a client.
   return includeVerifiedReceipts===true?{...verified,events:v.events}:verified.snapshot;
  }catch{return null;}
 };
}
