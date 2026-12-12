// Opt-in automatic native workout draft diagnostic; not the production interface.
import {transformSnapshotSafetyUI} from "./native-snapshot-safety-transform.mjs";
export function transformSnapshotAutosaveUI(html,guide,{base=transformSnapshotSafetyUI}={}){
 const result=base(html,guide),push=guide==="first-push-up",form=push?"logForm":"workout";let c=result.controller;
 const rep=(a,b)=>{if(c.split(a).length!==2)throw Error("Autosave anchor "+a.slice(0,80));c=c.replace(a,b);};
 rep("b.onclick=()=>void saveNativeDraft(f);","b.onclick=()=>{draftQueue.changed();void draftQueue.flush();};");
 rep("syncConfirmed();if(rt.held||rt.current.safety.blocked)reviewPanel();","syncConfirmed();if(rt.held||rt.current.safety.blocked){reviewPanel();return false;}");
 rep("msg('Unfinished entries saved. No workout counted.');","msg('Unfinished entries saved. No workout counted.');return true;");
 rep("console.warn('Fictional native draft needs review: '+e.message);msg('Save outcome needs review. Stop practice and reopen the confirmed record.');","console.warn('Fictional native draft needs review: '+e.message);msg('Save outcome needs review. Stop practice and reopen the confirmed record.');return false;");
 rep("async function reportDiagnostic(answer){","async function reportDiagnostic(answer){draftQueue?.stop();");
 rep("if(answer!=='no'||!f.reportValidity())return;","if(answer!=='no'||!f.reportValidity())return;if(draftQueue&&!await draftQueue.drain()){msg('Review the unfinished save before recording a workout.');return;}");
 rep("function startDiagnostic(){",`var draftQueue;
 function startDiagnostic(){
 draftQueue=window.createBFitDraftQueue({
  capture:()=>{const f=$('${form}');return f?fields(f):null;},
  canSave:()=>!rt.held&&!rt.draft&&!rt.busy&&!rt.current.safety.blocked&&!!$('${form}'),
  persist:async expected=>{const f=$('${form}');if(!f||JSON.stringify(fields(f))!==JSON.stringify(expected))return false;return await saveNativeDraft(f)===true;},
  onState:status=>{let el=$('automaticDraftStatus');if(!el){el=document.createElement('p');el.id='automaticDraftStatus';el.setAttribute('role','status');$('view').before(el);}el.textContent=({unsaved:'Unfinished entries changed — not yet saved.',saving:'Saving unfinished entries…',saved:'Unfinished entries saved.',review:'Review unfinished entries before continuing.'})[status];}
 });
 for(const event of ['input','change'])document.addEventListener(event,e=>{if(!e.target.closest('#${form}')||rt.held||rt.busy)return;const f=$('${form}');const answer=${push?"$('logPain')?.value":"f.elements.pain.value"};if(['yes','unsure'].includes(answer)){draftQueue.stop();return;}draftQueue.changed();});
 window.addEventListener('pagehide',()=>draftQueue.dispose());
 `);
 // Queue declaration must be hoisted; native startDiagnostic executes before appended functions.
 const loader=result.html.replace("try{window.bfitSnapshotRuntime=",'try{window.createBFitDraftQueue=(await import("/technical/native-reliability/coalesced-draft-queue.fixture.mjs")).createDraftQueue;window.bfitSnapshotRuntime=');
 if(loader===result.html)throw Error("Autosave loader anchor");
 return {html:loader,controller:c};
}
