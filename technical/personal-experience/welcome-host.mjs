// Actual guest shell adapter for explicit entry and the successful fresh-setup continuation.
// Reviewed foreground candidate; cold relaunch remains unadmitted. No record writes,
// account access, session starts, synthetic all-clear signals or new history rules.
import {createManualWelcomeDialog} from "./welcome-dialog.mjs";
import {mountForegroundEntry} from "./welcome-foreground-host.mjs";
import {readPersonalWorkoutSignal,quickTimerCheckpointSignal} from "./welcome-activity.mjs";
import {inspectGuestAuthority} from "../runtime/guest-record-authority.mjs";
import {createPersonalLocalStore} from "../shared/workout-import/personal-store-adapter-candidate.mjs";
// Inject a deliberately read-only store: entry eligibility must never modify training records.
const store=createPersonalLocalStore({inspectAuthority:inspectGuestAuthority,mutateAuthority:()=>{throw Error("Welcome is read-only");}});
export function mountManualWelcome({document,screen,eligible,readEpoch,navigate,notify,openAfterSetup=false,emptyNativeRows=null,foregroundReady=()=>false}){
 if(!screen||typeof eligible!=="function"||typeof readEpoch!=="function"||typeof navigate!=="function"||typeof notify!=="function")return ()=>{};
 const win=document.defaultView;
 const button=document.createElement("button");
 button.type="button";button.className="bfit-manual-entry";button.textContent="Choose what to do today";
 button.dataset.bfitManualEntry="true";
 let disposed=false,pending=false,controller=null,requestEpoch=null,serial=0;
 const modalOpen=()=>Boolean(document.querySelector('dialog.bfit-entry-candidate[open]'));
 // Require the original live screen, visibility and epoch before allowing entry or navigation.
 const current=()=>!disposed&&button.isConnected&&eligible()===true&&document.visibilityState==="visible"&&!screen.querySelector(".warning")&&readEpoch()===requestEpoch;
 // Invalidate pending observations and dispose the modal together; clear the opener's busy state.
 function close(){serial++;controller?.dispose();controller=null;requestEpoch=null;pending=false;button.removeAttribute("aria-busy");}
 function onVisibility(){if(document.visibilityState!=="visible")close();}
 function onPageHide(){close();}
 async function show(){
  if(disposed||pending)return;
  // An existing open dialog prevents concurrent opening requests.
  if(controller&&document.querySelector('dialog.bfit-entry-candidate[open]'))return;
  if(controller)close();
  requestEpoch=readEpoch();if(!current())return;
  // Preserve the explicit opener focus through asynchronous read-only validation.
  button.focus({preventScroll:true});pending=true;button.setAttribute("aria-busy","true");
  const token=++serial;
  const active=await readPersonalWorkoutSignal(store.read,win.indexedDB);
  // Ignore a completed read after disposal or superseding user action.
  if(disposed||token!==serial)return;
  pending=false;button.removeAttribute("aria-busy");
  // Do not steal focus if the user has moved away while validation was pending.
  if(!current()||document.activeElement!==button)return;
  let timer;
  try{timer=quickTimerCheckpointSignal(win.sessionStorage);}catch{timer=undefined;}
  // Protect an active or unknown workout inventory and positive timer evidence from manual entry interruption.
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
 let foregroundCleanup=()=>{};
 if(Array.isArray(emptyNativeRows)){
  foregroundCleanup=mountForegroundEntry({document,screen,eligible:()=>eligible()===true&&foregroundReady()===true,readEpoch,readAuthority:()=>inspectGuestAuthority(win.indexedDB),readPersonal:()=>store.read(win.indexedDB),emptyNativeRows,modalOpen,closeEntry:close,openEntry:({revalidate})=>{
   if(disposed||pending||modalOpen())return false;
   if(controller)close();
   requestEpoch=readEpoch();if(!current())return false;
   // Automatic modal does not steal focus from the prior page until all
   // evidence passes. Dismiss restores the actual prior focus/scroll.
   const openEpoch=requestEpoch;
   controller=createManualWelcomeDialog({document,readEligibility:current,dispatch:intent=>{
    // Dialog closes before dispatch. Do not run a route change until
    // a fresh cross-window and authority read confirms it remains safe.
    const token=++serial;
    void (async()=>{try{
     // Revalidate automatic route choice after the dialog closes; its earlier eligibility is not permission to navigate now.
     if(!await revalidate()||disposed||serial!==token||readEpoch()!==openEpoch||!current()){close();return;}
     const target={create:"./programs.html#create-workout",import:"./import.html",nutrition:"../nutrition/full-session-preview.html"}[intent];
     close();if(intent==="train")void navigate("Train");else if(target)win.location.assign(target);
    }catch{close();}})();
   }});
   if(controller.open())return true;close();return false;
  }});
 }
 button.addEventListener("click",show);
 document.addEventListener("visibilitychange",onVisibility);
 win.addEventListener("pagehide",onPageHide);
 screen.append(button);
 // Fresh setup is a one-shot continuation of the user's explicit successful
 // admission action, not a guessed first visit, reload or inactivity event.
 if(openAfterSetup===true){const setupEpoch=readEpoch();queueMicrotask(()=>{if(!disposed&&readEpoch()===setupEpoch&&eligible()===true&&document.visibilityState==="visible")void show();});}
 // Remove listeners and invalidate pending work when the host screen unmounts.
 return ()=>{disposed=true;foregroundCleanup();close();button.remove();document.removeEventListener("visibilitychange",onVisibility);win.removeEventListener("pagehide",onPageHide);};
}
