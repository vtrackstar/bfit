// Read-only adapters for the exact guest Personal source contract.
// A missing, malformed, stale, or unavailable signal is never "clear".
export function personalWorkoutSignal(readback){
 if(readback?.status!=="ready"||!Number.isSafeInteger(readback.revision)||readback.revision<0||!Array.isArray(readback.attempts))return undefined;
 // An unfinished attempt is positive protected-work evidence; only validated terminal attempts establish an idle workout inventory.
 if(readback.attempts.some(a=>a?.status==="active"))return true;
 if(!readback.attempts.every(a=>a&&["completed","completed-with-skips"].includes(a.status)))return undefined;
 return false;
}
export async function readPersonalWorkoutSignal(readValidatedStore,idb){
 try{return personalWorkoutSignal(await readValidatedStore(idb));}catch{return undefined;}
}
// Only a positive checkpoint is evidence here. Missing checkpoint does
// not prove all timers are stopped (e.g. live recovery clock or storage failure).
export function quickTimerCheckpointSignal(storage){
 try{const value=storage.getItem("personal.quick.timer.tab.v1");return value===null?undefined:typeof value==="string"?true:undefined;}catch{return undefined;}
}
// Strictly scope automatic entry to the canonical, unlinked shell.
// Every hash/query, subroute, or different origin remains a direct destination.
export function directDestinationSignal(location){
 try{
  if(typeof location?.href!=="string")return undefined;
  const u=new URL(location.href);
  if(u.origin!=="https://bfit-app.trainwithbfit.workers.dev"||u.pathname!=="/bfit/app/app/index.html")return true;
  return Boolean(u.search||u.hash||u.href.endsWith("?")||u.href.endsWith("#"));
 }catch{return undefined;}
}
// Match real local civil day, including leap years; no UTC-day substitution.
export function validCivilDay(day){
 if(typeof day!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(day))return false;
 const [y,m,d]=day.split("-").map(Number);
 if(y<1||m<1||m>12||d<1)return false;
 // Validate the Gregorian calendar rather than accepting any date-shaped string.
 const days=[31,(y%4===0&&(y%100!==0||y%400===0))?29:28,31,30,31,30,31,31,30,31,30,31];
 return d<=days[m-1];
}
export function clockSample(nowMs,localDay){
 return Number.isSafeInteger(nowMs)&&nowMs>=0&&validCivilDay(localDay)?{nowMs,localDay}:null;
}
// Per-document, memory-only visibility observation. No timer reset, storage,
// cross-tab arbitration, navigation, or automatic dialog invocation.
// The host must independently qualify readiness and every task guard.
export function createVisibilityLifecycle(){
 let visibility="unknown",exit=null;
 return Object.freeze({
  observe({visibility:next,nowMs,localDay}={}){
   if(!["visible","hidden"].includes(next)){visibility="unknown";exit=null;return null;}
   // Repeated visibility notifications cannot establish a new exit or return event.
   if(next===visibility)return null;
   const previous=visibility;visibility=next;
   const sample=clockSample(nowMs,localDay);
   // Record exit only after an observed visible document with a valid clock sample.
   if(next==="hidden"){exit=previous==="visible"?sample:null;return null;}
   const prior=exit;exit=null;
   // Require a coherent hidden-to-visible transition and nondecreasing clock before emitting foreground evidence.
   if(previous!=="hidden"||!prior||!sample||sample.nowMs<prior.nowMs)return null;
   return {event:"foreground",firstVisit:false,nowMs:sample.nowMs,localDay:sample.localDay,lastExitMs:prior.nowMs,lastExitDay:prior.localDay};
  },
  invalidate(){visibility="unknown";exit=null;}
 });
}
// First visit requires explicit host evidence; missing local metadata alone
// must not be mistaken for first use. History/reload never launch welcome.
export function launchEvent({navigationType,firstVisit,nowMs,localDay,lastExitMs,lastExitDay}={}){
 // Only an explicitly observed navigation is a cold-launch candidate; missing history or reload is not first-use evidence.
 if(navigationType!=="navigate"||!clockSample(nowMs,localDay))return null;
 if(firstVisit===true&&lastExitMs===null&&lastExitDay===null)return {event:"cold-launch",firstVisit,nowMs,localDay,lastExitMs,lastExitDay};
 if(firstVisit!==false||!clockSample(lastExitMs,lastExitDay)||lastExitMs>nowMs)return null;
 return {event:"cold-launch",firstVisit,nowMs,localDay,lastExitMs,lastExitDay};
}
