// Private account page. Explicit reads only, with no local import or caching.
import {readCustomerReceiptScope,createCustomerReceiptOutbox,recoverCustomerReceipt,reconcileCustomerReceipt,readCurrentCustomerTraining} from "../provider-sandbox/customer-browser-receipt-outbox-candidate.mjs";
const root=document.querySelector("[data-connected-training]");
const message=root.querySelector('[role="status"]'),buttons=[...root.querySelectorAll("button")];
let generation=0,busy=false;
function clear(){
 generation++;
 message.textContent="";
}
addEventListener("pagehide",clear);
addEventListener("offline",clear);
document.addEventListener("visibilitychange",clear);
const channel=typeof BroadcastChannel==="function"?new BroadcastChannel("bfit-account-view"):null;
channel?.addEventListener("message",clear);
async function review(action){
 if(busy||document.hidden||!navigator.onLine)return;
 const ticket=++generation;
 const active=()=>generation===ticket&&!document.hidden&&navigator.onLine;
 const fetcher=(...args)=>{if(!active())throw Error("review closed");return fetch(...args);};
 busy=true;
 buttons.forEach(b=>b.disabled=true);
 message.textContent="Checking your account…";
 try{
  const readScope=()=>readCustomerReceiptScope({fetcher});
  const scope=await readScope();
  if(!scope||!active())throw Error();
  const outbox=createCustomerReceiptOutbox(scope);
  let summary;
  if(action==="history"){
   const result=await readCurrentCustomerTraining({scope,explicit:true,fetcher});
   if(!result)throw Error();
   summary="Current account revision "+result.revision+". Workout records: "+result.workouts+". Food diary entries: "+result.entries+". Your device records are unchanged.";
  }else{
   const receipt=await recoverCustomerReceipt({outbox,scope,readScope,fetcher});
   if(receipt.status!=="receipt-verified"||!active())throw Error();
   const match=await reconcileCustomerReceipt({outbox,scope,explicit:true,fetcher});
   if(match.status!=="receipt-reconciled")throw Error();
   summary="Your interrupted save matches the current account records. Nothing was sent again.";
  }
  if(active()&&outbox.matchesScope(await readScope())&&active())message.textContent=summary;
  else throw Error();
 }catch{
  if(active())message.textContent="We couldn’t verify your account records. Keep your local copy and check again before saving.";
 }finally{
  busy=false;
  buttons.forEach(b=>b.disabled=false);
 }
}
for(const button of buttons)button.addEventListener("click",()=>review(button.dataset.action));
