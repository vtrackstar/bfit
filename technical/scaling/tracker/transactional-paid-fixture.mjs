// Isolated synthetic transaction experiment, not a live storage migration.
// Native paid guard and canonical ledger execute synchronously against one durable snapshot.
// No access to real browser workout keys, legacy state, customer data, provider or public app runtime.
import {createPaidSessionGuard} from "./paid-session-guard.mjs";
const DB="bfit-synthetic-paid-transaction-v1",STORE="snapshot",KEY="authority";
const MAX=10000;
function validate(s){
 if(!s||s.schema!==1||!Number.isSafeInteger(s.revision)||s.revision<0||typeof s.quarantined!=="boolean"||!Array.isArray(s.rows)||s.rows.length>MAX)throw Error("Fixture authority invalid");
 const seen=new Set();
 for(const r of s.rows){if(!Array.isArray(r)||r.length!==2||typeof r[0]!=="string"||!/^bfit-(workout-v1:|paid-attempt-v1:|safety-v1:)/.test(r[0])||typeof r[1]!=="string"||r[1].length>3000000||seen.has(r[0]))throw Error("Fixture record invalid");seen.add(r[0]);}
 return s;
}
function open(indexedDB){
 if(!indexedDB?.open)return Promise.reject(Error("Fixture storage unavailable"));
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open(DB,1);let stopped=false;
  req.onupgradeneeded=()=>req.result.createObjectStore(STORE);
  req.onblocked=()=>{stopped=true;reject(Error("Fixture storage blocked"));};
  req.onerror=()=>reject(req.error||Error("Fixture open failed"));
  req.onsuccess=()=>{const db=req.result;if(stopped){db.close();return;}db.onversionchange=()=>db.close();resolve(db);};
 });
}
function transact(db,fn){
 return new Promise((resolve,reject)=>{
  let tx,result,error;
  try{tx=db.transaction(STORE,"readwrite");}catch(e){reject(e);return;}
  tx.oncomplete=()=>resolve(result);
  tx.onabort=()=>reject(error||tx.error||Error("Fixture transaction aborted"));
  const store=tx.objectStore(STORE),read=store.get(KEY);
  read.onsuccess=()=>{try{result=fn(read.result,store,tx);}catch(e){error=e;tx.abort();}};
 });
}
// Explicit demo initialization only. Missing existing state is never silently initialized by attach/operation.
export async function initializeSyntheticAuthority(indexedDB,confirmed){
 if(confirmed!==true)throw Error("Explicit fictional setup required");
 const db=await open(indexedDB);
 try{return await transact(db,(current,store)=>{if(current!==undefined)throw Error("Existing fixture authority; preserve records");store.add({schema:1,revision:0,quarantined:false,rows:[]},KEY);return true;});}finally{db.close();}
}
export async function openSyntheticPaidAuthority({indexedDB,plan,createLedger,clock,fixtureConfirmed=false}){
 if(fixtureConfirmed!==true||typeof plan?.plan_instance_id!=="string"||!plan.plan_instance_id.startsWith("synthetic-")||typeof plan?.plan_version!=="string"||!plan.plan_version.startsWith("synthetic-")||typeof createLedger!=="function")throw Error("Only fictional transaction probes supported");
 const db=await open(indexedDB);let unavailable=false;
 async function invoke(method,args){
  if(unavailable)throw Error("Fixture authority unavailable; review records");
  if(!["inspect","begin","finish","report","abandon","requestReview","restore"].includes(method))throw Error("Unknown fixture operation");
  try{
   return await transact(db,(current,store)=>{
    const state=validate(current);
    if(state.quarantined)throw Error("Fixture authority quarantined");
    const map=new Map(state.rows);
    const storage={get length(){return map.size},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(String(k),String(v)),removeItem:k=>map.delete(k)};
    const nativeLedger=createLedger(storage);let reportConfirmed=false;
    const ledger={...nativeLedger,report(...args){const r=nativeLedger.report(...args);reportConfirmed=r?.ok===true&&r?.blocked===true;return r;}};
    const guard=createPaidSessionGuard({plan,storage,ledger,...(clock?{clock}:{})});
    let result,error=null;
    try{result=guard[method](...args);}catch(e){error=String(e);}
    const rows=[...map],changed=JSON.stringify(rows)!==JSON.stringify(state.rows);
    // Native rejections that mutate evidence are preserved but quarantined, never reported as a successful workout.
    const suspect=(error!==null&&changed)||!!result?.error||method==="report"&&(!reportConfirmed||result?.blocked!==true);
    if(changed||suspect){
      const next=validate({schema:1,revision:state.revision+1,quarantined:suspect,rows});
      store.put(next,KEY);
    }
    return {ok:error===null&&!suspect,value:error===null&&!suspect?result:null,error:suspect?"Fixture evidence needs review":error,revision:state.revision+(changed||suspect?1:0)};
   });
  }catch(e){unavailable=true;throw e;}
 }
 const api={close:()=>{unavailable=true;db.close();}};
 for(const method of ["inspect","begin","finish","report","abandon","requestReview","restore"])api[method]=(...args)=>invoke(method,args);
 return Object.freeze(api);
}
