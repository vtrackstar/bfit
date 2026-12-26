// Isolated candidate. Explicit integration signals required; no automatic listeners,
// storage, network, record mutation, or account/session implementation.
import {decideWelcome} from "./welcome-policy.mjs";
export const protectedKeys=Object.freeze(["workout","timer","creator","importReview","nutrition","recovery","settings","otherTab"]);
export function protectedTaskFrom(signals){
 if(!signals||typeof signals!=="object")return undefined;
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
 return createDialog({document,dispatch,readDecision:()=>({show:readEligibility()===true,reason:"explicit-manual-choice"})});
}
function createDialog({document,readDecision,dispatch}){
 if(!document?.body||typeof dispatch!=="function")throw new TypeError("Explicit welcome host adapters required");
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
  const current=decision();
  if(!current.show||current.reason!==openingContext){close();return false;}
  close();dispatch(intent);return true;
 }
 for(const [intent,label] of buttons){
  const b=make("button",label,intent==="train"?"bfit-entry-primary":intent==="dismiss"?"bfit-entry-dismiss":"bfit-entry-row");
  b.type="button";b.dataset.intent=intent;b.addEventListener("click",()=>select(intent));panel.append(b);
 }
 dialog.append(panel);
 dialog.addEventListener("cancel",e=>{e.preventDefault();close();});
 document.body.append(dialog);
 function open(){
  if(disposed||dialog.open||typeof dialog.showModal!=="function")return false;
  const result=decision();if(!result.show)return false;
  previous=document.activeElement;scroll={x:document.defaultView.scrollX,y:document.defaultView.scrollY};openingContext=result.reason;
  try{dialog.showModal();heading.focus({preventScroll:true});return true;}catch{restore();return false;}
 }
 return Object.freeze({open,close,select,dispose(){close();disposed=true;dialog.remove();}});
}
