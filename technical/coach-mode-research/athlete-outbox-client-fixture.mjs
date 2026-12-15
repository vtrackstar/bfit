// Minimal loopback qualification surface, NOT the production athlete UI.
import {openAthleteOutbox} from './athlete-outbox-fixture.mjs';
// Match the existing BFit design-token surface; no network theme dependency.
const systemTheme=matchMedia('(prefers-color-scheme: dark)');
const applyTheme=()=>{document.documentElement.dataset.bfitSurface=systemTheme.matches?'dark':'light';};
applyTheme();systemTheme.addEventListener('change',applyTheme);
const $=id=>document.getElementById(id),prefix=location.pathname,active=prefix.endsWith('/active');
let state=null,outbox=null,pending=null,busy=false,held=false,conflict=false,review=null;
const status=t=>{$('status').textContent=t;};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function resultLabel(r,side){
 if(r.kind==='sprint')return (r.elapsedMilliseconds===null?'Time not recorded':r.elapsedMilliseconds/1000+' s')+' · '+r.segmentMetres+' m '+(r.measurementScope==='timed-zone-only'?'timed zone':'segment')+(r.runInMetres===null?'':' · Run-in '+r.runInMetres+' m')+(r.runOutMetres===null?'':' · Run-out '+r.runOutMetres+' m');
 const amount=r.amount+' '+({reps:'reps',hold:'s',distance:'m'}[r.kind]??'');
 return amount+(side?' · '+side:'')+(r.load?' · '+r.load.value+' '+r.load.unit+' ('+r.load.basis+')':'');
}
const digest=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(x)))),b=>b.toString(16).padStart(2,'0')).join('');
// The active view follows the canonical cursor, not an independently
// advanced local counter. Legacy single-step correction fixture retained.
const workStep=()=>active?state?.steps.find(s=>s.key===state.cursor.step):state?.steps.find(s=>s.kind==='work');
const isRest=step=>active&&step?.kind==='rest';
const makeId=()=> 'fixture-ui-'+crypto.randomUUID();
function enqueue(command){
 try{persist({scope:state.scope,command});send();}catch{outbox=null;status('Storage unavailable. Recording stopped.');render();}
}
const actualFields=['reps','actual-load','elapsed','run-in','run-out'];
const clearActual=()=>{for(const id of actualFields)$(id).value='';};
const hasUnsavedInput=()=>actualFields.some(id=>!$(id).disabled&&$(id).value.trim()!=='');
 // A clock is a local measurement aid only. No wall-clock reconstruction,
 // no auto-completion, no guessing across reload or hidden-page intervals.
 let clock=null,timerNote='',clockTick=null;
 const timerStep=()=>{const s=workStep();return active&&s&&(isRest(s)||s.dose?.kind==='hold')?s:null;};
 const timerTarget=s=>isRest(s)&&Number.isSafeInteger(s.seconds)&&s.seconds>=0?[s.seconds,s.seconds]:s?.dose?.kind==='hold'&&Array.isArray(s.dose.range)&&s.dose.range.length===2&&s.dose.range.every(v=>Number.isSafeInteger(v)&&v>=0)&&s.dose.range[0]<=s.dose.range[1]?s.dose.range:null;
 const elapsedSeconds=()=>clock?Math.max(0,Math.floor((clock.stopped??performance.now())-clock.started)/1000):0;
 const clockValid=()=>clock&&state&&clock.scope===state.scope&&clock.step===timerStep()?.key&&clock.revision===state.revision;
 function stopTick(){if(clockTick!==null){clearInterval(clockTick);clockTick=null;}}
 function resetClock(note=''){stopTick();clock=null;timerNote=note;}
 function renderClock(){
  const step=timerStep();
  if(clock&&!clockValid())resetClock();
  const blocked=busy||!!pending||!outbox||!step;
  $('timer-panel').hidden=!step;
  $('timer-start').disabled=blocked||!!clock;
  $('timer-stop').disabled=blocked||!clock||clock.stopped!==null;
  $('timer-use').disabled=blocked||!clock||clock.stopped===null||elapsedSeconds()>86400;
  $('timer-reset').disabled=blocked||!clock;
  const seconds=Math.floor(elapsedSeconds()),target=step?timerTarget(step):null;
  $('timer-display').textContent=clock?String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0'):'00:00';
  $('timer-target').textContent=target?'Target: '+(target[0]===target[1]?target[0]:target[0]+'–'+target[1])+' seconds':'No prescribed duration';
  $('timer-note').textContent=timerNote||(clock?(clock.stopped===null?(target!==null&&seconds>=target[0]?'Target reached. Stop when ready.':'Timing…'):'Stopped. Use measured time or enter actual manually.'):'Start a local timer or enter actual seconds manually.');
 }
 function interruptClock(){if(clock){resetClock('Timer interrupted. Enter actual seconds manually or start a new timer.');render();}}
 document.addEventListener('visibilitychange',()=>{if(document.hidden)interruptClock();});
 window.addEventListener('pagehide',interruptClock);
 $('timer-start').onclick=()=>{if($('timer-start').disabled)return;clock={scope:state.scope,step:timerStep().key,revision:state.revision,started:performance.now(),stopped:null};timerNote='';clockTick=setInterval(renderClock,200);render();};
 $('timer-stop').onclick=()=>{if($('timer-stop').disabled||!clockValid())return;clock.stopped=performance.now();stopTick();renderClock();};
 $('timer-reset').onclick=()=>{if($('timer-reset').disabled)return;resetClock();render();};
 $('timer-use').onclick=()=>{if($('timer-use').disabled||!clockValid())return;$('reps').value=String(Math.floor(elapsedSeconds()));resetClock();render();};
