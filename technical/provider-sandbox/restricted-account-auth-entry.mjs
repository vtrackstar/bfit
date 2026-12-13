// Restricted host only. Reuse the existing verified same-origin client.
// No enrollment, provider credentials, automatic uploads or local data clearing.
import {createConnectedAccountClient} from "./connected-account-client.mjs";
const root=document.querySelector("[data-restricted-auth]"),panel=document.querySelector("[data-connected-training]");
const $=s=>root.querySelector(s),form=$("[data-auth-form]"),session=$("[data-auth-session]"),email=$("#restricted-email"),consent=$("[data-auth-consent]"),status=$("[data-auth-status]");
const client=createConnectedAccountClient();
let busy=false,state=null,sequence=0;
const visible=(element,on)=>{element.hidden=!on;element.inert=!on;};
const clearPanel=()=>{visible(panel,false);dispatchEvent(new Event("bfit-restricted-account-changed"));};
function controls(){
 const ok=!busy&&state?.status==="account-state"&&consent.checked;
 for(const b of root.querySelectorAll("[data-auth-operation]")){
  const op=b.dataset.authOperation;
  b.disabled=!ok||(op==="enable-sync"?(state.lifecycle!=="active"||state.enabled):op==="pause"?state.lifecycle!=="active":state.lifecycle!=="paused");
 }
}
function render(result){
 clearPanel();consent.checked=false;
 state=result?.status==="account-state"&&["active","paused"].includes(result.lifecycle)?result:null;
 visible(form,!state);visible(session,!!state);
 $("[data-auth-sync]").textContent=state?(state.lifecycle==="paused"?"Account paused.":state.enabled?"Synchronization setting enabled.":"Synchronization setting disabled."):"";
 status.textContent=state?"Signed in. Review transfers separately.":"No verified account session. Local records are unchanged.";
 visible(panel,!!state);controls();
}
async function run(fn){
 if(busy)return;
 busy=true;const ticket=++sequence;
 for(const b of root.querySelectorAll("button"))b.disabled=true;
 try{await fn(ticket);}catch{if(ticket===sequence){render(null);status.textContent="Account service unavailable. Local records are unchanged.";}}
 finally{busy=false;for(const b of root.querySelectorAll("button"))b.disabled=false;controls();}
}
form.addEventListener("submit",e=>{e.preventDefault();if(!form.reportValidity())return;run(async t=>{
 const address=email.value.trim();email.value="";
 const r=await client.start(address,false);
 if(t===sequence)status.textContent=r.status==="check-email"?"Check your email. Open the sign-in link in this browser.":"Sign-in could not be started.";
});});
const refresh=()=>run(async t=>{clearPanel();const r=await client.status();if(t===sequence)render(r);});
$("[data-auth-refresh]").onclick=refresh;
consent.onchange=controls;
for(const b of root.querySelectorAll("[data-auth-operation]"))b.onclick=()=>{
 if(!state||!consent.checked||busy||b.disabled)return;
 const previous=state,op=b.dataset.authOperation;consent.checked=false;
 run(async t=>{clearPanel();const r=await client.change(op,previous,true);if(t!==sequence)return;render(r);if(!state)status.textContent="Change could not be verified. Check account status before retrying.";});
};
$("[data-auth-logout]").onclick=()=>run(async t=>{
 clearPanel();const r=await client.logout();if(t!==sequence)return;
 render(null);status.textContent=r.status==="signed-out"?"Signed out. Local records are unchanged.":"Sign-out could not be confirmed. Do not assume the session ended.";
});
addEventListener("pagehide",()=>{sequence++;email.value="";clearPanel();visible(session,false);state=null;});
addEventListener("pageshow",e=>{if(e.persisted)refresh();});
refresh();
