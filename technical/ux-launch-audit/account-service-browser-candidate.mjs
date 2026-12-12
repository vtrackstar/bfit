import {mountAccountReviewScreen} from "./mixed-workspace-read-review.mjs";
import {createCustomerReceiptOutbox,readCustomerReceiptScope,recoverCustomerReceipt} from "../provider-sandbox/customer-browser-receipt-outbox-candidate.mjs";
// Same-origin browser service boundary, review-only candidate.
// The server must implement the routes and independently verify session,
// ownership, CSRF and export provenance. No browser tokens or account selectors.
// No public deployment, signup, writer, upload or release authority.
const prefix="/bfit/account/";
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const fail=()=>{throw Error("Account service unavailable.");};
async function bounded(response,limit){
 if(!response.ok||response.redirected||!response.headers.get("content-type")?.toLowerCase().startsWith("application/json")||!response.headers.get("cache-control")?.toLowerCase().split(",").some(v=>v.trim()==="no-store")||!response.body)fail();
 const reader=response.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let bytes=0,raw="";
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>limit){void reader.cancel().catch(()=>{});fail();}raw+=decoder.decode(value,{stream:true});}
  raw+=decoder.decode();return JSON.parse(raw);
 }finally{reader.releaseLock();}
}
export function createAccountServiceBrowser({win=window,fetcher=win.fetch.bind(win),navigate=p=>win.location.assign(p),enableReceiptRecovery=false}={}){
 if(win.location.protocol!=="https:"&&!(win.location.protocol==="http:"&&win.location.hostname==="127.0.0.1"))fail();
 let closed=false,generation=0;const listeners=new Set(),active=new Set();
 const notify=()=>{
  generation++;for(const a of active)a.abort();active.clear();
  for(const fn of [...listeners]){try{fn();}catch{/* One listener cannot block another. */}}
 };
 const pageHide=()=>notify();
 const visible=()=>{if(win.document.visibilityState!=="visible")notify();};
 win.addEventListener("pagehide",pageHide);
 win.document.addEventListener("visibilitychange",visible);
 // Broadcast only a generic invalidation signal. Never transmit identity,
 // workout data, credentials or proof to another tab.
 const channel=typeof win.BroadcastChannel==="function"?new win.BroadcastChannel("bfit-account-review-change-v1"):null;
 if(channel)channel.onmessage=e=>{if(e.data==="changed")notify();};
 function changed(){notify();try{channel?.postMessage("changed");}catch{}}
 async function request(route,body,limit,signal){
  if(closed||signal?.aborted)fail();
  const g=generation,controller=new AbortController(),abort=()=>controller.abort();
  active.add(controller);signal?.addEventListener("abort",abort,{once:true});
  const timer=win.setTimeout(abort,10000);
  try{
   const r=await fetcher(prefix+route,{method:"POST",credentials:"same-origin",redirect:"error",cache:"no-store",headers:{"content-type":"application/json","accept":"application/json"},body:JSON.stringify(body),signal:controller.signal});
   const v=await bounded(r,limit);
   if(closed||g!==generation||controller.signal.aborted)fail();
   return v;
  }finally{win.clearTimeout(timer);signal?.removeEventListener("abort",abort);active.delete(controller);}
 }
 const auth=Object.freeze({
  async beginSignIn(){
   const r=await request("start",{intent:"sign-in"},2048);
   if(!exact(r,["status","releaseAdmission"])||r.status!=="sign-in-ready"||r.releaseAdmission!==false)fail();
   changed();navigate(prefix+"sign-in");
  },
  async resolveContext({signal}={}){
   const r=await request("context",{},8192,signal);
   if(exact(r,["status","releaseAdmission"])&&r.status==="account-unavailable"&&r.releaseAdmission===false)return null;
   if(!exact(r,["status","context","releaseAdmission"])||r.status!=="account-context-reviewed"||r.releaseAdmission!==false)fail();
   return r.context; // The host additionally validates shape, time and scope.
  },
  async signOut(){
   // Close every local review even if the server outcome is uncertain.
   changed();
   try{const r=await request("sign-out",{explicit:true},2048);
    return exact(r,["status","releaseAdmission"])&&r.status==="signed-out"&&r.releaseAdmission===false;
   }catch{return false;}
  },
  subscribe(fn){if(closed||typeof fn!=="function")fail();listeners.add(fn);return ()=>listeners.delete(fn);}
 });
 const history=Object.freeze({
  async loadVerifiedExport({signal}={}){
   // Explicit review action only; no implicit upload, restore or sync.
   return request("training-review",{explicit:true},4194304,signal);
  }
 });
 // Explicit private opt-in only. No confirmed write, queue reservation,
 // retirement, restore or local training-data access from this screen.
 const receiptRecovery=enableReceiptRecovery===true?async expected=>{
  const g=generation;
  const readScope=async()=>{
   if(closed||g!==generation||win.document.visibilityState!=="visible")return null;
   const scope=await readCustomerReceiptScope({fetcher});
   return !closed&&g===generation&&win.document.visibilityState==="visible"&&scope?.subject===expected.subject&&scope?.account===expected.account?scope:null;
  };
  try{
   const scope=await readScope();if(!scope)return {status:"review-required"};
   const outbox=createCustomerReceiptOutbox({...scope,indexedDB:win.indexedDB});
   const result=await recoverCustomerReceipt({outbox,scope,readScope,fetcher});
   return !closed&&g===generation?result:{status:"review-required"};
  }catch{return {status:"review-required"};}
 }:undefined;
 function dispose(){
  if(closed)return;closed=true;notify();listeners.clear();channel?.close();
  win.removeEventListener("pagehide",pageHide);win.document.removeEventListener("visibilitychange",visible);
 }
 return Object.freeze({auth,history,receiptRecovery,dispose,releaseAdmission:false,trainingAuthorized:false});
}

// One private candidate entrypoint for the actual screen and service adapter.
// A deployed, independently qualified server is still required.
export function mountBrowserAccountReview({root,returnToGuest,win=root?.ownerDocument?.defaultView,enableReceiptRecovery=false}={}){
 if(typeof returnToGuest!=="function"||!win||root.ownerDocument.defaultView!==win)fail();
 const service=createAccountServiceBrowser({win,enableReceiptRecovery});
 let screen=null,disposed=false;
 function dispose(){
  if(disposed)return;disposed=true;screen?.dispose();service.dispose();
 }
 try{
  screen=mountAccountReviewScreen({root,auth:service.auth,history:service.history,receiptRecovery:service.receiptRecovery,returnToGuest:()=>{dispose();returnToGuest();}});
  return Object.freeze({dispose,releaseAdmission:false,trainingAuthorized:false});
 }catch(e){dispose();throw e;}
}