const namedSide=step=>['left','right'].includes(step?.side)&&step.measurementScope==='one-named-side'&&['per-side','per-leg','per-arm'].includes(step.dose?.sideBasis);
const supportedStep=step=>!!step&&(isRest(step)||step.kind==='work'&&(
 step.dose?.kind==='sprint'&&active&&step.dose.sideBasis==='total'&&['timed-zone-only','prescribed-segment'].includes(step.dose.measurementScope)&&step.load===null||
 ['reps','hold','distance'].includes(step.dose?.kind)&&(step.dose.sideBasis==='total'||active&&namedSide(step)&&['reps','hold'].includes(step.dose.kind))&&(step.load===null||step.dose.kind==='reps'&&['kg','lb'].includes(step.load.unit)&&step.load.basis==='combined')
));
// Narrow private workspace switcher for the already-admitted shared distance
// workout. No production route, role grant, persistence or new workout writer.
const workspaceBase=/^\/([abc])\/(?:distance|client)\/active$/.exec(prefix);
let workspaceOpen=false,workspaceLoading=false,workspaceGeneration=0,workspacePage=null,workspaceMessage='';
const workspaceBlocked=()=>!workspaceBase||!state||!outbox||!!pending||!!clock||hasUnsavedInput()||busy&&!workspaceLoading;
function clearWorkspace(message=''){
 workspaceGeneration++;workspaceOpen=false;workspacePage=null;workspaceMessage=message;
}
function renderWorkspace(){
 const root=$('workspace-nav');if(!root)return;
 root.hidden=!workspaceBase||!state||!outbox;
 if(workspaceBlocked()&&workspaceOpen)clearWorkspace();
 $('browse-workspaces').disabled=workspaceBlocked()||workspaceLoading;
 $('workspace-panel').hidden=!workspaceOpen;
 $('workspace-message').textContent=workspaceMessage;
 const list=$('workspace-list');list.replaceChildren();
 $('workspace-next').hidden=!workspacePage?.next;
 $('workspace-next').disabled=workspaceLoading||workspaceBlocked();
 if(!workspaceOpen||!workspacePage)return;
 for(const context of workspacePage.contexts){
  const button=document.createElement('button');button.type='button';
  button.textContent=context.mode==='client'?'Open Client workouts':context.mode==='athlete'?'Open Athlete workouts':'Context unavailable';
  button.disabled=workspaceLoading||workspaceBlocked()||!['athlete','client'].includes(context.mode);
  button.onclick=()=>enterWorkspace(context);list.append(button);
 }
}
async function workspacePost(operation,body){
 const r=await fetch('/'+workspaceBase[1]+'/workspace/'+operation,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});
 if(!r.ok)throw Error('held');return r.json();
}
async function loadWorkspaces(after=null){
 if(workspaceBlocked()||workspaceLoading)return;
 workspaceOpen=true;workspacePage=null;workspaceMessage='Checking available workspaces…';
 const generation=++workspaceGeneration;workspaceLoading=true;busy=true;render();
 try{
  const page=await workspacePost('page',{limit:10,after});
  if(generation!==workspaceGeneration||document.hidden)return;
  if(!Array.isArray(page.contexts)||page.contexts.length>10)throw Error('held');
  workspacePage=page;workspaceMessage=page.contexts.length?'Choose a workspace.':'No available workspaces.';
 }catch{if(generation===workspaceGeneration){workspacePage=null;workspaceMessage='Workspace access unavailable. Refresh to try again.';}}
 finally{workspaceLoading=false;busy=false;render();}
}
async function enterWorkspace(context){
 if(workspaceBlocked()||workspaceLoading||!workspaceOpen)return;
 const generation=++workspaceGeneration;workspacePage=null;workspaceMessage='Checking workspace access…';workspaceLoading=true;busy=true;render();
 try{
  const next=await workspacePost('entry',context);
  if(generation!==workspaceGeneration||document.hidden)return;
  const expected='/'+workspaceBase[1]+'/'+(context.mode==='client'?'client':'distance')+'/active';
  if(next.path!==expected)throw Error('held');
  clearWorkspace();location.assign(next.path);
 }catch{if(generation===workspaceGeneration){workspacePage=null;workspaceMessage='Workspace access changed. Refresh to try again.';}}
 finally{workspaceLoading=false;busy=false;render();}
}
if($('workspace-nav')){
 $('browse-workspaces').onclick=()=>loadWorkspaces();
 $('workspace-next').onclick=()=>{if(workspacePage?.next)loadWorkspaces(workspacePage.next);};
 $('workspace-close').onclick=()=>{clearWorkspace();renderWorkspace();};
 document.addEventListener('visibilitychange',()=>{if(document.hidden){clearWorkspace();renderWorkspace();}});
 window.addEventListener('pagehide',()=>{clearWorkspace();renderWorkspace();});
}
function renderDay(){
 $('day-nav').hidden=!active||!state?.day;
 $('mode-label').textContent=state?.mode==='client'?'BFit · Client':state?.mode==='athlete'||state&&!active?'BFit · Athlete':'BFit · Workout';
 const root=$('day-list');root.replaceChildren();$('next-exercise').hidden=true;$('switch-note').textContent='';
 if(!active||!state?.day)return;
 const day=state.day,selected=day.sessions.find(s=>s.blocks.some(b=>b.block===day.selected));
 if(!selected)return;
 const current=selected.blocks.find(b=>b.block===day.selected),blocked=busy||!!pending||!outbox||hasUnsavedInput()||!!clock;
 const label=s=>({'fixture-am':'Morning','fixture-mid':'Midday','fixture-midday':'Midday','fixture-pm':'Afternoon'})[s]??s;
 $('session-title').textContent=label(selected.id)+' · '+current.exercise;
 const go=b=>{if(busy||pending||!outbox||hasUnsavedInput()||clock)return;const path=day.routes?.[b.block];if(typeof path==='string'&&/^\/[abc](?:\/(?:loaded|hold|distance|pm|speed|lift|client))?\/active$/.test(path))location.assign(path);};
 for(const session of day.sessions){
  const section=document.createElement('section'),heading=document.createElement('h3');heading.textContent=label(session.id)+' · '+session.blocks.filter(b=>b.status==='complete').length+'/'+session.blocks.length+' exercises complete';section.append(heading);
  for(const b of session.blocks){
   const button=document.createElement('button');button.type='button';if(b.block===day.selected)button.setAttribute('aria-current','true');button.textContent=(b.block===day.selected?'Current: ':'Open ')+b.exercise+' · '+({'ready':'Ready','in-progress':'In progress','complete':'Complete','not-opened':'Not opened'}[b.status]??'Unavailable');
   button.disabled=blocked||b.block===day.selected||b.status==='not-opened'||!day.routes?.[b.block];button.onclick=()=>go(b);section.append(button);
  }
  root.append(section);
 }
 const next=selected.blocks.find(b=>b.order>current.order&&b.status!=='complete');
 if(current.status==='complete'&&next&&next.status!=='not-opened'&&day.routes?.[next.block]){const b=$('next-exercise');b.hidden=false;b.disabled=blocked;b.textContent='Next exercise: '+next.exercise;b.onclick=()=>go(next);}
 if(blocked)$('switch-note').textContent=pending?'Resolve pending recording before switching.':hasUnsavedInput()?'Save or clear your current entry before switching.':clock?'Finish or reset the timer before switching.':'Workout navigation unavailable.';
}
function render(){
 const step=workStep(),kind=step?.dose?.kind,rest=isRest(step),sprint=kind==='sprint',fly=sprint&&step.dose.measurementScope==='timed-zone-only',supported=supportedStep(step);
 const blocked=busy||!!pending||!outbox||!supported;
 $('active-info').hidden=!active;
 $('active-info').textContent=!active?'':!state?'Workout state unavailable.':state.cursor.state==='finished'?'Exercise complete.':!step?'Workout state unavailable.':(rest?'Recovery':'Set '+(state.steps.slice(0,state.cursor.index+1).filter(s=>s.kind==='work').length)+' of '+state.steps.filter(s=>s.kind==='work').length)+(state.cursor.state==='started'?' · In progress':'')+(rest&&step.seconds!==null&&step.seconds!==undefined?' · Target '+step.seconds+' seconds':'');
 $('measurement-fields').hidden=active&&!supported;
 const range=step?.dose?.range,loadRange=step?.load?.range;
 const fmt=r=>Array.isArray(r)&&r.length===2?r[0]===r[1]?String(r[0]):r[0]+'–'+r[1]:'';
 const target=rest?'':sprint?'Target: '+step.dose.segmentMetres+' m '+(fly?'timed zone':'segment'):(fmt(range)?'Target: '+fmt(range)+' '+({reps:'reps',hold:'seconds',distance:'m'}[kind]??'')+(fmt(loadRange)?' · '+fmt(loadRange)+' '+step.load.unit:''):'');
 $('prescribed-target').hidden=!active||!supported||!target;
 $('prescribed-target').textContent=target;
 $('side-info').hidden=!supported||!namedSide(step);
 $('side-info').textContent=namedSide(step)?(step.side==='left'?'Left':'Right')+' side · '+step.dose.sideBasis:'';
 $('sprint-fields').hidden=!sprint||!supported;
 $('fly-fields').hidden=!fly||!supported;
 $('elapsed').disabled=blocked||!sprint;$('run-in').disabled=blocked||!fly;$('run-out').disabled=blocked||!fly;
 $('start-step').hidden=!active||!step||state?.cursor.state!=='ready';
 $('start-step').disabled=blocked||!!clock;
 $('skip-rest').hidden=!rest;$('skip-rest').disabled=blocked||!!clock;
 $('save').textContent=rest?'Save recovery':'Save result';
 $('amount-label').textContent=rest?'Actual recovery (seconds)':sprint?(fly?'Measured timed zone (meters)':'Measured segment (meters)'):kind==='hold'?'Hold (seconds)':kind==='distance'?'Distance (meters)':'Repetitions';
 $('reps').step=kind==='distance'||sprint?'0.001':'1';
 $('load-fields').hidden=!supported||rest||step.load===null;
 if(supported&&!rest&&step.load)$('load-label').textContent='Actual load ('+step.load.unit+', '+step.load.basis+')';
 $('reps').disabled=busy||!!pending||!outbox||!supported;$('actual-load').disabled=$('reps').disabled;
 $('save').disabled=blocked||!!clock;$('retry').disabled=busy||held||!pending;
 $('pending').textContent=pending?'One pending workout action retained on this device.':'No pending workout action.';
 $('review-conflict').hidden=!conflict||!pending;$('review-conflict').disabled=busy;
 $('conflict-panel').hidden=!review;$('keep-saved').disabled=busy;$('use-pending').disabled=busy||!review||same(review.savedResult,review.pendingResult);
 if(review){$('comparison').textContent='Saved: '+resultLabel(review.savedResult,review.side)+'. Pending: '+resultLabel(review.pendingResult,review.side)+'.';}
 renderClock();renderDay();renderWorkspace();
}
async function getState(){const r=await fetch(prefix+'/state',{cache:'no-store'});if(!r.ok)throw Error('held');return r.json();}
async function post(path,x){const r=await fetch(prefix+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(x),cache:'no-store'});if(!r.ok){const e=Error('held');e.held=r.status===409;throw e;}return r.json();}
function persist(x){outbox.write(x);pending=x;render();}
async function send(){
 if(busy||held||!pending)return;busy=true;render();status('Checking save…');
 try{
  const x=pending,expected=await digest(x.command);
  let receipt=await post('/receipt',x);
  const match=r=>r.scope===x.scope&&r.commandDigest===expected;
  if(!match(receipt))throw Error('receipt mismatch');
  if(receipt.status==='conflict'){held=true;conflict=true;status('Conflict held. Original action retained.');return;}
  if(receipt.status==='absent'){
   await post('/record',x);
   receipt=await post('/receipt',x);
  }
  if(!match(receipt)||receipt.status!=='confirmed'||receipt.revision!==x.command.base+1)throw Error('unverified receipt');
  persist(null);conflict=false;review=null;held=false;clearActual();
  try{const next=await getState();if(next.scope!==x.scope)throw Error('scope changed');state=next;}catch{state=null;}
  status('Saved. Receipt verified.');
 }catch(e){if(e.held){held=true;status('Access or action held. Original action retained.');}else status('Save not confirmed. Retry same action.');}
 finally{busy=false;render();}
}
$('save').onclick=()=>{
 if(busy||!outbox||pending||!state||clock)return;
 const step=workStep(),kind=step?.dose?.kind,rest=isRest(step),sprint=kind==='sprint';
 if(!supportedStep(step))return;
 const validDecimal=(v,max)=>Number.isFinite(v)&&v>=0&&v<=max&&Math.abs(v*1000-Math.round(v*1000))<1e-7;
 const amount=Number($('reps').value);
 if(!$('reps').value.trim()||!validDecimal(amount,kind==='distance'||sprint?100000:86400)||kind!=='distance'&&!sprint&&!Number.isSafeInteger(amount)||sprint&&amount<=0){status(kind==='reps'?'Enter actual repetitions.':'Enter a valid actual measurement.');return;}
 let load=null;
 if(!rest&&step.load!==null){
  const value=Number($('actual-load').value);
  if(kind!=='reps'||step.load.basis!=='combined'||!['kg','lb'].includes(step.load.unit)||!$('actual-load').value.trim()||!validDecimal(value,20000)){status('Enter actual load.');return;}
  load={value,unit:step.load.unit,basis:step.load.basis};
 }
 let result=rest?{seconds:amount}:{kind,amount,sideBasis:step.dose.sideBasis,load};
 if(sprint){
  const nullable=id=>$(id).value.trim()===''?null:Number($(id).value),elapsed=nullable('elapsed'),fly=step.dose.measurementScope==='timed-zone-only',runIn=fly?nullable('run-in'):null,runOut=fly?nullable('run-out'):null;
  if(elapsed!==null&&(!validDecimal(elapsed,86400)||elapsed<=0)||runIn!==null&&!validDecimal(runIn,100000)||runOut!==null&&!validDecimal(runOut,100000)){status('Enter valid measured sprint values.');return;}
  result={kind:'sprint',segmentMetres:amount,elapsedMilliseconds:elapsed===null?null:Math.round(elapsed*1000),measurementScope:step.dose.measurementScope,runInMetres:runIn,runOutMetres:runOut};
 }
 const actual=active?null:state.actuals.find(a=>a.step===step.key&&a.status==='recorded'),id=makeId();
 const command=actual?{id,base:state.revision,kind:'correction',events:[{id:id+'-edit',step:step.key,previous:actual.head,reason:'entry-error',result}]}:{id,base:state.revision,kind:'work',events:[...(active&&state.cursor.state==='started'?[]:[{id:id+'-start',step:step.key,action:'start',result:null}]),{id:id+'-done',step:step.key,action:'complete',result}]};
 enqueue(command);
};
$('start-step').onclick=()=>{
 if(!active||busy||pending||!outbox||state?.cursor.state!=='ready'||$('start-step').disabled)return;
 const id=makeId(),step=workStep();if(!step)return;
 enqueue({id,base:state.revision,kind:'work',events:[{id:id+'-start',step:step.key,action:'start',result:null}]});
};
$('skip-rest').onclick=()=>{
 if(!active||busy||pending||!outbox||clock||!isRest(workStep()))return;
 const id=makeId();enqueue({id,base:state.revision,kind:'work',events:[{id:id+'-skip',step:workStep().key,action:'skip',result:null}]});
};
$('retry').onclick=send;
for(const id of actualFields)$(id).addEventListener('input',()=>{renderDay();renderWorkspace();});
async function readConflict(){
 const x=pending,r=await post('/conflict',x);
 if(r.scope!==x.scope||r.commandDigest!==await digest(x.command)||!Number.isSafeInteger(r.revision)||r.revision<=x.command.base||!r.savedResult||!r.pendingResult||!same(r.pendingResult,x.command.events.at(-1).result)||r.step!==x.command.events.at(-1).step||typeof r.head!=='string')throw Error('review mismatch');
 return r;
}
$('review-conflict').onclick=async()=>{
 if(busy||!conflict||!pending)return;busy=true;review=null;render();
 try{review=await readConflict();status('Review both results. Nothing changed.');}
 catch{status('Unable to review. Original action retained.');}
 finally{busy=false;render();}
};
async function resolveConflict(usePending){
 if(busy||!review||!pending)return;
 busy=true;render();
 try{
  const next=await readConflict();
  if(JSON.stringify(next)!==JSON.stringify(review)){review=null;status('Saved result changed. Review again.');return;}
  if(usePending){
   if(same(next.savedResult,next.pendingResult))throw Error('no change');
   const id='fixture-ui-'+crypto.randomUUID(),command={id,base:next.revision,kind:'correction',events:[{id:id+'-edit',step:next.step,previous:next.head,reason:'entry-error',result:next.pendingResult}]};
   // Explicit user choice, new command, new base/head. Original stale command
   // never sent; atomically replace local pending only after current review.
   persist({scope:next.scope,command});review=null;conflict=false;held=false;
  }else{
   persist(null);review=null;conflict=false;held=false;state=null;clearActual();
   try{state=await getState();if(state.scope!==next.scope)state=null;}catch{state=null;}
   status('Saved result kept. Pending draft cleared.');
  }
 }catch{status('Unable to resolve. Pending action retained.');}
 finally{busy=false;render();}
 if(usePending&&!held&&pending&&!review)await send();
}
$('keep-saved').onclick=()=>resolveConflict(false);
$('use-pending').onclick=()=>resolveConflict(true);
try{state=await getState();if(active&&!['athlete','client'].includes(state.mode))throw Error('unsupported context');outbox=await openAthleteOutbox(state.scope);pending=outbox.pending;if(timerStep()&&state.cursor.state==='started')timerNote='Previous clock not available. Enter actual seconds manually or start a new timer.';status(pending?'Pending workout action retained. Retry same action.':'Ready.');}
catch{state=null;outbox=null;status('Access or local storage unavailable.');}
render();
