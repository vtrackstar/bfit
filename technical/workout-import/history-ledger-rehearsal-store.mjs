// Isolated test/rehearsal storage only. Not the production guest or account authority.
import {emptyHistoricalLedger,validateHistoricalLedger,confirmHistoricalLedgerAppend} from './history-ledger-candidate.mjs';
const DB='bfit-history-ledger-rehearsal-v1',STORE='ledger',KEY='snapshot';
function open(factory){
 return new Promise((resolve,reject)=>{
  const req=factory.open(DB,1);let blocked=false;
  req.onupgradeneeded=()=>req.result.createObjectStore(STORE);
  req.onerror=()=>reject(req.error??Error('Historical ledger unavailable'));
  req.onblocked=()=>{blocked=true;reject(Error('Historical ledger blocked by another tab'))};
  req.onsuccess=()=>{const db=req.result;if(blocked){db.close();return;}db.onversionchange=()=>db.close();resolve(db)};
 });
}
async function transact(factory,write,decide){
 if(!factory)throw Error('Historical ledger unavailable');
 const db=await open(factory);
 try{return await new Promise((resolve,reject)=>{
  let tx,output,failure;
  try{
   tx=write?db.transaction(STORE,'readwrite',{durability:'strict'}):db.transaction(STORE,'readonly');
   if(write&&tx.durability!=='strict'){tx.abort();reject(Error('Strict historical durability unavailable'));return;}
  }catch(e){reject(e);return;}
  tx.oncomplete=()=>resolve(output);
  tx.onabort=()=>reject(failure??tx.error??Error('Historical ledger transaction aborted'));
  const store=tx.objectStore(STORE),request=store.get(KEY);
  request.onsuccess=()=>{
   try{
    const current=validateHistoricalLedger(request.result??emptyHistoricalLedger());
    output=decide(current);
    if(write){
     validateHistoricalLedger(output);
     store.put(output,KEY);
     const readback=store.get(KEY);
     readback.onsuccess=()=>{if(JSON.stringify(readback.result)!==JSON.stringify(output)){failure=Error('Historical ledger readback mismatch');tx.abort();}};
     readback.onerror=()=>{failure=Error('Historical ledger readback failed');tx.abort();};
    }
   }catch(e){failure=e;tx.abort();}
  };
  request.onerror=()=>{failure=request.error??Error('Historical ledger read failed');tx.abort();};
 });}finally{db.close();}
}
export function readRehearsalHistoricalLedger(factory=globalThis.indexedDB){
 return transact(factory,false,current=>current);
}
export function appendRehearsalHistoricalLedger(preview,catalog,confirmation,{factory=globalThis.indexedDB,rehearsal=false}={}){
 if(rehearsal!==true)throw Error('Historical ledger rehearsal only; production save is not enabled');
 return transact(factory,true,current=>confirmHistoricalLedgerAppend(current,preview,catalog,confirmation));
}
