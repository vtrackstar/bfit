// Private account page. Explicit reads only, with no local import or caching.
import {readCustomerReceiptScope,createCustomerReceiptOutbox,recoverCustomerReceipt,reconcileCustomerReceipt,readCurrentCustomerTraining} from "../provider-sandbox/customer-browser-receipt-outbox-candidate.mjs";
const root=document.querySelector("[data-connected-training]");
const message=root.querySelector('[role="status"]'),buttons=[...root.querySelectorAll("button")];
const results=document.createElement("div");
root.append(results);
const programs=new Map([
 ["bfit-first-pushup-v1","Your First Push-Up"],["bfit-first-pullup-v1","Your First Pull-Up"],
 ["bfit-first-pistol-squat-v1","Your First Pistol Squat"],["bfit-first-5k-dev-v1","Your First 5K"],
 ["bfit-glutes-v1","Build Your Glutes"],["bfit-mobility-draft-v1","Mobility draft"],
 ["bfit.conditioning.public.v1","Conditioning"],["bfit-50plus-v1","50+"],["bfit-weekend-warrior-v1","Weekend Warrior"]
]);
function showRecords(records){
 function list(title,items){
  if(!items.length)return;
  const heading=document.createElement("h3"),ul=document.createElement("ul");
  heading.textContent=title;
  for(const text of items){
   const li=document.createElement("li");
   li.textContent=text;
   ul.append(li);
  }
  results.append(heading,ul);
 }
 list("Programs with saved records",records.keys.map(key=>programs.get(key)??"Training record"));
 list("Recent food entries",records.recent.map(row=>[row.date,row.meal,row.name,row.portion].filter(Boolean).join(" · ")));
}
let generation=0,busy=false;
function clear(){
 generation++;
 message.textContent="";results.replaceChildren();
}
addEventListener("pagehide",clear);
addEventListener("offline",clear);
document.addEventListener("visibilitychange",clear);
const channel=typeof BroadcastChannel==="function"?new BroadcastChannel("bfit-account-review-change-v1"):null;
channel?.addEventListener("message",clear);
async function review(action){
 if(busy||document.hidden||!navigator.onLine)return;
 clear();
 const ticket=generation;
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
  let summary,records;
  if(action==="history"){
   const result=await readCurrentCustomerTraining({scope,explicit:true,fetcher});
   if(!result)throw Error();
   records=result;
   summary="Account revision "+result.revision+" contains "+result.workouts+" workout records and "+result.entries+" food diary entries. Your device records are unchanged.";
  }else{
   const receipt=await recoverCustomerReceipt({outbox,scope,readScope,fetcher});
   if(receipt.status!=="receipt-verified"||!active())throw Error();
   const match=await reconcileCustomerReceipt({outbox,scope,explicit:true,fetcher});
   if(match.status!=="receipt-reconciled")throw Error();
   summary="Your interrupted save matches the current account records. Nothing was sent again.";
  }
  if(!active()||!outbox.matchesScope(await readScope())||!active())throw Error();
  if(records)showRecords(records);
  message.textContent=summary;
 }catch{
  if(active())message.textContent="We couldn’t verify your account records. Keep your local copy and check again before saving.";
 }finally{
  busy=false;
  buttons.forEach(b=>b.disabled=false);
 }
}
for(const button of buttons)button.addEventListener("click",()=>review(button.dataset.action));
