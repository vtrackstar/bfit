// Network-only management rehearsal outside training worker scope.
// No personal storage access, auto-registration, deletion or force activation.
const scope="/bfit/app-rehearsal/",script=scope+"training-worker-diagnostic.js";
const el=id=>document.getElementById(id),status=el("status"),details=el("details"),download=el("download"),check=el("check"),update=el("update"),cancel=el("cancel"),working=el("working"),open=el("open");
const mb=n=>(n/1000000).toFixed(2)+" MB";
let busy=false,available=false,reg=null,initialInstall=false,cancelPending=false,cancelledCache=null,cancelResponse=null;
function controls(){download.disabled=busy||!available||!!reg?.active||!!reg?.installing||!!reg?.waiting;check.disabled=busy||!available||!reg?.active;update.disabled=busy||!available||!reg?.active||!!reg?.waiting||!!reg?.installing;working.hidden=!busy;cancel.hidden=!initialInstall;cancel.disabled=!initialInstall||!busy||cancelPending||!reg?.installing||!!reg.active||!!reg.waiting;}
function ask(w,verify=false,kind="bfit-diagnostic-download-status"){return new Promise((resolve,reject)=>{
 const channel=new MessageChannel();let timer=setTimeout(()=>{channel.port1.close();reject(Error("Download status unavailable"));},30000);
 channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data);};
 w.postMessage({kind,verify},[channel.port2]);
});}
async function refresh({verify=false}={}){
 reg=await navigator.serviceWorker.getRegistration(scope);
 open.hidden=true;
 if(reg?.installing){status.textContent="Download in progress. Keep the connection available.";return;}
 if(reg?.waiting){status.textContent="Update downloaded. Finish and save any workout, then close all training tabs before reopening.";return;}
 if(!reg?.active){status.textContent="Training is not downloaded on this device.";return;}
 const info=await ask(reg.active,verify);
 if(info.complete!==true){status.textContent="Saved download needs attention. Reconnect and check your download; your training records are separate.";return;}
 status.textContent=verify?"Saved download verified.":"Saved download found. Use Check saved download to verify its files.";
 details.textContent=info.files+" saved files · "+mb(info.bytes)+" of application content. Not total browser storage.";
 open.hidden=false;
}
async function run(fn){if(busy||!available)return;busy=true;controls();try{await fn();}catch{status.textContent="Download could not be confirmed. Keep your saved records and try again when connected.";try{if(cancelResponse)await cancelResponse.catch(()=>{});reg=await navigator.serviceWorker.getRegistration(scope);if(cancelledCache&&!reg?.active&&!reg?.installing&&!reg?.waiting&&!await caches.has(cancelledCache))status.textContent="Download cancelled. No verified training download was installed.";}catch{}}finally{busy=false;initialInstall=false;cancelPending=false;cancelledCache=null;cancelResponse=null;controls();}}
function observe(registration,{initial=false}={}){return new Promise((resolve,reject)=>{
 let w=null,timer=setTimeout(()=>finish(Error("Download status timeout")),45000);
 function finish(error,value){clearTimeout(timer);registration.removeEventListener("updatefound",track);w?.removeEventListener("statechange",state);error?reject(error):resolve(value);}
 function state(){if(!w)return;if(w.state==="redundant")finish(Error("Download not verified"));else if(w.state==="activated"||(!initial&&w.state==="installed"))finish(null,w.state);}
 function track(){const next=registration.installing||registration.waiting||(initial?registration.active:null);controls();if(!next)return;if(w!==next){w?.removeEventListener("statechange",state);w=next;w.addEventListener("statechange",state);}state();}
 registration.addEventListener("updatefound",track);track();if(!w&&registration.active?.state==="activated")finish(null,"activated");
});}
download.onclick=()=>run(async()=>{
 initialInstall=true;controls();status.textContent="Downloading and checking required files…";reg=await navigator.serviceWorker.register(script,{scope});controls();await observe(reg,{initial:true});
 await refresh({verify:true});
});
cancel.onclick=async()=>{
 if(cancel.disabled||!reg?.installing||reg.active||reg.waiting)return;
 cancelPending=true;controls();
 try{
  cancelResponse=ask(reg.installing,false,"bfit-diagnostic-cancel-initial-install");const result=await cancelResponse;
  if(result.accepted===true&&/^bfit-training-diagnostic-[a-f0-9]{64}$/.test(result.cacheName)){
   cancelledCache=result.cacheName;status.textContent="Cancellation requested. Checking that the partial download is removed…";
  }else status.textContent="The download can no longer be cancelled. Check the final result.";
 }catch{status.textContent="Cancellation could not be confirmed. Check the final download result.";}
 finally{cancelPending=false;controls();}
};
check.onclick=()=>run(()=>refresh({verify:true}));
update.onclick=()=>run(async()=>{
 status.textContent="Checking for an update…";
 await reg.update();if(reg.installing||reg.waiting)await observe(reg);
 await refresh({verify:true});
});
async function init(){
 try{
  if(location.hostname!=="127.0.0.1"||!isSecureContext||!navigator.serviceWorker||!globalThis.caches)throw Error("Unsupported diagnostic environment");
  const response=await fetch("/diagnostic-download-info.json",{cache:"no-store"});if(!response.ok)throw Error("Size unavailable");
  const info=await response.json();if(info.releaseAdmission!==false||!Number.isSafeInteger(info.bytes)||info.bytes<=0||!Number.isSafeInteger(info.files))throw Error("Invalid download info");
  el("size").textContent=mb(info.bytes)+" application files ("+info.files+" files). Actual storage and network use may differ.";
  if(navigator.storage?.estimate){try{const s=await navigator.storage.estimate();if(Number.isFinite(s.usage)&&Number.isFinite(s.quota))el("storage").textContent="Browser estimates "+mb(s.usage)+" used of "+mb(s.quota)+" available quota for this origin. This is not guaranteed free disk space.";}catch{}}
  available=true;await refresh();
 }catch{status.textContent="Download management is unavailable. Reconnect in a supported browser. Existing records have not been changed.";}finally{controls();}
}
void init();
