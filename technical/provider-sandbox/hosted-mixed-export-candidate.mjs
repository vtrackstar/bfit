// Staged privacy read path, no signing, restore or write permission.
import {createHostedMixedAccountContext} from "./hosted-mixed-account-context-candidate.mjs";
import {prepareTrainingExport} from "./portable-mixed-export-candidate.mjs";
const BASE="https://plymigufepnnlzgybpuh.supabase.co",F=["account","subject","session","identityRevision","consentRevision","consentEpoch"];
const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const hold=()=>({status:"review-required",releaseAdmission:false});
export function createMixedExport({publishableKey,qaAccount,qaSubject,fetcher=fetch,clock=Date.now}={}){
 const get=createHostedMixedAccountContext({publishableKey,fetcher,clock,exportOnly:true});
 return async (authorization,input)=>{
  try{
   if(!exact(input,["explicit"])||input.explicit!==true)return hold();
   const bound=await get(authorization,qaAccount);
   if(!bound||bound.context.subject!==qaSubject)return hold();
   const context=Object.fromEntries(F.map(k=>[k,bound.context[k]]));
   const r=await fetcher(BASE+"/rest/v1/rpc/bfit_fixture_mixed_export",{method:"POST",headers:{apikey:publishableKey,authorization,"content-type":"application/json",accept:"application/json"},body:JSON.stringify({p_account:qaAccount,p_identity_revision:context.identityRevision,p_consent_revision:context.consentRevision,p_epoch:context.consentEpoch,p_explicit:true}),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(5000)});
   if(!r.ok||!r.body||!r.headers.get("content-type")?.includes("application/json"))return hold();
   const rd=r.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let raw="",n=0;
   try{for(;;){const {done,value}=await rd.read();if(done)break;n+=value.byteLength;if(n>4194304){await rd.cancel();return hold();}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();}finally{rd.releaseLock();}
   const out=await prepareTrainingExport(JSON.parse(raw),context);
   const fresh=await bound.recheck(),now=clock();
   if(!fresh||[...F,"lifecycle","enabled"].some(k=>fresh[k]!==bound.context[k])||now>=Math.min(bound.context.expiresAt,fresh.expiresAt))return hold();
   return {status:"training-export-reviewed",export:out,releaseAdmission:false};
  }catch{return hold();}
 };
}
