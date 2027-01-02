/* Manual-plan safety controls. Uses separate browser-local ledger events.
 * Reading, historical records and examples remain available. No diagnosis or medical details.
 */
(function(root){
"use strict";
const COPY="Muscle effort and familiar next-day soreness can be normal. If fatigue or soreness is unusually high, rest or choose less demanding practice. If movement hurts or you are unsure about symptoms, stop the workout and contact a qualified healthcare professional before returning to affected training. For chest pain, fainting or severe breathing difficulty, seek emergency medical help immediately.";
function create(source,storage,options={}){
 // An unsuccessful safety write latches a conservative in-memory block rather than relying on the previous stored state.
 let ledger=null,unsaved=false;
 try{ledger=root.BFitSafetyLedger.createStore(storage,options);}catch{}
 const status=()=>unsaved?{ok:false,blocked:true}:ledger?ledger.inspect(source):{ok:false,blocked:true};
 function report(answer){
  // Pain is scoped to the affected guide; uncertainty or urgent symptoms trigger broad restriction under this manual-guide policy.
  const scope=answer==="pain"?"local":["unsure","urgent"].includes(answer)?"broad":null;
  if(!scope)return {ok:false,blocked:status().blocked};
  const q=status();
  // An existing matching active concern already provides the hold; repeating the selection need not create a duplicate event.
  if(q.ok&&q.active.some(h=>h.source===source&&h.scope===scope))return {ok:true,blocked:true};
  const result=ledger?.report(source,scope);if(!result?.ok)unsaved=true;
  return result??{ok:false,blocked:true};
 }
 // Require both explicit return confirmations and an originating concern; the ledger also enforces its later-day rule.
 function resolve(advice,safeNow){
  const q=status();if(!q.ok||!q.blocked||!q.active.some(h=>h.source===source)||!advice||!safeNow)return {ok:false,blocked:q.blocked};
  return ledger.resolveOwn(source,{advice:true,safeNow:true});
 }
 function mount(host,{onStop=()=>{},onReturn=()=>{}}={}){
  if(!host)return;
  host.replaceChildren();
  const doc=host.ownerDocument,make=(tag,text)=>{const x=doc.createElement(tag);if(text)x.textContent=text;return x;};
  const q=status(),h=make("h3",q.blocked?"Training paused for safety":"Before and during your workout");
  host.append(h,make("p",COPY));
  function appendReport(){
  host.append(make("p","Choosing pain records a pause for this guide. Choosing uncertainty or emergency symptoms also pauses other BFit guides that share the safety check in this browser. You can still read and review previous records. Stop exercising now if you have pain or concerning symptoms; do not delay seeking help to use this form."));
  const label=make("label","Report a safety concern "),sel=make("select");
  for(const [value,title] of [["","Choose if needed"],["pain","Pain during movement"],["unsure","Unsure about symptoms"],["urgent","Emergency or severe symptoms"]]){const o=make("option",title);o.value=value;sel.append(o);}
  sel.onchange=()=>{if(!sel.value)return;const answer=sel.value;
   // Record the safety hold immediately. Acknowledgement must never delay stopping.
   const result=report(answer);
   onStop(answer,result);
   // The callback may replace the original UI, so display the receipt at the current host.
   const confirmation=make("section");confirmation.setAttribute("aria-label","Safety report confirmation");
   const title=make("h3",result.ok?"Your training is paused":"Safety report could not be saved");
   const detail=make("p",result.ok?(answer==="pain"?"Your affected training is paused. Previous records and learning materials remain available.":"Training is paused here and in other BFit guides that share this safety check. Previous records and learning materials remain available."):"Stop training. Your safety record could not be saved reliably in this browser.");
   const guidance=make("p",answer==="urgent"?"Seek appropriate urgent or emergency medical help now. Do not delay care to use this guide.":"Contact a qualified healthcare professional before returning to affected exercise.");
   const ack=make("button","I understand");ack.type="button";ack.onclick=()=>confirmation.remove();
   confirmation.append(title,detail,guidance,ack);host.prepend(confirmation);
  };
  label.append(sel);host.append(label);
  }
  // Keep educational material and previous records accessible while restricting training.
  if(q.blocked){
   const own=q.ok&&q.active.some(e=>e.source===source),foreign=q.ok&&q.active.some(e=>e.source!==source);
   host.append(make("p",!q.ok?"Safety records could not be checked or saved. Stop training; your browser must be able to save and check records before you use this plan.":own?"Your safety report remains active. You can read, review your old records and record what you actually did. Do not continue the affected workout.":"A safety concern from another BFit guide is still active. Confirm an appropriate return in that guide. Reading and previous records remain available."));
   // Returning from this guide's concern must not remove independent restrictions recorded elsewhere.
   if(own&&foreign)host.append(make("p","Another guide also has an active safety concern. Confirming your return here will not remove that restriction."));
   if(own){
    const advice=make("input"),safe=make("input");advice.type=safe.type="checkbox";
    const a=make("label"," I consulted a qualified healthcare professional and returning is consistent with their advice."),b=make("label"," I have no concerning symptoms now.");a.prepend(advice);b.prepend(safe);a.style.display=b.style.display="block";
    const btn=make("button","Record my return after getting advice"),message=make("p");btn.type="button";message.setAttribute("role","status");btn.onclick=()=>{const result=resolve(advice.checked,safe.checked);if(result.ok&&result.blocked){mount(host,{onStop,onReturn});return;}if(!result.ok){message.textContent="Keep training paused. Confirm both statements and return on a later day consistent with professional advice.";return;}onReturn();};
    host.append(a,b,btn,message);
   }
   if(q.ok){host.append(make("p","If you have another concern to report, you can record it here without restarting training."));appendReport();}
   return;
  }
  appendReport();
 }
 return Object.freeze({status,report,resolve,mount,canTrain:()=>!status().blocked});
}
const api=Object.freeze({create,COPY});if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.BFitManualSafety=api;
})(typeof globalThis!=="undefined"?globalThis:this);
