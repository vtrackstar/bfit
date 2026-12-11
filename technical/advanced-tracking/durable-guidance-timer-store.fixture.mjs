// Isolated synthetic adapter, NOT yet connected to shared workout ownership or production.
import {createTimer,transitionTimer,viewTimer} from "./durable-guidance-timer.fixture.mjs";
const keys=["tenant","subject","device","epoch","packet","session","line","bout","timer"];
const key=i=>JSON.stringify(keys.map(k=>i[k]));
const copy=x=>JSON.parse(JSON.stringify(x));
export function timerStoreTransition(identity,current,action){
 const expected=createTimer(identity,[{kind:"elapsed",ms:null}]).identity;
 if(current!==null){
  if(key(current.identity)!==key(expected)||current.format!==1||!Number.isSafeInteger(current.revision)||current.revision<0)throw Error("invalid persisted timer");
  createTimer(current.identity,current.phases);
  if(!["idle","running","paused","clock-review","finished"].includes(current.status)||!Number.isSafeInteger(current.index)||current.index<0||current.index>=current.phases.length||!Number.isSafeInteger(current.elapsed)||current.elapsed<0||current.elapsed>86400000||(current.status==="running"? !Number.isSafeInteger(current.anchor)||current.anchor<0:current.anchor!==null))throw Error("invalid persisted state");
 }
 if(action.type==="read")return copy(current);
 if(action.type==="create"){
  if(current!==null)throw Error("timer already exists");
  return createTimer(expected,action.phases);
 }
 if(!current||action.revision!==current.revision)throw Error("stale timer");
 if(action.type==="delete"){
  if(action.confirmed!==true)throw Error("explicit deletion required");
  return null;
 }
 return transitionTimer(current,action);
}
export function createTimerStore(identity,{indexedDB:factory=globalThis.indexedDB}={}){
 const scopeKey=key(createTimer(identity,[{kind:"elapsed",ms:null}]).identity);
 async function run(action){
  const db=await new Promise((resolve,reject)=>{
   const q=factory.open("bfit-guidance-timer-fixture-v1",1);
   q.onupgradeneeded=()=>q.result.createObjectStore("timers");
   q.onerror=()=>reject(q.error);q.onblocked=()=>reject(Error("blocked"));
   q.onsuccess=()=>resolve(q.result);
  });
  try{return await new Promise((resolve,reject)=>{
   const tx=db.transaction("timers","readwrite"),store=tx.objectStore("timers"),q=store.get(scopeKey);let result,error;
   tx.oncomplete=()=>resolve(result);
   tx.onabort=()=>reject(error??tx.error??Error("aborted"));
   q.onsuccess=()=>{try{
    result=timerStoreTransition(identity,q.result??null,action);
    if(action.type!=="read"){if(result===null)store.delete(scopeKey);else store.put(result,scopeKey);}
   }catch(e){error=e;tx.abort();}};
  });}finally{db.close();}
 }
 return {read:()=>run({type:"read"}),create:phases=>run({type:"create",phases}),apply:action=>run(action)};
}
