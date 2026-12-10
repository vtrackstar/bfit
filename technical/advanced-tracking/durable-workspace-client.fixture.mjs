// Isolated durable client. Transport must be scoped by server authority.
export function createDurableClient({transport,scope,newId}){
 const copy=x=>JSON.parse(JSON.stringify(x)),sameScope=s=>s?.tenant===scope.tenant&&s?.subject===scope.subject&&s?.epoch===scope.epoch;
 let snapshot=null,pending=null,busy=false,status="not-loaded",date=null;
 const state=()=>copy({status,busy,date,snapshot,pending});
 const held=reason=>({status:"review",reason});
 function validReport(r,selected){return r?.status==="fixture-workspace-report"&&sameScope(r.scope)&&Number.isSafeInteger(r.version)&&r.version>=0&&(selected===null?r.day===null:r.day?.date===selected);}
 async function read(selected=date){
  if(busy||pending)return held("Resolve the pending save first.");
  busy=true;
  try{
   const r=await transport.read(selected);
   if(!validReport(r,selected)||snapshot&&r.version<snapshot.version){snapshot=null;status="held";return held("Workspace identity or version needs review.");}
   snapshot=copy(r);date=selected;status="loaded";return {status:"loaded"};
  }catch{snapshot=null;status="unavailable";return held("Workspace unavailable. No new save confirmed.");}
  finally{busy=false;}
 }
 async function transmit(){
  if(busy||!pending)return held("No pending save.");
  busy=true;status="saving";
  try{
   const c=pending.command,r=await transport.append(copy(c));
   if(r?.status==="rejected"&&sameScope(r.scope)&&r.commandId===c.id){status="conflict";return held("Save rejected. Review the latest workspace before making a new change.");}
   if(!["applied","replayed"].includes(r?.status)||!sameScope(r.scope)||r.commandId!==c.id||r.version!==c.expectedVersion+1)throw Error("receipt");
   // Receipt proves commit; a failed read must not cause another command to be generated.
   pending.receipt=copy(r);status="saved-refresh-required";
   const fresh=await transport.read(date);
   if(!validReport(fresh,date)||fresh.version<r.version)throw Error("readback");
   snapshot=copy(fresh);pending=null;status="saved";return {status:"saved",version:r.version};
  }catch{status=pending?.receipt?"saved-refresh-required":"save-unconfirmed";return held(pending?.receipt?"Save confirmed; reload the latest view.":"Save not confirmed. Retry the exact same request.");}
  finally{busy=false;}
 }
 async function submit(type,fields,expectedVersion){
  if(busy||pending||!snapshot||!["loaded","saved"].includes(status)||expectedVersion!==snapshot.version)return held("Refresh and review before saving.");
  if(typeof type!=="string"||!fields||typeof fields!=="object"||Array.isArray(fields)||["id","epoch","expectedVersion","type","scope","tenant","subject"].some(k=>Object.hasOwn(fields,k)))return held("Invalid action.");
  const id=newId();if(typeof id!=="string"||!/^fixture-[a-z0-9-]{1,90}$/.test(id))return held("Invalid command identity.");
  pending={command:copy({id,epoch:scope.epoch,expectedVersion,type,...fields}),receipt:null};return transmit();
 }
 async function retry(){
  if(busy||!pending||status==="conflict")return held("Review the conflict instead of retrying.");
  if(!pending.receipt)return transmit();
  busy=true;
  try{
   const r=await transport.read(date);
   if(!validReport(r,date)||r.version<pending.receipt.version)throw Error("readback");
   snapshot=copy(r);pending=null;status="saved";return {status:"saved"};
  }catch{status="saved-refresh-required";return held("Save confirmed; view unavailable.");}
  finally{busy=false;}
 }
 async function reviewConflict(confirmed){
  if(busy||status!=="conflict"||confirmed!==true)return held("Confirm reviewing the latest state.");
  // Retain the rejected command for caller inspection until explicit acknowledgement.
  pending=null;status="held";return read(date);
 }
 return {state,read,submit,retry,reviewConflict};
}
