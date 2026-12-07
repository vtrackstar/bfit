// Diagnostic only. No code here writes the live workout journal or safety ledger.
import {createHash} from 'node:crypto';
import {previewRecovery,snapshotLedger} from './recovery-review.mjs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),J=require('../../../milestones/first-pistol-squat/journal.js'),L=require('../../../shared/safety-ledger.js');
const hash=s=>createHash('sha256').update(s).digest('hex');
const exact=(x,ks)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const fail=reason=>({ok:false,reason,trainingAuthorized:false});
export function validateShadow(record,today){
 if(!exact(record,['format','revision','journal','safetyEvents','reviewRequired'])||record.format!=='bfit-recovery-shadow-v1'||!Number.isSafeInteger(record.revision)||record.revision<1||record.reviewRequired!==true)return false;
 if(record.journal!==null&&(typeof record.journal!=='string'||!J.decode(record.journal,today).ok))return false;
 if(!Array.isArray(record.safetyEvents)||record.safetyEvents.length>1000||record.safetyEvents.some(x=>!Array.isArray(x)||x.length!==2||typeof x[0]!=='string'||!x[0].startsWith(L.PREFIX)||typeof x[1]!=='string')||new Set(record.safetyEvents.map(x=>x[0])).size!==record.safetyEvents.length)return false;
 const keys=record.safetyEvents.map(x=>x[0]),m=new Map(record.safetyEvents);
 const v=snapshotLedger({length:keys.length,key:i=>keys[i],getItem:k=>m.get(k)??null},today);
 return v.ok&&JSON.stringify(v.records)===JSON.stringify(record.safetyEvents);
}
export function createShadow(destination,today){
 const r={format:'bfit-recovery-shadow-v1',revision:1,journal:destination.journal,safetyEvents:destination.safetyEvents,reviewRequired:true};
 if(!validateShadow(r,today))throw Error('Invalid diagnostic destination');
 return r;
}
export function planShadow(raw,current,today){
 if(!validateShadow(current,today)||current.revision===Number.MAX_SAFE_INTEGER)return fail('invalid-shadow-state');
 const review=previewRecovery(raw,{journal:current.journal,safetyEvents:current.safetyEvents},today);
 if(!review.ok)return fail(review.reason||'recovery-conflict');
 const incoming=JSON.parse(raw),events=new Map(current.safetyEvents);
 for(const h of review.proposedHolds){if(events.has(h.key)||!h.key.startsWith(L.PREFIX+'hold:'))return fail('invalid-proposal');events.set(h.key,h.raw);}
 const next={format:current.format,revision:current.revision+1,journal:incoming.journal,safetyEvents:[...events].sort(([a],[b])=>a<b?-1:a>b?1:0),reviewRequired:true};
 if(!validateShadow(next,today))return fail('invalid-proposed-state');
 // A token binds the exact preview to the exact source, destination and date; not authentication.
 return {ok:true,token:hash(JSON.stringify([raw,current,today,next])),expected:current,next,trainingAuthorized:false,reviewRequired:true,importedHolds:review.proposedHolds.length,ignoredReturns:review.ignoredReturns.length};
}
export function confirmShadow(raw,current,today,confirmation){
 const plan=planShadow(raw,current,today);
 if(!plan.ok||confirmation?.explicitChoice!==true||confirmation.token!==plan.token)return fail(plan.reason||'review-required');
 return plan;
}
// Self-contained browser diagnostic function, invoked only inside disposable localhost profiles.
// One IDB transaction checks the exact expected record and replaces it; no localStorage writes.
// There is deliberately no bridge to the live guides.
export async function shadowTransaction({op,expected,next,abortAfterPut=false}){
 if(location.protocol!=='http:'||location.hostname!=='127.0.0.1'||!location.pathname.startsWith('/training-diagnostic/'))throw Error('Diagnostic origin required');
 const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('bfit-offline-recovery-shadow-diagnostic-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('shadow');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Diagnostic database blocked'));});
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction('shadow',op==='read'?'readonly':'readwrite'),os=tx.objectStore('shadow');let answer=null,reason='transaction-aborted';
  tx.oncomplete=()=>resolve({ok:true,record:answer});
  tx.onabort=()=>resolve({ok:false,reason});
  tx.onerror=()=>{};
  const r=os.get('current');
  r.onsuccess=()=>{const actual=r.result??null;if(op==='read'){answer=actual;return;}
   if(!['initialize','commit'].includes(op)||JSON.stringify(actual)!==JSON.stringify(expected)){reason='stale-or-invalid-operation';tx.abort();return;}
   if(!next||next.format!=='bfit-recovery-shadow-v1'||next.reviewRequired!==true||(op==='initialize'?(actual!==null||next.revision!==1):(!actual||next.revision!==actual.revision+1))){reason='invalid-shadow-transition';tx.abort();return;}
   const put=os.put(next,'current');put.onsuccess=()=>{if(abortAfterPut){reason='injected-interruption';tx.abort();}else answer=next;};
  };
 });}finally{db.close();}
}
