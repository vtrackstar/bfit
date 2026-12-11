// QA-only server restore review. No destination admission or device writes.
import {createHostedMixedAccountContext} from "./hosted-mixed-account-context-candidate.mjs";
import {createMixedInventoryLoader} from "./hosted-mixed-inventory-candidate.mjs";
const BASE="https://plymigufepnnlzgybpuh.supabase.co",F=["account","subject","session","identityRevision","consentRevision","consentEpoch"];
const HEX=/^[0-9a-f]{64}$/,UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const hold=()=>({status:"review-required",releaseAdmission:false});
export function createMixedRestoreReview({publishableKey,qaAccount,qaSubject,fetcher=fetch,clock=Date.now}={}){
 const get=createHostedMixedAccountContext({publishableKey,fetcher,clock});
 return async (authorization,input)=>{
  try{
   if(!exact(input,["operation","revision","digest","device","observationDigest","handle","explicit"])||!["preview","confirm","cancel"].includes(input.operation)||!Number.isSafeInteger(input.revision)||input.revision<2||input.revision>401||!HEX.test(input.digest??"")||!UUID.test(input.device??"")||!HEX.test(input.observationDigest??"")||(input.operation==="preview"?(input.handle!==null||input.explicit!==false):(!HEX.test(input.handle??"")||input.explicit!==true)))return hold();
   const request=structuredClone(input),bound=await get(authorization,qaAccount);
   if(!bound||bound.context.subject!==qaSubject)return hold();
   const context=Object.fromEntries(F.map(k=>[k,bound.context[k]]));
   const load=createMixedInventoryLoader({publishableKey,authorization,qaAccount,qaSubject,fetcher});
   const before=await load(context);
   if(!before||before.revision!==request.revision||before.digest!==request.digest)return hold();
   const r=await fetcher(BASE+"/rest/v1/rpc/bfit_fixture_mixed_restore",{method:"POST",headers:{apikey:publishableKey,authorization,"content-type":"application/json",accept:"application/json"},body:JSON.stringify({p_account:qaAccount,p_operation:request.operation,p_identity_revision:context.identityRevision,p_consent_revision:context.consentRevision,p_epoch:context.consentEpoch,p_revision:request.revision,p_digest:request.digest,p_device:request.device,p_observation_digest:request.observationDigest,p_handle:request.handle,p_explicit:request.explicit}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(5000)});
   if(!r.ok||!r.body||!r.headers.get("content-type")?.includes("application/json"))return hold();
   const rd=r.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let raw="",n=0;
   try{for(;;){const {done,value}=await rd.read();if(done)break;n+=value.byteLength;if(n>4096){await rd.cancel();return hold();}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();}finally{rd.releaseLock();}
   const v=JSON.parse(raw);
   if(request.operation==="cancel"){
    if(!exact(v,["status","releaseAdmission"])||v.status!=="restore-review-cancelled"||v.releaseAdmission!==false)return hold();
   }else{
    const common=["status","revision","digest","historyVerified","destinationVerified","restoreAuthorized","releaseAdmission"];
    const preview=request.operation==="preview";
    if(!exact(v,[...common,...(preview?["reviewDigest","expiresInSeconds"]:["localRecordsChanged","applyAuthorized","trainingAuthorized"])])||v.status!==(preview?"restore-preview":"restore-copy-reviewed")||v.revision!==request.revision||v.digest!==request.digest||v.historyVerified!==false||v.destinationVerified!==false||v.restoreAuthorized!==false||v.releaseAdmission!==false)return hold();
    if(preview?(!HEX.test(v.reviewDigest??"")||v.expiresInSeconds!==120):(v.localRecordsChanged!==false||v.applyAuthorized!==false||v.trainingAuthorized!==false))return hold();
   }
   const after=await load(context),fresh=await bound.recheck();
   if(!after||after.stateRaw!==before.stateRaw||after.digest!==before.digest||after.revision!==before.revision||!fresh||F.some(k=>fresh[k]!==context[k])||clock()>=Math.min(bound.context.expiresAt,fresh.expiresAt))return hold();
   // Preview never exposes history. Confirmation returns a reviewed copy only,
   // not permission to apply it to a device or overwrite local training.
   if(request.operation==="cancel")return v;
   if(request.operation==="preview")return {...v,historyVerified:true};
   return {...v,historyVerified:true,record:{revision:after.revision,digest:after.digest,payload:after.stateRaw}};
  }catch{return hold();}
 };
}
