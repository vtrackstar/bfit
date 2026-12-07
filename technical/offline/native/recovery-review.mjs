// Read-only diagnostic. No storage writes, no clearance, no production admission.
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const L=require('../../../shared/safety-ledger.js'),J=require('../../../milestones/first-pistol-squat/journal.js');
const FORMAT='bfit-pistol-recovery-review-v1',MAX_BYTES=12000000,MAX_EVENTS=1000;
const enc=new TextEncoder(),prefix=L.PREFIX;
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const fail=reason=>({ok:false,reason,writeAuthorized:false,trainingAuthorized:false});
const check=(v,m)=>{if(!v)throw Error(m);};
const dayOK=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
function ledgerView(records,today){
 check(dayOK(today),'invalid-review-date');
 check(Array.isArray(records)&&records.length<=MAX_EVENTS,'unsupported-event-count');
 const map=new Map();
 for(const pair of records){
  check(Array.isArray(pair)&&pair.length===2,'invalid-event-pair');
  const [key,raw]=pair;
  check(typeof key==='string'&&/^bfit-safety-v1:(hold|return):[A-Za-z0-9_-]{16,100}$/.test(key)&&!map.has(key),'invalid-or-duplicate-event-key');
  check(typeof raw==='string'&&raw.length<=2000,'invalid-event-size');
  const value=JSON.parse(raw);check(dayOK(value?.day)&&value.day<=today,'future-or-invalid-event-date');
  map.set(key,raw);
 }
 const keys=[...map.keys()].sort();
 const storage={length:keys.length,key:i=>keys[i]??null,getItem:k=>map.get(k)??null};
 const ledger=L.createStore(storage),active=new Map();
 for(const id of L.SOURCES){const q=ledger.inspect(id);check(q.ok,'ledger-validation-failed');for(const h of q.active)active.set(h.id,h);}
 return {map,active,records:keys.map(k=>[k,map.get(k)])};
}
export function snapshotLedger(storage,today){
 try{
  const scan=()=>{const n=storage.length;check(Number.isSafeInteger(n)&&n>=0&&n<=100000,'storage-unavailable');const found=new Map();
   for(let i=0;i<n;i++){const k=storage.key(i);check(typeof k==='string','storage-changed');if(!k.startsWith(prefix))continue;check(!found.has(k),'storage-changed');found.set(k,storage.getItem(k));check(found.size<=MAX_EVENTS,'unsupported-event-count');}
   check(storage.length===n,'storage-changed');return [...found].sort(([a],[b])=>a.localeCompare(b));};
  const a=scan(),b=scan();check(JSON.stringify(a)===JSON.stringify(b),'storage-changed');
  return {ok:true,records:ledgerView(a,today).records};
 }catch(e){return fail(e.message);}
}
export function exportReview(storage,today){
 try{
  const first=storage.getItem(J.KEY),s=snapshotLedger(storage,today);check(s.ok,s.reason);
  check(typeof first==='string'&&J.decode(first,today).ok,'invalid-or-missing-workout-journal');
  check(storage.getItem(J.KEY)===first,'workout-journal-changed');
  const second=snapshotLedger(storage,today);check(second.ok&&JSON.stringify(s.records)===JSON.stringify(second.records),'safety-records-changed');
  check(storage.getItem(J.KEY)===first,'workout-journal-changed');
  const text=JSON.stringify({format:FORMAT,scope:'observed-local-only',journal:first,safetyEvents:s.records});
  check(enc.encode(text).length<=MAX_BYTES,'backup-size-limit');
  return {ok:true,text,completeHistoryProven:false};
 }catch(e){return fail(e.message);}
}
export function previewRecovery(raw,destination,today){
 try{
  check(typeof raw==='string'&&raw.length<=MAX_BYTES&&enc.encode(raw).length<=MAX_BYTES,'backup-size-limit');
  const b=JSON.parse(raw);
  check(exact(b,['format','scope','journal','safetyEvents'])&&b.format===FORMAT&&b.scope==='observed-local-only','unsupported-backup-format');
  check(typeof b.journal==='string','invalid-journal');
  const incoming=ledgerView(b.safetyEvents,today);
  check(exact(destination,['journal','safetyEvents']),'destination-history-unavailable');
  const existing=ledgerView(destination.safetyEvents,today);
  let current=null;if(destination.journal!==null){const d=J.decode(destination.journal,today);check(d.ok,'destination-journal-invalid');current=d.journal;}
  const journal=J.previewRestore(current,b.journal,today);check(journal.ok,'journal-conflict: '+journal.error);
  const conflicts=[],proposedHolds=[],ignoredReturns=[];
  for(const [k,value] of incoming.map){
   if(existing.map.has(k)&&existing.map.get(k)!==value)conflicts.push({key:k,reason:'event-identity-conflict'});
   if(k.startsWith(prefix+'return:'))ignoredReturns.push(k);
  }
  for(const [id,h] of incoming.active){
   const k=prefix+'hold:'+id,returnKey=prefix+'return:'+id;
   if(existing.map.has(returnKey))conflicts.push({key:k,reason:'source-active-destination-returned'});
   else if(!existing.map.has(k))proposedHolds.push({key:k,raw:incoming.map.get(k),source:h.source,scope:h.scope});
  }
  const local=current?J.replay(current,today):null;
  const referralChanges=local?['left','right'].filter(side=>local.state.legProgress[side].referralRequired&&!journal.state.legProgress[side].referralRequired):[];
  return {ok:conflicts.length===0&&referralChanges.length===0,mode:'review-only',writeAuthorized:false,trainingAuthorized:false,completeHistoryProven:false,conflicts,referralChanges,proposedHolds,ignoredReturns,existingActive:existing.active.size,incomingActive:incoming.active.size,journalSummary:journal.summary};
 }catch(e){return fail(e.message);}
}
