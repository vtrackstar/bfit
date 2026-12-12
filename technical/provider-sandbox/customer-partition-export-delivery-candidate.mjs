// Private delivery candidate, not a public route or production grant.
// All dependencies are server-owned; never accept reader callbacks from clients.
// The transport must authenticate the session, consume explicit one-use
// confirmation, and provide a fresh database context before returning bytes.
import {reviewCurrentPartitionExport} from "./customer-partition-export-review.mjs";
import {sha} from "./customer-edge-native-replay.mjs";
const hold=()=>({status:"review-required",releaseAdmission:false});
const exact=(v,keys)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const same=(a,b)=>a&&b&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&a[k]===b[k]);
const validSession=s=>exact(s,["subject","account","session"])&&uid(s.subject)&&uid(s.account)&&uid(s.session)&&s.subject!==s.account;
const matches=(s,c)=>s&&c&&s.subject===c.subject&&s.account===c.account&&s.session===c.session;
export function createPrivatePartitionExportDelivery({enabled=false,resolveSession,consumeConfirmation,discoverContext,readCurrent}={}){
 return async function deliver(sessionRef,request){
  try{
   if(enabled!==true||typeof sessionRef!=="string"||!sessionRef||sessionRef.length>256||
      !exact(request,["operation","account","explicit","confirmation"])||request.operation!=="current-training-export"||!uid(request.account)||request.explicit!==true||
      typeof request.confirmation!=="string"||!request.confirmation||request.confirmation.length>256||
      ![resolveSession,consumeConfirmation,discoverContext,readCurrent].every(f=>typeof f==="function"))return hold();
   const session=await resolveSession(sessionRef);
   if(!validSession(session)||session.account!==request.account)return hold();
   const binding={sessionRef,subject:session.subject,account:session.account,session:session.session,operation:request.operation,
     requestDigest:await sha(JSON.stringify({operation:request.operation,account:request.account,explicit:true}))};
   if(await consumeConfirmation(request.confirmation,binding)!==true)return hold();
   const initial=await discoverContext(session);
   if(!exact(initial,["status","context","trustedHead","releaseAdmission"])||initial.status!=="partition-export-context-ready"||initial.releaseAdmission!==false||!matches(session,initial.context))return hold();
   const fresh=async()=>{
    const currentSession=await resolveSession(sessionRef);
    if(!validSession(currentSession)||!same(session,currentSession))return null;
    const packet=await discoverContext(currentSession);
    if(!packet||packet.status!=="partition-export-context-ready"||packet.releaseAdmission!==false||!same(initial.trustedHead,packet.trustedHead)||!same(initial.context,packet.context))return null;
    return packet.context;
   };
   const reviewed=await reviewCurrentPartitionExport({subject:session.subject,account:session.account,trustedHead:initial.trustedHead,expectedContext:initial.context,
      readContext:fresh,readCurrent:ordinal=>readCurrent(session,initial.trustedHead,ordinal)});
   if(reviewed.status!=="current-partition-export-reviewed"||reviewed.deliveryAuthorized!==false||reviewed.restoreAuthorized!==false||!reviewed.archive)return hold();
   // Build the response privately before final reauthorization. No archive is
   // returned on a denial, no persistent download URL or cacheable response.
   const body=JSON.stringify(reviewed.archive);
   if(new TextEncoder().encode(body).length>70000000)return hold();
   const archiveDigest=await sha(body);
   if(!await fresh())return hold();
   return {status:"current-export-delivery-ready",contentType:"application/json; charset=utf-8",contentDisposition:'attachment; filename="bfit-training-export.json"',cacheControl:"no-store, private",body,archiveDigest,historyComplete:false,restoreAuthorized:false,releaseAdmission:false};
  }catch{return hold();}
 };
}
