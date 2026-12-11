import {emptyControl,changeControl} from "./reminder-consent-review.mjs";
import {emptySchedules,changeSchedule} from "./reminder-schedule-review.mjs";
const $=id=>document.getElementById(id),owner="sample-owner";
let state=emptyControl(owner),schedules=emptySchedules(owner);
const context={actor:owner,verified:true,fresh:true,accountActive:true,deletionPending:false,permission:"granted",subscriptionActive:true};
function render(){
 $("current").textContent=!state.enabled?"Reminders are off.":state.paused?"Sample reminders are paused.":"Sample reminders are on.";
 $("enable-form").hidden=state.enabled;$("controls").hidden=!state.enabled;$("pause").hidden=state.paused;$("resume").hidden=!state.paused;
 $("consent").checked=false;$("enable").disabled=true;renderScheduleList();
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
const habits=[{id:"water",title:"Bring water with you",active:true,days:[0,1,2,3,4,5,6]},{id:"meal",title:"Pack a meal or snack",active:true,days:[1,3,5]}];
const weekdays=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const selectedHabit=()=>habits.find(h=>h.id===$("sample-habit").value);
const displayTime=m=>String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0");
function loadSchedule(){
 const h=selectedHabit(),r=schedules.rows.find(x=>x.id===h.id);$("schedule-days").replaceChildren();
 for(const d of h.days){const l=document.createElement("label"),i=document.createElement("input");l.className="check";i.type="checkbox";i.value=String(d);i.checked=r?.days.includes(d)??false;l.append(i,document.createTextNode(weekdays[d]));$("schedule-days").append(l);}
 $("reminder-time").value=r?displayTime(r.minute):"18:00";
 $("off-habit").disabled=!r;
}
function renderScheduleList(){
 const root=$("schedule-list");root.replaceChildren();
 for(const h of habits){const r=schedules.rows.find(x=>x.id===h.id),p=document.createElement("p");p.textContent=h.title+": "+(!r?"No reminder time chosen":r.days.map(d=>weekdays[d]).join(", ")+" at "+displayTime(r.minute)+(!state.enabled?" · Reminders off":state.paused?" · Reminders paused":" · Sample setting"));root.append(p);}
}
$("sample-habit").addEventListener("change",()=>{loadSchedule();$("schedule-status").textContent="";});
$("schedule-form").addEventListener("submit",e=>{e.preventDefault();try{const h=selectedHabit(),days=[...$("schedule-days").querySelectorAll("input:checked")].map(i=>Number(i.value)),time=$("reminder-time").value;if(!/^\d{2}:\d{2}$/.test(time))throw Error("quiet-hours");const [hour,minute]=time.split(":").map(Number);schedules=changeSchedule(schedules,owner,schedules.generation,{type:"set",id:h.id,days,minute:hour*60+minute},h);loadSchedule();renderScheduleList();$("schedule-status").textContent="Sample time saved. "+(!state.enabled?"Reminders are still off.":state.paused?"Reminders are still paused.":"No notification will be sent.");}catch(e){$("schedule-status").textContent=e.message==="practice-days"?"Choose at least one of your practice days.":"Choose a reminder time from 7 AM to before 10 PM.";}});
$("off-habit").addEventListener("click",()=>{const h=selectedHabit();schedules=changeSchedule(schedules,owner,schedules.generation,{type:"off",id:h.id});loadSchedule();renderScheduleList();$("schedule-status").textContent="Sample reminder removed for this habit. Your practice days are unchanged.";$("sample-habit").focus();});
loadSchedule();
render();
