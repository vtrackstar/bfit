// Conservative automatic re-entry evidence. Pure inputs; no record writes,
// network, storage mutation, or inference from absence of a native draft alone.
import {personalWorkoutSignal,validCivilDay,directDestinationSignal} from "./welcome-activity.mjs";
const personalKeys=new Set(["bfit-personal-programs-v1","bfit-personal-session-history-v1"]);
export function idleAuthorityEvidence({observed,personal,emptyNativeRows}={}){
 if(observed?.status!=="ready"||observed.snapshot?.quarantined!==false||
    !Number.isSafeInteger(observed.snapshot.revision)||observed.snapshot.revision<0||
    personal?.revision!==observed.snapshot.revision||personalWorkoutSignal(personal)!==false||
    !Array.isArray(observed.snapshot.rows)||!Array.isArray(emptyNativeRows)||emptyNativeRows.length!==2)return false;
 const seed=new Map(emptyNativeRows);
 if(seed.size!==2||!seed.has("bfit-first-pushup-v1")||!seed.has("bfit-first-pullup-v1"))return false;
 const seen=new Set();
 for(const pair of observed.snapshot.rows){
  if(!Array.isArray(pair)||pair.length!==2)return false;
  const [key,value]=pair;
  if(typeof key!=="string"||typeof value!=="string"||seen.has(key))return false;
  seen.add(key);
  if(seed.has(key)){if(value!==seed.get(key))return false;continue;}
  if(personalKeys.has(key)||key.startsWith("bfit-fixture-receipt:"))continue;
  // Nutrition draft safety is not yet independently observed by this gate.
  // Restrict automatic entry to the positively reviewed native/Personal subset.
  // Unknown native state, safety/recovery, or any new namespace is a refusal.
  return false;
 }
 // Both exact native seed rows must be observed, not inferred from absence.
 return [...seed.keys()].every(key=>seen.has(key));
}
export function foregroundEligibility({event,location,visible,ready,enabled,soleWindow,canonicalToday,unchangedEpoch,quietSurface,authorityIdle,timerCheckpointAbsent}={}){
 return event?.event==="foreground"&&event.firstVisit===false&&Number.isSafeInteger(event.nowMs)&&Number.isSafeInteger(event.lastExitMs)&&event.lastExitMs>=0&&event.nowMs-event.lastExitMs>=3600000&&
 validCivilDay(event.localDay)&&validCivilDay(event.lastExitDay)&&directDestinationSignal(location)===false&&
 [visible,ready,enabled,soleWindow,canonicalToday,unchangedEpoch,quietSurface,authorityIdle,timerCheckpointAbsent].every(x=>x===true);
}
// Query only the controlling reviewed worker. No response, mismatched
// controller, unsupported API or timeout is unknown, never all-clear.
export async function readSoleWindowEvidence(serviceWorker,{timeoutMs=1200}={}){
 try{
  const controller=serviceWorker?.controller;
  if(!controller||typeof MessageChannel!=="function"||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>5000)return false;
  const channel=new MessageChannel();
  return await new Promise(resolve=>{
   let done=false;
   const finish=value=>{if(done)return;done=true;clearTimeout(timer);channel.port1.close();resolve(value);};
   const timer=setTimeout(()=>finish(false),timeoutMs);
   channel.port1.onmessage=e=>finish(e.data?.kind==="bfit-entry-window-evidence-v1"&&e.data?.soleWindow===true&&serviceWorker.controller===controller);
   channel.port1.onmessageerror=()=>finish(false);
   try{controller.postMessage({kind:"bfit-entry-window-evidence-v1"},[channel.port2]);}catch{finish(false);}
  });
 }catch{return false;}
}
