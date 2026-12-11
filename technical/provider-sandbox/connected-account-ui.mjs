import {createConnectedAccountClient} from "./connected-account-client.mjs";
const client=createConnectedAccountClient(),$=id=>document.getElementById(id);
let busy=false,state=null;
function buttons(){const ok=!busy&&state?.status==="account-state"&&$("consent").checked;$("enable").disabled=!ok||state.lifecycle!=="active"||state.enabled;$("pause").disabled=!ok||state.lifecycle!=="active";$("resume").disabled=!ok||state.lifecycle!=="paused";}
async function run(fn){if(busy)return;busy=true;for(const b of document.querySelectorAll("button"))b.disabled=true;try{await fn();}catch{$("status").textContent="Account service unavailable. Your local records have not changed.";}finally{busy=false;for(const b of document.querySelectorAll("button"))b.disabled=false;buttons();}}
function render(r){state=r.status==="account-state"?r:null;$("consent").checked=false;const active=!!state;$("account").hidden=!active;$("auth").hidden=active;$("status").textContent=active?"Signed in.":"Account not verified. You can still use local training and nutrition.";$("sync").textContent=active?(r.enabled?"Training synchronization is enabled in account settings.":"Training synchronization is disabled."):"";}
$("auth").addEventListener("submit",e=>{e.preventDefault();const create=e.submitter?.value==="create",email=$("email").value.trim();run(async()=>{const r=await client.start(email,create);$("email").value="";$("status").textContent=r.status==="check-email"?"Check your email. Open the link in this browser.":"Could not start sign-in. Try again later.";});});
$("consent").onchange=buttons;
for(const [id,op] of [["enable","enable-sync"],["pause","pause"],["resume","resume"]])$(id).onclick=()=>{if(!state||!$("consent").checked)return;const before=state;$("consent").checked=false;run(async()=>{const r=await client.change(op,before,true);render(r);$("status").textContent=r.status==="account-state"?"Account settings verified. Local records unchanged.":"Change could not be verified. Check account status before retrying.";});};
$("refresh").onclick=()=>run(async()=>render(await client.status()));
$("logout").onclick=()=>run(async()=>{const r=await client.logout();render({status:"unavailable"});$("status").textContent=r.status==="signed-out"?"Signed out. Local records are unchanged.":"Sign-out could not be confirmed. Do not assume your account session has ended.";});
window.addEventListener("pagehide",()=>{$("email").value="";});
run(async()=>render(await client.status()));
