// Isolated durable client. Transport must be scoped by server authority.
export function createDurableClient({transport,scope,newId,outbox=null,cache=null}){
 const copy=x=>JSON.parse(JSON.stringify(x)),sameScope=s=>s?.tenant===scope.tenant&&s?.subject===scope.subject&&s?.epoch===scope.epoch;
 let snapshot=null,pending=null,busy=false,status="not-loaded",date=null,cachedDay=null,cacheBlocked=false,highestObservedVersion=-1;
 const state=()=>copy({status,busy,date,snapshot,pending,cachedDay});
 const held=reason=>({status:"review",reason});
 function validReport(r,selected){return r?.status==="fixture-workspace-report"&&sameScope(r.scope)&&Number.isSafeInteger(r.version)&&r.version>=0&&(selected===null?r.day===null:r.day?.date===selected);}
 function acceptReport(r,selected){
  if(!validReport(r,selected)||r.version<highestObservedVersion)return false;
  highestObservedVersion=r.version;return true;
 }
 function restore(entry){
  pending={command:copy(entry.command),receipt:copy(entry.receipt)};
  highestObservedVersion=Math.max(highestObservedVersion,pending.command.expectedVersion,pending.receipt?.version??-1);
  date=entry.date;status=entry.conflict?"conflict":entry.receipt?"saved-refresh-required":"save-unconfirmed";
 }
 async function remember(r){if(cache&&!cacheBlocked)try{await cache.remember(r);}catch{/* Online read remains authoritative. */}}
 async function invalidateCache(){cachedDay=null;cacheBlocked=true;if(cache)try{await cache.clear();}catch{return false;}return true;}
 async function read(selected=date){
  if(busy||pending)return held("Resolve the pending save first.");
  busy=true;cachedDay=null;date=selected;
  try{
   if(outbox){const entry=await outbox.read();if(entry){restore(entry);return held("Recovered a pending save. Review its status before continuing.");}}
   let r;
   try{r=await transport.read(selected);}catch(e){
    if(e?.code==="offline"&&cache&&!cacheBlocked){
     try{cachedDay=await cache.read(selected);}catch{cachedDay=null;}
     if(cachedDay){snapshot=null;status="offline-cached";return {status:"offline-cached"};}
    }else if(e?.code==="denied"){await invalidateCache();}
    throw e;
   }
   if(!acceptReport(r,selected)){await invalidateCache();snapshot=null;status="held";return held("Workspace identity or version needs review.");}
   snapshot=copy(r);date=selected;status="loaded";await remember(r);return {status:"loaded"};
  }catch{snapshot=null;status="unavailable";return held("Workspace unavailable. No new save confirmed.");}
  finally{busy=false;}
 }
 async function transmit(){
  if(busy||!pending)return held("No pending save.");
  busy=true;status="saving";
  try{
   const c=pending.command,r=await transport.append(copy(c));
   if(r?.status==="rejected"&&sameScope(r.scope)&&r.commandId===c.id){if(outbox)await outbox.conflict(c.id,r);status="conflict";return held("Save rejected. Review the latest workspace before making a new change.");}
   if(!["applied","replayed"].includes(r?.status)||!sameScope(r.scope)||r.commandId!==c.id||r.version!==c.expectedVersion+1)throw Error("receipt");
   // Receipt proves commit; a failed read must not cause another command to be generated.
   if(outbox)await outbox.receipt(c.id,r);
   pending.receipt=copy(r);highestObservedVersion=Math.max(highestObservedVersion,r.version);status="saved-refresh-required";
   const fresh=await transport.read(date);
   if(!acceptReport(fresh,date)||fresh.version<r.version)throw Error("readback");
   if(outbox)await outbox.clear(c.id,fresh.version);
   snapshot=copy(fresh);pending=null;status="saved";await remember(fresh);return {status:"saved",version:r.version};
  }catch{status=pending?.receipt?"saved-refresh-required":"save-unconfirmed";return held(pending?.receipt?"Save confirmed; reload the latest view.":"Save not confirmed. Retry the exact same request.");}
  finally{busy=false;}
 }
 async function submit(type,fields,expectedVersion){
  if(busy||pending||!snapshot||!["loaded","saved"].includes(status)||expectedVersion!==snapshot.version)return held("Refresh and review before saving.");
  if(typeof type!=="string"||!fields||typeof fields!=="object"||Array.isArray(fields)||["id","epoch","expectedVersion","type","scope","tenant","subject"].some(k=>Object.hasOwn(fields,k)))return held("Invalid action.");
  const id=newId();if(typeof id!=="string"||!/^fixture-[a-z0-9-]{1,90}$/.test(id))return held("Invalid command identity.");
  const c=copy({id,epoch:scope.epoch,expectedVersion,type,...fields});
  if(outbox){
   busy=true;
   try{const entry=await outbox.reserve(date,c);restore(entry);}
   catch{status="held";snapshot=null;return held("Local save queue unavailable or another tab has a pending save. Reload before trying again; this request was not sent.");}
   finally{busy=false;}
  }else pending={command:c,receipt:null};
  if(pending.receipt||status==="conflict")return held("Review the existing pending save.");
  return transmit();
 }
 async function retry(){
  if(busy||!pending||status==="conflict")return held("Review the conflict instead of retrying.");
  if(!pending.receipt)return transmit();
  busy=true;
  try{
   const r=await transport.read(date);
   if(!acceptReport(r,date)||r.version<pending.receipt.version)throw Error("readback");
   if(outbox)await outbox.clear(pending.command.id,r.version);
   snapshot=copy(r);pending=null;status="saved";await remember(r);return {status:"saved"};
  }catch{status="saved-refresh-required";return held("Save confirmed; view unavailable.");}
  finally{busy=false;}
 }
 async function reviewConflict(confirmed){
  if(busy||status!=="conflict"||confirmed!==true)return held("Confirm reviewing the latest state.");
  // Retain the rejected command for caller inspection until explicit acknowledgement.
  if(outbox){busy=true;try{await outbox.clear(pending.command.id,null,true);}catch{return held("Queue changed; reload before continuing.");}finally{busy=false;}}
  pending=null;status="held";return read(date);
 }
 async function clearCache(){if(busy||pending)return held("Resolve the pending save first.");busy=true;try{const cleared=await invalidateCache();if(status==="offline-cached")status="unavailable";return cleared?{status:"cache-cleared"}:held("Local cache could not be cleared; offline access disabled in this open page.");}finally{busy=false;}}
 return {state,read,submit,retry,reviewConflict,clearCache};
}
