// Local fictional diagnostics only; the resolver is an injected synthetic test authority, never production auth.
import {createPersonalizedFixture} from "../app-integration/personalized-plan-execution.fixture.mjs";
import {initializeFixture,mutateFixture,exportFixture} from "./common-transaction.fixture.mjs";
import {createRecoveryFixture} from "./pistol-action-recovery.fixture.mjs";
import {PERSONALIZED_KEY,decodePersonalized,appendPersonalized,historicalDelivery,actionShape,reviewPersonalizedCapacity} from "./personalized-journal.fixture.mjs";
export const PERSONALIZED_SAFETY_SOURCE="paid-tracker-preview";
const id=x=>typeof x==="string"&&/^fixture-[a-z0-9][a-z0-9-]{0,62}$/.test(x);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),fail=error=>({ok:false,error});
export async function previewDigest(p){
 const raw=new TextEncoder().encode(JSON.stringify(p)),hash=await crypto.subtle.digest("SHA-256",raw);
 return [...new Uint8Array(hash)].map(x=>x.toString(16).padStart(2,"0")).join("");
}
export function openPersonalizedFixture({idb,L,owner,resolve,online=()=>true,confirmed=false}){
 if(confirmed!==true||!id(owner)||typeof resolve!=="function"||!L?.createStore||!L.SOURCES.includes(PERSONALIZED_SAFETY_SOURCE))throw Error("Fictional local authority only");
 const m=createPersonalizedFixture(),recovery=createRecoveryFixture(idb,"personalized"),source=PERSONALIZED_SAFETY_SOURCE;
 const ledger=s=>L.createStore(s),read=s=>decodePersonalized(s.getItem(PERSONALIZED_KEY),owner);
 const ctx=(health,r)=>({owner,online:online()===true,storage:"verified",conflict:false,safety:{...health,blocked:health.blocked||r.reports.length>0}});
 const tx=(rev,stale,decide,receipt=null)=>mutateFixture(idb,{expectedRevision:rev,allowStaleSafety:stale,decide,receipt});
 const safeRead=s=>{const q=read(s),safety=ledger(s).inspect(source);return q.ok&&safety.ok&&q.reports.every(r=>safety.history.includes(r.holdId))?{...q,safety}:fail("Records require review");};
 const protectedResult=(r,health)=>({ok:true,state:r.state,reports:r.reports,safety:health,requiresReview:r.reports.length>0});
 function inspect(){return tx(null,true,s=>{const r=safeRead(s);return r.ok?protectedResult(r,r.safety):r;});}
 function preview(raw){return tx(null,true,s=>{const r=safeRead(s);if(!r.ok)return r;return {ok:true,preview:m.review(r.state,raw,ctx(r.safety,r),resolve),safety:r.safety};});}
 async function prepare(method,args,revision){if(!actionShape(method,args))throw Error("Invalid fictional action");return recovery.prepare({method,args},revision);}
 function decide(r,method,args,preview){
   let result,event;
   if(method==="activate"){
    let delivery;try{delivery=historicalDelivery(resolve(JSON.parse(args.raw)));}catch{return fail("Unverified delivery");}
    result=m.activate(r.state,args.raw,preview,ctx(r.safety,r),()=>delivery,args.confirmed);
    event={method,args,delivery};
   }else{
    result=m[method](r.state,args,ctx(r.safety,r),resolve);event={method,args};
   }
   if(!result.ok)return fail(result.reason||"Action refused");
   const capacity=reviewPersonalizedCapacity(r.journal,r.state,event);if(!capacity.ok)return capacity;
   const next=appendPersonalized(r.journal,event);
   if(!next.ok||!same(next.state,result.state))return fail("Replay verification failed");

   return next;
 }
 async function preflight(method,args,revision,preview=null){
  if(!actionShape(method,args)||method==="activate"&&(!preview||await previewDigest(preview)!==args.previewHash))return fail("Invalid preview or action");
  if(await recovery.read())return fail("Review unfinished action");
  return tx(revision,false,s=>{const r=safeRead(s);if(!r.ok)return r;const n=decide(r,method,args,preview);return n.ok?{ok:true}:n;});
 }
 async function commit(draft,preview=null){
  const current=await recovery.read();
  if(!current||!same(current,draft)||!actionShape(draft.action.method,draft.action.args))return fail("Review the prepared action");
  const {method,args}=draft.action;
  if(method==="activate"&&(!preview||await previewDigest(preview)!==args.previewHash))return fail("Preview changed");
  return tx(draft.revision,false,s=>{
   const r=safeRead(s);if(!r.ok)return r;
   const next=decide(r,method,args,preview);if(!next.ok)return next;
   s.setItem(PERSONALIZED_KEY,next.raw);
   return protectedResult(next,r.safety);
  },{id:draft.id,action:JSON.stringify(draft.action)});
 }
 // Report priority: a stale revision does not suppress a new safety concern. No receipt/replay of this action.
 function report(answer){
  if(!["pain","unsure","urgent","emergency"].includes(answer))return Promise.resolve(fail("Invalid safety response"));
  return tx(null,true,s=>{
   const r=read(s),l=ledger(s);
   // Owner mismatch is not a valid way to mutate another fictional client's plan.
   if(!r.ok&&r.error==="Journal ownership mismatch")return fail("Record identity or format requires review");
   const h=l.report(source,"broad");
   if(!h.ok)return {ok:false,quarantine:true,error:"Safety report needs review"};
   const safety=l.inspect(source);
   if(!r.ok)return {ok:true,safety,recordIssue:true};
   const next=appendPersonalized(r.journal,{method:"report",holdId:h.hold.id,answer});
   if(!next.ok)return {ok:true,safety,recordIssue:true};
   s.setItem(PERSONALIZED_KEY,next.raw);
   return protectedResult(next,safety);
  });
 }
 const exportEvidence=confirmed=>exportFixture(idb,confirmed);
 const review=async()=>{const d=await recovery.read();return d?recovery.classify(d,await exportEvidence(true)):{status:"no-draft",trainingAuthorized:false};};
 const acknowledge=async confirmed=>{const d=await recovery.read();if(!d)throw Error("No recovery draft");return recovery.acknowledge(d,await exportEvidence(true),confirmed);};
 return Object.freeze({initialize:()=>initializeFixture(idb,true),inspect,preview,preflight,prepare,commit,report,review,acknowledge,exportEvidence});
}
