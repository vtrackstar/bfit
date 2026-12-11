// Review-only bridge between independently verified mixed history and the
// pinned advanced UI's report contract. No network, persistence, auth token,
// writer, restore application, or public release authority.
// The caller MUST establish the trusted account/subject/head and provenance
// of the export independently. A valid hash is not user authentication.
import {verifyInventory} from "../provider-sandbox/portable-mixed-head-candidate.mjs";
import {sha} from "../provider-sandbox/portable-mixed-codec-candidate.mjs";
import {replayWorkspace} from "../advanced-tracking/durable-workspace-replay.fixture.mjs";
const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
const require=x=>{if(!x)throw Error("Mixed workspace read needs review.");};
const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const headOk=x=>exact(x,["revision","generation","digest"])&&Number.isSafeInteger(x.revision)&&x.revision>=2&&x.revision<=401&&Number.isSafeInteger(x.generation)&&x.generation>=0&&typeof x.digest==="string"&&/^[0-9a-f]{64}$/.test(x.digest);
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
export async function createMixedWorkspaceReadReview(response,expected){
 require(exact(expected,["account","subject","head"])&&uuid(expected.account)&&uuid(expected.subject)&&expected.account!==expected.subject&&headOk(expected.head));
 expected=structuredClone(expected);
 require(exact(response,["status","export","releaseAdmission"])&&response.status==="training-export-reviewed"&&response.releaseAdmission===false);
 const e=structuredClone(response.export);
 require(exact(e,["format","scope","head","anchors","events","receipts","completeAccountExport","restoreAuthorized","releaseAdmission"])&&e.format==="mixed-history-v1"&&e.scope==="training-history-only"&&e.completeAccountExport===false&&e.restoreAuthorized===false&&e.releaseAdmission===false&&headOk(e.head)&&same(e.head,expected.head));
 require(e.receipts&&typeof e.receipts==="object"&&!Array.isArray(e.receipts));
 const scope={tenant:"fixture-bfit-personal",subject:"fixture-"+(await sha(JSON.stringify(["bfit-workspace-scope-v1",expected.account,e.head.generation]))).slice(0,48),epoch:1};
 const verified=await verifyInventory({account:expected.account,subject:expected.subject,scope,head:e.head,anchors:e.anchors,events:e.events});
 require(same(verified.receipts,e.receipts));
 const state=JSON.parse(verified.snapshot.stateRaw),history=state.advanced;
 const report=replayWorkspace({scope,history});
 require(report.status==="fixture-workspace-report"&&report.version===history.length&&report.trainingAuthorized===false);
 // Only the report is returned to the advanced UI; the native blobs and
 // mixed event bodies remain outside its interface. No revision inference.
 return Object.freeze({
  scope:Object.freeze({...scope}),mixedHead:Object.freeze({...e.head}),
  read:async date=>{
   require(date===null||typeof date==="string");
   const r=replayWorkspace({scope,history,readDate:date});
   require(r.status==="fixture-workspace-report"&&r.version===history.length&&r.trainingAuthorized===false);
   return structuredClone(r);
  },
  // Deliberately incompatible with a writing session. This is NOT an online
  // transport for createDurableClient.submit; callers may use read only.
  append:async()=>{throw Error("Read-only review; no save authority.");},
  trainingAuthorized:false,releaseAdmission:false
 });
}

// Mount a read-only training-history view after trusted account review.
// No account creation, token handling, storage, network or write controls.
// Caller must invalidate on sign-out, account switch, or scope expiry.
export function mountMixedWorkspaceReview({root,bridge,isCurrent}){
 require(root&&root.ownerDocument&&bridge?.trainingAuthorized===false&&bridge?.releaseAdmission===false&&typeof bridge.read==="function"&&typeof isCurrent==="function");
 const doc=root.ownerDocument;
 const el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=String(text);return n;};
 const heading=el("h2","Review saved training");
 const note=el("p","Read-only review. Your workout records will not be changed.");
 const status=el("p");status.setAttribute("role","status");status.setAttribute("aria-live","polite");
 const label=el("label","Workout date "),date=el("input");date.type="date";label.append(date);
 const open=el("button","Review date"),clear=el("button","Close review");open.type=clear.type="button";
 const output=el("section");output.setAttribute("aria-label","Saved training review");
 root.replaceChildren(heading,note,label,open,clear,status,output);
 let generation=0,closed=false,busy=false;
 const current=()=>{try{return !closed&&isCurrent()===true;}catch{return false;}};
 function invalidate(){
  generation++;closed=true;busy=false;output.replaceChildren();date.value="";date.disabled=open.disabled=clear.disabled=true;
  status.textContent="Review closed. Sign in and review again if needed.";
 }
 async function review(){
  if(!current()){invalidate();return false;}
  if(busy)return false;
  const selected=date.value||null,g=++generation;busy=true;open.disabled=true;output.replaceChildren();
  status.textContent="Checking saved training…";
  try{
   const r=await bridge.read(selected);
   if(g!==generation)return false;
   if(!current()){invalidate();return false;}
   require(r?.trainingAuthorized===false&&r.status==="fixture-workspace-report"&&same(r.scope,bridge.scope)&&Number.isSafeInteger(r.version)&&r.version>=0&&(selected===null?r.day===null:r.day?.date===selected));
   const block=el("div");block.append(el("h3",selected||"Training history"),el("p","Saved training updates: "+r.version));
   if(selected!==null){
    const sessions=r.day.workout?.sessions;
    require(Array.isArray(sessions)||sessions===undefined);
    block.append(el("p",sessions?.length?sessions.length+" workout session"+(sessions.length===1?"":"s")+" on this date.":"No assigned workout sessions on this date."));
    if(Array.isArray(r.paused)&&r.paused.includes(selected))block.append(el("p","Training is paused for this date."));
    const recovery=r.recovery?.find(x=>x.date===selected);
    if(recovery){
     block.append(el("h4","Recorded recovery"));
     for(const [key,name,unit] of [["sleep","Sleep"," hours"],["fatigue","Fatigue"," / 5"],["soreness","Soreness"," / 5"]]){
      const v=recovery[key];if(typeof v==="number"&&Number.isFinite(v))block.append(el("p",name+": "+v+unit));
     }
    }
   }else block.append(el("p","Choose a workout date to review saved activity and recovery."));
   output.replaceChildren(block);status.textContent="Saved training review ready.";return true;
  }catch{
   if(g===generation&&current()){output.replaceChildren();status.textContent="Saved training could not be verified. No records were changed.";}
   else if(g===generation)invalidate();
   return false;
  }finally{if(g===generation){busy=false;open.disabled=!current();}}
 }
 date.onchange=()=>{generation++;busy=false;output.replaceChildren();status.textContent="Choose Review date to check saved training.";if(!current())invalidate();else open.disabled=false;};
 open.onclick=review;clear.onclick=invalidate;
 if(!current())invalidate();
 return Object.freeze({review,invalidate});
}
