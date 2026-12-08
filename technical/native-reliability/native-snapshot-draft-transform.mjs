// Optional unfinished-workout draft action on top of the verified native workout UI.
import {transformSnapshotUI} from "./native-snapshot-workout-transform.mjs";
export function transformSnapshotDraftUI(html,guide){
 const result=transformSnapshotUI(html,guide),push=guide==="first-push-up";
 let c=result.controller;
 const rep=(a,b)=>{if(c.split(a).length!==2)throw Error("Native draft anchor "+a.slice(0,80));c=c.replace(a,b);};
 if(push){
  const native=html.split("\n").find(l=>l.startsWith("function autosaveWorkout("));if(!native)throw Error("Native draft writer missing");
  rep("function autosaveWorkout(){}",native.replace("function autosaveWorkout(","function captureNativeDraft(")+"\nfunction autosaveWorkout(){}");
  rep("Current form entries are not committed until you save the session.","Current form entries are not committed until you save unfinished entries or the session.");
 }
 const form=push?"logForm":"workout";
 rep("if(route==='workout'){const f=$('"+form+"');if(f)f.onsubmit=submitDiagnostic;}","if(route==='workout'){const f=$('"+form+"');if(f){f.onsubmit=submitDiagnostic;const b=document.createElement('button');b.type='button';b.dataset.diagnostic='true';b.textContent='Save unfinished entries';b.onclick=()=>void saveNativeDraft(f);f.append(b);}}");
 rep("async()=>{await rt.acknowledge();syncConfirmed();showDiagnostic('progress');msg('Recorded action reviewed. No action was replayed.');}","async()=>{const method=rt.draft.action.method;await rt.acknowledge();syncConfirmed();showDiagnostic(method==='snapshot-draft'?'workout':'progress');msg('Recorded action reviewed. No action was replayed.');}");
 const validate=push?"validState":"valid",readPain=push?"$('logPain').value":"f.elements.pain.value",nativeWrite=push?"captureNativeDraft();":"draftForm(f);";
 const fn=`async function saveNativeDraft(f){
  if(rt.busy||rt.held)return;
  const answer=${readPain};if(['yes','unsure'].includes(answer)){await reportDiagnostic(answer);return;}
  const action={method:'snapshot-draft',guide:rt.guide,fields:fields(f)};
  $('view').inert=true;msg('Saving unfinished entries — not yet confirmed.');
  try{
   await rt.commit({action,validate:${validate},decide:raw=>{
    if(JSON.stringify(fields(f))!==JSON.stringify(action.fields))return {ok:false,error:'Form changed'};
    const prior=state,old=storedRaw;state=JSON.parse(raw);storedRaw=raw;staged={};
    try{${nativeWrite}return staged.raw?{ok:true,raw:staged.raw,route:'workout'}:{ok:false,error:'Native draft unavailable'};}
    finally{state=prior;storedRaw=old;staged=null;}
   }});
   syncConfirmed();if(rt.held||rt.current.safety.blocked)reviewPanel();
   msg('Unfinished entries saved. No workout counted.');
  }catch(e){console.warn('Fictional native draft needs review: '+e.message);msg('Save outcome needs review. Stop practice and reopen the confirmed record.');}
  finally{$('view').inert=false;}
 }`;
 rep("function startDiagnostic(){",fn+"\nfunction startDiagnostic(){");
 return {...result,controller:c};
}
