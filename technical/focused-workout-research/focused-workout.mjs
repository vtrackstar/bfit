// Presentation only. Original native form, validation, safety, timers and save callbacks remain in place.
const marked='bfit-focus-hidden';
function button(parent,label,fn){const b=document.createElement('button');b.type='button';b.dataset.bfitFocusAction='true';b.textContent=label;b.addEventListener('click',fn);parent.append(b);return b;}
function elem(parent,tag,label){const e=document.createElement(tag);e.textContent=label;parent.append(e);return e;}
// Focus the current workout prompt rather than a numeric field: entering a workout should not summon a phone keyboard.
function focusPrompt(status,panel){status.focus({preventScroll:true});panel.scrollIntoView({block:'start'});}
export function mountFocusedWorkout({form,steps,reviewNodes=[],overviewNodes=[],title='Workout',cue='',guard=()=>true,startIndex=0}){
 if(!(form instanceof HTMLFormElement)||!form.isConnected||!Array.isArray(steps)||!steps.length||steps.length>100||form.querySelector('[data-bfit-focused]'))return null;
 if(!Number.isInteger(startIndex)||startIndex<0||startIndex>=steps.length)return null;
 const nodes=steps.map(s=>s.container);
 if(new Set(nodes).size!==nodes.length||steps.some(s=>!form.contains(s.container)||!s.container.contains(s.input)||typeof s.title!=='string'||typeof s.target!=='string'||!(s.input instanceof HTMLInputElement)||s.input.type!=='number'||s.input.disabled)||reviewNodes.some(n=>!form.contains(n)||nodes.some(x=>n.contains(x)||x.contains(n))))return null;
 // External overview nodes must be known and never contain the form or a safety/status control.
 if(overviewNodes.some(n=>!n?.isConnected||n.contains(form)||form.contains(n)||n.matches('[role=alert],[role=status],[data-stop-warning]')||n.querySelector('[role=alert],[role=status],[data-stop-warning],#painHint,#painNotice,[name=pain],#logPain')))return null;
 // The adapter must explicitly name only ordinary review controls. Never hide safety controls.
 if(reviewNodes.some(n=>n.matches('#logPain,#painNotice,[role=alert]')||n.querySelector('#logPain,#painNotice,[role=alert],[name=pain]')))return null;
 const panel=document.createElement('section');panel.dataset.bfitFocused='true';panel.setAttribute('aria-label','Focused workout');panel.className='bfit-focused-panel';form.prepend(panel);
 const heading=elem(panel,'h2',title),status=elem(panel,'p','');status.setAttribute('role','status');status.tabIndex=-1;
 const target=elem(panel,'p','');target.className='bfit-focused-target';
 const reminder=elem(panel,'p',cue);
 const actions=elem(panel,'div','');actions.className='bfit-focused-actions';
 let current=-1;
 const touched=new Set();const hide=(n,on)=>{n.classList.toggle(marked,on);touched.add(n);};
 function clear(){for(const n of touched)n.classList.remove(marked);panel.removeAttribute('data-bfit-active-view');}
 function paint(focus=false){
  clear();actions.replaceChildren();target.hidden=false;reminder.hidden=false;
  if(!guard())current=-1;
  if(current<0){const ready=guard();status.textContent=ready?'Ready when you are. Review your workout below.':'Review the original safety or workout status below.';target.hidden=true;reminder.hidden=true;const start=button(actions,'Start focused workout',()=>{if(guard()){current=startIndex;paint(true);}});start.className='primary';start.disabled=!ready;if(focus)focusPrompt(status,panel);return;}
  if(current===steps.length){status.textContent='Review your entries, answer the remaining questions and use the original Save session button.';target.hidden=true;reminder.hidden=true;button(actions,'Back to last set',()=>{current--;paint(true);});button(actions,'Show full workout',()=>{current=-1;paint(true);});if(focus)focusPrompt(status,panel);return;}
  const step=steps[current];status.textContent='Set '+(current+1)+' of '+steps.length+' · '+step.title;target.textContent=step.target;
  panel.dataset.bfitActiveView='true';for(const n of overviewNodes)hide(n,true);
  for(const [i,n] of nodes.entries())hide(n,i!==current);
  for(const n of reviewNodes)hide(n,true);
  if(current>startIndex)button(actions,'Previous set',()=>{current--;paint(true);});
  button(actions,current+1===steps.length?'Review session':'Next set',()=>{
   if(!guard()||!step.input.reportValidity())return;
   // Navigation is not completion and does not dispatch a save or mark a result.
   current++;paint(true);
  }).className='primary';
  button(actions,'Show full workout',()=>{current=-1;paint(true);});
  if(focus)focusPrompt(status,panel);
 }
 paint();
 const preventPrematureSubmit=e=>{if(current>=0&&current<steps.length){e.preventDefault();e.stopImmediatePropagation();}};
 const preventEnter=e=>{if(e.key==='Enter'&&e.target instanceof HTMLInputElement&&e.target.type==='number'&&current>=0&&current<steps.length)e.preventDefault();};
 // Observe existing native answers after their handlers; never clear or write a safety hold.
 const onNativeInput=()=>{if(form.isConnected&&!guard())paint();else if(form.isConnected&&current<0&&actions.querySelector('button')?.disabled)paint();};
 // Restore external navigation if the native renderer removes the form, including pain stops or route changes.
 const observer=new MutationObserver(()=>{if(!form.isConnected){clear();observer.disconnect();}});observer.observe(form.ownerDocument.body,{childList:true,subtree:true});
 form.addEventListener('input',onNativeInput);form.addEventListener('change',onNativeInput);
 form.addEventListener('submit',preventPrematureSubmit,true);form.addEventListener('keydown',preventEnter,true);
 return {dispose(){observer.disconnect();clear();form.removeEventListener('input',onNativeInput);form.removeEventListener('change',onNativeInput);form.removeEventListener('submit',preventPrematureSubmit,true);form.removeEventListener('keydown',preventEnter,true);panel.remove();},state:()=>current};
}
// Narrow source-specific adapter. Declines milestones with separate floor-work fields.
export function attachPushupWorkout(doc=document){
 const form=doc.querySelector('form#logForm');
 if(!form||form.querySelector('#floor0')||form.querySelector('[data-bfit-focused]'))return null;
 const rows=[...form.querySelectorAll('tr')].filter(tr=>tr.querySelector('input[id^=rep]'));
 if(!rows.length||rows.some((row,i)=>row.querySelector('input')?.id!=='rep'+i||row.cells.length!==3))return null;
 const steps=rows.map((row,i)=>({container:row,input:row.querySelector('input'),title:'Push-up',target:row.cells[1].textContent.trim()+' reps'}));
 const reviewNodes=[];
 for(const id of ['recovery','effort','sessionNote']){
  const input=form.querySelector('#'+id),label=form.querySelector('label[for="'+id+'"]');
  if(input&&label){reviewNodes.push(input,label);const group=input.nextElementSibling;if(group?.matches('fieldset.tap-options')&&group.querySelector('input[name="'+id+'Choice"]'))reviewNodes.push(group);}
 }
 const save=[...form.querySelectorAll('button')].find(b=>b.textContent.trim()==='Save session');if(save)reviewNodes.push(save);
 // Existing lowering, substitution, pain and timer UI stay visible in this initial slice.
 const nav=doc.querySelector('main > nav[aria-label="Guide sections"]');const overviewNodes=nav&&[...nav.querySelectorAll('button[data-page]')].map(n=>n.dataset.page).join('|')==='start|setup|workout|progress'?[nav]:[];
 return mountFocusedWorkout({form,steps,reviewNodes,overviewNodes,title:'Focused push-up workout',cue:'Chest and hips move together. Keep breathing.',guard:()=>form.isConnected&&!['yes','unsure'].includes(form.querySelector('#logPain')?.value)});
}

