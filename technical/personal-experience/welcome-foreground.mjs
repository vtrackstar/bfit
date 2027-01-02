// Isolated foreground lifecycle adapter. No listeners are installed by this
// module. The host must supply validated authority, preference and window
// observations. No cold-launch assumptions or persistent activity metadata.
import {createVisibilityLifecycle} from "./welcome-activity.mjs";
import {foregroundEligibility} from "./welcome-idle-evidence.mjs";
export function createForegroundWelcome({sample,readEpoch,readObservation,open,close}){
 for(const f of [sample,readEpoch,readObservation,open,close])if(typeof f!=="function")throw TypeError("Explicit foreground adapters required");
 const lifecycle=createVisibilityLifecycle();
 let generation=0,disposed=false,opened=false;
 // Reset the visibility evidence and generation together so a pending read cannot trigger an interrupted entry.
 function invalidate(){generation++;lifecycle.invalidate();if(opened){opened=false;try{close();}catch{}}}
 function current(token,epoch){try{return !disposed&&generation===token&&readEpoch()===epoch;}catch{return false;}}
 function observe(visibility){
  if(disposed)return null;
  let event;try{event=lifecycle.observe({...sample(),visibility});}catch{invalidate();return null;}
  if(visibility!=="visible"){generation++;if(opened){opened=false;try{close();}catch{}}return null;}
  // Short returns do not trigger asynchronous authority inspection.
  if(!event||event.nowMs-event.lastExitMs<3600000)return null;
  return event;
 }
 async function foreground(event){
  if(disposed||opened||event?.event!=="foreground")return false;
  let epoch;try{epoch=readEpoch();}catch{return false;}
  // An unknown host context cannot authorize automatic entry.
  if(!Number.isSafeInteger(epoch)||epoch<0)return false;
  // Each foreground evaluation belongs to one host epoch and generation.
  const token=++generation;
  try{
   // Repeat the read immediately before opening. Independent reads must
   // agree on authority revision and controller identity. Any stale or
   // missing evidence refuses the interruption, not the underlying app.
   const first=await readObservation();
   if(!current(token,epoch)||!foregroundEligibility({...first,event,unchangedEpoch:first?.epoch===epoch}))return false;
   const latest=await readObservation();
   if(!current(token,epoch)||!foregroundEligibility({...latest,event,unchangedEpoch:latest?.epoch===epoch})||
      !Number.isSafeInteger(first?.revision)||first.revision<0||first.revision!==latest.revision||
      !first.controller||first.controller!==latest.controller)return false;
   // The host still controls whether the reviewed dialog may open.
   if(open(event,latest)!==true)return false;
   // Recheck context after opening and close immediately if the host changed.
   if(!current(token,epoch)){try{close();}catch{}return false;}
   opened=true;return true;
  }catch{return false;}
 }
 return Object.freeze({observe,foreground,invalidate,dismiss(){invalidate();},dispose(){disposed=true;invalidate();}});
}
