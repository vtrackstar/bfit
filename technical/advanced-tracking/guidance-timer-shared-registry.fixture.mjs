// Synthetic registry for the existing offline workspace transaction. No separate ledger.
import {bindDownloadedTimer} from './guidance-timer-workout-binding.fixture.mjs';
import {currentTimerContext,applyCurrentTimer,suspendBlockedTimer} from './guidance-timer-current-context.fixture.mjs';
import {timerStoreTransition} from './durable-guidance-timer-store.fixture.mjs';
const copy=x=>JSON.parse(JSON.stringify(x));
const scopeKeys=['tenant','subject','device','epoch'];
const id=x=>typeof x==='string'&&/^fixture-[a-z0-9-]{1,90}$/.test(x);
const time=x=>Number.isSafeInteger(x)&&x>=0;
const fail=m=>{throw Error(m);};
function check(scope,current){
 if(current===null)return {format:1,entries:[]};
 if(current?.format!==1||!Array.isArray(current.entries)||current.entries.length>32)fail('timer registry');
 const seen=new Set();
 for(const e of current.entries){
  const i=e?.timer?.identity;
  if(!i||!scopeKeys.every(k=>i[k]===scope[k])||!id(i.timer)||seen.has(i.timer)||typeof e.blocked!=='boolean'||typeof e.retired!=='boolean'||e.retired&&!e.blocked)fail('timer identity');
  timerStoreTransition(i,e.timer,{type:'read'});seen.add(i.timer);
 }
 return copy(current);
}
function eligible(batch){
 // This repository's batch contract is single-session, 24h only.
 if(!batch||Object.hasOwn(batch,'additional')||Object.hasOwn(batch.packet??{},'captureDays'))return null;
 return batch;
}
export function reconcileTimerRegistry(scope,current,batch,now,{retire=false}={}){
 if(!time(now))fail('clock');
 const next=check(scope,current),b=eligible(batch);
 for(const e of next.entries){
  const blocked=e.retired||retire||currentTimerContext({scope,batch:b,timer:e.timer,now}).status!=='available';
  if(blocked&&!e.blocked){
   if(e.timer.status==='running')e.timer=suspendBlockedTimer({scope,batch:null,timer:e.timer,now,revision:e.timer.revision});
   else {if(!time(e.timer.revision+1))fail('revision');e.timer.revision++;}
  }
  // A retired packet cannot be resurrected by identical timestamp/version.
  if(retire)e.retired=true;
  e.blocked=blocked;
 }
 return next;
}
export function timerRegistryAction(scope,current,batch,action,now){
 if(!time(now)||!action||!id(action.timerId))fail('timer action');
 const b=eligible(batch),next=reconcileTimerRegistry(scope,current,b,now);
 const pos=next.entries.findIndex(e=>e.timer.identity.timer===action.timerId),e=next.entries[pos];
 let result;
 if(action.type==='create'){
  if(e||next.entries.length>=32)fail('timer exists or limit');
  const t=bindDownloadedTimer({scope,batch:b,sessionId:action.sessionId,lineId:action.lineId,bout:action.bout,timerId:action.timerId,phases:action.phases,now});
  next.entries.push({timer:t,blocked:false,retired:false});result={timer:copy(t),blocked:false,retired:false};
 }else if(!e){if(action.type!=='read')fail('missing timer');result=null;}
 else if(action.type==='read')result=copy(e);
 else if(action.type==='delete'){
  timerStoreTransition(e.timer.identity,e.timer,{type:'delete',revision:action.revision,confirmed:action.confirmed});
  next.entries.splice(pos,1);result=null;
 }else{
  if(e.blocked||e.retired)fail('workout context unavailable');
  e.timer=applyCurrentTimer({scope,batch:b,timer:e.timer,action:{type:action.type,revision:action.revision,now}});
  result=copy(e);
 }
 return {registry:next,result};
}

// Call only after the existing batch reducer accepts clear with all receipts and readback.
// Never delete a different packet's timers, and never touch workout records.
export function clearAcceptedPacketTimers(scope,current,batch){
 const p=eligible(batch)?.packet;
 if(!p||!batch.sealed||batch.conflict!==null||!batch.commands.length||batch.receipts.length!==batch.commands.length)fail('packet not reconciled');
 const registry=check(scope,current),packet='fixture-packet-'+p.baseVersion+'-'+p.downloadedAt;
 registry.entries=registry.entries.filter(e=>e.timer.identity.packet!==packet||e.timer.identity.session!==p.sessionId);
 return registry;
}
