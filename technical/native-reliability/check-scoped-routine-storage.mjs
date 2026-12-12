import assert from "node:assert/strict";
import {createScopedRoutineStorage} from "./routine-transaction-runtime.mjs";
let count=0,active=null,scans=0;
const ck=(v,m)=>{assert(v,m);count++};
const allowed=k=>k==="routine"||k.startsWith("bfit-safety-v1:");
function mock(rows){const map=new Map(rows);return {get length(){return map.size},key(i){scans++;return [...map.keys()][i]??null;},getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v))};}
const get=()=>{if(!active)throw Error("Outside transaction");return active;};
const view=createScopedRoutineStorage(get,allowed);
for(const n of [100,1000,5000]){
 active=mock([...Array.from({length:n},(_,i)=>["receipt:"+i,"x"]),["routine","original"],["bfit-safety-v1:old","hold"]]);
 scans=0;
 ck(view.length===2&&view.key(0)==="routine"&&view.key(1)==="bfit-safety-v1:old"&&view.key(2)===null,"ordered scoped projection");
 ck(scans===n+2,"one full key scan across repeated reads");
 view.setItem("routine","changed");ck(view.getItem("routine")==="changed"&&view.length===2&&scans===n+2,"existing value write does not hide or add key");
 view.setItem("bfit-safety-v1:new","hold");ck(view.length===3&&view.key(2)==="bfit-safety-v1:new"&&scans===2*n+5,"new hold immediately visible");
 ck(view.getItem("bfit-safety-v1:old")==="hold","old hold preserved");
 assert.throws(()=>view.setItem("receipt:0","changed"),/Foreign routine write/);assert.throws(()=>view.getItem("receipt:0"),/Foreign routine read/);count+=2;
 view.release();active=null;assert.throws(()=>view.length,/Outside transaction/);count++;
 active=mock([["routine","new transaction"]]);ck(view.length===1&&view.key(1)===null&&view.getItem("routine")==="new transaction","new authority map never sees stale keys");view.release();active=null;
}
assert.equal(count,27);console.log(JSON.stringify({checks:count,scope:"pure transaction-local key projection, no storage writes or release admission",releaseAdmission:false}));
