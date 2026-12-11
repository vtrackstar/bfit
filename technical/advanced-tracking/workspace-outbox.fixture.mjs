import {complexKey,complexOwns} from './complex-workspace-ownership.fixture.mjs';
// Workspace outer-version outbox; deliberately separate from the legacy inner-ledger queue.
// Single pending semantic command per fixture browser/device scope. No network or credentials.
const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,90}$/.test(x);
const iso=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const copy=x=>JSON.parse(JSON.stringify(x));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
const fields={setup:["plan"],"save-day":["date","raw"],"copy-days":["dates","offset"],"review-day":["date","resolutions"],"assign-day":["date","rows","confirmed"],start:["date","sessionId"],record:["date","sessionId","lineId","bout","status","values","correctionId"],"save-result-draft":["date","sessionId","lineId","bout","status","values","correctionId"],"discard-result-draft":["date","sessionId","lineId","bout"],adjust:["date","sessionId","lineId","bout","reason","raw","reviewRow","confirmed"],close:["date","sessionId","completion"],benchmark:["attemptId","conditions","confirmed"],recovery:["date","values"],pause:["date"],resume:["date","confirmed"]};
function scopeKey(s){
 if(!exact(s,["tenant","subject","device","epoch"])||![s.tenant,s.subject,s.device].every(id)||s.epoch!==1)throw Error("scope");
 return JSON.stringify([s.tenant,s.subject,s.device,s.epoch]);
}
function validCommand(c,s){
 return c&&Object.hasOwn(fields,c.type)&&exact(c,["id","epoch","expectedVersion","type",...fields[c.type]])&&id(c.id)&&c.epoch===s.epoch&&Number.isSafeInteger(c.expectedVersion)&&c.expectedVersion>=0&&(!Object.hasOwn(c,"date")||iso(c.date))&&new TextEncoder().encode(JSON.stringify(c)).length<=65536;
}
const scopeMatches=(r,s)=>exact(r?.scope,["tenant","subject","epoch"])&&r.scope.tenant===s.tenant&&r.scope.subject===s.subject&&r.scope.epoch===s.epoch;
function receiptValid(r,c,s){return exact(r,["status","scope","commandId","version"])&&["applied","replayed"].includes(r.status)&&scopeMatches(r,s)&&r.commandId===c.id&&r.version===c.expectedVersion+1;}
function validEntry(e,s){return exact(e,["format","date","command","receipt","conflict"])&&e.format===1&&iso(e.date)&&validCommand(e.command,s)&&typeof e.conflict==="boolean"&&(e.receipt===null||!e.conflict&&receiptValid(e.receipt,e.command,s));}
export function transition(scope,current,action){
 scopeKey(scope);if(current!==null&&!validEntry(current,scope))throw Error("invalid stored command");
 if(action.type==="read")return copy(current);
 if(action.type==="reserve"){
  if(!validCommand(action.command,scope)||!iso(action.date))throw Error("invalid pending command");
  if(current){if(!same(current.command,action.command)||current.date!==action.date)throw Error("pending command already exists");return copy(current);}
  return {format:1,date:action.date,command:copy(action.command),receipt:null,conflict:false};
 }
 if(!current||current.command.id!==action.id)throw Error("pending identity changed");
 if(action.type==="receipt"){
  if(current.conflict||!receiptValid(action.receipt,current.command,scope))throw Error("receipt mismatch");
  return {...copy(current),receipt:current.receipt??copy(action.receipt)};
 }
 if(action.type==="conflict"){
  const r=action.receipt;if(current.receipt||!exact(r,["status","scope","commandId"])||r.status!=="rejected"||!scopeMatches(r,scope)||r.commandId!==action.id)throw Error("conflict mismatch");
  return {...copy(current),conflict:true};
 }
 if(action.type==="clear"){
  if(action.confirmedConflict!==true&&(!current.receipt||!Number.isSafeInteger(action.readVersion)||action.readVersion<current.receipt.version)||action.confirmedConflict===true&&!current.conflict)throw Error("unresolved pending save");
  return null;
 }
 throw Error("unknown outbox action");
}
export function createWorkspaceOutbox(scope,{indexedDB:dbFactory=globalThis.indexedDB}={}){
 const key=scopeKey(scope),batchKey="offline-batch:"+key;
 function open(){return new Promise((resolve,reject)=>{const q=dbFactory.open("bfit-workspace-fixture-outbox-v1",1);q.onupgradeneeded=()=>q.result.createObjectStore("pending");q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);q.onblocked=()=>reject(Error("blocked"));});}
 async function run(action){
  const db=await open();
  try{return await new Promise((resolve,reject)=>{
   const tx=db.transaction("pending","readwrite"),store=tx.objectStore("pending"),q=store.get(key);let value,error;
   tx.oncomplete=()=>resolve(value);tx.onabort=()=>reject(error??tx.error??Error("aborted"));
   const b=store.get(batchKey),c=store.get(complexKey(key));c.onsuccess=()=>{try{const online=q.result??null,complex=complexOwns(c.result);if(complex&&(online!==null||action.type==="reserve"))throw Error("Complex offline day owns this workspace.");if(action.type==="reserve"&&b.result!=null)throw Error("Offline session owns this workspace.");value=transition(scope,online,action);if(action.type!=="read"){if(value===null)store.delete(key);else store.put(value,key);}}catch(e){error=e;tx.abort();}};
  });}finally{db.close();}
 }
 return {read:()=>run({type:"read"}),reserve:(date,command)=>run({type:"reserve",date,command}),receipt:(id,receipt)=>run({type:"receipt",id,receipt}),conflict:(id,receipt)=>run({type:"conflict",id,receipt}),clear:(id,readVersion,confirmedConflict=false)=>run({type:"clear",id,readVersion,confirmedConflict})};
}
