// Synthetic persistent adapter using the SAME database and object store as the legacy queues.
// No production use or live authorization. Complex timers intentionally not enabled.
import {complexEnvelopeTransition} from './complex-offline-envelope.fixture.mjs';
import {complexKey} from './complex-workspace-ownership.fixture.mjs';
import {reconcileTimerRegistry} from './guidance-timer-shared-registry.fixture.mjs';
const id=x=>typeof x==='string'&&/^fixture-[a-z0-9-]{1,62}$/.test(x);
export function createComplexOfflineStore(scope,{indexedDB:factory=globalThis.indexedDB,clock=Date.now}={}){
 if(!scope||Object.keys(scope).length!==4||![scope.tenant,scope.subject,scope.device].every(id)||scope.epoch!==1)throw Error('scope');
 const key=JSON.stringify([scope.tenant,scope.subject,scope.device,scope.epoch]),k=complexKey(key),batchKey='offline-batch:'+key,timerKey='offline-timers:'+key;
 function open(){return new Promise((resolve,reject)=>{const r=factory.open('bfit-workspace-fixture-outbox-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('pending');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('blocked'));});}
 async function run(action){
  const db=await open();
  try{return await new Promise((resolve,reject)=>{
   const tx=db.transaction('pending','readwrite'),s=tx.objectStore('pending'),a=s.get(key),b=s.get(batchKey),t=s.get(timerKey),c=s.get(k);let result,error,denied;
   tx.oncomplete=()=>denied?reject(denied):resolve(result);tx.onabort=()=>reject(error??tx.error??Error('aborted'));
   c.onsuccess=()=>{try{
    const prior=complexEnvelopeTransition(scope,c.result??null,{type:'read'}),now=clock();
    if(!Number.isSafeInteger(now)||now<0)throw Error('clock');
    if((prior.package!==null||action.type==='prepare')&&(a.result!=null||b.result!=null))throw Error('Existing workspace owner');
    // Persist observed rollback before any capture or resume; allow read and reconciliation.
    if(prior.package!==null&&now<prior.lastObservedAt&&!prior.clockHeld){
     result=complexEnvelopeTransition(scope,prior,{type:'observe-clock',packageId:prior.package.packageId,expectedRevision:prior.revision,now});
     s.put(result,k);
     if(action.type!=='read')denied=Error('Clock changed; review saved state');
     return;
    }
    // Capture/review time comes from the adapter, not a stale tab's payload.
    const request=['prepare','append','observe-clock','review-clock'].includes(action.type)?{...action,now}:action;
    result=complexEnvelopeTransition(scope,prior,request);
    if(action.type!=='read'){
     if(action.type==='prepare'&&t.result!=null){
      const held=reconcileTimerRegistry(scope,t.result,null,now,{retire:true});s.put(held,timerKey);
     }
     s.put(result,k);
    }
   }catch(e){error=e;tx.abort();}};
  });}finally{db.close();}
 }
 return {read:()=>run({type:'read'}),apply:run};
}
