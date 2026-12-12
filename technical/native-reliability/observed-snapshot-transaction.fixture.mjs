// Only observed native controller output in a disposable diagnostic. NOT a trusted import/write API.
import {initializeFixture,mutateFixture,exportFixture} from "./common-transaction.fixture.mjs";
const sources={"first-push-up":"bfit-first-pushup-v1","first-pull-up":"bfit-first-pullup-v1"};
const fail=error=>({ok:false,error});
const paused=(guide,s)=>guide==="first-push-up"?s.plan.paused:s.paused;
export function createObservedSnapshotFixture({idb,guide,validate,L,confirmed}){
 if(confirmed!==true||!Object.hasOwn(sources,guide)||typeof validate!=="function"||!L?.createStore)throw Error("Fictional native snapshot fixture only");
 const key=sources[guide],read=raw=>{if(typeof raw!=="string"||raw.length>4000000)throw Error("Invalid snapshot");const s=JSON.parse(raw);if(!validate(s))throw Error("Native validator refused snapshot");return s;};
 const ledger=s=>L.createStore(s);
 const transact=(rev,stale,decide)=>mutateFixture(idb,{expectedRevision:rev,allowStaleSafety:stale,decide});
 function inspect(){return transact(null,true,s=>({ok:true,raw:s.getItem(key),safety:ledger(s).inspect(guide)}));}
 function commit({revision,expected,next,kind,explicit=false}){
  if(explicit!==true||!["initial","draft","workout","hold"].includes(kind))return Promise.resolve(fail("Explicit native observed operation required"));
  return transact(revision,false,s=>{
   const current=s.getItem(key),health=ledger(s).inspect(guide);
   if(!health.ok)return {ok:false,quarantine:true,error:"Safety unavailable"};
   if(current!==expected)return fail("Native source changed");
   let before,after;try{before=current===null?null:read(current);after=read(next);}catch(e){return fail(String(e));}
   if(kind==="initial"){if(before||health.blocked||paused(guide,after)||after.history.length!==0)return fail("Initial state unavailable");}
   else{
    if(!before)return fail("Missing prior native state");
    if(!before.history.every((r,i)=>JSON.stringify(r)===JSON.stringify(after.history[i])))return fail("Existing history would change");
    for(const field of ["checkHistory","attempts","unfinishedWorkouts","archivedDrafts","reviewHistory"]){const a=before[field]||[],b=after[field]||[];if(a.length&&!a.every((r,i)=>JSON.stringify(r)===JSON.stringify(b[i])))return fail("Existing native evidence would change");}
    if(kind==="hold"){
     if(!paused(guide,after)||after.history.length!==before.history.length)return fail("Expected native pause without new workout credit");
     const report=ledger(s).report(guide,"broad");
     if(!report.ok)return {ok:false,quarantine:true,error:"Safety report not confirmed"};
    }else{
     if(health.blocked||paused(guide,before)||paused(guide,after))return fail("Safety hold");
     const delta=after.history.length-before.history.length;
     if(delta!==(kind==="workout"?1:0))return fail("Unexpected history change");
    }
   }
   s.setItem(key,next);
   return {ok:true,raw:next,safety:ledger(s).inspect(guide)};
  });
 }
 // Immediate explicit canonical report not dependent on stale workout view. No native pause fabricated.
 function report(){return transact(null,true,s=>{const q=ledger(s).report(guide,"broad");return q.ok?{ok:true,safety:ledger(s).inspect(guide)}:{ok:false,quarantine:true,error:"Safety report not confirmed"};});}
 return Object.freeze({initialize:()=>initializeFixture(idb,true),inspect,commit,report,exportEvidence:choice=>exportFixture(idb,choice)});
}
