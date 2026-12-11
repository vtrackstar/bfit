import {complexKey,complexOwns} from './complex-workspace-ownership.fixture.mjs';
// Fictional offline workout batch. Shares the outbox transaction store for exclusive local ownership.
import {checkAttempt} from "./attempt-contract.mjs";
import {reconcileTimerRegistry,timerRegistryAction,clearAcceptedPacketTimers} from "./guidance-timer-shared-registry.fixture.mjs";
const copy=x=>JSON.parse(JSON.stringify(x));
const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,62}$/.test(x);
const iso=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const exact=(o,keys)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const time=x=>Number.isSafeInteger(x)&&x>=0;
const scopeOK=s=>exact(s,["tenant","subject","device","epoch"])&&[s.tenant,s.subject,s.device].every(id)&&s.epoch===1;
const matches=(a,s)=>exact(a,["tenant","subject","epoch"])&&a.tenant===s.tenant&&a.subject===s.subject&&a.epoch===s.epoch;
const limit=100;
const age=24*60*60*1000;
const fail=msg=>{throw Error(msg);};
const boutKey=(line,bout)=>JSON.stringify([line,bout]);
export function makeOfflinePacket(scope,report,sessionId,now){
 if(!scopeOK(scope)||!time(now)||report?.status!=="fixture-workspace-report"||!matches(report.scope,scope)||!time(report.version)||report.version>1000||!iso(report.day?.date)||!id(sessionId)||!Array.isArray(report.paused)||report.paused.includes(report.day.date)||!Array.isArray(report.drafts))fail("packet scope or paused");
 const s=report.day.workout?.sessions?.find(x=>x.id===sessionId);
 if(!s||!["scheduled","started"].includes(s.status?.lifecycle)||s.kind==="competition"||s.purpose==="competition"||report.drafts.some(x=>x.sessionId===sessionId)||!Array.isArray(s.lines)||!s.lines.length||s.lines.some(l=>l.extraReason||!Array.isArray(l.attempts)||l.attempts.length))fail("select unrecorded ordinary session without drafts or adjustments");
 const lines=s.lines.map(l=>{
  if(!id(l.id)||!id(l.protocol)||!Number.isSafeInteger(l.bouts)||l.bouts<1||l.bouts>limit||!Array.isArray(l.loggingFields)||!l.loggingFields.length||l.loggingFields.length>22||typeof l.raw!=="string"||l.raw.length>1000)fail("line");
  return {id:l.id,protocol:l.protocol,kind:l.kind,basis:l.basis,bouts:l.bouts,raw:l.raw,fields:l.loggingFields.map(f=>({key:f.key,unit:f.unit,required:f.required===true})),omitLastRest:l.context?.kind==="endurance"&&l.context.finalRecovery===false};
 });
 if(new Set(lines.map(l=>l.id)).size!==lines.length||lines.reduce((n,l)=>n+l.bouts,0)>limit-2)fail("batch capacity");
 const sequence=s.sequence?.map(t=>({lineId:t.lineId,bout:t.bout,round:t.round??null}))??[];
 const expected=new Set(lines.flatMap(l=>Array.from({length:l.bouts},(_,i)=>boutKey(l.id,i+1))));
 if(sequence.length!==expected.size||sequence.some(t=>!expected.delete(boutKey(t.lineId,t.bout))))fail("sequence");
 return {format:1,scope:copy(scope),baseVersion:report.version,date:report.day.date,sessionId,title:s.title,wasStarted:s.status.lifecycle==="started",downloadedAt:now,lines,sequence};
}
function inspect(packet,commands){
 const p=packet,s=p.scope;if(!scopeOK(s)||p.format!==1||!time(p.baseVersion)||!iso(p.date)||!id(p.sessionId)||!time(p.downloadedAt)||!Array.isArray(p.lines)||!Array.isArray(commands)||commands.length>limit||p.baseVersion+commands.length>1000)fail("batch shape");
 if(typeof p.wasStarted!=="boolean"||typeof p.title!=="string"||p.title.length>200||!Array.isArray(p.sequence)||p.lines.length>98||p.lines.some(l=>!id(l.id)||!id(l.protocol)||!Number.isSafeInteger(l.bouts)||l.bouts<1||l.bouts>98||!Array.isArray(l.fields)))fail("packet fields");
 const expected=new Set(p.lines.flatMap(l=>Array.from({length:l.bouts},(_,i)=>boutKey(l.id,i+1))));
 if(expected.size>98||expected.size!==p.lines.reduce((n,l)=>n+l.bouts,0)||p.sequence.length!==expected.size||p.sequence.some(t=>!expected.delete(boutKey(t.lineId,t.bout))))fail("packet sequence");
 const seen=new Set(),results=new Map();let started=p.wasStarted,closed=false;
 for(const [i,c] of commands.entries()){
  if(!c||!id(c.id)||seen.has(c.id)||c.epoch!==s.epoch||c.expectedVersion!==p.baseVersion+i||c.date!==p.date||c.sessionId!==p.sessionId||closed)fail("command sequence");
  seen.add(c.id);
  const common=["id","epoch","expectedVersion","type","date","sessionId"];
  if(c.type==="start"){
   if(started||!exact(c,common))fail("already started");started=true;
  }else if(c.type==="record"){
   if(!started||!exact(c,[...common,"lineId","bout","status","values","correctionId"])||c.correctionId!==null||!["completed","partial","skipped"].includes(c.status)||!c.values||typeof c.values!=="object"||Array.isArray(c.values))fail("record");
   const l=p.lines.find(x=>x.id===c.lineId),k=boutKey(c.lineId,c.bout);
   if(!l||!Number.isSafeInteger(c.bout)||c.bout<1||c.bout>l.bouts||results.has(k))fail("bout already recorded or unknown");
   const fields=l.fields.filter(f=>!(l.omitLastRest&&c.bout===l.bouts&&f.key==="rest"));
   if(Object.keys(c.values).some(k=>!fields.some(f=>f.key===k)))fail("unknown metric");
   const required=fields.filter(f=>f.required);
   if(c.status==="completed"&&required.some(f=>!(c.values[f.key]>0))||c.status==="partial"&&!required.some(f=>c.values[f.key]>0))fail("missing actual");
   checkAttempt({id:c.id,tenant:s.tenant,subject:s.subject,plan:"fixture-offline-plan",revision:1,session:p.sessionId,line:l.id,bout:c.bout,kind:l.kind,status:c.status,basis:l.basis,protocol:l.protocol,metrics:Object.entries(c.values).map(([key,value])=>({key,value,unit:fields.find(f=>f.key===key).unit})),supersedes:null},{tenant:s.tenant,subject:s.subject});
   results.set(k,c.status);
  }else if(c.type==="close"){
   if(!started||!exact(c,[...common,"completion"])||!["completed","partial"].includes(c.completion)||!results.size)fail("close");
   const total=p.lines.reduce((n,l)=>n+l.bouts,0);
   if(c.completion==="completed"&&(results.size!==total||[...results.values()].some(x=>x!=="completed")))fail("incomplete prescribed work");
   if(c.completion==="partial"&&![...results.values()].some(x=>x==="completed"||x==="partial"||x==="skipped"))fail("no recorded work");
   closed=true;
  }else fail("unsupported offline command");
 }
 return {started,closed,recorded:results.size,completed:[...results.values()].filter(x=>x==="completed").length};
}
function validate(state,scope){
 if(!state||!exact(state,["packet","commands","receipts","sealed","conflict","localPaused"])||(!scopeOK(state.packet?.scope)||!["tenant","subject","device","epoch"].every(k=>state.packet.scope[k]===scope[k]))||typeof state.localPaused!=="boolean"||typeof state.sealed!=="boolean"||!Array.isArray(state.receipts)||state.receipts.length>state.commands.length)fail("invalid local batch");
 const summary=inspect(state.packet,state.commands);
 for(const [i,r] of state.receipts.entries())if(!receiptOK(r,state.commands[i],scope))fail("receipt");
 if(state.conflict!==null){const c=state.commands[state.receipts.length];if(!c||!rejectionOK(state.conflict,c,scope))fail("conflict");}
 if(!state.sealed&&(state.receipts.length||state.conflict!==null))fail("unsealed synchronization");
 return summary;
}
const receiptOK=(r,c,s)=>exact(r,["status","scope","commandId","version"])&&["applied","replayed"].includes(r.status)&&matches(r.scope,s)&&r.commandId===c.id&&r.version===c.expectedVersion+1;
const rejectionOK=(r,c,s)=>exact(r,["status","scope","commandId"])&&r.status==="rejected"&&matches(r.scope,s)&&r.commandId===c.id;
export function batchTransition(scope,current,action){
 if(!scopeOK(scope))fail("scope");
 if(current!==null)validate(current,scope);
 if(action.type==="read")return copy(current);
 if(action.type==="download"){
  if(current!==null)fail("existing batch needs reconciliation");
  return {packet:makeOfflinePacket(scope,action.report,action.sessionId,action.now),commands:[],receipts:[],sealed:false,conflict:null,localPaused:false};
 }
 if(!current)fail("no downloaded session");
 const next=copy(current),p=next.packet;
 if(action.type==="discard-empty"){if(next.commands.length||next.sealed||action.confirmed!==true)fail("only unused download can be discarded");return null;}
 if(action.type==="pause-local"){if(next.sealed)fail("sealed");next.localPaused=true;}
 else if(action.type==="resume-local"){if(next.sealed||!next.localPaused||action.confirmed!==true)fail("review pause");next.localPaused=false;}
 else if(action.type==="append"){
  if(next.sealed||next.localPaused&&(action.kind==="start"||action.kind==="record"&&action.fields?.status!=="skipped")||!time(action.now)||action.now<p.downloadedAt||action.now-p.downloadedAt>age||!id(action.id)||!action.fields||typeof action.fields!=="object"||Array.isArray(action.fields)||["id","epoch","expectedVersion","type","date","sessionId"].some(k=>Object.hasOwn(action.fields,k)))fail("offline packet expired or sealed");
  next.commands.push({id:action.id,epoch:scope.epoch,expectedVersion:p.baseVersion+next.commands.length,type:action.kind,date:p.date,sessionId:p.sessionId,...copy(action.fields)});
 }else if(action.type==="seal"){
  if(!next.commands.length||action.confirmed!==true)fail("confirm synchronization");next.sealed=true;
 }else if(action.type==="receipt"){
  if(!next.sealed||next.conflict!==null||!receiptOK(action.receipt,next.commands[next.receipts.length]??{},scope))fail("receipt order");
  next.receipts.push(copy(action.receipt));
 }else if(action.type==="conflict"){
  if(!next.sealed||next.conflict!==null||!rejectionOK(action.receipt,next.commands[next.receipts.length]??{},scope))fail("conflict order");
  next.conflict=copy(action.receipt);
 }else if(action.type==="clear"){
  if(!next.sealed||next.conflict!==null||next.receipts.length!==next.commands.length||!time(action.readVersion)||action.readVersion<p.baseVersion+next.commands.length)fail("pending work not reconciled");
  return null;
 }else fail("action");
 validate(next,scope);if(JSON.stringify(next).length>500000)fail("batch too large");return next;
}
export async function syncOfflineBatch({scope,store,transport,confirmed}){
 if(confirmed!==true)return {status:"review",reason:"Confirm sync."};
 try{
  let batch=await store.read();if(!batch)return {status:"empty"};validate(batch,scope);
  if(batch.conflict)return {status:"conflict",accepted:batch.receipts.length,pending:batch.commands.length-batch.receipts.length};
  if(!batch.sealed)batch=await store.apply({type:"seal",confirmed:true});
  while(batch.receipts.length<batch.commands.length){
   const c=batch.commands[batch.receipts.length],r=await transport.append(copy(c));
   if(rejectionOK(r,c,scope)){batch=await store.apply({type:"conflict",receipt:r});return {status:"conflict",accepted:batch.receipts.length,pending:batch.commands.length-batch.receipts.length};}
   if(!receiptOK(r,c,scope))fail("unverified receipt");
   batch=await store.apply({type:"receipt",receipt:r});
  }
  const r=await transport.read(batch.packet.date);
  if(r?.status!=="fixture-workspace-report"||!matches(r.scope,scope)||r.day?.date!==batch.packet.date||!time(r.version)||r.version<batch.packet.baseVersion+batch.commands.length)fail("unverified readback");
  await store.apply({type:"clear",readVersion:r.version});return {status:"synced",accepted:batch.commands.length,version:r.version};
 }catch{return {status:"held",reason:"Retain pending batch; retry exact next command or review."};}
}
export function createOfflineBatchStore(scope,{indexedDB:factory=globalThis.indexedDB,clock=Date.now}={}){
 if(!scopeOK(scope))fail("scope");
 const onlineKey=JSON.stringify([scope.tenant,scope.subject,scope.device,scope.epoch]),k="offline-batch:"+onlineKey,timerKey="offline-timers:"+onlineKey;
 async function run(action,timerAction=false){
  const db=await new Promise((resolve,reject)=>{const r=factory.open("bfit-workspace-fixture-outbox-v1",1);r.onupgradeneeded=()=>r.result.createObjectStore("pending");r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error("blocked"));});
  try{return await new Promise((resolve,reject)=>{
   const tx=db.transaction("pending","readwrite"),store=tx.objectStore("pending"),r=store.get(k),q=store.get(onlineKey),t=store.get(timerKey),c=store.get(complexKey(onlineKey));let result,error,actionError;
   tx.oncomplete=()=>actionError?reject(actionError):resolve(result);
   tx.onabort=()=>reject(error??tx.error??Error("aborted"));
   // Requests are queued in order within one transaction; no await between reads and writes.
   c.onsuccess=()=>{try{
    const batch=r.result??null,online=q.result??null,registry=t.result??null,now=clock();
    if(!time(now))fail("clock");
    if(complexOwns(c.result)&&(batch!==null||timerAction||action.type!=="read"))fail("Complex offline day owns this workspace");
    if(!timerAction&&action.type==="download"&&online!==null)fail("Resolve online pending save first");
    if(batch&&online!==null)fail("Conflicting local ownership");
    let nextRegistry=registry;
    if(timerAction){
     if(batch)validate(batch,scope);
     // Commit newly observed expiry/suspension even if the requested transition fails.
     nextRegistry=reconcileTimerRegistry(scope,registry,online===null?batch:null,now);
     try{const next=timerRegistryAction(scope,nextRegistry,online===null?batch:null,action,now);nextRegistry=next.registry;result=next.result;}catch(e){actionError=e;}
    }else{
     result=batchTransition(scope,batch,action);
     if(registry!==null)nextRegistry=action.type==="clear"&&result===null?clearAcceptedPacketTimers(scope,registry,batch):reconcileTimerRegistry(scope,registry,result,now,{retire:batch!==null&&result===null});
     if(action.type!=="read"){if(result===null)store.delete(k);else store.put(result,k);}
    }
    if(JSON.stringify(nextRegistry)!==JSON.stringify(registry)){
     if(!nextRegistry||!nextRegistry.entries.length)store.delete(timerKey);else store.put(nextRegistry,timerKey);
    }
   }catch(e){error=e;tx.abort();}};
  });}finally{db.close();}
 }
 return {apply:action=>run(action),read:()=>run({type:"read"}),timer:action=>run(action,true)};
}
