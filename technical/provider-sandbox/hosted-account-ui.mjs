import {createHostedAccountClient} from "./hosted-account-client.mjs";
const $=id=>document.getElementById(id),client=createHostedAccountClient();
let connected=false,signed=false,busy=false,state=null,blocked=false;
const buttons=["signin","connect","inspect","enable","pause","resume","history","export","signout"];
function render(){
 $("login").hidden=signed||blocked;$("connection").hidden=!signed;
 $("connect").hidden=connected;$("inspect").hidden=!connected;$("controls").hidden=!connected;
 $("accountState").textContent=!connected?"Not connected":!state?"Account status needs review":state.lifecycle==="paused"?"Account paused":state.enabled?"Synchronization enabled":"Synchronization disabled";
 for(const id of buttons)$(id).disabled=busy;
 const consent=$("consent").checked&&!busy&&!!state;
 $("enable").disabled=!consent||state.lifecycle!=="active"||state.enabled;
 $("pause").disabled=!consent||state.lifecycle!=="active";
 $("resume").disabled=!consent||state.lifecycle!=="paused";
 $("history").disabled=busy||!state?.enabled;
 $("export").disabled=busy||!$("exportConsent").checked||!state||!["active","paused"].includes(state.lifecycle);
 $("signin").disabled=busy||blocked;
}
async function run(fn){if(busy)return;busy=true;render();try{await fn();}catch{state=null;$("status").textContent="Account request needs review. Check the account status before retrying.";}finally{busy=false;render();}}
function apply(r,msg){if(r.status==="account-state"){state=r;$("status").textContent=msg;}else{state=null;$("status").textContent="Account request needs review. Check the account status before retrying.";} $("consent").checked=false;$("exportConsent").checked=false;}
$("login").addEventListener("submit",e=>{e.preventDefault();run(async()=>{
 const email=$("email").value,password=$("password").value;$("email").value=$("password").value="";
 const r=await client.signIn(email,password);
 signed=r.status==="signed-in";blocked=r.status==="logout-unconfirmed";
 $("status").textContent=signed?"Signed in. Connect your BFit account to continue.":blocked?"Sign-out could not be verified. Review the test account sessions before trying again.":"Sign-in could not be verified. Guest training is still available.";
});});
$("connect").onclick=()=>run(async()=>{const r=await client.connect(true);connected=r.status==="account-state";apply(r,"Account connected. No records uploaded.");});
$("inspect").onclick=()=>run(async()=>apply(await client.inspect(),"Account status checked."));
$("consent").onchange=render;
for(const [id,op] of [["enable","enable-sync"],["pause","pause"],["resume","resume"]]){
 $(id).onclick=()=>run(async()=>apply(await client.change(op,$("consent").checked),"Synchronization settings updated. No device records changed."));
}
$("history").onclick=()=>run(async()=>{const r=await client.readHistory();
 $("status").textContent=r.status==="history-checked"?"Saved history checked: "+r.recordCount+" program records, revision "+r.revision+". No device records restored.":r.status==="no-history"?"No saved account history.":"History could not be checked. Check the account status before retrying.";
 if(r.status==="review-required")state=null;
});
$("exportConsent").onchange=render;
$("export").onclick=()=>run(async()=>{
 const explicit=$("exportConsent").checked;$("exportConsent").checked=false;
 const r=await client.exportHistory(explicit);
 if(r.status==="export-ready"){
  const url=URL.createObjectURL(new Blob([JSON.stringify(r.data,null,2)],{type:"application/json"}));
  const a=document.createElement("a");a.href=url;a.download="bfit-training-history.json";document.body.append(a);a.click();a.remove();URL.revokeObjectURL(url);
  $("status").textContent="Training history download requested. No device training records changed.";
 }else if(r.status==="no-history")$("status").textContent="No saved account history to download.";
 else{state=null;$("status").textContent="Download needs review. Check account status before retrying.";}
});
$("signout").onclick=()=>run(async()=>{const r=await client.signOut();signed=connected=false;state=null;blocked=r.status!=="signed-out";$("consent").checked=false;$("exportConsent").checked=false;$("status").textContent=blocked?"Sign-out could not be verified. Review test account sessions.":"Signed out. Guest training remains available.";});
window.addEventListener("pagehide",()=>{$("email").value=$("password").value="";client.forget();});
render();
