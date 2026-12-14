// Presentation only. Original native form, validation, safety, timers and save callbacks remain in place.
const marked='bfit-focus-hidden';
function button(parent,label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',fn);parent.append(b);return b;}
function elem(parent,tag,label){const e=document.createElement(tag);e.textContent=label;parent.append(e);return e;}
export function mountFocusedWorkout({form,steps,reviewNodes=[],title='Workout',cue='',guard=()=>true,startIndex=0}){
 if(!(form instanceof HTMLFormElement)||!form.isConnected||!Array.isArray(steps)||!steps.length||steps.length>100||form.querySelector('[data-bfit-focused]'))return null;
 if(!Number.isInteger(startIndex)||startIndex<0||startIndex>=steps.length)return null;
 const nodes=steps.map(s=>s.container);
 if(new Set(nodes).size!==nodes.length||steps.some(s=>!form.contains(s.container)||!s.container.contains(s.input)||typeof s.title!=='string'||typeof s.target!=='string'||!(s.input instanceof HTMLInputElement)||s.input.type!=='number'||s.input.disabled)||reviewNodes.some(n=>!form.contains(n)||nodes.some(x=>n.contains(x)||x.contains(n))))return null;
 // The adapter must explicitly name only ordinary review controls. Never hide safety controls.
 if(reviewNodes.some(n=>n.matches('#logPain,#painNotice,[role=alert]')||n.querySelector('#logPain,#painNotice,[role=alert],[name=pain]')))return null;
 const panel=document.createElement('section');panel.dataset.bfitFocused='true';panel.setAttribute('aria-label','Focused workout');panel.className='bfit-focused-panel';form.prepend(panel);
 const heading=elem(panel,'h2',title),status=elem(panel,'p','');status.setAttribute('role','status');
 const target=elem(panel,'p','');target.className='bfit-focused-target';
 const reminder=elem(panel,'p',cue);
 const actions=elem(panel,'div','');actions.className='bfit-focused-actions';
 let current=-1;
 const touched=new Set();const hide=(n,on)=>{n.classList.toggle(marked,on);touched.add(n);};
 function clear(){for(const n of touched)n.classList.remove(marked);}
 function paint(focus=false){
  clear();actions.replaceChildren();target.hidden=false;reminder.hidden=false;
  if(current<0){status.textContent='Ready when you are. Review your workout below.';target.hidden=true;reminder.hidden=true;button(actions,'Start focused workout',()=>{if(guard()){current=startIndex;paint(true);}}).className='primary';return;}
  if(current===steps.length){status.textContent='Review your entries, answer the remaining questions and use the original Save session button.';target.hidden=true;reminder.hidden=true;button(actions,'Back to last set',()=>{current--;paint(true);});button(actions,'Show full workout',()=>{current=-1;paint();});return;}
  const step=steps[current];status.textContent='Set '+(current+1)+' of '+steps.length+' · '+step.title;target.textContent=step.target;
  for(const [i,n] of nodes.entries())hide(n,i!==current);
  for(const n of reviewNodes)hide(n,true);
  if(current>startIndex)button(actions,'Previous set',()=>{current--;paint(true);});
  button(actions,current+1===steps.length?'Review session':'Next set',()=>{
   if(!guard()||!step.input.reportValidity())return;
   // Navigation is not completion and does not dispatch a save or mark a result.
   current++;paint(true);
  }).className='primary';
  button(actions,'Show full workout',()=>{current=-1;paint();});
  if(focus)step.input.focus();
 }
 paint();
 const preventPrematureSubmit=e=>{if(current>=0&&current<steps.length){e.preventDefault();e.stopImmediatePropagation();}};
 const preventEnter=e=>{if(e.key==='Enter'&&e.target instanceof HTMLInputElement&&e.target.type==='number'&&current>=0&&current<steps.length)e.preventDefault();};
 form.addEventListener('submit',preventPrematureSubmit,true);form.addEventListener('keydown',preventEnter,true);
 return {dispose(){clear();form.removeEventListener('submit',preventPrematureSubmit,true);form.removeEventListener('keydown',preventEnter,true);panel.remove();},state:()=>current};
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
 return mountFocusedWorkout({form,steps,reviewNodes,title:'Focused push-up workout',cue:'Chest and hips move together. Keep breathing.',guard:()=>form.isConnected&&!['yes','unsure'].includes(form.querySelector('#logPain')?.value)});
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
 return mountFocusedWorkout({form,steps,reviewNodes,title:'Focused pull-up workout',cue:'Keep each repetition controlled. Rest longer if needed.',startIndex:credited||remaining?1:0,guard:()=>form.isConnected&&!form.querySelector('input[name=pain][value=yes]:checked,input[name=pain][value=unsure]:checked')});
}

// Timed mode reorders only native presentation; never owns the clock or its lifecycle.
export function attachRunningWorkout(doc=document){
 const section=doc.querySelector('section#workout'),start=section?.querySelector('#start'),pause=section?.querySelector('#pause'),timer=section?.querySelector('.timer-panel'),preview=section?.querySelector('.workout-preview'),steps=section?.querySelector('#steps')?.closest('details'),controls=start?.parentElement,state=section?.querySelector('#timerState');
 if(!section||section.hidden||!start||!pause||!timer||!preview||!steps||!controls||!state||section.querySelector('[data-bfit-timed-focus]')||[preview,steps,timer,controls].some(n=>n.parentElement!==section))return null;
 const panel=doc.createElement('details');panel.dataset.bfitTimedFocus='true';elem(panel,'summary','Workout plan and all steps');
 const previewMark=doc.createComment('original preview position'),stepsMark=doc.createComment('original steps position');
 preview.before(previewMark);steps.before(stepsMark);controls.after(panel);
 const back=button(section,'Show workout overview',()=>restore());back.hidden=true;
 let focused=false;
 function restore(){if(!focused)return;previewMark.after(preview);stepsMark.after(steps);panel.hidden=true;panel.open=false;back.hidden=true;section.classList.remove('bfit-timed-active');focused=false;}
 function focus(){
  if(focused||section.hidden||!start.disabled||pause.disabled||state.textContent!=='Timer running')return;
  focused=true;panel.hidden=false;panel.append(preview,steps);panel.open=false;back.hidden=false;section.classList.add('bfit-timed-active');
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
export function mountExerciseCards({host,readCards,identity,guard,eligible=()=>true,title='Workout',noun='Exercise'}){
 if(!host?.isConnected||host.previousElementSibling?.matches('[data-bfit-card-focus]'))return null;
 let cards=readCards(),scope=identity(),active=false,index=0;
 if(!cards.length||!guard()||!cards.some(eligible))return null;
 const panel=document.createElement('section');panel.dataset.bfitCardFocus='true';panel.className='bfit-focused-panel';panel.setAttribute('aria-label','Focused workout');host.before(panel);
 elem(panel,'h2',title);const status=elem(panel,'p','');status.setAttribute('role','status');const actions=elem(panel,'div','');actions.className='bfit-focused-actions';
 const clear=()=>{for(const card of cards)card.classList.remove(marked);};
 const available=()=>cards.map((card,i)=>eligible(card)?i:-1).filter(i=>i>=0);
 function paint(move=false){
  clear();actions.replaceChildren();
  if(!guard()||!cards.length){active=false;panel.hidden=true;return;}
  panel.hidden=false;
  if(!active){status.textContent='Choose Start workout to focus on one '+noun.toLowerCase()+' at a time.';const start=button(actions,'Start workout',()=>{if(!guard())return;const ready=available();if(!ready.length)return;active=true;index=ready[0];paint(true);});start.className='primary';start.disabled=!available().length;return;}
  if(index>=cards.length){status.textContent='Review your workout. Use the existing finish or saved-practice controls.';button(actions,'Show workout overview',()=>{active=false;paint();});return;}
  const current=cards[index];status.textContent=noun+' '+(index+1)+' of '+cards.length+' · '+current.querySelector('h3').textContent;
  for(const [i,card] of cards.entries())card.classList.toggle(marked,i!==index);
  if(index>0)button(actions,'Previous '+noun.toLowerCase(),()=>{index--;paint(true);});
  button(actions,index===cards.length-1?'Review workout':'Next '+noun.toLowerCase(),()=>{if(!guard())return;index++;paint(true);}).className='primary';
  button(actions,'Show workout overview',()=>{active=false;paint();});
  if(move)panel.scrollIntoView({block:'start'});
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
 return {dispose(){observer.disconnect();clear();panel.remove();},state:()=>({active,index})};
}
export function attachGlutesWorkout(doc=document){
 const host=doc.querySelector('#cards'),finish=doc.querySelector('#finish'),safety=doc.querySelector('#gluteSharedStatus'),outcome=doc.querySelector('#sessionOutcome');
 if(!host||!finish||!safety||!outcome)return null;
 const readCards=()=>[...host.children].filter(n=>n.matches('article')&&n.querySelector('h3')&&n.querySelector('fieldset input[type=number]'));
 const identity=()=>[doc.querySelector('#week')?.value,doc.querySelector('#day')?.value,doc.querySelector('#route')?.value].join('|');
 const guard=()=>safety.hidden&&!outcome.disabled&&!finish.hidden&&finish.textContent.trim()==='Finish workout'&&!['pain','unsure','urgent'].includes(outcome.value)&&readCards().every(n=>!!n.querySelector('input:not(:disabled)'));
 return mountExerciseCards({host,readCards,identity,guard,title:'Build Your Glutes'});
}
export function attachMobilityWorkout(doc=document){
 const host=doc.querySelector('#workout #cards');if(!host)return null;
 const readCards=()=>[...host.children].filter(n=>n.matches('article.panel')&&n.querySelector('h3'));
 // Do not conceal a paused movement or any native hold. Current movement keeps its own symptom selector.
 const guard=()=>readCards().length===host.children.length&&readCards().length>0&&readCards().every(n=>n.querySelector('form')||[...n.querySelectorAll('p')].some(p=>p.textContent.includes('Practice recorded today.')))&&!readCards().some(n=>[...n.querySelectorAll('p')].some(p=>p.textContent.includes('This movement is paused')));
 return mountExerciseCards({host,readCards,identity:()=>readCards().map(n=>n.querySelector('h3').textContent).join('|'),guard,eligible:n=>!!n.querySelector('form'),title:'Mobility routine',noun:'Movement'});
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
 ['/guides/build-your-mobility',attachMobilityWorkout]
 ].find(([suffix])=>route.endsWith(suffix));
 if(!match||!doc.body)return null;
 let stopped=false,queued=false,controller=null,anchor=null;
 const selectors='[data-bfit-focused],[data-bfit-timed-focus],[data-bfit-card-focus],[data-bfit-pistol-focus],[data-bfit-conditioning-focus]';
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
 const title=elem(panel,'h2','Current set'),note=elem(panel,'p',''),actions=elem(panel,'div','');actions.className='bfit-focused-actions';
 let active=true;
 function paint(){actions.replaceChildren();for(const [i,n] of cards.entries())n.classList.toggle(marked,active&&i>0);
 title.textContent=active?'Current set':'Workout overview';note.textContent=active?cards[0].querySelector('h3').textContent+' · '+cards.length+' unrecorded sets remaining':'Review the remaining sets. Nothing is recorded by changing this view.';
 button(actions,active?'Show workout overview':'Focus current set',()=>{active=!active;paint();});}
 paint();return {dispose(){for(const n of cards)n.classList.remove(marked);panel.remove();},state:()=>active};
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
 // Keep native phase, clock and actions together ahead of explanatory paragraphs, without changing any handlers.
 const phase=clock.previousElementSibling,cue=phase?.previousElementSibling,actions=clock.nextElementSibling;
 if(cue?.matches('p.status')&&phase?.matches('p.small')&&actions?.matches('.actions')){
  const order=[cue,phase,clock,actions],anchors=order.map(n=>{const a=doc.createComment('native timer');n.before(a);return a;});heading.after(...order);
  return {dispose(){for(const [i,n] of order.entries()){anchors[i].after(n);anchors[i].remove();}for(const [i,n] of nodes.entries()){marks[i].after(n);marks[i].remove();}details.remove();}};
 }
 return {dispose(){for(const [i,n] of nodes.entries()){marks[i].after(n);marks[i].remove();}details.remove();}};
}