export function attachPullupWorkout(doc=document){
 const form=doc.querySelector('form#workout[data-draft="workout"]');
 if(!form||form.querySelector('[data-bfit-focused]'))return null;
 const r1=form.querySelector('#r1'),r2=form.querySelector('#r2'),card=form.closest('section.card'),metric=card?.querySelector('.metric')?.textContent.trim();
 if(!r1||!r2||!metric)return null;
 const pair=/^(\d+)\s*\/\s*(\d+) reps$/.exec(metric),remaining=/^Set 2 only: (\d+) reps$/.exec(metric);
 const credited=!!card&&[...card.querySelectorAll('p.status')].some(p=>p.textContent.includes('Your starting-check reps count as set one today.'));
 if(!pair&&!remaining||remaining&&!r1.readOnly||credited&&(!pair||r1.value===''))return null;
 // Explicit native wording is the only basis for skipping credited assessment work.
 const steps=[{container:r1.parentElement,input:r1,title:'Pull-up',target:(pair?.[1]??'0')+' reps'},{container:r2.parentElement,input:r2,title:'Pull-up',target:(pair?.[2]??remaining?.[1])+' reps'}];
 const reviewNodes=[...form.querySelectorAll('fieldset')].filter(n=>n.querySelector('input[name=effort],input[name=recovery],input[name=changed],input[name=bridge]'));
 for(const id of ['note','changeNote']){const input=form.querySelector('#'+id),label=form.querySelector('label[for="'+id+'"]');if(input&&label)reviewNodes.push(input,label);}
 const save=[...form.querySelectorAll('button')].find(b=>b.textContent.trim()==='Save session');if(save)reviewNodes.push(save);
 const nav=doc.querySelector('main > nav#nav[aria-label="Guide pages"]');const overviewNodes=nav&&nav.querySelector('a[href="#workout"]')?[nav]:[];
 return mountFocusedWorkout({form,steps,reviewNodes,overviewNodes,title:'Focused pull-up workout',cue:'Keep each repetition controlled. Rest longer if needed.',startIndex:credited||remaining?1:0,guard:()=>form.isConnected&&!form.querySelector('input[name=pain][value=yes]:checked,input[name=pain][value=unsure]:checked')});
}

