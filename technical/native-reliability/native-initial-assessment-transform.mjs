// Initial native starting-check interface: successful pain-free first assessment only.
// Existing history/medical return/rechecks and other choice paths remain outside this diagnostic.
import {transformSnapshotSafetyUI} from "./native-snapshot-safety-transform.mjs";
export function transformInitialAssessmentUI(html,guide){
 const result=transformSnapshotSafetyUI(html,guide),push=guide==="first-push-up";let c=result.controller;
 const rep=(a,b)=>{if(c.split(a).length!==2)throw Error("Assessment anchor "+a.slice(0,80));c=c.replace(a,b);};
 if(!push){
  const branches=html.split("\n").filter(l=>l.startsWith("if(f.id==='setup'){if(blockedRaw")||l.startsWith("if(f.id==='check'){if(!state.pending"));
  if(branches.length!==2)throw Error("Native assessment branches unavailable");
  c+="\nfunction runNativeAssessment(f,d){if(!currentRecord()||!f.reportValidity())return;draftForm(f);\n"+branches.join("\n")+"\n}\n";
 }
 if(push){
  const old=c.split("\n").find(l=>l.startsWith("function saveCheckInputs("));if(!old)throw Error("Check input anchor");
  rep(old,"function saveCheckInputs(){}");
  rep("onchange=\"if(['yes','unsure'].includes(this.value))pausePressing('setup',this.value)\"","onchange=\"if(['yes','unsure'].includes(this.value))void reportDiagnostic(this.value)\"");
  rep("onchange=\"if(this.value==='pain'){finishCheck()}else saveCheckInputs()\"","onchange=\"if(this.value==='pain')void reportDiagnostic('yes')\"");
  rep("if(p==='workout'||p==='progress')showDiagnostic(p);","if(['setup','workout','progress'].includes(p))showDiagnostic(p);");
 }else rep("if(p==='workout'||p==='progress')showDiagnostic(p);","if(['setup','check','workout','progress'].includes(p))showDiagnostic(p);");
 const renderRoute=push?`if(!state.profile){showDiagnostic('setup');restoreNativeCheck();}`:`if(!state.profile)showDiagnostic(state.pending?'check':'setup');`;
 rep("showDiagnostic(location.hash==='#progress'?'progress':'workout');",`if(!rt.held&&!rt.draft&&!rt.current.safety.blocked&&!state.profile){${renderRoute}}else showDiagnostic(location.hash==='#progress'?'progress':'workout');`);
 rep("if(x.dataset.diagnostic==='true')return;","if(x.dataset.diagnostic==='true')return;if(handleAssessmentClick(e,x))return;");
 const workoutId=push?"logForm":"workout";
 rep("if(e.target.id!=='"+workoutId+"'){e.preventDefault();e.stopImmediatePropagation();}","if(['setup','check','setupForm'].includes(e.target.id)&&!state.profile){e.preventDefault();e.stopImmediatePropagation();void submitAssessment(e.target.id==='check'?'record':'start',e.target);return;}if(e.target.id!=='"+workoutId+"'){e.preventDefault();e.stopImmediatePropagation();}");
 rep("showDiagnostic(method==='snapshot-draft'?'workout':'progress');msg('Recorded action reviewed. No action was replayed.');",`if(method==='snapshot-assessment'&&!state.profile){${renderRoute}}else showDiagnostic(method==='snapshot-draft'||method==='snapshot-assessment'?'workout':'progress');msg('Recorded action reviewed. No action was replayed.');`);
 if(!push)rep("function startDiagnostic(){","function startDiagnostic(){document.addEventListener('input',e=>{if(!state.profile&&e.target.closest('#setup')){if(e.target.name==='method')$('setting').value='';equipmentHelp();}if(!state.profile&&e.target.closest('#setup,#check')&&e.target.name==='pain'&&e.target.checked&&['yes','unsure'].includes(e.target.value))void reportDiagnostic(e.target.value);});");
 const capture=push?`function captureAssessment(step){
 if(step==='start')return fields($('setupForm'));
 const ids=step==='record'?['checkReps','checkResult']:['setupName','pressing'];
 return ids.map(id=>[id,$(id)?.value??null]);
 }`:`function captureAssessment(step,f){return fields(f);}`;
 const execute=push?`if(step==='start')beginCheck({preventDefault(){}});
 else if(step==='record')finishCheck();
 else if(step==='accept')acceptCheck();`:`runNativeAssessment(f,Object.fromEntries(new FormData(f)));`;
 c+=`
 ${capture}
 function handleAssessmentClick(e,x){
  if(state.profile||rt.held||rt.busy)return false;
  const container=x.closest('${push?"#setupForm,#checkArea":"#setup,#check"}');
  if(!container)return false;
  if(x.matches('input,label,select,textarea'))return true;
  const text=x.textContent.trim();
  const step=text==='Continue to movement check'?'start':text==='Record check'||text==='Save my starting check'?'record':text==='Use this surface'?'accept':null;
  if(step){e.preventDefault();e.stopImmediatePropagation();void submitAssessment(step,x.closest('form'));return true;}
  e.preventDefault();e.stopImmediatePropagation();return true;
 }
 async function submitAssessment(step,f){
  if(state.profile||rt.busy||rt.held)return;
  const answer=${push?"step==='start'?$('pain')?.value:step==='record'?($('checkResult')?.value==='pain'?'yes':'no'):'no'":"f?.elements.pain?.value"};
  if(['yes','unsure'].includes(answer)){await reportDiagnostic(answer);return;}
  if(answer!=='no')return;
  ${push?"if(step==='record'&&(!['manageable','easy'].includes($('checkResult')?.value)||Number($('checkReps')?.value)<1||!$('checkReps')?.value.trim()||pending?.height==='Floor')){msg('This initial assessment diagnostic supports only an accepted non-floor starting check.');return;}":"if(!f?.reportValidity())return;if(step==='start'&&!['machine','feet','band'].includes(f.elements.method.value))return;if(step==='record'&&(!['easy','steady'].includes(f.elements.effort.value)||Number(f.elements.reps.value)<1||(Number(f.elements.reps.value)<3&&!f.elements.useBridge.checked)))return;"}
  const action={method:'snapshot-assessment',guide:rt.guide,step,fields:captureAssessment(step,f)};
  const view=$('view');const previousDisplay=view.style.display;view.inert=true;view.style.display='none';msg('Saving starting check — not yet confirmed.');
  try{
   const r=await rt.commit({action,validate:${push?"validState":"valid"},decide:raw=>{
    if(JSON.stringify(captureAssessment(step,f))!==JSON.stringify(action.fields))return {ok:false,error:'Assessment form changed'};
    const prior=state,old=storedRaw;${push?"const oldAttempts=attempts,oldPending=pending;":""}state=JSON.parse(raw);storedRaw=raw;staged={};
    ${push?"attempts=state.checkProgress?.attempts?.slice()||[];pending=state.checkProgress?.pending||null;":""}
    try{${execute}return staged.raw?{ok:true,raw:staged.raw,route:staged.route||'setup'}:{ok:false,error:staged.message||'Native assessment not accepted'};}
    finally{state=prior;storedRaw=old;staged=null;${push?"attempts=oldAttempts;pending=oldPending;":""}}
   }});
   syncConfirmed();
   view.style.display=previousDisplay;view.inert=false;
   if(rt.held||rt.current.safety.blocked)reviewPanel();
   else if(state.profile)showDiagnostic('workout');
   else {${push?"showDiagnostic('setup');restoreNativeCheck();":"showDiagnostic('check');"}}
   msg('Starting check saved. No workout completion counted.');
  }catch(e){console.warn('Fictional assessment needs review: '+e.message);view.style.display=previousDisplay;view.inert=false;reviewPanel();msg('Save outcome needs review. Stop practice and reopen the confirmed record.');}
  finally{view.inert=false;view.style.display=previousDisplay;}
 }
 ${push?`function restoreNativeCheck(){
  const cp=state.checkProgress;if(!cp||state.profile||rt.held)return;
  const old=state,oldRaw=storedRaw;state=JSON.parse(oldRaw);attempts=cp.attempts.slice();pending=cp.pending;staged={};
  try{$('pain').value='no';$('height').value=cp.pending.height;beginCheck({preventDefault(){}},true);if(!$('checkReps'))throw Error('Native check unavailable');$('checkReps').value=cp.reps;$('checkResult').value=cp.result;state.checkProgress=cp;attempts=cp.attempts.slice();pending=cp.pending;if(cp.recorded){$('recordCheck').disabled=true;showCheckAdvice(Number(cp.reps),cp.result);}}
  finally{state=old;storedRaw=oldRaw;staged=null;}
 }`:""}
 `;
 return {...result,controller:c};
}
