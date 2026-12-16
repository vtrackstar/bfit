import {sources,inspectSafety,reportSafety,returnSafety} from "../runtime/common-safety-actions.mjs";
const select=document.querySelector("#source"),status=document.querySelector("#status"),holds=document.querySelector("#holds"),report=document.querySelector("#report"),scope=document.querySelector("#scope");
const names={"first-push-up":"Your First Push-Up","first-pull-up":"Your First Pull-Up","first-pistol-squat":"Your First Pistol Squat","first-5k":"Your First 5K","build-mobility":"Build Your Mobility","build-conditioning":"Build Your Conditioning","build-glutes":"Build Your Glutes","keep-moving":"Keep Moving 50+","foundation":"Foundation","athleticism":"Athleticism","weekend-warrior":"Weekend Warrior","gamer-fit":"Gamer Fit","run-strong":"Run Strong","conditioning-education":"Conditioning Training","mobility-education":"Mobility","paid-hypertrophy":"Personalized hypertrophy","paid-body-recomposition":"Personalized body recomposition","paid-tracker-preview":"Personalized training tracker"};
for(const id of sources){const o=document.createElement("option");o.value=id;o.textContent=names[id];select.append(o);}
let generation=0,busy=false;
const text=(tag,copy)=>{const e=document.createElement(tag);e.textContent=copy;return e;};
async function refresh(){
 const g=++generation,source=select.value;report.disabled=true;holds.replaceChildren();status.textContent="Checking safety records…";
 const q=await inspectSafety(indexedDB,source);if(g!==generation)return;
 if(!q.ok){status.textContent="Safety records unavailable. Keep training paused. Do not clear browser data.";return;}
 status.textContent=q.blocked?"Training paused — review active concerns.":"No active concern recorded for this guide. This does not confirm readiness to train.";
 report.disabled=busy;
 for(const h of q.active){
  const panel=document.createElement("section");panel.append(text("h2",names[h.source]),text("p",(h.scope==="broad"?"Across training guides":"For this guide")+" · "+h.day));
  if(h.source!==source){panel.append(text("p","Return must be recorded in the originating guide."));holds.append(panel);continue;}
  const a=document.createElement("input"),b=document.createElement("input");a.type=b.type="checkbox";
  const la=text("label"," I consulted a qualified healthcare professional and returning is consistent with their advice."),lb=text("label"," I have no concerning symptoms now.");la.prepend(a);lb.prepend(b);
  const button=text("button","Record return");button.type="button";button.disabled=busy;
  button.onclick=async()=>{if(busy)return;busy=true;button.disabled=true;report.disabled=true;
   const r=await returnSafety(indexedDB,source,h.id,{advice:a.checked,safeNow:b.checked},q.revision);
   busy=false;await refresh();if(!r.ok)status.textContent="Return not recorded. Keep training paused; confirm both statements and review on a later day.";
  };panel.append(la,lb,button);holds.append(panel);
 }
}
select.onchange=()=>{void refresh();};
report.onclick=async()=>{if(busy)return;busy=true;report.disabled=true;const source=select.value;
 const r=await reportSafety(indexedDB,source,scope.value);busy=false;await refresh();
 if(!r.ok)status.textContent="Concern not confirmed saved. Stop affected training and seek appropriate advice.";
};
addEventListener("pageshow",e=>{if(e.persisted)void refresh();});
await refresh();
