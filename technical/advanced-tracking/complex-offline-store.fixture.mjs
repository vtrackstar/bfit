// Synthetic persistent adapter using the SAME database and object store as the legacy queues.
// No production use or live authorization. Complex guidance shares the package transaction.
import {complexEnvelopeTransition} from './complex-offline-envelope.fixture.mjs';
import {reconcileComplexTimers,complexTimerAction} from './complex-guidance-timer-registry.fixture.mjs';
import {complexKey} from './complex-workspace-ownership.fixture.mjs';
import {reconcileTimerRegistry} from './guidance-timer-shared-registry.fixture.mjs';
const id=x=>typeof x==='string'&&/^fixture-[a-z0-9-]{1,62}$/.test(x);
export function createComplexOfflineStore(scope,{indexedDB:factory=globalThis.indexedDB,clock=Date.now}={}){
 if(!scope||Object.keys(scope).length!==4||![scope.tenant,scope.subject,scope.device].every(id)||scope.epoch!==1)throw Error('scope');
 const key=JSON.stringify([scope.tenant,scope.subject,scope.device,scope.epoch]),k=complexKey(key),batchKey='offline-batch:'+key,timerKey='offline-timers:'+key,complexTimerKey='complex-timers:'+key;
 function open(){return new Promise((resolve,reject)=>{const r=factory.open('bfit-workspace-fixture-outbox-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('pending');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('blocked'));});}
 async function run(action,timerAction=false){
  const db=await open();
  try{return await new Promise((resolve,reject)=>{
   const tx=db.transaction('pending','readwrite'),s=tx.objectStore('pending'),a=s.get(key),b=s.get(batchKey),t=s.get(timerKey),c=s.get(k),g=s.get(complexTimerKey);let result,error,denied;
   tx.oncomplete=()=>denied?reject(denied):resolve(result);tx.onabort=()=>reject(error??tx.error??Error('aborted'));
   g.onsuccess=()=>{try{
    const prior=complexEnvelopeTransition(scope,c.result??null,{type:'read'}),now=clock();
    if(!Number.isSafeInteger(now)||now<0)throw Error('clock');
    if((prior.package!==null||action.type==='prepare')&&(a.result!=null||b.result!=null))throw Error('Existing workspace owner');
    const registry=g.result??null;
    if(registry!==null&&!prior.package)throw Error('orphan complex timer registry');
    const persistTimers=next=>{if(JSON.stringify(next)!==JSON.stringify(registry)){if(next.length)s.put(next,complexTimerKey);else s.delete(complexTimerKey);}};
    // Once expiry is observed, retain the watermark even if wall time moves back.
    // Do not write on every timer tick or normal read.
    if(prior.package!==null&&now>prior.package.downloadedAt+86400000&&prior.lastObservedAt<=prior.package.downloadedAt+86400000){
     result=complexEnvelopeTransition(scope,prior,{type:'observe-clock',packageId:prior.package.packageId,expectedRevision:prior.revision,now});
     s.put(result,k);persistTimers(reconcileComplexTimers(scope,registry,result,now));
     if(timerAction||action.type!=='read')denied=Error('Download expired; review saved state');
     return;
    }
    // Persist observed rollback before any capture or resume; allow read and reconciliation.
    if(prior.package!==null&&now<prior.lastObservedAt&&!prior.clockHeld){
     result=complexEnvelopeTransition(scope,prior,{type:'observe-clock',packageId:prior.package.packageId,expectedRevision:prior.revision,now});
     s.put(result,k);
     persistTimers(reconcileComplexTimers(scope,registry,result,now));
     if(timerAction||action.type!=='read')denied=Error('Clock changed; review saved state');
     return;
    }
    if(timerAction){
     let next=reconcileComplexTimers(scope,registry,prior,now);
     try{const change=complexTimerAction(scope,next,prior,action,now);next=change.registry;result=change.result;}catch(e){denied=e;}
     persistTimers(next);return;
    }
    // Capture/review time comes from the adapter, not a stale tab's payload.
    if(['resume','resume-day','review-clock'].includes(action.type)&&prior.package&&(now>prior.package.downloadedAt+86400000||prior.lastObservedAt>prior.package.downloadedAt+86400000))throw Error('download expired');
    if(action.type==='save-draft'&&(!prior.package||now<prior.lastObservedAt||now>prior.package.downloadedAt+86400000))throw Error('draft capture expired');
    const request=['prepare','append','observe-clock','review-clock'].includes(action.type)?{...action,now}:action;
    result=complexEnvelopeTransition(scope,prior,request);
    if(prior.package&&result.package===null){reconcileComplexTimers(scope,registry,prior,now);persistTimers([]);}
    else if(result.package)persistTimers(reconcileComplexTimers(scope,registry,result,now));
    if(action.type!=='read'){
     if(action.type==='prepare'&&t.result!=null){
      const held=reconcileTimerRegistry(scope,t.result,null,now,{retire:true});s.put(held,timerKey);
     }
     s.put(result,k);
    }
   }catch(e){error=e;tx.abort();}};
  });}finally{db.close();}
 }
 return {read:()=>run({type:'read'}),apply:action=>run(action),timer:action=>run(action,true)};
}
