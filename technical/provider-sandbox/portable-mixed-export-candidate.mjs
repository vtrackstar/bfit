// Server-side training-only export preparation. The inventory must come
// from the current-session, version-bound, explicit SQL export RPC.
// No account export claim, automatic restore, or write authority.
import {verifyInventory,verifyLegacyInventory} from "./portable-mixed-head-candidate.mjs";
import {sha} from "./portable-mixed-codec-candidate.mjs";
const F=["account","subject","session","identityRevision","consentRevision","consentEpoch"];
const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const check=v=>{if(!v)throw Error("export held");};
export async function prepareTrainingExport(v,context){
 check(exact(context,F)&&exact(v,["status",...F,"head","anchors","events","completeAccountExport","releaseAdmission"])&&v.status==="qa-training-export"&&v.completeAccountExport===false&&v.releaseAdmission===false&&F.every(k=>v[k]===context[k]));
 const {account,subject,head,anchors,events}=v;
 const inventory={account,subject,head,anchors,events};
 let format,receipts;
 if(events.some(e=>e.body?.format==="mixed-history-v1")){
  const scope={tenant:"fixture-bfit-personal",subject:"fixture-"+(await sha(JSON.stringify(["bfit-workspace-scope-v1",account,head.generation]))).slice(0,48),epoch:1};
  const loaded=await verifyInventory({...inventory,scope});
  format="mixed-history-v1";receipts=loaded.receipts;
 }else{
  await verifyLegacyInventory(inventory);
  format="native-history-v1";receipts={};
 }
 const out={format,scope:"training-history-only",head,anchors,events,receipts,completeAccountExport:false,restoreAuthorized:false,releaseAdmission:false};
 check(new TextEncoder().encode(JSON.stringify(out)).length<=4194304);
 return out;
}
