// Native safety pause extension of the already verified isolated workout controller.
import {transformSnapshotDraftUI} from "./native-snapshot-draft-transform.mjs";
export function transformSnapshotSafetyUI(html,guide){
 const result=transformSnapshotDraftUI(html,guide),push=guide==="first-push-up",form=push?"logForm":"workout";let c=result.controller;
 const rep=(a,b)=>{if(c.split(a).length!==2)throw Error("Safety anchor "+a.slice(0,80));c=c.replace(a,b);};
 if(push)rep("reportUncertainty(answer);if(!currentRecord()||state.plan.paused)return;timerEnd=0;","if(!staged||state.plan.paused)return;timerEnd=0;");
 const old="try{await rt.report(answer);syncConfirmed();reviewPanel();msg('Safety concern recorded. Training remains stopped.');}";
 const native=push?"pausePressing('workout',answer);":"draftForm(f);delete state.previous;state.firstSet=null;state.paused=true;state.pauseReason='symptoms';state.safetyAcknowledged=false;state.bridge='help';state.reason='You reported pain or uncertainty. Your unfinished entries are saved.';save();";
 rep(old,`try{
   const f=$('${form}'),action=f?fields(f):null;
   const native=f?{expected:rt.current.raw,validate:${push?"validState":"valid"},decide:raw=>{
    if(JSON.stringify(fields(f))!==JSON.stringify(action))return {ok:false};
    const prior=state,old=storedRaw;state=JSON.parse(raw);storedRaw=raw;staged={};
    try{${native}return staged.raw?{ok:true,raw:staged.raw}:{ok:false};}
    finally{state=prior;storedRaw=old;staged=null;}
   }}:null;
   const r=await rt.report(answer,native);syncConfirmed();reviewPanel();msg(r.nativePreserved?'Safety concern and unfinished entries saved. Training remains stopped.':'Safety concern recorded. Training remains stopped. Unfinished entries were not confirmed.');
  }`);
 return {...result,controller:c};
}
