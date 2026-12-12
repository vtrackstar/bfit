// Disabled private adapter, not an HTTP endpoint. Integrates the existing
// restricted transaction lane and session/confirmation providers.
// Resolve authenticated claims afresh for each database operation; never
// accept claims, SQL, head digests or page ordinals from the browser.
import {createPrivatePartitionExportDelivery} from "./customer-partition-export-delivery-candidate.mjs";
const hold=()=>({status:"review-required",releaseAdmission:false});
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
export function createPrivatePartitionExportService({enabled=false,resolveSession,consumeConfirmation,transactions}={}){
 return async function exportAccount(sessionRef,request){
  if(enabled!==true||typeof resolveSession!=="function"||typeof consumeConfirmation!=="function"||typeof transactions?.partitionExportContext!=="function"||typeof transactions?.partitionExportRead!=="function")return hold();
  try{
   async function resolve(expected){
    const v=await resolveSession(sessionRef);
    if(!v||!uid(v.account)||!uid(v.claims?.sub)||!uid(v.claims?.session_id)||v.account===v.claims.sub)return null;
    const session={subject:v.claims.sub,account:v.account,session:v.claims.session_id};
    if(expected&&Object.keys(session).some(k=>session[k]!==expected[k]))return null;
    return {session,claims:v.claims};
   }
   const deliver=createPrivatePartitionExportDelivery({
    enabled:true,
    resolveSession:async ref=>ref===sessionRef?(await resolve())?.session??null:null,
    consumeConfirmation:async(ticket,binding)=>await consumeConfirmation(ticket,binding),
    discoverContext:async expected=>{
     const live=await resolve(expected);
     return live?transactions.partitionExportContext({claims:live.claims,account:live.session.account}):hold();
    },
    readCurrent:async(expected,trustedHead,ordinal)=>{
     const live=await resolve(expected);
     return live?transactions.partitionExportRead({claims:live.claims,account:live.session.account,trustedHead,ordinal}):hold();
    }
   });
   return await deliver(sessionRef,request);
  }catch{return hold();}
 };
}

// Private host composition only. Leave the regular customer transport unchanged
// unless the server explicitly admits both the service and the download lane.
import {createCustomerEdgeService} from "./customer-edge-service-candidate.mjs";
import {createCustomerEdgeHttp} from "./customer-edge-http-candidate.mjs";
export function createPrivateCustomerHttp({enabled=false,partitionExportEnabled=false,
 resolveSession,consumeConfirmation,transactions,reviewNative,reviewTransition,clock}={}){
 const service=createCustomerEdgeService({enabled,resolveSession,consumeConfirmation,
  transactions,reviewNative,reviewTransition,clock,
  createPartitionExport:partitionExportEnabled===true?createPrivatePartitionExportService:undefined});
 return createCustomerEdgeHttp({enabled,service,partitionExportEnabled});
}
