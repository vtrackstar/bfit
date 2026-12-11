import {openSampleSession} from "./shared-session.fixture.mjs";
import {day as habitDay} from "./habit-core.mjs";
const $=id=>document.getElementById(id);
if(location.hostname!=="127.0.0.1"||location.protocol!=="http:")$("unavailable").hidden=false;
else{
 const session=openSampleSession("full-fictional-session");
 const date=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
 const frames={diary:$("diary-frame"),habit:$("habit-frame")};
 window.bfitFullSample=Object.freeze({connect(child,domain){
  if(!Object.hasOwn(frames,domain)||frames[domain].contentWindow!==child)return null;
  return Object.freeze({read:()=>session.read(),apply:(expected,revision,command,context)=>{
   const allowed=domain==="diary"?["diary","diary-with-library","save-library","favorite"]:["habit"];
   if(!allowed.includes(command?.type))return {ok:false,error:"wrong-domain"};
   return session.apply(expected,revision,command,{today:date(),catalog:context?.catalog,foodRefs:["sample-rice","sample-chicken","sample-drink","sample-beans"].map(id=>({id,version:"v1"}))});
  }});
 }});
 function summary(){const b=session.read().bundle,d=date();$("food-count").textContent="Food entries today: "+b.nutrition.diary.entries.filter(e=>e.date===d).length;$("habit-count").textContent="Habit check-ins marked done: "+habitDay(b.habits,d).filter(h=>h.status==="done").length;}
 function show(key){
  for(const name of ["diary","habit","summary"]){$(name+"-tab").setAttribute("aria-pressed",String(name===key));if(name==="summary")$("summary").hidden=key!==name;else frames[name].hidden=key!==name;}
  if(key==="summary")summary();else frames[key].contentWindow?.dispatchEvent(new frames[key].contentWindow.Event("bfit-sample-refresh"));
 }
 for(const name of ["diary","habit","summary"])$(name+"-tab").addEventListener("click",()=>show(name));
 $("workspace").hidden=false;frames.diary.src="./diary-preview.html?shared=1";frames.habit.src="./habit-preview.html?shared=1";
}
