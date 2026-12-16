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
 function eligibleRecheck(){return !!(state.profile&&!state.plan.paused&&!state.resumeFields&&!state.draft&&state.plan.practiceFinishedDay!==localDay()&&!state.history.some(r=>new Date(r.date).toDateString()===new Date().toDateString())&&checksToday()<3);}
 function resumeAssessmentRoute(){showDiagnostic('setup');restoreNativeCheck();}
 `:`
 function hasRecheckStage(){return !!(state.profile&&state.recheck&&state.pending);}
 function eligibleRecheck(){return !!(state.profile&&!state.paused&&!state.firstSet&&!Object.keys(state.drafts.workout||{}).length&&!practicedToday()&&!(state.recovery?.date===today()&&state.recovery.done)&&checksToday()<3);}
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
  rep("else if(step==='accept')acceptCheck();","else if(step==='accept'){const earned=state.plan.floorComplete===true;acceptCheck();if(earned&&staged.raw){state.plan.floorComplete=true;save();}}else if(step==='finish'){endCalibration();state.plan.practiceFinishedDay=localDay();save();}");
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
 // Existing native achievement actions are exposed as explicit retrospective self-records.
 if(!push){
  const milestone=html.split("\n").find(l=>l.startsWith("if(f.id==='milestone')"));
  const nativeSingles=html.match(/if\(a==='singles'\)\{.*?\}if\(a==='confirmRestore'/)?.[0]?.split("if(a==='confirmRestore'")[0];
  if(!milestone||!nativeSingles)throw Error("Native achievement source changed");
  c+="\nfunction recordNativeMilestone(f,d){"+milestone+"}\nfunction chooseNativeSingles(){const a='singles';"+nativeSingles+"}\n";
 }
 rep("if(['workout','progress'].includes(route))mountReassessment();","if(['workout','progress'].includes(route)){mountReassessment();mountAchievement();}");
 c+=`
 function achievementDay(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
 function awardPending(){return ${push?"!!(state.checkProgress||state.resumeFields||state.draft)":"!!(state.pending||state.firstSet||Object.keys(state.drafts.workout||{}).length)"};}
 function mountAchievement(){
  if(!state.profile||rt.held||rt.busy||rt.draft||rt.current.safety.blocked)return;
  const achieved=${push?"state.plan.milestone":"state.milestone"};
  const recheck=${push?"state.plan.recheck":"state.recheck"};
  const section=document.createElement('section');section.className='card';
  const heading=document.createElement('h2');heading.textContent=achieved?'Your recorded achievement':'Record an achievement';section.append(heading);
  const text=document.createElement('p');text.textContent=achieved?'Your self-recorded first repetition is saved. It does not add a completed workout.':'Only record a repetition you already completed. This is not an instruction to test your maximum or attempt an exercise now.';section.append(text);
  if(achieved)mountCertificate(section);if(achieved&&${push?"true":"state.singles"}){$('view').append(section);return;}
  const singles=!!achieved;
  const check=document.createElement('input');check.type='checkbox';check.dataset.diagnostic='true';
  const label=document.createElement('label');label.dataset.diagnostic='true';label.append(check,document.createTextNode(singles?' I choose to begin controlled unassisted single-repetition practice.':${push?"' I already completed a floor push-up: knees off the floor, chest lowered to the floor, then straight arms with chest and hips moving together.'":"' I already completed an unassisted pull-up on a regular bar, with no foot, band or machine assistance.'"}));section.append(label);
  const b=document.createElement('button');b.type='button';b.dataset.diagnostic='true';b.textContent=singles?'Start single-repetition practice':'Record my first repetition';section.append(b);
  const form=$('${push?"logForm":"workout"}'),visible=form?JSON.stringify(fields(form)):null;
  const blocked=()=>rt.held||rt.busy||rt.draft||rt.current.safety.blocked||awardPending()||recheck||(singles&&(${push?"true":"state.milestoneDate>=achievementDay()||assessmentRestToday()||practicedToday()"}));
  b.disabled=!!blocked();
  if(b.disabled){const p=document.createElement('p');p.textContent='Finish or review your existing practice first. Return on a later day for new training.';section.append(p);}
  b.onclick=async()=>{
   const queue=typeof draftQueue==='undefined'?null:draftQueue.inspect();
   if(!check.checked||blocked()||queue?.pending||queue?.saving||queue?.held||(form&&JSON.stringify(fields(form))!==visible)){msg('Confirm the achievement or practice choice and review unfinished entries first.');return;}
   const action={method:singles?'snapshot-singles':'snapshot-milestone',guide:rt.guide,confirmed:true,day:achievementDay()};
   b.disabled=true;$('view').inert=true;
   try{
    await rt.commit({action,validate:${push?"validState":"valid"},decide:raw=>{
     const prior=state,old=storedRaw;state=JSON.parse(raw);storedRaw=raw;staged={};
     try{${push?"confirmMilestone();":"if(singles)chooseNativeSingles();else recordNativeMilestone({id:'milestone'},{confirmGoal:'yes',date:action.day});"}return staged.raw?{ok:true,raw:staged.raw,route:singles?'workout':'progress'}:{ok:false,error:'Native achievement not accepted'};}
     finally{state=prior;storedRaw=old;staged=null;}
    }});
    syncConfirmed();showDiagnostic(singles?'workout':'progress');msg(singles?'Practice choice saved. No workout counted.':'Achievement recorded. No workout completion counted.');
   }catch(e){reviewPanel();msg('Save outcome needs review. Stop practice and reopen the confirmed record.');}
   finally{$('view').inert=false;}
  };
  $('view').append(section);
 }
 `;
 if(push){
  const floor=c.split("\n").find(l=>l.startsWith("function floorFields("));
  if(!floor)throw Error("Native floor fields absent");
  rep(floor,floor.replace("Each positive number is one set.","Floor work is optional after a break or concern. Follow healthcare advice, skip floor sets if not ready, and record zero for skipped sets. Each positive number is an upper limit for one set."));
 }
 // Certificate is a local export of an existing self-recorded achievement, not a training mutation.
 c+=`
 function mountCertificate(host){
  const p=document.createElement('p');p.textContent='Download a certificate for your recorded achievement. The name is used only to generate this file; it is not saved by the app. This is not a professional assessment or a review voucher.';host.append(p);
  const label=document.createElement('label');label.dataset.diagnostic='true';label.textContent='Name on your certificate';
  const name=document.createElement('input');name.type='text';name.maxLength=70;name.autocomplete='off';name.dataset.diagnostic='true';label.append(name);host.append(label);
  const b=document.createElement('button');b.type='button';b.dataset.diagnostic='true';b.textContent='Download my certificate';host.append(b);
  b.onclick=async()=>{
   const value=name.value.trim();if(!value||value.length>70){msg('Enter the name you want on your certificate.');return;}
   if(rt.busy||rt.held||rt.draft||rt.current.safety.blocked)return;
   try{
    const prior=rt.current.raw;await rt.refresh();if(prior!==rt.current.raw||rt.current.safety.blocked){syncConfirmed();showDiagnostic('progress');msg('Records changed. Review your recorded achievement.');return;}
    if(!${push?"state.plan.milestone":"state.milestone"}||!state.milestoneDate)return;
    const date=new Date(${push?"localDate(state.milestoneDate)+'T12:00:00'":"state.milestoneDate+'T12:00:00'"}).toLocaleDateString(undefined,{year:'numeric',month:'long',day:'numeric'});
    const canvas=certificateCanvas(value,date),binary=atob(canvas.toDataURL('image/jpeg',.95).split(',')[1]),bytes=Uint8Array.from(binary,v=>v.charCodeAt(0));
    const url=URL.createObjectURL(jpegPDF(bytes,canvas.width,canvas.height)),link=document.createElement('a');link.href=url;link.download='${push?"BFit_First_Pushup_Certificate.pdf":"BFit-First-Pullup-Certificate.pdf"}';link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
    msg('Your certificate is ready. Save the file if you want to keep it.');
   }catch(e){msg('Certificate not generated. Your training records remain unchanged.');}
  };
 }
 `;
 new Function(c);
 return {...result,controller:c};
}