// Timed mode reorders only native presentation; never owns the clock or its lifecycle.
export function attachRunningWorkout(doc=document){
 const section=doc.querySelector('section#workout'),start=section?.querySelector('#start'),pause=section?.querySelector('#pause'),timer=section?.querySelector('.timer-panel'),preview=section?.querySelector('.workout-preview'),steps=section?.querySelector('#steps')?.closest('details'),controls=start?.parentElement,state=section?.querySelector('#timerState');
 if(!section||section.hidden||!start||!pause||!timer||!preview||!steps||!controls||!state||section.querySelector('[data-bfit-timed-focus]')||[preview,steps,timer,controls].some(n=>n.parentElement!==section))return null;
 const panel=doc.createElement('details');panel.dataset.bfitTimedFocus='true';elem(panel,'summary','Workout plan and all steps');
 const previewMark=doc.createComment('original preview position'),stepsMark=doc.createComment('original steps position');
 preview.before(previewMark);steps.before(stepsMark);controls.after(panel);
 // Hide only the reviewed discovery copy and guide-section links; retain title, Hub exit,
 // native status/backup/safety notices, timer warning, device options and workout instructions.
 const header=doc.querySelector('main > header'),intro=header?[...header.children].filter(n=>n.matches('p')):[],entry=header?.querySelector('a.cta[href="#startHere"]'),jump=doc.querySelector('main > nav.jump[aria-label="Guide sections"]');
 const reviewed=header?.querySelector('h1')?.textContent==='Your First 5K'&&intro.length===3&&intro[0].textContent.startsWith('Build toward five kilometers')&&intro[1].textContent.startsWith('Five kilometers is about 3.1 miles')&&intro[2].textContent.startsWith('I designed this program')&&entry&&jump;
 const overviewNodes=reviewed?[...intro,entry,jump]:[];
 const back=button(section,'Show workout overview',()=>restore(true));panel.after(back);back.hidden=true;
 let focused=false;
 function restore(explicit=false){if(!focused)return;for(const n of overviewNodes)n.classList.remove(marked);previewMark.after(preview);stepsMark.after(steps);panel.hidden=true;panel.open=false;back.hidden=true;section.classList.remove('bfit-timed-active');focused=false;if(explicit&&!section.hidden){const title=section.querySelector('#workoutTitle');if(title){title.tabIndex=-1;focusPrompt(title,section);}}}
 function focus(){
  if(focused||section.hidden||!start.disabled||pause.disabled||state.textContent!=='Timer running')return;
  focused=true;for(const n of overviewNodes)n.classList.add(marked);panel.hidden=false;panel.append(preview,steps);panel.open=false;back.hidden=false;section.classList.add('bfit-timed-active');
  timer.scrollIntoView({block:'start'});
 }
 panel.hidden=true;
 // Original native start handler runs first. A denied start leaves the overview unchanged.
 start.addEventListener('click',focus);
 const observer=new MutationObserver(()=>{if(section.hidden)restore();});observer.observe(section,{attributes:true,attributeFilter:['hidden']});
 return {dispose(){restore();observer.disconnect();start.removeEventListener('click',focus);previewMark.remove();stepsMark.remove();panel.remove();back.remove();},state:()=>focused};
}

