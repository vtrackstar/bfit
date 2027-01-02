// Host-independent coordination for automatic entry. No DOM, record writes,
// storage, or global listeners. An actual app host must supply complete guards.
// No automatic entry unless a fresh, coherent observation is available.
import {entryDecision} from "./welcome-dialog.mjs";
import {validCivilDay} from "./welcome-activity.mjs";
export function createEntryCoordinator({readObservation,readEpoch,open,close}){
 for(const f of [readObservation,readEpoch,open,close])if(typeof f!=="function")throw TypeError("Explicit host adapters required");
 // A generation identifies the latest pending request; the host epoch separately represents its current route and task context.
 let generation=0,disposed=false,opened=null;
 const epoch=()=>{try{const value=readEpoch();return Number.isSafeInteger(value)&&value>=0?value:null;}catch{return null;}};
 const read=async()=>{try{return await readObservation();}catch{return null;}};
 function invalidate(){
  // Invalidate pending asynchronous observations as well as any open dialog before closing.
  generation++;opened=null;
  try{close();}catch{/* never retry an unsafe transition */}
 }
 function evaluate(event,observation){
  // Require a visible observation from the current host epoch.
  if(!observation||observation.visible!==true||observation.epoch!==epoch()||observation.epoch===null)return false;
  if(!event||!["foreground","cold-launch","completed-sign-in","manual"].includes(event.event))return false;
  // Clock event is sampled by the host; do not silently accept bad civil dates.
  if(["foreground","cold-launch"].includes(event.event)&&!validCivilDay(event.localDay))return false;
  if(event.firstVisit===false&&["foreground","cold-launch"].includes(event.event)&&!validCivilDay(event.lastExitDay))return false;
  return entryDecision({...event,enabled:observation.enabled,ready:observation.ready,directDestination:observation.directDestination},observation.signals).show;
 }
 async function request(event){
  if(disposed||opened!==null)return false;
  // Capture request and host identity before awaiting evidence so out-of-order results cannot reopen an obsolete dialog.
  const token=++generation,start=epoch();
  if(start===null)return false;
  const observation=await read();
  // Recheck both request generation and host context after the asynchronous observation.
  if(disposed||generation!==token||opened!==null||epoch()!==start||observation?.epoch!==start||!evaluate(event,observation))return false;
  // open() must synchronously recheck the host's live context and guards.
  try{
   if(open(event,observation)!==true)return false;
   opened={token,epoch:start};
   return true;
  }catch{invalidate();return false;}
 }
 // Recheck after a route, activity, visibility or preference change. The
 // host must invalidate synchronously on those transitions before new work.
 function revalidate(){
  if(opened!==null&&epoch()!==opened.epoch){invalidate();return false;}
  return opened!==null;
 }
 return Object.freeze({request,invalidate,revalidate,dismiss:invalidate,dispose(){disposed=true;invalidate();}});
}
