// Isolated candidate. Explicit integration signals required; no automatic listeners,
// storage, network, record mutation, or account/session implementation.
import {decideWelcome} from "./welcome-policy.mjs";
export const protectedKeys=Object.freeze(["workout","timer","creator","importReview","nutrition","recovery","settings","otherTab"]);
export function protectedTaskFrom(signals){
 if(!signals||typeof signals!=="object")return undefined;
 // Any known protected activity wins; an all-clear requires an explicit false for every guard.
 if(protectedKeys.some(k=>signals[k]===true))return true;
 return protectedKeys.every(k=>Object.hasOwn(signals,k)&&signals[k]===false)?false:undefined;
}
export function entryDecision(context,signals){
 return decideWelcome({...context,protectedTask:protectedTaskFrom(signals)});
}
// Route intent IDs, not caller-provided URLs. The host must validate and wire
// these to existing routes or actions, never start a session or mutate records.
export const welcomeIntents=Object.freeze(["train","create","import","nutrition","dismiss"]);
export function createWelcomeDialog({document,readContext,readSignals,dispatch}){
 if(typeof readContext!=="function"||typeof readSignals!=="function")throw new TypeError("Explicit welcome host adapters required");
 return createDialog({document,dispatch,readDecision:()=>entryDecision(readContext(),readSignals())});
}
// User-invoked entry is a distinct route choice, never automatic activation.
// Do not manufacture all-clear task evidence for the automatic policy.
export function createManualWelcomeDialog({document,readEligibility,dispatch}){
 if(typeof readEligibility!=="function")throw new TypeError("Explicit manual eligibility required");
 // Manual navigation uses its own explicit eligibility contract rather than fabricating automatic-entry evidence.
 return createDialog({document,dispatch,readDecision:()=>({show:readEligibility()===true,reason:"explicit-manual-choice"})});
}
function createDialog({document,readDecision,dispatch}){
 if(!document?.body||typeof dispatch!=="function")throw new TypeError("Explicit welcome host adapters required");
 // Use the native modal semantics and labelled heading; keep actual navigation in the host.
 const dialog=document.createElement("dialog");
 dialog.className="bfit-entry-candidate";dialog.setAttribute("aria-labelledby","bfit-entry-candidate-heading");
 if(document.getElementById("bfit-entry-candidate-heading"))throw Error("Only one entry dialog allowed");
 const panel=document.createElement("div");panel.className="bfit-entry-panel";
 const make=(tag,copy,cls)=>{const node=document.createElement(tag);node.textContent=copy;if(cls)node.className=cls;return node;};
 const brand=make("p","BFIT · Personal","bfit-entry-brand");
 const heading=make("h1","What would you like to do today?");heading.id="bfit-entry-candidate-heading";heading.tabIndex=-1;
 panel.append(brand,heading,make("p","Choose how you want to get started."));
 const buttons=[["train","Choose or continue a workout"],["create","Build a workout"],["import","Import a program"],["nutrition","Log food"],["dismiss","Not right now · Open app"]];
 let previous=null,scroll=null,openingContext=null,disposed=false;
 // Restore prior focus and scroll when leaving the dialog, if the opener is still mounted.
 function restore(){
  if(previous?.isConnected)previous.focus({preventScroll:true});
  if(scroll)document.defaultView.scrollTo(scroll.x,scroll.y);
  previous=null;scroll=null;openingContext=null;
 }
 function close(){if(dialog.open)dialog.close();restore();}
 function decision(){try{return readDecision();}catch{return {show:false,reason:"adapter-error"};}}
 function select(intent){
  if(!dialog.open||disposed||!welcomeIntents.includes(intent))return false;
  if(intent==="dismiss"){close();return true;}
  // Recheck live guard, not stale open-time evidence. A newly protected task
  // must never be navigated away from.
  // Check that the current decision still allows the same entry reason before dispatching an intent.
  const current=decision();
  if(!current.show||current.reason!==openingContext){close();return false;}
  close();dispatch(intent);return true;
 }
 for(const [intent,label] of buttons){
  const b=make("button",label,intent==="train"?"bfit-entry-primary":intent==="dismiss"?"bfit-entry-dismiss":"bfit-entry-row");
  b.type="button";b.dataset.intent=intent;b.addEventListener("click",()=>select(intent));panel.append(b);
 }
 dialog.append(panel);
 // Keyboard cancellation follows the same close and focus-restoration path as dismissal.
 dialog.addEventListener("cancel",e=>{e.preventDefault();close();});
 document.body.append(dialog);
 function open(){
  if(disposed||dialog.open||typeof dialog.showModal!=="function")return false;
  const result=decision();if(!result.show)return false;
  // Capture the live page position only when the modal is actually eligible to open.
  previous=document.activeElement;scroll={x:document.defaultView.scrollX,y:document.defaultView.scrollY};openingContext=result.reason;
  try{dialog.showModal();heading.focus({preventScroll:true});return true;}catch{restore();return false;}
 }
 return Object.freeze({open,close,select,dispose(){close();disposed=true;dialog.remove();}});
}
