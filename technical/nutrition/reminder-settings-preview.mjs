import {emptyControl,changeControl} from "./reminder-consent-review.mjs";
const $=id=>document.getElementById(id),owner="sample-owner";
let state=emptyControl(owner);
const context={actor:owner,verified:true,fresh:true,accountActive:true,deletionPending:false,permission:"granted",subscriptionActive:true};
function render(){
 $("current").textContent=!state.enabled?"Reminders are off.":state.paused?"Sample reminders are paused.":"Sample reminders are on.";
 $("enable-form").hidden=state.enabled;$("controls").hidden=!state.enabled;$("pause").hidden=state.paused;$("resume").hidden=!state.paused;
 $("consent").checked=false;$("enable").disabled=true;
}
function run(action){
 try{
  const consent=action==="enable"?$("consent").checked:action==="resume";
  state=changeControl(state,owner,state.generation,action,{...context,explicitConsent:consent});render();
  $("status").textContent={enable:"Sample reminders turned on. No notifications will be sent.",pause:"Sample reminders paused.",resume:"Sample reminders resumed.",disable:"Sample reminders turned off. Your habits are unchanged."}[action];
  $(action==="enable"||action==="resume"?"pause":action==="pause"?"resume":"consent").focus();
 }catch{$("status").textContent="Couldn't change the sample setting. Try again.";}
}
$("consent").addEventListener("change",()=>{$("enable").disabled=!$("consent").checked;});
$("enable-form").addEventListener("submit",e=>{e.preventDefault();run("enable");});
for(const a of ["pause","resume","disable"])$(a).addEventListener("click",()=>run(a));
render();
