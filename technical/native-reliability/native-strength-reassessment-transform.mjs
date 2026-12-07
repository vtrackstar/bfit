// Opt-in existing-profile reassessment, retaining native starting-check programming.
// The separate clinical return, explicit unfinished-work disposition and awards are not admitted here.
import {transformInitialAssessmentUI} from "./native-initial-assessment-transform.mjs";
export function transformStrengthReassessmentUI(html,guide){
 const result=transformInitialAssessmentUI(html,guide),push=guide==="first-push-up";let c=result.controller;
 const rep=(a,b)=>{if(c.split(a).length!==2)throw Error("Reassessment anchor "+a.slice(0,120));c=c.replace(a,b);};
 const originalRoute=push?"if(!state.profile){showDiagnostic('setup');restoreNativeCheck();}":"if(!state.profile)showDiagnostic(state.pending?'check':'setup');";
 // Initial assessment transform wraps the original route in a broader conditional.
 rep(push?"if(!rt.held&&!rt.draft&&!rt.current.safety.blocked&&!state.profile){if(!state.profile){showDiagnostic('setup');restoreNativeCheck();}}else showDiagnostic(location.hash==='#progress'?'progress':'workout');":"if(!rt.held&&!rt.draft&&!rt.current.safety.blocked&&!state.profile){if(!state.profile)showDiagnostic(state.pending?'check':'setup');}else showDiagnostic(location.hash==='#progress'?'progress':'workout');",
  "if(!rt.held&&!rt.draft&&!rt.current.safety.blocked&&(!state.profile||hasRecheckStage()))resumeAssessmentRoute();else showDiagnostic(location.hash==='#progress'?'progress':'workout');");
 rep("if(state.profile||rt.held||rt.busy)return false;","if(!canAssessment()||rt.held||rt.busy)return false;");
 rep("if(state.profile||rt.busy||rt.held)return;","if(!canAssessment()||rt.busy||rt.held)return;");
 rep("includes(e.target.id)&&!state.profile){","includes(e.target.id)&&canAssessment()){");
 rep("const action={method:'snapshot-assessment',guide:rt.guide,step,fields:captureAssessment(step,f)};","const action={method:state.profile?'snapshot-reassessment':'snapshot-assessment',guide:rt.guide,step,fields:captureAssessment(step,f)};");
 if(push){
  rep("if(!cp||state.profile||rt.held)return;","if(!cp||rt.held)return;");
  rep("try{if(step==='start')beginCheck({preventDefault(){}});","try{if(step==='start'&&state.profile){state.plan.recheck=true;state.plan.reason='Repeat the starting check before returning to workouts.';}if(step==='start')beginCheck({preventDefault(){}});");
 }else{
  rep("if(!state.profile&&e.target.closest('#setup'))","if(canAssessment()&&e.target.closest('#setup'))");
  rep("if(!state.profile&&e.target.closest('#setup,#check')","if(canAssessment()&&e.target.closest('#setup,#check')");
 }
 rep(push?"else if(state.profile)showDiagnostic('workout');\n   else {showDiagnostic('setup');restoreNativeCheck();}":"else if(state.profile)showDiagnostic('workout');\n   else {showDiagnostic('check');}",
  "else if(!state.profile||hasRecheckStage())resumeAssessmentRoute();else showDiagnostic('workout');");
 rep(push?"if(method==='snapshot-assessment'&&!state.profile){if(!state.profile){showDiagnostic('setup');restoreNativeCheck();}}else showDiagnostic(method==='snapshot-draft'||method==='snapshot-assessment'?'workout':'progress');":"if(method==='snapshot-assessment'&&!state.profile){if(!state.profile)showDiagnostic(state.pending?'check':'setup');}else showDiagnostic(method==='snapshot-draft'||method==='snapshot-assessment'?'workout':'progress');",
  "if((method==='snapshot-assessment'||method==='snapshot-reassessment')&&(!state.profile||hasRecheckStage()))resumeAssessmentRoute();else showDiagnostic(['snapshot-draft','snapshot-assessment','snapshot-reassessment'].includes(method)?'workout':'progress');");
 rep("render();\n  if(route==='workout')","render();\n  if(['workout','progress'].includes(route))mountReassessment();\n  if(route==='workout')");
 // showDiagnostic itself may be called after initial acceptance, so eligibility is checked anew.
 c+="\n"+(push?`
 function hasRecheckStage(){return !!(state.profile&&state.plan.recheck&&state.checkProgress);}
 function eligibleRecheck(){return !!(state.profile&&!state.plan.paused&&!state.plan.milestone&&!state.resumeFields&&!state.draft&&state.plan.practiceFinishedDay!==localDay()&&!state.history.some(r=>new Date(r.date).toDateString()===new Date().toDateString())&&checksToday()<3);}
 function resumeAssessmentRoute(){showDiagnostic('setup');restoreNativeCheck();}
 `:`
 function hasRecheckStage(){return !!(state.profile&&state.recheck&&state.pending);}
 function eligibleRecheck(){return !!(state.profile&&!state.paused&&!state.milestone&&!state.firstSet&&!Object.keys(state.drafts.workout||{}).length&&!practicedToday()&&!(state.recovery?.date===today()&&state.recovery.done)&&checksToday()<3);}
 function resumeAssessmentRoute(){showDiagnostic(state.pending?'check':'setup');}
 `)+`
 function canAssessment(){return !state.profile||hasRecheckStage()||((typeof reassessOpen!=='undefined'&&reassessOpen)&&eligibleRecheck());}
 var reassessOpen;
 function mountReassessment(){
  if(!state.profile||rt.held||rt.draft||rt.busy||rt.current.safety.blocked||hasRecheckStage())return;
  const s=document.createElement('section');s.className='card';
  const p=document.createElement('p');p.textContent='Review your starting point after a break or if your current setup is no longer appropriate. Earlier sessions stay saved.';
  const b=document.createElement('button');b.type='button';b.dataset.diagnostic='true';b.textContent='Recheck my starting point';
  b.disabled=!eligibleRecheck();
  if(b.disabled)p.textContent='A new starting check is available on a later practice day after unfinished work is resolved. Your saved entries are kept.';
  const form=$('${push?"logForm":"workout"}');const displayed=form?JSON.stringify(fields(form)):null;
  b.onclick=()=>{
   const queue=typeof draftQueue==='undefined'?null:draftQueue.inspect();
   if(!eligibleRecheck()||rt.held||rt.busy||queue?.pending||queue?.saving||queue?.held||(form&&JSON.stringify(fields(form))!==displayed)){
    msg('Keep your unfinished work. Review the saved entries before starting another check.');return;
   }
   reassessOpen=true;showDiagnostic('setup');
  };
  s.append(p,b);$('view').append(s);
 }
 `;
 // Admit difficult checks using the same native record functions, not a second progression engine.
 const filter=push?"if(step==='record'&&(!['manageable','easy'].includes($('checkResult')?.value)||Number($('checkReps')?.value)<1||!$('checkReps')?.value.trim()||pending?.height==='Floor')){msg('This initial assessment diagnostic supports only an accepted non-floor starting check.');return;}":"if(!f?.reportValidity())return;if(step==='start'&&!['machine','feet','band'].includes(f.elements.method.value))return;if(step==='record'&&(!['easy','steady'].includes(f.elements.effort.value)||Number(f.elements.reps.value)<1||(Number(f.elements.reps.value)<3&&!f.elements.useBridge.checked)))return;";
 rep(filter,push?"if(step==='start'&&$('height').value==='Floor'){msg('Floor milestone checks are not yet enabled here. Choose a stable raised surface.');return;}if(step==='record'){const v=$('checkReps')?.value,r=$('checkResult')?.value;if(r==='unsure'){await reportDiagnostic('unsure');return;}if(!v?.trim()||!Number.isInteger(Number(v))||Number(v)<0||Number(v)>5||!['manageable','easy','hard','position'].includes(r)||pending?.height==='Floor'){msg('Enter 0–5 controlled repetitions and choose the result.');return;}}":"if(step!=='finish'&&!f?.reportValidity())return;if(step==='start'&&(!['machine','feet','band'].includes(f.elements.method.value)||!f.elements.setting.value.trim()))return;if(step==='record'&&(!['easy','steady','hard','form'].includes(f.elements.effort.value)||!f.elements.reps.value.trim()||!Number.isInteger(Number(f.elements.reps.value))||Number(f.elements.reps.value)<0||Number(f.elements.reps.value)>3))return;");
 rep(push?"step==='start'?$('pain')?.value:step==='record'?($('checkResult')?.value==='pain'?'yes':'no'):'no'":"f?.elements.pain?.value",push?"step==='start'?$('pain')?.value:step==='record'?($('checkResult')?.value==='pain'?'yes':'no'):'no'":"step==='finish'?'no':f?.elements.pain?.value");
 // The push answer expression is unchanged; use the native input result for other steps.
 rep(push?"function captureAssessment(step){":"function captureAssessment(step,f){return fields(f);}",push?"function captureAssessment(step){if(step==='finish')return [['finish',true]];":"function captureAssessment(step,f){return step==='finish'?[['finish',true]]:fields(f);} ");
 rep("if(!canAssessment()||rt.busy||rt.held)return;","if(!canAssessment()||rt.busy||rt.held)return;if(step==='start'&&assessmentRestToday()){msg('Practice is finished for today. Rest before checking again.');return;}if(step==='record'&&assessmentRetryPending()){msg('This check is already saved. Choose your next step.');return;}if(step==='finish'&&!assessmentRetryPending())return;");
 if(push){
  rep("else if(step==='accept')acceptCheck();","else if(step==='accept')acceptCheck();else if(step==='finish'){endCalibration();state.plan.practiceFinishedDay=localDay();save();}");
  rep("const step=text==='Continue to movement check'?'start':","if(['Rest and adjust surface','Rest and check another surface'].includes(text)){e.preventDefault();e.stopImmediatePropagation();openRetrySetup();return true;}if(text==='Save today’s practice'||text==='Finish practice for today'){e.preventDefault();e.stopImmediatePropagation();void submitAssessment('finish',null);return true;}const step=text==='Continue to movement check'?'start':");
  rep("if(cp.recorded){$('recordCheck').disabled=true;showCheckAdvice(Number(cp.reps),cp.result);}","if(cp.recorded){$('recordCheck').disabled=true;showCheckAdvice(Number(cp.reps),cp.result);mountPushCheckFinish();}");
 }else{
  rep("try{runNativeAssessment(f,Object.fromEntries(new FormData(f)));","try{if(step==='finish'){state.pending=null;delete state.appCheckRetry;state.recovery={date:today(),done:true};state.recheck=true;state.firstSet=null;state.reason='Starting practice saved. Rest today and choose assistance again next visit.';save();}else{if(step==='start')delete state.appCheckRetry;runNativeAssessment(f,Object.fromEntries(new FormData(f)));if(step==='record'&&state.pending&&state.recheck){state.appCheckRetry=true;save();}}");
 }
 rep("else if(!state.profile||hasRecheckStage())resumeAssessmentRoute();else showDiagnostic('workout');","else if(assessmentRestToday())showAssessmentRest();else if(!state.profile||hasRecheckStage())resumeAssessmentRoute();else showDiagnostic('workout');");
 rep("if(!rt.held&&!rt.draft&&!rt.current.safety.blocked&&(!state.profile||hasRecheckStage()))resumeAssessmentRoute();else showDiagnostic(location.hash==='#progress'?'progress':'workout');","if(!rt.held&&!rt.draft&&!rt.current.safety.blocked&&assessmentRestToday()&&!state.profile)showAssessmentRest();else if(!rt.held&&!rt.draft&&!rt.current.safety.blocked&&(!state.profile||hasRecheckStage()))resumeAssessmentRoute();else showDiagnostic(location.hash==='#progress'?'progress':'workout');");
 rep(push?"function resumeAssessmentRoute(){showDiagnostic('setup');restoreNativeCheck();}":"function resumeAssessmentRoute(){showDiagnostic(state.pending?'check':'setup');}",push?"function resumeAssessmentRoute(){if(assessmentRestToday())showAssessmentRest();else{showDiagnostic('setup');restoreNativeCheck();}}":"function resumeAssessmentRoute(){if(assessmentRestToday())showAssessmentRest();else if(assessmentRetryPending())showPullRetry();else showDiagnostic(state.pending?'check':'setup');}");
 c+="\n"+(push?`
 function assessmentRetryPending(){return state.checkProgress?.recorded===true;}
 function assessmentRestToday(){return state.plan.practiceFinishedDay===localDay();}
 function mountPushCheckFinish(){
  const cp=state.checkProgress;if(!cp?.recorded)return;
  if(['easy','manageable'].includes(cp.result)&&Number(cp.reps)>=1)return;
  const host=$('checkAdvice');if(!host||host.textContent.includes('Save today’s practice'))return;
  const b=document.createElement('button');b.type='button';b.textContent='Finish practice for today';host.append(b);
 }
 `:`
 function assessmentRetryPending(){return state.appCheckRetry===true&&!!state.pending;}
 function assessmentRestToday(){return state.recovery?.date===today()&&state.recovery.done===true;}
 function showPullRetry(){
  history.replaceState(null,'','#check');const host=$('view');host.replaceChildren();
  const h=document.createElement('h2');h.textContent='Use a little more help';host.append(h);
  const p=document.createElement('p');p.textContent='Your starting check is saved. Rest at least two minutes. Use more assistance next time. Do not force a repetition.';host.append(p);
  if(checksToday()<3){const b=document.createElement('button');b.type='button';b.dataset.diagnostic='true';b.textContent='Rest and choose more assistance';b.onclick=openRetrySetup;host.append(b);}
  const b=document.createElement('button');b.type='button';b.dataset.diagnostic='true';b.textContent='Finish practice for today';b.onclick=()=>void submitAssessment('finish',null);host.append(b);
 }
 `)+`
 function openRetrySetup(){
  if(rt.held||rt.busy||!assessmentRetryPending()||checksToday()>=3||assessmentRestToday())return;
  reassessOpen=true;showDiagnostic('setup');msg('Rest about two minutes before another starting check.');
 }
 function showAssessmentRest(){
  history.replaceState(null,'','#progress');const host=$('view');host.replaceChildren();
  const h=document.createElement('h2');h.textContent='Starting practice saved';host.append(h);
  const p=document.createElement('p');p.textContent='Finish here today. Your starting checks are recorded, but no completed workout was counted. Rest before your next visit and choose an easier setup.';host.append(p);
 }
 `;
 // Safety-return controls are mounted only in the originating guide's confirmed hold panel.
 rep("const r=await rt.report(answer,native);","const r=await rt.report(answer,native,captureSafetyInterruption());");
 rep("msg(r.nativePreserved?", "msg((r.nativePreserved||r.formPreserved)?");
 rep("button('Report safety uncertainty',()=>reportDiagnostic('unsure'));","button('Report safety uncertainty',()=>reportDiagnostic('unsure'));mountStrengthReturn(view);");
 c+=`
 function captureSafetyInterruption(){
  const f=$('${push?"logForm":"workout"}')||$('${push?"setupForm":"setup"}')||$('${push?"checkArea":"check"}');
  const stage=$('${push?"logForm":"workout"}')?'workout':$('${push?"checkReps":"check"}')?'check':'setup';
  const entries=${push?"stage==='check'?[['checkReps',$('checkReps')?.value??null],['checkResult',$('checkResult')?.value??null]]:f?.elements?fields(f):[]":"f?.elements?fields(f):[]"};
  return {expected:rt.current.raw,validate:${push?"validState":"valid"},stage,entries};
 }
 function mountStrengthReturn(host){
  if(rt.draft||!rt.current.safety.ok||!rt.current.safety.active.some(h=>h.source===rt.guide))return;
  const panel=document.createElement('fieldset'),heading=document.createElement('legend');heading.textContent='Review your recorded safety concern';panel.append(heading);
  const p=document.createElement('p');p.textContent='Stop the affected exercise. Seek professional advice before resuming. This is your own report, not medical clearance. Other recorded concerns continue to apply.';panel.append(p);
  const confirm=(text)=>{const label=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.dataset.diagnostic='true';label.dataset.diagnostic='true';label.append(input,document.createTextNode(' '+text));label.style.display='block';panel.append(label);return input;};
  const acknowledged=confirm('I have reviewed the safety guidance.'),advice=confirm('A qualified healthcare professional has advised that I can return to the affected exercise.'),safeNow=confirm('I have no concerning symptoms now.');
  const b=document.createElement('button');b.type='button';b.dataset.diagnostic='true';b.textContent='Record return and reassess';panel.append(b);host.append(panel);
  b.onclick=async()=>{
   if(rt.busy||rt.draft)return;
   b.disabled=true;
   try{
    const r=await rt.returnAfterConcern({acknowledged:acknowledged.checked,advice:advice.checked,safeNow:safeNow.checked,validate:${push?"validState":"valid"}});
    if(!r.ok){msg(r.error);return;}
    syncConfirmed();
    if(rt.held||rt.current.safety.blocked){reviewPanel();msg('Return recorded for this concern only. Other safety concerns still apply.');return;}
    // Reopen to reset any stopped autosave queue before the new assessment.
    location.reload();
   }catch(e){reviewPanel();msg('Save outcome needs review. Stop practice and reopen the confirmed record.');}
   finally{b.disabled=false;}
  };
 }
 `;
 new Function(c);
 return {...result,controller:c};
}
