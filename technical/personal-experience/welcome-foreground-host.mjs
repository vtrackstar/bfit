// Actual guest-shell foreground adapter. Default-on for the reviewed
// canonical Today surface, with tab-scoped opt-out. No durable activity
// history or changes to guest records. Ambiguous state means no modal.
import {createForegroundWelcome} from "./welcome-foreground.mjs";
import {idleAuthorityEvidence,readSoleWindowEvidence,foregroundEligibility} from "./welcome-idle-evidence.mjs";
const PREF="bfit.entry.foreground.tab.v1",TIMER="personal.quick.timer.tab.v1";
const day=d=>[String(d.getFullYear()).padStart(4,"0"),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
export function mountForegroundEntry({document,screen,eligible,readEpoch,readAuthority,readPersonal,emptyNativeRows,openEntry,closeEntry,modalOpen}){
 const win=document.defaultView;
 let disposed=false,generation=0,lastShellEpoch=readEpoch(),preference=false;
 const pref=document.createElement("details");pref.className="bfit-entry-preference";
 const summary=document.createElement("summary");summary.textContent="Welcome preferences";pref.append(summary);
 const label=document.createElement("label"),toggle=document.createElement("input");
 toggle.type="checkbox";label.append(toggle,document.createTextNode(" Show choices after an hour away"));
 const hint=document.createElement("p");hint.textContent="Applies to this tab when it is safe to interrupt.";
 pref.append(label,hint);
 function readPreference(){try{const v=win.sessionStorage.getItem(PREF);return v===null||v==="on";}catch{return false;}}
 preference=readPreference();toggle.checked=preference;screen.append(pref);
 function epoch(){const next=readEpoch();if(next!==lastShellEpoch){lastShellEpoch=next;generation++;}return generation;}
 const quiet=()=>!disposed&&eligible()===true&&!screen.querySelector(".warning")&&!modalOpen()&&!pref.open;
 const observe=async()=>{
  const started=epoch(),controller=win.navigator.serviceWorker?.controller;
  if(!controller||!quiet()||!readPreference()||document.visibilityState!=="visible")return null;
  let timerCheckpointAbsent=false;
  try{timerCheckpointAbsent=win.sessionStorage.getItem(TIMER)===null;}catch{return null;}
  const observed=await readAuthority(),personal=await readPersonal();
  const soleWindow=await readSoleWindowEvidence(win.navigator.serviceWorker);
  return {location:win.location,visible:document.visibilityState==="visible",ready:eligible()===true,enabled:readPreference(),soleWindow,canonicalToday:true,quietSurface:quiet(),authorityIdle:idleAuthorityEvidence({observed,personal,emptyNativeRows}),timerCheckpointAbsent,epoch:started,revision:observed?.snapshot?.revision,controller:win.navigator.serviceWorker?.controller===controller?controller:null};
 };
 const sample=()=>{const d=new Date();return {nowMs:d.getTime(),localDay:day(d)};};
 const lifecycle=createForegroundWelcome({sample,readEpoch:epoch,readObservation:observe,open:(event,latest)=>{
  // Synchronous final check on the exact visible shell and preference.
  if(!quiet()||!readPreference()||latest.controller!==win.navigator.serviceWorker?.controller||!foregroundEligibility({...latest,event,unchangedEpoch:epoch()===latest.epoch,visible:document.visibilityState==="visible"}))return false;
  return openEntry({event,latest,revalidate:async()=>{
   const next=await observeForChoice();
   return next?.revision===latest.revision&&next.controller===latest.controller&&next.epoch===latest.epoch&&foregroundEligibility({...next,event,unchangedEpoch:epoch()===latest.epoch});
  }});
 },close:closeEntry});
 // Modal is already closed before an intent dispatch; final fresh evidence
 // must be read without requiring its former focus target to stay selected.
 async function observeForChoice(){return observe();}
 function reset(){generation++;lifecycle.invalidate();lifecycle.observe(document.visibilityState);}
 function visibility(){
  const event=lifecycle.observe(document.visibilityState);
  if(event)void lifecycle.foreground(event);
 }
 function interaction(){if(!modalOpen())reset();}
 function change(){
  try{win.sessionStorage.setItem(PREF,toggle.checked?"on":"off");}catch{toggle.checked=false;}
  preference=readPreference();toggle.checked=preference;reset();
 }
 toggle.addEventListener("change",change);
 document.addEventListener("visibilitychange",visibility);
 document.addEventListener("pointerdown",interaction,true);
 document.addEventListener("keydown",interaction,true);
 win.addEventListener("pagehide",reset);
 win.navigator.serviceWorker?.addEventListener("controllerchange",reset);
 lifecycle.observe(document.visibilityState);
 return ()=>{disposed=true;lifecycle.dispose();pref.remove();toggle.removeEventListener("change",change);document.removeEventListener("visibilitychange",visibility);document.removeEventListener("pointerdown",interaction,true);document.removeEventListener("keydown",interaction,true);win.removeEventListener("pagehide",reset);win.navigator.serviceWorker?.removeEventListener("controllerchange",reset);};
}
