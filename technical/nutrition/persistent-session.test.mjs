import assert from "node:assert/strict";
import {openPersistentSession} from "./persistent-session.mjs";
import {note} from "./nutrition-core.mjs";
const owner="fictional-owner",key="bfit-nutrition-v1:"+owner;
let ctx={owner,actor:owner,verified:true,fresh:true,nutritionEnabled:true,namespaceAdmitted:true,deletionPending:false,today:"2026-12-11"};
let snapshot={schema:1,revision:0,quarantined:false,rows:[["bfit-safety-v1:sentinel","unchanged"]]},mode="normal",calls=0,serial=0;
const receipts=new Set();
const session=openPersistentSession({context:async()=>({...ctx}),receiptId:()=>"12345678-1234-4123-8123-"+String(++serial).padStart(12,"0"),inspect:async()=>({status:"ready",snapshot:structuredClone(snapshot)}),mutate:async p=>{
 calls++;
 if(p.expectedRevision!==snapshot.revision||receipts.has(p.receipt.id))return {ok:false};
 const rows=new Map(snapshot.rows),result=p.decide({getItem:k=>rows.get(k)??null,setItem:(k,v)=>rows.set(k,v)});
 if(!result.ok)return result;
 receipts.add(p.receipt.id);snapshot={...snapshot,revision:snapshot.revision+1,rows:[...rows]};
 if(mode==="lost")throw Error("private diagnostic");
 return {...result,revision:snapshot.revision};
}});
assert.equal((await session.read()).bundle,null);
assert.equal((await session.apply({initialize:true,expectedRevision:0,expectedBundleRevision:0})).ok,true);
const add=(id,r,b)=>({expectedRevision:r,expectedBundleRevision:b,command:{type:"diary",action:{type:"add",entry:{id,date:"2026-12-11",meal:"Lunch",item:note("Fictional meal")}}}});
const first=session.apply(add("a",1,0)),second=session.apply(add("b",1,0));
assert.equal((await second).ok,false);assert.equal((await first).ok,true);
assert.equal((await session.read()).bundle.nutrition.diary.entries.length,1);
assert.equal((await session.apply(add("stale",1,0))).ok,false);
mode="lost";const uncertain=await session.apply(add("c",2,1));assert.equal(uncertain.reviewRequired,true);assert.ok(!JSON.stringify(uncertain).includes("private"));
const before=calls;assert.equal((await session.apply(add("d",3,2))).reviewRequired,true);assert.equal(calls,before);
await assert.rejects(session.acknowledgeReview(false));
const reviewed=await session.acknowledgeReview(true);assert.equal(reviewed.bundle.nutrition.diary.entries.length,2);
mode="normal";assert.equal((await session.apply(add("d",3,2))).ok,true);
ctx={...ctx,deletionPending:true};await assert.rejects(session.read());
assert.equal(snapshot.rows.find(([k])=>k==="bfit-safety-v1:sentinel")[1],"unchanged");
assert.ok(snapshot.rows.some(([k])=>k===key));
console.log("PASS async session confirmation, overlap, stale revision, lost acknowledgement, explicit review and deletion fence; synthetic");

// Independent fault injection: no private information, no new storage authority.
{
 let c={owner,actor:owner,verified:true,fresh:true,nutritionEnabled:true,namespaceAdmitted:true,deletionPending:false,today:"2026-12-11"},s={schema:1,revision:0,quarantined:false,rows:[["bfit-safety-v1:sentinel","unchanged"]]},fault="none",n=0,writes=0;
 const session=openPersistentSession({context:async()=>({...c}),receiptId:()=>"12345678-1234-4123-8123-"+String(++n).padStart(12,"0"),inspect:async()=>{
  if(fault==="read-failure")throw Error("synthetic sensitive detail");
  if(fault==="quarantine")return {status:"ready",snapshot:{...structuredClone(s),quarantined:true}};
  return {status:"ready",snapshot:structuredClone(s)};
 },mutate:async p=>{
  writes++;
  if(fault==="quota")throw new DOMException("synthetic sensitive detail","QuotaExceededError");
  if(fault==="abort")return {ok:false};
  if(p.expectedRevision!==s.revision)return {ok:false};
  const rows=new Map(s.rows),result=p.decide({getItem:k=>rows.get(k)??null,setItem:(k,v)=>rows.set(k,v)});
  if(!result.ok)return result;
  s={...s,revision:s.revision+1,rows:[...rows]};
  if(fault==="lost")throw Error("synthetic sensitive detail");
  if(fault==="fence")c={...c,deletionPending:true};
  return {...result,revision:s.revision};
 }});
 assert.equal((await session.apply({initialize:true,expectedRevision:0,expectedBundleRevision:0})).ok,true);
 const initial=structuredClone(s);
 fault="quota";const quota=await session.apply(add("quota",1,0));assert.equal(quota.reviewRequired,true);assert(!JSON.stringify(quota).includes("sensitive detail"));assert.deepEqual(s,initial);
 const wc=writes;assert.equal((await session.apply(add("blocked",1,0))).reviewRequired,true);assert.equal(writes,wc);
 fault="read-failure";await assert.rejects(session.acknowledgeReview(true));assert.equal((await session.apply(add("blocked",1,0))).reviewRequired,true);
 fault="quarantine";await assert.rejects(session.acknowledgeReview(true));
 fault="none";await session.acknowledgeReview(true);
 fault="abort";assert.equal((await session.apply(add("abort",1,0))).ok,false);assert.deepEqual(s,initial);
 fault="lost";assert.equal((await session.apply(add("confirmed-later",1,0))).reviewRequired,true);
 fault="none";const recovered=await session.acknowledgeReview(true);assert.equal(recovered.bundle.nutrition.diary.entries.length,1);
 assert.equal((await session.apply(add("stale-retry",1,0))).ok,false);
 fault="fence";assert.equal((await session.apply(add("fenced-during-save",2,1))).reviewRequired,true);await assert.rejects(session.acknowledgeReview(true));
 assert.equal(s.rows.find(([k])=>k==="bfit-safety-v1:sentinel")[1],"unchanged");
}
console.log("PASS injected quota failure, aborted write, unavailable review, quarantine, lost acknowledgement and post-save identity fence");
