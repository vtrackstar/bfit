// Replay-only fictional personalized execution journal. Historical delivery is NOT current authority.
import {createPersonalizedFixture} from "../app-integration/personalized-plan-execution.fixture.mjs";
const id=x=>typeof x==="string"&&/^fixture-[a-z0-9][a-z0-9-]{0,62}$/.test(x);
const exact=(o,ks)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),copy=x=>JSON.parse(JSON.stringify(x));
const fail=error=>({ok:false,error});
const limit=2000,bytes=2000000;
const freezeTree=x=>{if(x!==null&&typeof x==="object"){for(const v of Object.values(x))freezeTree(v);Object.freeze(x);}return x;};
const fields={begin:["expected","session","attempt","confirmed"],finish:["expected","complete","confirmed"],legacy:["expected","row","unit","actual","skipped"],rich:["expected","row","status","context","metrics","variables","recovery","safety"]};
const context=owner=>({owner,online:true,storage:"verified",conflict:false,safety:{ok:true,blocked:false}});
export const PERSONALIZED_KEY="bfit-fixture-personalized-v1";
export const emptyJournal=owner=>({schema:1,owner,events:[]});
export function historicalDelivery(b){
 if(!b||!Array.isArray(b.exerciseIds)||b.exerciseIds.length>10000||!b.exerciseIds.every(id)||new Set(b.exerciseIds).size!==b.exerciseIds.length||!id(b.owner)||b.approvedFixture!==true||b.adapterAdmitted!==true||b.eligibility!=="active"||b.termsMatched!==true||b.paymentVerified!==true||b.privateDeliveryVerified!==true)throw Error("Unsupported fictional delivery");
 const hashes=b.exerciseHashes??{};
 if(!hashes||typeof hashes!=="object"||Array.isArray(hashes)||Object.entries(hashes).some(([k,v])=>!b.exerciseIds.includes(k)||typeof v!=="string"||!/^[a-f0-9]{64}$/.test(v)))throw Error("Invalid exercise references");
 return copy({owner:b.owner,reference:b.reference,snapshot:b.snapshot,exerciseIds:b.exerciseIds,exerciseHashes:hashes,approvedFixture:true,adapterAdmitted:true,eligibility:"active",termsMatched:true,paymentVerified:true,privateDeliveryVerified:true});
}
export function actionShape(method,a){
 if(method==="activate")return exact(a,["raw","confirmed","previewHash"])&&typeof a.raw==="string"&&a.raw.length<=2048&&a.confirmed===true&&typeof a.previewHash==="string"&&/^[a-f0-9]{64}$/.test(a.previewHash);
 if(method==="record")return exact(a,fields.rich)||exact(a,fields.legacy);
 return Object.hasOwn(fields,method)&&exact(a,fields[method]);
}
export function replayPersonalized(j){
 try{
  if(!exact(j,["schema","owner","events"])||j.schema!==1||!id(j.owner)||!Array.isArray(j.events)||j.events.length>limit||JSON.stringify(j).length>bytes)return fail("Journal invalid or at capacity");
  const m=createPersonalizedFixture({immutableReplay:true});
  let state=m.empty(),delivery=null;const concerns=new Set(),ctx=context(j.owner),reports=[];
  for(const e of j.events){
   let q;
   if(e?.method==="activate"){
    if(!exact(e,["method","args","delivery"])||!actionShape(e.method,e.args)||!same(historicalDelivery(e.delivery),e.delivery)||e.delivery.owner!==j.owner)return fail("Invalid historical approval");
    const historical=freezeTree(copy(e.delivery));
    const p=m.review(state,e.args.raw,ctx,()=>historical);
    q=m.activate(state,e.args.raw,p,ctx,()=>historical,true);
    if(q.ok)delivery=historical;
   }else if(e?.method==="report"){
    if(!exact(e,["method","holdId","answer"])||typeof e.holdId!=="string"||!/^[a-zA-Z0-9_-]{16,100}$/.test(e.holdId)||concerns.has(e.holdId)||!["pain","unsure","urgent","emergency"].includes(e.answer))return fail("Invalid historical concern");
    concerns.add(e.holdId);reports.push({holdId:e.holdId,answer:e.answer,attempt:state.active?.attempt??null});
    if(state.active)q=m.finish(state,{expected:state.version,complete:false,confirmed:true},{...ctx,safety:{ok:true,blocked:true}},()=>delivery);
    else q={ok:true,state};
   }else{
    if(!exact(e,["method","args"])||!["begin","record","finish"].includes(e.method)||!actionShape(e.method,e.args)||!delivery)return fail("Invalid historical action");
    // Historical replay verifies shape and sequencing, not present eligibility.
    q=m[e.method](state,e.args,ctx,()=>delivery);
   }
   if(!q?.ok)return fail("Historical action could not be replayed");
   state=q.state;
  }
  // Return detached, mutable output with the same semantics as historical replay.
  return {ok:true,state:copy(state),reports};
 }catch{return fail("Invalid historical execution");}
}
export function decodePersonalized(raw,owner){
 try{if(raw===null){const journal=emptyJournal(owner),q=replayPersonalized(journal);return {...q,journal};}
 if(typeof raw!=="string"||raw.length>bytes)return fail("Journal size");
 const journal=JSON.parse(raw);if(journal?.owner!==owner)return fail("Journal ownership mismatch");
 if(JSON.stringify(journal)!==raw)return fail("Journal canonical format");
 return {...replayPersonalized(journal),journal};}catch{return fail("Journal unreadable");}
}
// Live admission only; replay remains compatible with historical records.
// Reserve conservative space for all remaining valid record events and two
// terminal actions (finish and safety report). This is not physical disk quota.
const recordReserve=8192,terminalReserve=1024;
export function reviewPersonalizedCapacity(j,state,event){
 try{
  if(!Array.isArray(j?.events)||!state||!event)return fail("Record capacity requires review");
  const size=JSON.stringify(j).length,eventSize=JSON.stringify(event).length+1;
  let remaining=0;
  if(event.method==="begin"){
   const plan=state.snapshots.find(x=>x.reference.revision===state.references.active);
   const session=plan?.sessions.find(x=>x.id===event.args.session);
   if(!session||!Array.isArray(session.rows))return fail("Workout capacity requires review");
   remaining=session.rows.length;
  }else if(event.method==="record"){
   if(!state.active||eventSize>recordReserve)return fail("Workout capacity requires review");
   remaining=Math.max(0,state.active.rows.length-state.active.actual.length-1);
  }else return {ok:true};
  if(j.events.length+1+remaining+2>limit||size+eventSize+remaining*recordReserve+2*terminalReserve>bytes)
   return fail("Your training record is nearing its storage limit. Keep your saved history and request review before starting or recording more work. You can save an incomplete workout.");
  return {ok:true};
 }catch{return fail("Workout capacity requires review");}
}
export function appendPersonalized(j,event){
 const journal={...copy(j),events:[...copy(j.events),copy(event)]},q=replayPersonalized(journal);
 return q.ok?{...q,journal,raw:JSON.stringify(journal)}:q;
}
