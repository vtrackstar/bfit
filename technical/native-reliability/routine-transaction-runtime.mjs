// Explicit private routine-controller adapter; no global Storage monkeypatch.
import {inspectFixture,mutateFixture} from "./common-transaction.fixture.mjs";
// A timer-capable routine owns one cooperating page at a time. No fallback on unsupported browsers.
async function acquireRoutineTimer(locks){
 if(!locks||typeof locks.request!=="function")return null;
 let settle,release;const result=new Promise(r=>settle=r),hold=new Promise(r=>release=r);
 try{void locks.request("bfit-rehearsal-routine-timer-owner-v1",{mode:"exclusive",ifAvailable:true},async lock=>{if(!lock){settle(null);return;}settle({release});await hold;}).catch(()=>settle(null));}catch{settle(null);}
 return result;
}
// Cache the key projection only for the current transaction-local storage
// object. Each mutation receives a fresh map; never retain values, revisions
// or safety decisions. Newly added keys invalidate the projection immediately.
export function createScopedRoutineStorage(requireActive,allowed){
 let previous=null,keys=null;
 function projection(s){if(previous!==s){previous=s;keys=null;}return keys??=Array.from({length:s.length},(_,i)=>s.key(i)).filter(allowed);}
 return {
  get length(){return projection(requireActive()).length;},
  key(i){return projection(requireActive())[i]??null;},
  getItem(k){if(!allowed(k))throw Error("Foreign routine read");return requireActive().getItem(k);},
  setItem(k,v){if(!allowed(k))throw Error("Foreign routine write");const s=requireActive(),added=s.getItem(k)===null;s.setItem(k,v);if(added)keys=null;},
  // Called at transaction exit: no previous map retained between saves.
  release(){previous=null;keys=null;}
 };
}
export async function startRoutine({key,initialize,renderHost}){
 if(location.origin!=="https://vtrackstar.github.io"||!location.pathname.startsWith("/bfit/app-rehearsal/")||!["bfit-glutes-v1","bfit-mobility-draft-v1","bfit.conditioning.public.v1","bfit-50plus-v1","bfit-weekend-warrior-v1"].includes(key))throw Error("Private routine rehearsal only");
 let active=null,revision=null,busy=false,blocked=false,render=null,stopHandler=null,owner=null,pendingInterrupt=null;
 const timerCapable=["bfit.conditioning.public.v1","bfit-weekend-warrior-v1"].includes(key);
 const allowed=k=>k===key||k.startsWith("bfit-safety-v1:");
 const requireActive=()=>{if(!active)throw Error("Routine storage outside transaction");return active;};
 const scoped=createScopedRoutineStorage(requireActive,allowed),release=scoped.release;
 const storage={get length(){return scoped.length;},key:i=>scoped.key(i),getItem:k=>scoped.getItem(k),setItem:(k,v)=>scoped.setItem(k,v)};
 renderHost.inert=true;
 const status=document.createElement("p");status.setAttribute("role","status");status.id="bfit-routine-transaction-status";renderHost.before(status);
 const wrapped=new WeakSet();
 function bind(){
  // Exact legacy script assigns property callbacks, including dynamically
  // rendered set fields. Clipboard/download remain read-only original actions.
  for(const node of renderHost.querySelectorAll("*")){
   if(["copy","download"].includes(node.id))continue;
   for(const property of ["onclick","oninput","onchange","ontoggle","onsubmit"]){
    const fn=node[property];if(typeof fn!=="function"||wrapped.has(fn))continue;
    const callback=function(event){if(blocked||busy){event?.preventDefault();return;}if(event?.type==="submit")event.preventDefault();void execute(()=>fn.call(node,event));};
    wrapped.add(callback);node[property]=callback;
   }
  }
 }
 function stop(message){blocked=true;pendingInterrupt=null;try{stopHandler?.();}catch{}owner?.release();owner=null;renderHost.inert=true;status.textContent=message;}
 async function execute(action){
  if(busy||blocked)return;busy=true;renderHost.inert=true;status.textContent="Saving and checking records…";
  try{
   const result=await mutateFixture(indexedDB,{expectedRevision:revision,decide:s=>{
    active=s;
    try{const outcome=action();if(outcome?.then)throw Error("Asynchronous routine mutation");bind();return {ok:true};}
    finally{release();active=null;}
   }});
   if(blocked)return;
   if(!result.ok||result.quarantined){stop("Records changed or could not be saved. Stop training and reload to review confirmed records.");return;}
   revision=result.revision;status.textContent="Records checked and saved on this device.";renderHost.inert=false;
  }catch{stop("Records could not be confirmed. Stop training and reload to review.");}
  finally{busy=false;if(pendingInterrupt&&!blocked){const next=pendingInterrupt;pendingInterrupt=null;void execute(next);}}
 }
 // A hidden-page interruption may arrive while a previous native save is in flight.
 // Queue only the stop action, not ordinary input or timer ticks.
 function interrupt(action){if(blocked)return;if(busy){pendingInterrupt=action;return;}void execute(action);}
 addEventListener("pagehide",()=>stop("This page was closed or suspended. Reload to review records."),{once:true});
 if(timerCapable){
  owner=await acquireRoutineTimer(navigator.locks);
  if(blocked){owner?.release();owner=null;return;}
  if(!owner){stop("Another timer-capable training page is open, or timer ownership is unavailable. Close the other page and reload.");return;}
 }
 let initial;try{initial=await inspectFixture(indexedDB);}catch{stop("Training records unavailable. Do not start training.");return;}
 if(initial.status!=="ready"){stop("Training records unavailable. Do not start training.");return;}
 revision=initial.snapshot.revision;
 await execute(()=>{render=initialize(storage,{run:execute,interrupt,onStop:fn=>{if(typeof fn!=="function")throw Error("Invalid stop handler");stopHandler=fn;}});if(typeof render!=="function")throw Error("Missing native render");});
 // A fresh authority revision must be reviewed before interacting with the
 // stale in-memory controller. No automatic replay of another tab's changes.
 async function review(){if(busy||blocked)return;const observed=revision;renderHost.inert=true;try{const current=await inspectFixture(indexedDB);if(busy||blocked||revision!==observed)return;if(current.status!=="ready"||current.snapshot.revision!==revision){stop("Training or safety records changed. Reload before continuing.");return;}renderHost.inert=false;}catch{stop("Safety records could not be confirmed. Reload before continuing.");}}
 addEventListener("focus",()=>{void review();});addEventListener("pageshow",()=>{void review();});
 document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")void review();});
}
