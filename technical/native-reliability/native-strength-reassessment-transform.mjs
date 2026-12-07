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
 new Function(c);
 return {...result,controller:c};
}
