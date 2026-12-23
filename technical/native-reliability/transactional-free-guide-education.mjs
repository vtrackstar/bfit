// Private canonical guide copy; existing education and original safety rule engine retained.
import {inspectSafety,reportSafety,returnSafety,sources} from "../runtime/common-safety-actions.mjs";
const script=document.querySelector('script[data-bfit-transactional-safety]'),source=script?.dataset.safetySource,host=document.getElementById("manual-safety"),notes=[...document.querySelectorAll("[data-example-safety-note]")],print=document.querySelector("[data-print-guide]");
const make=(tag,copy)=>{const x=document.createElement(tag);if(copy)x.textContent=copy;return x;};
let epoch=0,busy=false,failed=false;
function mark(paused){document.documentElement.dataset.exampleSafety=paused?"paused":"ready";for(const n of notes)n.textContent=paused?"Training is paused. Read this example only; do not follow it until an appropriate return is recorded. Review the safety section.":"Review the safety guidance before training. Stop if you have pain or uncertain symptoms. This example is not individual medical clearance.";if(print)print.disabled=paused;const link=document.getElementById("book-safety-link");if(link)link.textContent=paused?"Safety (paused)":"Safety";const directoryLink=document.querySelector("[data-book-safety-directory]");if(directoryLink)directoryLink.textContent=paused?"Safety guidance — training paused":"Safety guidance";}
mark(true);
async function render(message=""){
 const g=++epoch;mark(true);
 if(!host||!sources.includes(source))return;
 const q=await inspectSafety(indexedDB,source);if(g!==epoch)return;
 host.replaceChildren(make("h3",q.ok&&!q.blocked&&!failed?"Before and during your workout":"Training paused for safety"),make("p",globalThis.BFitManualSafety.COPY));
 const status=make("p",message||(q.ok?"Review recorded concerns before training.":"Safety records unavailable. Do not start training; you may continue reading."));status.setAttribute("role","status");host.append(status);
 if(!q.ok)return;
 mark(q.blocked||failed||busy);
 for(const h of q.active){
  host.append(make("p",h.source===source?"An active concern from this guide remains.":"A concern from another guide remains active. Return must be recorded for its originating source."));
  if(h.source!==source)continue;
  const a=make("input"),b=make("input");a.type=b.type="checkbox";
  const la=make("label"," I consulted a qualified healthcare professional and returning is consistent with their advice."),lb=make("label"," I have no concerning symptoms now.");la.prepend(a);lb.prepend(b);
  const btn=make("button","Record my return after getting advice");btn.type="button";btn.disabled=busy||failed;
  btn.onclick=async()=>{if(busy||failed)return;busy=true;mark(true);btn.disabled=true;let r;try{r=await returnSafety(indexedDB,source,h.id,{advice:a.checked,safeNow:b.checked},q.revision);}catch{}busy=false;await render(r?.ok?"Return recorded for this concern only. Other checks still apply.":"Keep training paused. Confirm both statements and return on a later day consistent with professional advice.");};
  host.append(la,lb,btn);
 }
 const label=make("label","Report a safety concern "),select=make("select");select.disabled=busy;
 for(const [value,title] of [["","Choose if needed"],["pain","Pain during movement"],["unsure","Unsure about symptoms"],["urgent","Emergency or severe symptoms"]]){const o=make("option",title);o.value=value;select.append(o);}
 select.onchange=async()=>{if(busy||!select.value)return;const answer=select.value;busy=true;mark(true);select.disabled=true;
  let r;try{r=await reportSafety(indexedDB,source,answer==="pain"?"local":"broad");}catch{}busy=false;failed=!r?.ok;
  await render((r?.ok?"Your training is paused.":"Safety report could not be saved. Stop training.")+" "+(answer==="urgent"?"Seek appropriate urgent or emergency medical help now. Do not delay care.":"Contact a qualified healthcare professional before returning to affected exercise."));
 };
 label.append(select);host.append(label);
}
addEventListener("focus",()=>{if(!busy)void render();});
addEventListener("hashchange",()=>{if(!busy)void render();});
addEventListener("pageshow",()=>{if(!busy)void render();});
document.addEventListener("visibilitychange",()=>{if(!busy&&document.visibilityState==="visible")void render();});
if(print)print.addEventListener("click",async()=>{mark(true);if(busy||failed)return;const q=await inspectSafety(indexedDB,source);if(!q.ok||q.blocked){await render();return;}mark(false);window.print();});
// A synchronous browser print event cannot wait for a transaction. Fail closed.
addEventListener("beforeprint",()=>mark(true));
await render();
