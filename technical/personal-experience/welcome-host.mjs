// Actual guest shell adapter for explicit entry and the successful fresh-setup continuation.
// Inactivity/relaunch automatic welcome remains unadmitted. No storage writes, background checks,
// account access, session starts, synthetic all-clear signals or new history rules.
import {createManualWelcomeDialog} from "./welcome-dialog.mjs";
import {readPersonalWorkoutSignal,quickTimerCheckpointSignal} from "./welcome-activity.mjs";
import {inspectGuestAuthority} from "../runtime/guest-record-authority.mjs";
import {createPersonalLocalStore} from "../shared/workout-import/personal-store-adapter-candidate.mjs";
const store=createPersonalLocalStore({inspectAuthority:inspectGuestAuthority,mutateAuthority:()=>{throw Error("Welcome is read-only");}});
export function mountManualWelcome({document,screen,eligible,readEpoch,navigate,notify,openAfterSetup=false}){
 if(!screen||typeof eligible!=="function"||typeof readEpoch!=="function"||typeof navigate!=="function"||typeof notify!=="function")return ()=>{};
 const win=document.defaultView;
 const button=document.createElement("button");
 button.type="button";button.className="bfit-manual-entry";button.textContent="Choose what to do today";
 button.dataset.bfitManualEntry="true";
 let disposed=false,pending=false,controller=null,requestEpoch=null,serial=0;
 const current=()=>!disposed&&button.isConnected&&eligible()===true&&document.visibilityState==="visible"&&!screen.querySelector(".warning")&&readEpoch()===requestEpoch;
 function close(){serial++;controller?.dispose();controller=null;requestEpoch=null;pending=false;button.removeAttribute("aria-busy");}
 function onVisibility(){if(document.visibilityState!=="visible")close();}
 function onPageHide(){close();}
 async function show(){
  if(disposed||pending)return;
  if(controller&&document.querySelector('dialog.bfit-entry-candidate[open]'))return;
  if(controller)close();
  requestEpoch=readEpoch();if(!current())return;
  // Preserve the explicit opener focus through asynchronous read-only validation.
  button.focus({preventScroll:true});pending=true;button.setAttribute("aria-busy","true");
  const token=++serial;
  const active=await readPersonalWorkoutSignal(store.read,win.indexedDB);
  if(disposed||token!==serial)return;
  pending=false;button.removeAttribute("aria-busy");
  if(!current()||document.activeElement!==button)return;
  let timer;
  try{timer=quickTimerCheckpointSignal(win.sessionStorage);}catch{timer=undefined;}
  if(active!==false||timer===true){
   notify("Open Train to continue your workout or timer, or check your saved records.");
   return;
  }
  // Explicit click from a ready Today screen. No claim that absence of a
  // timer checkpoint proves global inactivity; only automatic entry needs
  // cross-document all-clear, and that remains disabled.
  controller=createManualWelcomeDialog({document,readEligibility:current,dispatch:intent=>{
   const target={create:"./programs.html#create-workout",import:"./import.html",nutrition:"../nutrition/full-session-preview.html"}[intent];
   close();
   if(intent==="train")void navigate("Train");else if(target)win.location.assign(target);
  }});
  if(!controller.open())close();
 }
 button.addEventListener("click",show);
 document.addEventListener("visibilitychange",onVisibility);
 win.addEventListener("pagehide",onPageHide);
 screen.append(button);
 // Fresh setup is a one-shot continuation of the user's explicit successful
 // admission action, not a guessed first visit, reload or inactivity event.
 if(openAfterSetup===true){const setupEpoch=readEpoch();queueMicrotask(()=>{if(!disposed&&readEpoch()===setupEpoch&&eligible()===true&&document.visibilityState==="visible")void show();});}
 return ()=>{disposed=true;close();button.remove();document.removeEventListener("visibilitychange",onVisibility);win.removeEventListener("pagehide",onPageHide);};
}