// One exercise at a time, using the native card and its original inputs/handlers.
// No save is inferred from Next, and any native safety/identity change returns to overview.
// Explicit view-only URL for native pages that do not own a hash router.
// Never restore an active cursor from a URL, write records, or invoke native start.
function makeActiveViewRoute({panel,enabled,fallback='',onExit}){
 const doc=panel.ownerDocument,win=doc.defaultView,fragment='#bfit-active-workout';
 const routed=enabled&&win&&typeof win.history?.pushState==='function'&&!doc.getElementById('bfit-active-workout');
 let priorHash=doc.location.hash===fragment?fallback:doc.location.hash,entered=false;
 const exit=()=>{entered=false;if(routed&&doc.location.hash===fragment)win.history.replaceState(win.history.state,'',doc.location.pathname+doc.location.search+priorHash);};
 const enter=()=>{if(!routed||entered)return;priorHash=doc.location.hash===fragment?fallback:doc.location.hash;win.history.pushState(win.history.state,'',fragment);entered=true;};
 const onRoute=()=>{if(entered&&doc.location.hash!==fragment){entered=false;onExit();}else if(!entered&&doc.location.hash===fragment)exit();};
 if(routed){panel.id='bfit-active-workout';exit();win.addEventListener('popstate',onRoute);win.addEventListener('hashchange',onRoute);}
 return {enter,exit,dispose(){if(routed){win.removeEventListener('popstate',onRoute);win.removeEventListener('hashchange',onRoute);exit();}}};
}
export function mountExerciseCards({host,readCards,identity,guard,eligible=()=>true,title='Workout',noun='Exercise',overviewNodes=[],viewRoute=false}){
 if(!host?.isConnected||host.previousElementSibling?.matches('[data-bfit-card-focus]'))return null;
 let cards=readCards(),scope=identity(),active=false,index=0;
 if(!cards.length||!guard()||!cards.some(eligible))return null;
 // Explicit, reviewed overview-only nodes. A containing workout or safety control is never eligible.
 if(overviewNodes.some(n=>!n?.isConnected||n.contains(host)||host.contains(n)||n.matches('[role=alert],[data-stop-warning],#gluteSafety,#gluteSharedStatus')||n.querySelector('[role=alert],[data-stop-warning],#sessionOutcome,#gluteSafety,#gluteSharedStatus')))return null;
 const panel=document.createElement('section');panel.dataset.bfitCardFocus='true';panel.className='bfit-focused-panel';panel.setAttribute('aria-label','Focused workout');host.before(panel);
 elem(panel,'h2',title);const status=elem(panel,'p','');status.setAttribute('role','status');status.tabIndex=-1;const actions=elem(panel,'div','');actions.className='bfit-focused-actions';
 const clear=()=>{for(const n of [...cards,...overviewNodes])n.classList.remove(marked);panel.removeAttribute('data-bfit-active-view');};
 const available=()=>cards.map((card,i)=>eligible(card)?i:-1).filter(i=>i>=0);
 const route=makeActiveViewRoute({panel,enabled:viewRoute,fallback:host.closest('#workout')?'#workout':'#title',onExit:()=>{active=false;paint();}});
 function paint(move=false){
  clear();actions.replaceChildren();
  if(!guard()||!cards.length){active=false;route.exit();panel.hidden=true;return;}
  panel.hidden=false;
  if(!active){route.exit();status.textContent='Choose Start workout to focus on one '+noun.toLowerCase()+' at a time.';const start=button(actions,'Start workout',()=>{if(!guard())return;const ready=available();if(!ready.length)return;active=true;index=ready[0];route.enter();paint(true);});start.className='primary';start.disabled=!available().length;if(move)focusPrompt(status,panel);return;}
  if(index>=cards.length){route.exit();status.textContent='Review your workout. Use the existing finish or saved-practice controls.';button(actions,'Show workout overview',()=>{active=false;paint(true);});if(move)focusPrompt(status,panel);return;}
  const current=cards[index];status.textContent=noun+' '+(index+1)+' of '+cards.length+' · '+current.querySelector('h3').textContent;
  panel.dataset.bfitActiveView='true';
  for(const n of overviewNodes)n.classList.add(marked);
  for(const [i,card] of cards.entries())card.classList.toggle(marked,i!==index);
  if(index>0)button(actions,'Previous '+noun.toLowerCase(),()=>{index--;paint(true);});
  button(actions,index===cards.length-1?'Review workout':'Next '+noun.toLowerCase(),()=>{if(!guard())return;index++;paint(true);}).className='primary';
  button(actions,'Show workout overview',()=>{active=false;paint(true);});
  if(move)focusPrompt(status,panel);
 }
 function reconcile(){
  const next=readCards(),id=identity(),reset=!guard()||id!==scope;if(reset){clear();active=false;index=0;scope=id;}
  if(next.length!==cards.length||next.some((card,i)=>card!==cards[i])){
   const previous=cards[index],wasActive=active,oldName=previous?.querySelector('h3')?.textContent;clear();cards=next;
   if(wasActive){
    // Stable movement order/name is checked before continuing after a native rerender.
    if(!cards[index]||cards[index].querySelector('h3')?.textContent!==oldName){active=false;index=0;}
    else if(!eligible(cards[index])){const nextIndex=available().find(i=>i>index);index=nextIndex??cards.length;}
   }
   paint();
  }else if(reset)paint();
 }
 const observer=new MutationObserver(reconcile);observer.observe(host,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled','hidden']});
 paint();
 return {dispose(){observer.disconnect();route.dispose();clear();panel.remove();},state:()=>({active,index})};
}
export function attachGlutesWorkout(doc=document){
 const host=doc.querySelector('#cards'),finish=doc.querySelector('#finish'),safety=doc.querySelector('#gluteSharedStatus'),outcome=doc.querySelector('#sessionOutcome');
 if(!host||!finish||!safety||!outcome)return null;
 const readCards=()=>[...host.children].filter(n=>n.matches('article')&&n.querySelector('h3')&&n.querySelector('fieldset input[type=number]'));
 const identity=()=>[doc.querySelector('#week')?.value,doc.querySelector('#day')?.value,doc.querySelector('#route')?.value].join('|');
 const guard=()=>safety.hidden&&!outcome.disabled&&!finish.hidden&&finish.textContent.trim()==='Finish workout'&&!['pain','unsure','urgent'].includes(outcome.value)&&readCards().every(n=>!!n.querySelector('input:not(:disabled)'));
 // Compact active view: retain title/day, instructions, safety, symptoms, workout fields and finish.
 // These exact native nodes contain discovery, commercial context, navigation and plan selection only.
 const overviewNodes=[doc.querySelector('main > header > aside[aria-label="Original self-directed routine"]'),doc.querySelector('main > header > p'),doc.querySelector('main > nav[data-bfit-task-contents]'),doc.querySelector('#training-setup')];
 // If generated HTML differs, keep the original full-page presentation instead of guessing.
 const reviewed=overviewNodes.every(Boolean)&&doc.querySelectorAll('main > header > p').length===1&&overviewNodes[3].contains(doc.querySelector('#week'))&&overviewNodes[3].contains(doc.querySelector('#day'));
 return mountExerciseCards({host,readCards,identity,guard,title:'Build Your Glutes',overviewNodes:reviewed?overviewNodes:[],viewRoute:reviewed});
}
export function attachMobilityWorkout(doc=document){
 const host=doc.querySelector('#workout #cards');if(!host)return null;
 const readCards=()=>[...host.children].filter(n=>n.matches('article.panel')&&n.querySelector('h3'));
 // Do not conceal a paused movement or any native hold. Current movement keeps its own symptom selector.
 const guard=()=>readCards().length===host.children.length&&readCards().length>0&&readCards().every(n=>n.querySelector('form')||[...n.querySelectorAll('p')].some(p=>p.textContent.includes('Practice recorded today.')))&&!readCards().some(n=>[...n.querySelectorAll('p')].some(p=>p.textContent.includes('This movement is paused')));
 // Keep native safety section, setup status (including save/storage errors), active instructions and history.
 // The setup form itself has no symptom reporting or save-status control; the status is its sibling.
 const hero=doc.querySelector('main > section.hero'),intro=hero?[...hero.children].filter(n=>n.matches('p')):[],setup=doc.querySelector('form#setup'),setupSection=setup?.parentElement,setupStatus=setupSection?.querySelector(':scope > #status[role="status"]');
 const setupHeading=setupSection?.querySelector(':scope > h2'),setupCopy=setupSection?.querySelector(':scope > p:not(#status)'),nav=doc.querySelector('main > nav[data-bfit-task-contents]'),links=hero?.querySelector(':scope > .bfit-nav-row');
 // Only the known discovery paragraphs and original setup nodes. Do not hide the hero movement cue.
 const reviewed=hero&&intro.length===3&&intro[0].textContent.startsWith('Choose a short routine')&&intro[1].textContent.startsWith('You can start here')&&intro[2].textContent.startsWith('Follow the written steps')&&setup?.querySelector('#setup-intro')&&setupStatus&&!setup.contains(setupStatus)&&setupHeading?.textContent==='Choose your starting point'&&setupCopy?.textContent.startsWith('If you already use Gamer Fit')&&nav&&links?.querySelector('#build-routine-link')&&links?.querySelector('#saved-routine-link')&&doc.querySelector('main > section.safety');
 const overviewNodes=reviewed?[intro[0],intro[1],links,nav,setupHeading,setupCopy,setup]:[];
 return mountExerciseCards({host,readCards,identity:()=>readCards().map(n=>n.querySelector('h3').textContent).join('|'),guard,eligible:n=>!!n.querySelector('form'),title:'Mobility routine',noun:'Movement',overviewNodes,viewRoute:true});
}

// Entry bridge for native route lifecycle. Presentation only; no separate persisted cursor.
export function installFocusedEntry(doc=document){
 const route=doc.location.pathname.replace(/\/index\.html$/,'/').replace(/\/$/,'');
 const match=[
 ['/milestones/first-push-up',attachPushupWorkout],
 ['/milestones/first-pull-up',attachPullupWorkout],
 ['/milestones/first-5k',attachRunningWorkout],
 ['/milestones/first-pistol-squat',attachPistolWorkout],
 ['/guides/build-your-conditioning',attachConditioningWorkout],
 ['/guides/build-your-glutes',attachGlutesWorkout],
 ['/guides/build-your-mobility',attachMobilityWorkout],
 ['/guides/weekend-warrior',attachWeekendWorkout],
 ['/guides/50-plus/plan',attachKeepMovingWorkout]
 ].find(([suffix])=>route.endsWith(suffix));
 if(!match||!doc.body)return null;
 let stopped=false,queued=false,controller=null,anchor=null;
 const selectors='[data-bfit-focused],[data-bfit-timed-focus],[data-bfit-card-focus],[data-bfit-pistol-focus],[data-bfit-conditioning-focus],[data-bfit-weekend-focus],[data-bfit-keep-moving-focus]';
 const scan=()=>{queued=false;if(stopped)return;if(anchor?.isConnected)return;if(controller){controller.dispose();controller=null;anchor=null;}
  const result=match[1](doc);if(result){controller=result;anchor=doc.querySelector(selectors);}};
 const request=()=>{if(!queued&&!stopped){queued=true;queueMicrotask(scan);}};
 const observer=new MutationObserver(request);observer.observe(doc.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','disabled']});scan();
 return {dispose(){stopped=true;observer.disconnect();controller?.dispose();}};
}

// Native Pistol session already has a typed, acknowledged record-set action.
// Only display the first unrecorded row by default; native successful rerender selects the next.
export function attachPistolWorkout(doc=document){
 const host=doc.querySelector('#screen');
 if(!host||doc.location.hash!=='#workout'||host.querySelector('[data-bfit-pistol-focus]'))return null;
 const cards=[...host.children].filter(n=>n.matches('.card')&&[...n.children].some(b=>b.matches('button')&&b.textContent.trim()==='Record set'));
 if(!cards.length||!cards.every(n=>n.querySelector('h3')&&n.querySelector('input[type=number]')))return null;
 const panel=doc.createElement('section');panel.dataset.bfitPistolFocus='true';panel.className='bfit-focused-panel';panel.setAttribute('aria-label','Focused workout');cards[0].before(panel);
 const title=elem(panel,'h2','Current set'),note=elem(panel,'p',''),actions=elem(panel,'div','');actions.className='bfit-focused-actions';note.tabIndex=-1;note.setAttribute('role','status');
 const intro=doc.querySelector('main > div.card:first-child'),copy=intro?.querySelector(':scope > p:not(.label)'),journey=intro?.querySelector(':scope > .actions[aria-label="Choose your experience"]'),shortcuts=intro?.querySelector(':scope > nav[aria-label="Training shortcuts"]'),contents=doc.querySelector('main > details');
 const reviewed=intro?.querySelector('h1')?.textContent==='Your First Pistol Squat'&&copy?.textContent.startsWith('Learn how to lower and stand on one leg')&&journey?.querySelector('#journey-assess-build')&&shortcuts?.querySelector('#journey-workout')&&contents?.querySelector('summary')?.textContent==='Contents';
 const overviewNodes=reviewed?[copy,journey,shortcuts,contents]:[];
 let active=true;
 function paint(){actions.replaceChildren();panel.toggleAttribute('data-bfit-active-view',active);for(const n of overviewNodes)n.classList.toggle(marked,active);for(const [i,n] of cards.entries())n.classList.toggle(marked,active&&i>0);
 title.textContent=active?'Current set':'Workout overview';note.textContent=active?cards[0].querySelector('h3').textContent+' · '+cards.length+' unrecorded sets remaining':'Review the remaining sets. Nothing is recorded by changing this view.';
 button(actions,active?'Show workout overview':'Focus current set',()=>{active=!active;paint();focusPrompt(note,panel);});}
 const clear=()=>{for(const n of [...cards,...overviewNodes])n.classList.remove(marked);};
 paint();return {dispose(){clear();panel.remove();},state:()=>active};
}
// Native conditioning timer owns the phase, clock, interruptions, and record.
// In ready/active timer state, group only the reviewed dose explanation, keep setup/safety and every native control visible.
export function attachConditioningWorkout(doc=document){
 const panel=doc.querySelector('#workout-panel'),card=panel?.firstElementChild,clock=card?.querySelector('#clock'),stop=card?.querySelector('[data-stop-warning]');
 if(!card||!clock||!stop||card.querySelector('[data-bfit-conditioning-focus]')||!card.querySelector('[data-timer]'))return null;
 const children=[...card.children],heading=children[0],planned=children[1],description=children[2],totals=children[3];
 if(!heading?.matches('h3')||!planned?.matches('p')||!planned.querySelector('strong')||!planned.textContent.includes('Effort')||!description?.matches('p')||!totals?.matches('p.small'))return null;
 // Only known dose paragraphs; do not collapse movement setup or stop instructions.
 const nodes=[planned,description,totals],marks=nodes.map(n=>{const mark=doc.createComment('native plan');n.before(mark);return mark;});
 const details=doc.createElement('details');details.dataset.bfitConditioningFocus='true';elem(details,'summary','Workout plan and prescribed effort');heading.after(details);details.append(...nodes);
 // The native ticket already exists. Collapse reviewed discovery and redundant resume copy only.
 const hero=doc.querySelector('main > .hero.companion-hero'),intro=hero?.querySelector('div > p:not(.eyebrow)'),heroActions=hero?.querySelector('div > .actions'),next=doc.querySelector('#next-action'),nextTitle=next?.querySelector('#next-title'),nextLink=next?.querySelector('#next-link'),nextCopy=next?.querySelector('#next-copy');
 const reviewed=hero?.querySelector('h1')?.textContent==='Your First Conditioning Workout'&&intro?.textContent.startsWith('Choose an activity you already know')&&heroActions?.querySelector('#hero-next')&&nextTitle&&nextLink&&nextCopy;
 // The original setup is disabled by the native active-ticket renderer. Hide it
 // only when that exact condition is true; keep calendar and plan/storage status.
 const plan=doc.querySelector('section#plan'),setup=plan?.querySelector('form#setup'),planIntro=plan?.querySelector(':scope > p:not(.eyebrow)');
 const reviewedSetup=setup?.querySelector('#setup-count')&&setup?.querySelector('#setup-save')&&planIntro?.textContent.startsWith('Choose an activity and tell me what you can comfortably do today')&&plan?.querySelector('#plan-message[role="status"]')&&plan?.querySelector('#calendar');
 const setupDisabled=()=>reviewedSetup&&[...setup.querySelectorAll('input,select,button')].every(n=>n.disabled);
 let compact=!!reviewed;
 const resumeOnly=()=>nextTitle?.textContent==='Your unfinished workout'&&nextCopy?.textContent==='Your workout is saved. Return to finish or record what you actually did.'&&nextLink?.textContent==='Resume workout'&&nextLink?.getAttribute('href')==='#workout';
 const paint=()=>{if(reviewed){intro.classList.toggle(marked,compact);heroActions.classList.toggle(marked,compact&&resumeOnly());next.classList.toggle(marked,compact&&resumeOnly());if(reviewedSetup){const hideSetup=compact&&resumeOnly()&&setupDisabled();setup.classList.toggle(marked,hideSetup);planIntro.classList.toggle(marked,hideSetup);}}};
 const toggle=reviewed?button(card,'Show workout overview',()=>{compact=!compact;paint();toggle.textContent=compact?'Show workout overview':'Focus workout';}):null;
 if(toggle)details.after(toggle);
 const nextObserver=new MutationObserver(paint);if(reviewed){nextObserver.observe(next,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['href','hidden']});if(reviewedSetup)nextObserver.observe(setup,{subtree:true,attributes:true,attributeFilter:['disabled']});}
 paint();
 const clearCompact=()=>{nextObserver.disconnect();if(reviewed)for(const n of [intro,heroActions,next])n.classList.remove(marked);if(reviewedSetup)for(const n of [setup,planIntro])n.classList.remove(marked);toggle?.remove();};
 // Keep native phase, clock and actions together ahead of explanatory paragraphs, without changing any handlers.
 const phase=clock.previousElementSibling,cue=phase?.previousElementSibling,actions=clock.nextElementSibling;
 if(cue?.matches('p.status')&&phase?.matches('p.small')&&actions?.matches('.actions')){
  const order=[cue,phase,clock,actions],anchors=order.map(n=>{const a=doc.createComment('native timer');n.before(a);return a;});heading.after(...order);
  return {dispose(){clearCompact();for(const [i,n] of order.entries()){anchors[i].after(n);anchors[i].remove();}for(const [i,n] of nodes.entries()){marks[i].after(n);marks[i].remove();}details.remove();}};
 }
 return {dispose(){clearCompact();for(const [i,n] of nodes.entries()){marks[i].after(n);marks[i].remove();}details.remove();}};
}

// Weekend Warrior already stores a free-text session log and a native circuit timer.
// Select a single existing session without marking it done or creating set records.
export function attachWeekendWorkout(doc=document){
 const host=doc.querySelector('#cards'),start=doc.querySelector('#start'),week=doc.querySelector('#w');
 if(!host||!start||!week||host.previousElementSibling?.matches('[data-bfit-weekend-focus]'))return null;
 const panel=doc.createElement('section');panel.dataset.bfitWeekendFocus='true';panel.className='bfit-focused-panel';panel.setAttribute('aria-label','Focused workout');host.before(panel);
 const heading=elem(panel,'h2','Workout overview'),status=elem(panel,'p','Choose your session.'),actions=elem(panel,'div','');actions.className='bfit-focused-actions';status.tabIndex=-1;status.setAttribute('role','status');
 const intro=doc.querySelector('main > header > p'),commercial=doc.querySelector('main > header > aside[aria-label="Original self-directed routine"]'),nav=doc.querySelector('main > nav[data-bfit-task-contents]'),setup=doc.querySelector('#training-setup');
 const reviewed=doc.querySelector('main > header > h1')?.textContent==='Weekend Warrior'&&intro?.textContent.startsWith('I built this four-week plan')&&commercial&&nav&&setup?.querySelector('summary')?.textContent==='Choose your days and time'&&doc.querySelector('#manual-safety');
 const overviewNodes=reviewed?[intro,commercial,nav,setup]:[];
 let active=null,scope=week.value,disposed=false,requested=null;
 const route=makeActiveViewRoute({panel,enabled:!!reviewed,onExit:()=>{active=null;paint();}});
 const cards=()=>[...host.children].filter(n=>n.matches('section[id^=card]')&&n.querySelector('h2 button')&&n.querySelector('.panel'));
 function paint(){
  const list=cards(),chosen=list.find(n=>n.id===active),blocked=start.disabled||week.value!==scope||!chosen||chosen.querySelector('.body')?.hidden;
  if(active&&blocked){active=null;scope=week.value;}
  if(active)route.enter();else route.exit();
  for(const n of overviewNodes)n.classList.toggle(marked,!!active);panel.toggleAttribute('data-bfit-active-view',!!active);
  for(const card of list)card.classList.toggle(marked,!!active&&card.id!==active);
  actions.replaceChildren();heading.textContent=active?'Current session':'Workout overview';status.textContent=active?chosen.querySelector('h2 button').textContent:'Choose your next workout or open a session below.';
  if(active)button(actions,'Show workout overview',()=>{active=null;paint();focusPrompt(status,panel);});
  else {const go=button(actions,'Open next workout',()=>start.click());go.className='primary';go.disabled=start.disabled;}
 }
 function beforeClick(e){if(e.target.closest('#start'))requested=cards().find(n=>'Open '+n.querySelector('h2 button').textContent===start.textContent)?.id??null;}
 function afterClick(e){
  if(disposed||start.disabled)return;
  // Acknowledge the native circuit start/resume before bringing the actual clock
  // into view; do not start the timer, collapse its instructions or change focus.
  const timerButton=e.target.closest('#timerButton');
  if(active==='card1'&&timerButton?.textContent==='Pause'){
   timerButton.closest('section[aria-label="Circuit timer"]')?.scrollIntoView({block:'start',behavior:'instant'});return;
  }
  const wasStart=e.target.closest('#start'),card=e.target.closest('#cards > section');
  if(!wasStart&&!card?.querySelector('h2 button')?.contains(e.target))return;
  const opened=cards().filter(n=>n.querySelector('h2 button').getAttribute('aria-expanded')==='true'&&!n.querySelector('.body')?.hidden);
  // Only use native open state; do not programmatically close other cards or affect safety accounting.
  const selected=card&&opened.includes(card)?card:wasStart?opened.find(n=>n.id===requested):null;requested=null;
  active=selected?.id??null;scope=week.value;paint();if(active)focusPrompt(status,panel);
 }
 doc.addEventListener('click',beforeClick,true);doc.addEventListener('click',afterClick);
 let last=cards();const obs=new MutationObserver(()=>{const next=cards();if(start.disabled||week.value!==scope||next.length!==last.length||next.some((n,i)=>n!==last[i])){active=null;scope=week.value;last=next;paint();}});
 obs.observe(host,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','disabled']});obs.observe(start,{attributes:true,attributeFilter:['disabled']});
 paint();return {dispose(){disposed=true;route.dispose();obs.disconnect();doc.removeEventListener('click',beforeClick,true);doc.removeEventListener('click',afterClick);for(const n of [...cards(),...overviewNodes])n.classList.remove(marked);panel.remove();}};
}
// Keep Moving is an existing weekly plan and weekly check-in, not a set recorder.
// An explicit day selection gives a compact read-only activity view; preserve the full plan for downloads.
export function attachKeepMovingWorkout(doc=document){
 const host=doc.querySelector('#weekPlan'),summary=doc.querySelector('#planSummary'),exercise=doc.querySelector('#planExerciseDetails'),safety=doc.querySelector('#sharedSafetyNote');
 if(!host||!summary||!exercise||!safety||host.previousElementSibling?.matches('[data-bfit-keep-moving-focus]'))return null;
 const cards=()=>[...host.children].filter(n=>n.matches('article.day')&&n.querySelector('.day-name')&&/^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/i.test(n.querySelector('.day-name').textContent.trim()));
 const guard=()=>safety.hidden&&summary.querySelector('h3')?.textContent==='Your starting week'&&cards().length===host.children.length&&cards().length>0;
 if(!guard())return null;
 const panel=doc.createElement('section');panel.dataset.bfitKeepMovingFocus='true';panel.className='bfit-focused-panel';panel.setAttribute('aria-label','Focused workout');host.before(panel);
 const heading=elem(panel,'h2','Choose your activity'),status=elem(panel,'p',''),actions=elem(panel,'div','');actions.className='bfit-focused-actions';status.tabIndex=-1;status.setAttribute('role','status');
 // This is a read-only day preview, not a new exercise session or logger.
 // Keep all movement instructions, safety warnings, choices that report symptoms,
 // plan summary, exercise details and save status visible.
 const main=doc.querySelector('main#main.wrap'),lead=main?.querySelector('header.hero > p.lead'),nav=main?.querySelector('nav.page-nav[aria-label="Keep Moving guide pages"]'),metrics=main?.querySelector('#strength > .metrics.hide-print'),settings=main?.querySelector('#schedule-settings'),strengthIntro=main?.querySelector('#strength > .section-head > p'),buildIntro=main?.querySelector('#build > .section-head > p');
 const reviewed=main?.querySelector('header h1')?.textContent==='Build a week you can repeat'&&lead?.textContent.startsWith('Your choices from page 2 are saved here')&&nav&&metrics?.querySelectorAll('.metric').length===3&&settings?.querySelector('h3')?.textContent==='Choose your schedule'&&strengthIntro?.textContent.startsWith('Activities that raise your breathing')&&buildIntro?.textContent.startsWith('This example uses your selections')&&doc.querySelector('#movementSafety')&&doc.querySelector('#returnSafety');
 const overviewNodes=reviewed?[lead,nav,metrics,settings,strengthIntro,buildIntro]:[];
 let selected=null;
 function paint(){
  const list=cards();for(const n of [...list,...overviewNodes])n.classList.remove(marked);actions.replaceChildren();panel.hidden=!guard();
  if(!guard()){selected=null;return;}
  if(selected&&!list.includes(selected))selected=null;
  if(selected){for(const n of overviewNodes)n.classList.add(marked);heading.textContent=selected.querySelector('.day-name').textContent;status.textContent='Follow this activity at a comfortable pace. Use the existing weekly check-in to review progress.';for(const n of list)n.classList.toggle(marked,n!==selected);button(actions,'Show weekly plan',()=>{selected=null;paint();focusPrompt(status,panel);});}
  else{heading.textContent='Choose your activity';status.textContent='Open one planned day. No activity is recorded by opening it.';for(const n of list)button(actions,n.querySelector('.day-name').textContent,()=>{if(!guard())return;selected=n;paint();focusPrompt(status,panel);});}
 }
 const reset=()=>{selected=null;paint();};
 // Native exports use innerText. Restore all days before original download or print handlers.
 const exportReset=e=>{if(e.target.closest('#savePlan,#printPlan'))reset();};
 doc.addEventListener('click',exportReset,true);doc.defaultView.addEventListener('beforeprint',reset);
 const obs=new MutationObserver(reset);for(const n of [host,summary,safety])obs.observe(n,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
 paint();return {dispose(){obs.disconnect();doc.removeEventListener('click',exportReset,true);doc.defaultView.removeEventListener('beforeprint',reset);for(const n of [...cards(),...overviewNodes])n.classList.remove(marked);panel.remove();}};
}
