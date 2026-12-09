// Independent small IndexedDB preference store. No workout/legacy storage writes.
// Open on explicit save only; no DB is created by a read of a fresh browser.
import {emptyFocus,validFocus} from "./training-focus.mjs";
const DB="bfit-display-preferences-v1",STORE="display",KEY="training-focus",MAX=2048;
function open(idb,create){
 return new Promise((resolve,reject)=>{
  let missing=false;const q=idb.open(DB,1);
  q.onupgradeneeded=()=>{if(!create){missing=true;q.transaction.abort();return;}q.result.createObjectStore(STORE);};
  q.onsuccess=()=>resolve(q.result);
  q.onerror=()=>missing?resolve(null):reject(Error("Training preferences unavailable"));
  q.onblocked=()=>reject(Error("Training preferences unavailable"));
 });
}
const decode=raw=>raw===undefined?emptyFocus():typeof raw==="string"&&raw.length<=MAX?JSON.parse(raw):null;
export async function readFocus(idb){
 let db;try{db=await open(idb,false);if(!db)return {status:"missing",value:emptyFocus()};
  return await new Promise((resolve,reject)=>{const t=db.transaction(STORE,"readonly"),q=t.objectStore(STORE).get(KEY);let value; q.onsuccess=()=>{try{value=decode(q.result);}catch{value=null;}};
   t.oncomplete=()=>resolve(validFocus(value)?{status:q.result===undefined?"missing":"ready",value}:{status:"review",value:null});t.onabort=t.onerror=()=>reject(Error("Preferences unavailable"));});
 }catch{return {status:"unavailable",value:null};}finally{db?.close();}
}
export async function saveFocus(idb,next,expectedRevision){
 if(!validFocus(next)||!Number.isSafeInteger(expectedRevision)||expectedRevision<0||next.revision!==expectedRevision+1||JSON.stringify(next).length>MAX)throw Error("Invalid selection");
 let db;try{db=await open(idb,true);
  return await new Promise((resolve,reject)=>{const t=db.transaction(STORE,"readwrite"),os=t.objectStore(STORE),q=os.get(KEY);let disposition="conflict";
   q.onsuccess=()=>{let current;try{current=decode(q.result);}catch{current=null;}if(!validFocus(current)){disposition="review";return;}if(current.revision!==expectedRevision)return;os.put(JSON.stringify(next),KEY);disposition="saved";};
   t.oncomplete=()=>resolve({status:disposition});t.onerror=t.onabort=()=>reject(Error("Selection not saved"));});
 }finally{db?.close();}
}
