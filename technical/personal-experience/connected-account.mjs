// All account and billing state comes from server observations. No
// membership or sync state is fabricated or stored in the browser.
const $=id=>document.getElementById(id),notice=t=>$("status").textContent=t;
let busy=false,devicePanel=null;
const call=(path,body)=>fetch("/bfit/api/"+path,{method:"POST",credentials:"same-origin",cache:"no-store",...(body===undefined?{}:{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})});
const history=(action,args={})=>call("connected-history",{action,args});
const json=async r=>{if(!r.ok)throw Error("Request unavailable");return r.json();};
async function refresh(){
 devicePanel?.reset();$("device-sync").hidden=true;
 $("login").hidden=true;$("registration").hidden=true;$("identity").hidden=true;$("download-controls").hidden=true;$("checkout").hidden=true;$("portal").hidden=true;
 $("membership-state").textContent="Membership unavailable.";$("history-summary").textContent="Sign in to view your imported history.";
 try{
  if(document.visibilityState==="visible"&&navigator.onLine!==false){
   // The server owns the browser/session cookie binding. A guest has no
   // session to renew; an older host may not mount this route yet.
   try{await call("customer-auth/renew");}catch{}
  }
  const v=await json(await fetch("/bfit/api/connected-account",{credentials:"same-origin",cache:"no-store"}));
  if(v.status==="guest"){$("login").hidden=false;$("registration").hidden=v.enrollmentAvailable!==true;notice("You're using BFIT as a guest.");$("membership-state").textContent="Sign in to check connected membership.";return;}
  if(v.status!=="account-ready")throw Error("Account unavailable");
  $("identity").hidden=false;$("identity-state").textContent=v.lifecycle==="active"?"Signed in":"Account paused";
  $("device-sync").hidden=v.lifecycle!=="active";
  notice("Account connected.");$("membership-state").textContent=v.membership==="active-plus"?"Personal Plus active":v.membership==="active-coaching"?"Plus included with coaching":v.membership==="free"?"Free membership":"Membership could not be verified.";
  $("checkout").hidden=v.checkoutAvailable!==true;$("portal").hidden=v.portalAvailable!==true;$("download-controls").hidden=v.reportsAvailable!==true;
  try{const h=await json(await history("summary"));if(h.status==="history-ready")$("history-summary").textContent=h.progress.sessions+" imported workouts · "+h.progress.recordedDays+" training days · "+h.progress.results+" recorded results";}catch{$("history-summary").textContent="Connected history is unavailable.";}
 }catch{notice("Connected account unavailable. You can still use BFIT locally.");}
}
$("signin").onsubmit=async e=>{e.preventDefault();if(busy)return;const kind=e.submitter?.value==="first-enrollment"?"first-enrollment":"established-sign-in";if(kind==="first-enrollment"&&$("registration").hidden)return;busy=true;try{const b=await call("customer-auth/browser");if(![204,409].includes(b.status))throw Error("Browser setup unavailable");const r=await call("customer-auth/start",{email:$("email").value.trim(),explicit:true,kind});if(r.status!==202)throw Error("Sign-in unavailable");notice(kind==="first-enrollment"?"If registration is available, an email link will arrive. Open it in this browser to finish creating your account.":"If the account is eligible, a sign-in link will arrive by email.");}catch{notice("Could not start sign-in. Try again when connected.");}finally{busy=false;}};
$("logout").onclick=async()=>{if(busy)return;busy=true;try{const r=await call("customer-auth/logout");if(![202,204].includes(r.status))throw Error("Sign-out unavailable");await refresh();if(r.status===202)notice("Signed out here; remote session retirement still needs review.");}catch{notice("Could not verify sign-out.");}finally{busy=false;}};
const today=new Date();$("report-day").value=[today.getFullYear(),String(today.getMonth()+1).padStart(2,"0"),String(today.getDate()).padStart(2,"0")].join("-");
async function download(format){if(busy)return;busy=true;try{const day=$("report-day").value;if(!day)throw Error("Choose report date");const r=await history("report",{format,endDay:day});if(!r.ok)throw Error("Report unavailable");const type=format==="pdf"?"application/pdf":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";if(r.headers.get("content-type")!==type)throw Error("Invalid report");const blob=await r.blob();if(!blob.size||blob.size>20000000)throw Error("Invalid report");const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="bfit-training-review-"+day+"."+format;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);notice("Report downloaded.");}catch{notice("Report unavailable. Review membership and try again.");}finally{busy=false;}}
$("pdf").onclick=()=>void download("pdf");$("xlsx").onclick=()=>void download("xlsx");
async function commercial(action){if(busy)return;busy=true;try{const v=await json(await call("connected-billing",{action}));const url=new URL(v.url);if(url.protocol!=="https:"||!["checkout.stripe.com","billing.stripe.com"].includes(url.hostname))throw Error("Invalid provider destination");location.assign(url.href);}catch{notice("Subscription service unavailable.");}finally{busy=false;}}
$("device-open").onclick=async()=>{if(busy)return;busy=true;try{const m=await import("./connected-device-panel.mjs");devicePanel??=m.mountConnectedDevicePanel();await devicePanel.open();}catch{$("device-status").textContent="Device sync is unavailable. Local records are unchanged.";}finally{busy=false;}};
$("checkout").onclick=()=>void commercial("checkout");$("portal").onclick=()=>void commercial("portal");void refresh();
