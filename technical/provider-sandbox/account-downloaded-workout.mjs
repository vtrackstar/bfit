// Static local-only downloaded-workout screen. No account fetch, no token,
// no server response storage, no automatic synchronization.
import {createAccountComplexOfflineStore,discoverAccountComplexOffline} from "./technical/provider-sandbox/account-complex-offline-store.generated.mjs";
import {renderComplexOffline} from "./technical/advanced-tracking/complex-offline-ui.fixture.mjs";
const status=document.querySelector("#status"),out=document.querySelector("#content"),openButton=document.querySelector("#open"),hideButton=document.querySelector("#hide"),prepareButton=document.querySelector("#prepare");
let store=null,selected=null,visible=false,busy=false,sequence=0;
const el=(tag,text,attributes={})=>{const n=document.createElement(tag);if(text!==null&&text!==undefined)n.textContent=text;for(const [k,v] of Object.entries(attributes))n.setAttribute(k,String(v));return n;};
const button=(label,fn,disabled=false)=>{const n=el("button",label,{type:"button"});n.disabled=!!disabled;n.addEventListener("click",fn);return n;};
const card=label=>{const n=el("section");n.append(el("h2",label));return n;};
function hide(){sequence++;visible=false;store=null;selected=null;out.replaceChildren();hideButton.hidden=true;openButton.disabled=false;status.textContent="Workout hidden on this screen.";}
async function render(){
 const ticket=sequence,s=store;if(!visible||!s)return;
 const envelope=await s.read();
 if(ticket!==sequence||!visible||s!==store)return;
 out.replaceChildren();
 if(!envelope.package){hide();status.textContent="No downloaded workout remains on this device.";return;}
 const p=envelope.package;
 const act=async(fn,success)=>{
  if(busy||!visible||ticket!==sequence)return;
  busy=true;
  try{await fn();if(visible&&ticket===sequence){await render();status.textContent=success;}}
  catch{if(visible&&ticket===sequence){status.textContent="Change not saved. Reopen the workout to review the current records.";}}
  finally{busy=false;}
 };
 renderComplexOffline({envelope,out,el,button,card,act,
  apply:(type,fields)=>s.apply({type,expectedRevision:envelope.revision,packageId:p.packageId,...fields}),
  sync:()=>{throw Error("Online account review required");},reopen:()=>{location.href="../app/account.html";},
  offlineShell:true,selected,onSelect:id=>{if(busy||!visible||ticket!==sequence)return;selected=id;void render().catch(()=>{hide();status.textContent="Saved workout needs review.";});},timerStore:s});
}
openButton.addEventListener("click",async()=>{
 if(busy||visible)return;busy=true;const ticket=++sequence;
 try{const pointer=await discoverAccountComplexOffline();if(ticket!==sequence)return;
  if(!pointer){status.textContent="No workout has been downloaded on this device.";return;}
  store=createAccountComplexOfflineStore(pointer.scope);visible=true;openButton.disabled=true;hideButton.hidden=false;await render();
  if(visible)status.textContent="Saved workout opened. Entries are local until confirmed online.";
 }catch{hide();status.textContent="Saved workout needs review. Pending entries have not been removed.";}
 finally{busy=false;}
});
hideButton.addEventListener("click",hide);
window.addEventListener("pagehide",hide);
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")hide();});
async function ready(){
 const reg=await navigator.serviceWorker.register("./worker.js",{scope:"./",updateViaCache:"none"});
 await navigator.serviceWorker.ready;
 if(!navigator.serviceWorker.controller)await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error("offline control unavailable")),15000);navigator.serviceWorker.addEventListener("controllerchange",()=>{clearTimeout(timer);resolve();},{once:true});if(navigator.serviceWorker.controller){clearTimeout(timer);resolve();}});
 if(!reg.active||!navigator.serviceWorker.controller)throw Error("offline shell unavailable");
}
prepareButton.addEventListener("click",async()=>{
 prepareButton.disabled=true;
 try{await ready();status.textContent="Offline opening prepared on this browser.";}
 catch{status.textContent="Offline opening not verified. Keep your workout and retry online.";}
 finally{prepareButton.disabled=false;}
});
if(navigator.serviceWorker?.controller)status.textContent="Offline opening prepared on this browser.";
