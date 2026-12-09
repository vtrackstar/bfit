// Private fixture UI controller: presents only count/status, never raw training
// data or consent bindings. Trusted harness owns review and confirmation.
export function mountNativeAccountConsent({root,requestReview,confirmReview,cancelReview}){
 if(!root||![requestReview,confirmReview,cancelReview].every(f=>typeof f==="function"))throw Error("Fixture view adapters required");
 const find=id=>root.querySelector("#"+id);
 const start=find("nativeReview"),agree=find("nativeAgree"),confirm=find("nativeConfirm"),cancel=find("nativeCancel"),status=find("nativeStatus"),heading=find("nativeHeading");
 let generation=0,ready=false,busy=false;
 function clear(){ready=false;agree.checked=false;agree.disabled=true;confirm.disabled=true;}
 function controls(){start.disabled=busy;cancel.disabled=false;confirm.disabled=busy||!ready||!agree.checked;}
 function announce(message){status.textContent=message;}
 clear();controls();
 start.onclick=async()=>{
  const g=++generation;clear();busy=true;controls();announce("Checking saved training records…");
  try{
   const r=await requestReview();
   if(g!==generation)return;
   if(r?.status!=="preview-ready"||!Number.isSafeInteger(r.recordCount)||r.recordCount<1||r.recordCount>9)throw Error("Review unavailable");
   ready=true;agree.disabled=false;announce(r.recordCount+" programs ready to review. Nothing has been sent.");heading.focus();
  }catch{if(g===generation)announce("Your records need another check. Nothing was transferred.");}
  finally{if(g===generation){busy=false;controls();}}
 };
 agree.onchange=controls;
 confirm.onclick=async()=>{
  if(!ready||busy||!agree.checked)return;
  const g=++generation;clear();busy=true;controls();
  try{const r=await confirmReview(true);if(g===generation)announce(r?.status==="reviewed"?"Review complete. No records were uploaded.":"Your records changed or need another check. Nothing was transferred.");}
  catch{if(g===generation)announce("Your records need another check. Nothing was transferred.");}
  finally{if(g===generation){busy=false;controls();}}
 };
 cancel.onclick=()=>{generation++;clear();busy=false;controls();cancelReview();announce("Review cancelled. Your saved workouts are unchanged.");heading.focus();};
}
