// Private intercepted-HTTPS source-review UI; never publish to the legacy website.
import {createLegacyExportReview} from "./legacy-export-review.mjs";
const origin="https://legacy.bfit.invalid",path="/bfit/record-review/index.html";
const el=id=>document.getElementById(id);
const status=el("status"),summary=el("summary"),review=el("review"),consent=el("consent"),download=el("download");
let model=null,observed=null,epoch=0,busy=false;
function reset(message){
 epoch++;observed=null;consent.checked=false;consent.disabled=true;download.disabled=true;
 summary.replaceChildren();status.textContent=message;
}
function ready(){download.disabled=busy||!observed||!consent.checked;}
function invalidate(event){
 if(model?.observe(event).status==="review-required")reset("Saved website records changed. Check them again before downloading.");
}
function line(label,count){const li=document.createElement("li");li.textContent=label+": "+count;summary.append(li);}
if(location.origin!==origin||location.pathname!==path||!isSecureContext){
 reset("This private test is not available here.");review.disabled=true;
}else{
 try{model=createLegacyExportReview(localStorage);}catch{reset("Saved records could not be checked. Keep your original browser data.");review.disabled=true;}
 if(model){
  addEventListener("storage",invalidate);
  addEventListener("pagehide",()=>reset("Check your records again when you return."));
  addEventListener("pageshow",e=>{if(e.persisted)reset("Check your records again when you return.");});
  consent.onchange=ready;
  review.onclick=async()=>{
   if(busy)return;reset("Checking saved records…");const started=epoch;busy=true;review.disabled=true;
   try{
    const result=await model.review();if(started!==epoch)return;
    if(!["export-review-ready","no-supported-records"].includes(result.status)){reset("Records could not be checked. Keep your original browser data.");return;}
    line("Supported training records",result.trainingRows);line("Safety records",result.safetyRows);
    line("Other known website records not included",result.legacyOnlyRows);line("Other records not included",result.otherRows);
    status.textContent=result.status==="export-review-ready"?"Review ready. This file is a copy for review only; it will not let you resume training.":"No supported records found. This does not prove you have no history.";
    if(result.status==="export-review-ready"){observed=result;consent.disabled=false;}
   }catch{reset("Records could not be checked. Keep your original browser data.");}
   finally{busy=false;review.disabled=false;ready();}
  };
  download.onclick=async()=>{
   if(busy||!observed||!consent.checked)return;
   const started=epoch,expected=observed;busy=true;review.disabled=true;consent.disabled=true;ready();
   try{
    const raw=await model.exportReviewed({confirmed:true,review:expected});
    if(started!==epoch)return;
    const url=URL.createObjectURL(new Blob([raw],{type:"application/json"}));
    try{const a=document.createElement("a");a.href=url;a.download="bfit-private-rehearsal-records.json";document.body.append(a);a.click();a.remove();}
    finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
    reset("Download requested. Check the file in your downloads and keep it private. Original records were not changed.");
   }catch{reset("A copy could not be prepared. Check your records again; do not clear your browser data.");}
   finally{busy=false;review.disabled=false;ready();}
  };
 }
}
