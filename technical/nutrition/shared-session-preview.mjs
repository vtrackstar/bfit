import {openSampleSession} from "./shared-session.fixture.mjs";
import {note} from "./nutrition-core.mjs";
import {day as habitDay} from "./habit-core.mjs";
import {history} from "./diary-history.mjs";
const $=id=>document.getElementById(id),owner="combined-sample",today="2026-12-11";
const session=openSampleSession(owner);
const t={id:"nutrition-sample",version:2,reminderCategory:"nutrition",title:"Pack a meal or snack",action:"Choose something you can safely take with you.",why:"Having food available can make a busy day easier.",cue:"When packing your bag.",easier:"Choose one food you have.",next:"Try again if useful."};
const ctx={today,catalog:[t]};let seq=0;
const status=s=>{$("status").textContent=s;};
const button=(title,fn)=>{const b=document.createElement("button");b.type="button";b.textContent=title;b.addEventListener("click",fn);return b;};
function commit(command,message){const v=session.read();const r=session.apply(v.sharedRevision,v.bundle.revision,command,ctx);if(!r.ok){status("Couldn't complete that action. Your previous sample entries are unchanged.");return false;}render();status(message);return true;}
function render(){
 const b=session.read().bundle,rows=$("food-rows");rows.replaceChildren();
 for(const entry of b.nutrition.diary.entries){const p=document.createElement("p");p.textContent=entry.meal+": "+entry.item.text;rows.append(p,button("Remove "+entry.item.text,()=>commit({type:"diary",action:{type:"delete",id:entry.id}},"Sample food removed.")));}
 const habits=habitDay(b.habits,today),hr=$("habit-rows");hr.replaceChildren();$("choose").hidden=b.habits.habits.length>0;
 for(const h of habits){const p=document.createElement("p");p.textContent=h.template.title+" — "+(h.status==="done"?"Done":h.status==="skip"?"Skipped":"Not recorded");hr.append(p);
 for(const [label,value] of [["Mark done","done"],["Skip today","skip"],["Clear check-in","clear"]])hr.append(button(label,()=>commit({type:"habit",action:{type:"record",id:h.id,date:today,status:value}},"Sample check-in updated.")));}
 const h=history(b.nutrition.diary,today,today,1);
 $("summary-food").textContent="Food entries today: "+h.rows[0].entryCount;
 $("summary-habit").textContent="Habit check-ins marked done: "+habits.filter(h=>h.status==="done").length;
}
function show(name){for(const key of ["food","habit","history"]){$(key).hidden=key!==name;$(key+"-tab").setAttribute("aria-pressed",String(key===name));}status("");}
for(const name of ["food","habit","history"])$(name+"-tab").addEventListener("click",()=>show(name));
$("food-form").addEventListener("submit",e=>{e.preventDefault();try{const item=note($("food-name").value);if(commit({type:"diary",action:{type:"add",entry:{id:"sample-"+(++seq),date:today,meal:$("meal").value,item}}},"Food added to this sample."))$("food-name").value="";}catch{status("Enter a food or meal name.");}});
$("choose").addEventListener("click",()=>commit({type:"habit",action:{type:"choose",id:"sample-habit",templateId:t.id,version:t.version,schedule:{days:[5],remind:false}}},"Sample habit added for today."));
$("habit-why").textContent=t.why;$("habit-action").textContent=t.title+": "+t.action;
render();
