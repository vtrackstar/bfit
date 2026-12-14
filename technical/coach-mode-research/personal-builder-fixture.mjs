// Isolated Personal builder/active rehearsal. Disposable server ledger only.
import {openPersonalOutbox} from './athlete-outbox-fixture.mjs';
const $=id=>document.getElementById(id),root=$('movements');
const id=()=> 'fixture-'+crypto.randomUUID();
let templateId=id(),instance=id(),busy=false,review=null,reviewInput=null,state=null,selected=null,pending=null,templateVersion=1,outbox=null,held=false,comparison=null;
const types=[['reps','Repetitions'],['loaded-reps','Repetitions and weight'],['hold','Hold duration'],['distance','Distance'],['timed-distance','Distance and time']];
function control(tag,label,options){
 const wrap=document.createElement('div'),caption=document.createElement('label'),el=document.createElement(tag);
 el.id=id();caption.htmlFor=el.id;caption.textContent=label;wrap.append(caption,el);
 if(options)for(const [value,text] of options){const option=document.createElement('option');option.value=value;option.textContent=text;el.append(option);}
 return [wrap,el];
}
function clearReview(){review=null;reviewInput=null;$('review').hidden=true;$('review').replaceChildren();}
function addMovement(initial=null){
 if(root.children.length>=50)return;
 const row=document.createElement('fieldset');row.dataset.id=initial?.id??id();
 const legend=document.createElement('legend');legend.textContent='Exercise '+(root.children.length+1);row.append(legend);
 const [nw,name]=control('input','Exercise name');name.required=true;name.maxLength=120;name.dataset.field='name';
 const [tw,tracking]=control('select','Track',types);tracking.dataset.field='tracking';
 const [bw,basis]=control('select','Side',[['total','Total'],['left','Left'],['right','Right']]);basis.dataset.field='basis';
 const [sw,slots]=control('input','Tracking slots');slots.type='number';slots.min='1';slots.max='100';slots.step='1';slots.value='1';slots.required=true;slots.dataset.field='slots';
 const [uw,unit]=control('select','Weight unit',[['lb','Pounds (lb)'],['kg','Kilograms (kg)']]);unit.dataset.field='loadUnit';
 const remove=document.createElement('button');remove.type='button';remove.textContent='Remove exercise';
 remove.onclick=()=>{row.remove();[...root.children].forEach((r,i)=>r.querySelector('legend').textContent='Exercise '+(i+1));clearReview();};
 const update=()=>{const loaded=tracking.value==='loaded-reps',sided=['reps','loaded-reps','hold'].includes(tracking.value);uw.hidden=!loaded;unit.disabled=!loaded;bw.hidden=!sided;basis.disabled=!sided;if(!sided)basis.value='total';clearReview();};
 tracking.addEventListener('change',update);row.append(nw,tw,bw,sw,uw,remove);root.append(row);if(initial){name.value=initial.name;tracking.value=initial.tracking;basis.value=initial.basis;slots.value=String(initial.slots);if(initial.loadUnit)unit.value=initial.loadUnit;}update();
}
$('add').onclick=()=>addMovement();
$('builder').addEventListener('input',clearReview);
$('builder').onsubmit=async e=>{
 e.preventDefault();if(busy||pending||!outbox)return;clearReview();
 if(!root.children.length){$('status').textContent='Add an exercise first.';return;}
 const movements=[...root.children].map(r=>{const get=k=>r.querySelector('[data-field="'+k+'"]').value;const tracking=get('tracking');return {id:r.dataset.id,name:get('name').trim(),tracking,basis:get('basis'),slots:Number(get('slots')),loadUnit:tracking==='loaded-reps'?get('loadUnit'):null};});
 const template={id:templateId,version:templateVersion,name:$('name').value.trim(),movements};
 const draft={instance,date:$('date').value,order:Number($('order').value),kind:'training',template};
 busy=true;$('preview').disabled=true;$('status').textContent='Checking workout…';
 // Freeze fields while the request is in flight so a reviewed draft cannot
 // appear underneath changed inputs.
 const controls=[...$('builder').querySelectorAll('input,select,button')],disabled=controls.map(x=>x.disabled);controls.forEach(x=>x.disabled=true);
 try{
  const res=await fetch('/preview',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(draft)});
  if(!res.ok)throw Error('held');
  const data=await res.json();if(data.status!=='personal-session-preview-only'||data.writeAuthorized!==false||data.trainingAuthorized!==false)throw Error('held');
  review=data;reviewInput={...draft,templateDigest:data.context.templateDigest,confirmed:true};const heading=document.createElement('h2');heading.textContent='Review '+template.name;$('review').append(heading);
  const info=document.createElement('p');info.textContent='Self-authored session · No prescribed targets · Nothing saved';$('review').append(info);
  for(const entry of data.context.entries){const p=document.createElement('p');p.textContent=entry.movement.name+' · '+entry.movement.slots+' tracking '+(entry.movement.slots===1?'slot':'slots')+' · '+types.find(t=>t[0]===entry.movement.tracking)[1]+(entry.movement.basis==='total'?'':' · '+entry.movement.basis)+(entry.movement.loadUnit?' · '+entry.movement.loadUnit:'');$('review').append(p);}
  const [wrap,saveTemplate]=control('input','Save reusable template');saveTemplate.type='checkbox';$('review').append(wrap);
  const save=document.createElement('button');save.type='button';save.id='save-workout';save.className='primary';save.textContent='Save workout';save.onclick=()=>{if(!review||!reviewInput||!state||busy||pending)return;submitCommand('create',{input:reviewInput,reviewDigest:review.digest,saveTemplate:saveTemplate.checked});};$('review').append(save);
  $('review').hidden=false;$('status').textContent='Preview ready. Nothing saved.';
 }catch{$('status').textContent='Workout needs review. Nothing saved.';}
 finally{controls.forEach((x,i)=>x.disabled=disabled[i]);busy=false;$('preview').disabled=false;}
};
addMovement();

const units={reps:'Repetitions',load:'Weight',hold:'Hold seconds',distance:'Distance (meters)',elapsed:'Elapsed seconds'};
const digest=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(x)))),b=>b.toString(16).padStart(2,'0')).join('');
async function refresh(){const r=await fetch('/state',{cache:'no-store'});if(!r.ok)throw Error('held');const next=await r.json();if(state&&next.scope!==state.scope||!/^([a-f0-9]{64})$/.test(next.scope)||!Number.isSafeInteger(next.epoch))throw Error('scope unavailable');state=next;}
function renderSaved(){
 const list=$('saved-list');list.replaceChildren();
 if(!state)return;
 for(const s of state.sessions){
  const entry=s.context.session,report=state.report.sessions.find(r=>r.id===entry.id);
  const button=document.createElement('button');button.type='button';button.textContent='Open workout · '+entry.date+' · Session '+entry.order+' · '+report.lifecycle;button.disabled=busy||!!pending;
  button.onclick=()=>{if(busy||pending||hasActualDraft())return;selected=entry.id;renderActive();};list.append(button);
 }
 const templates=$('template-list');templates.replaceChildren();
 for(const t of state.templates){
  const b=document.createElement('button');b.type='button';b.textContent='Reuse '+t.definition.name;b.disabled=busy||!!pending;
  b.onclick=()=>{if(busy||pending||hasActualDraft())return;clearReview();templateId=t.definition.id;templateVersion=t.definition.version;instance=id();$('name').value=t.definition.name;root.replaceChildren();for(const m of t.definition.movements)addMovement(m);$('order').value=String(Math.min(100,1+Math.max(0,...state.sessions.filter(s=>s.context.session.date===$('date').value).map(s=>s.context.session.order))));$('status').textContent='Template loaded. Review before saving.';};
  templates.append(b);
 }
}
function hasActualDraft(){return [...$('active-workout').querySelectorAll('input')].some(e=>e.value.trim()!=='');}
function action(text,fn){const b=document.createElement('button');b.type='button';b.textContent=text;b.disabled=busy||!!pending;b.onclick=fn;return b;}
function renderActive(){
 const panel=$('active-workout');panel.replaceChildren();const p=state?.sessions.find(s=>s.context.session.id===selected);
 panel.hidden=!p;if(!p)return;
 const report=state.report.sessions.find(r=>r.id===selected),heading=document.createElement('h2');heading.textContent='Session '+p.context.session.order+' · '+report.lifecycle;panel.append(heading);
 if(report.lifecycle==='scheduled'){panel.append(action('Start workout',()=>submitCommand('start',{sessionId:selected})));return;}
 if(report.lifecycle!=='started'){const q=document.createElement('p');q.textContent='Finished: '+report.completion;panel.append(q);return;}
 const heads=state.report.attemptHeads.filter(a=>a.session===selected),next=p.context.entries.flatMap(e=>Array.from({length:e.movement.slots},(_,i)=>({entry:e,bout:i+1}))).find(x=>!heads.some(h=>h.line===x.entry.line&&h.bout===x.bout));
 if(!next){panel.append(action('Finish workout',()=>submitCommand('close',{sessionId:selected,completion:'completed'})));return;}
 const {entry,bout}=next,sub=document.createElement('h3');sub.textContent=entry.movement.name+' · '+bout+' of '+entry.movement.slots+(entry.movement.basis==='total'?'':' · '+entry.movement.basis);panel.append(sub);
 const form=document.createElement('form'),fields={};
 for(const key of entry.metricKeys){const [wrap,el]=control('input',units[key]+(key==='load'?' ('+entry.movement.loadUnit+')':''));el.type='number';el.min='0';el.step=key==='reps'?'1':'0.001';el.required=true;el.disabled=busy||!!pending;fields[key]=el;form.append(wrap);}
 const save=action('Save result',()=>{});save.type='submit';save.className='primary';form.append(save);
 form.onsubmit=e=>{e.preventDefault();if(busy||pending)return;const values={};for(const [k,el] of Object.entries(fields)){if(!el.value.trim()||!Number.isFinite(Number(el.value)))return;values[k]=Number(el.value);}submitCommand('log',{sessionId:selected,actual:{sessionDigest:p.digest,id:id(),line:entry.line,bout,status:'completed',values,supersedes:null}});};
 panel.append(form);if(heads.some(h=>h.status==='completed'||h.status==='partial'))panel.append(action('Finish partial workout',()=>{if(!hasActualDraft())submitCommand('close',{sessionId:selected,completion:'partial'});}));
}
function lockUI(){for(const el of document.querySelectorAll('#builder input,#builder select,#builder button,#review input,#review button,#saved-list button,#template-list button,#active-workout input,#active-workout button')){if(!el.disabled){el.disabled=true;el.dataset.commandLock='true';}}}
function unlockUI(){for(const el of document.querySelectorAll('[data-command-lock]')){el.disabled=false;delete el.dataset.commandLock;}}
function submitCommand(type,extra){if(!state||!outbox||busy||pending||type==='create'&&hasActualDraft())return;const command={id:id(),epoch:state.epoch,expectedVersion:state.version,type,...extra};try{outbox.write({scope:state.scope,command});pending=command;}catch{outbox=null;lockUI();$('status').textContent='Local storage unavailable. Recording stopped.';return;}sendPending();}
async function post(path,envelope){
 const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(envelope)});
 if(!r.ok){const error=Error('held');error.held=r.status===409;throw error;}return r.json();
}
async function sendPending(){
 if(busy||held||!pending||!outbox)return;busy=true;lockUI();$('retry-command').hidden=true;$('status').textContent='Checking save…';
 const command=pending,envelope={scope:state.scope,command};
 try{
  const expected=await digest(command),matches=r=>r.scope===envelope.scope&&r.id===command.id&&r.digest===expected;
  let receipt=await post('/receipt',envelope);if(!matches(receipt))throw Error('receipt mismatch');
  if(receipt.status==='conflict'){held=true;$('status').textContent='Conflict held. Original action retained.';showConflict();return;}
  if(receipt.status==='absent'){await post('/command',envelope);receipt=await post('/receipt',envelope);}
  if(!matches(receipt)||receipt.status!=='confirmed'||receipt.version!==command.expectedVersion+1)throw Error('unverified receipt');
  await refresh();if(state.version<receipt.version)throw Error('state unavailable');
  // Clear only after verified receipt and same-scope refresh. On reopen use
  // command's pinned session, not the most recent workout or day.
  outbox.write(null);
  if(command.type==='create'){selected=receipt.session;clearReview();instance=id();}
  else selected=command.sessionId;
  pending=null;busy=false;unlockUI();renderSaved();renderActive();$('status').textContent='Saved. Receipt verified.';
 }catch(error){if(error.held){held=true;$('status').textContent='Access or action held. Original action retained.';}else{$('retry-command').hidden=false;$('status').textContent='Save not confirmed. Retry same action.';}}
 finally{busy=false;}
}
// Same-slot Personal conflict review only; all other stale commands remain held.
const conflictPanel=document.createElement('section');conflictPanel.hidden=true;conflictPanel.setAttribute('aria-label','Review Personal conflict');$('retry-command').after(conflictPanel);
function showConflict(){
 conflictPanel.replaceChildren();conflictPanel.hidden=false;comparison=null;
 const b=document.createElement('button');b.type='button';b.textContent='Review conflict';b.onclick=async()=>{
  if(busy||!held||!pending)return;busy=true;b.disabled=true;
  try{
   const r=await readConflict();comparison=r;
   conflictPanel.replaceChildren();
   const label=v=>Object.entries(v).map(([k,x])=>x+' '+(k==='load'?r.loadUnit:units[k])).join(' · ');
   const p=document.createElement('p');p.textContent='Saved: '+label(r.savedValues)+'. Pending: '+label(r.pendingValues)+'.'+(r.basis==='total'?'':' Side: '+r.basis);conflictPanel.append(p);
   for(const [text,use] of [['Keep saved result',false],['Use pending as correction',true]]){
    const choice=document.createElement('button');choice.type='button';choice.textContent=text;choice.disabled=use&&JSON.stringify(r.savedValues)===JSON.stringify(r.pendingValues);choice.onclick=()=>resolveConflict(use);conflictPanel.append(choice);
   }
   $('status').textContent='Review both results. Nothing changed.';
  }catch{$('status').textContent='Unable to review. Original action retained.';}
  finally{busy=false;b.disabled=false;}
 };conflictPanel.append(b);
}
async function readConflict(){
 const r=await post('/conflict',{scope:state.scope,command:pending});
 if(r.scope!==state.scope||r.digest!==await digest(pending)||!Number.isSafeInteger(r.version)||r.version<=pending.expectedVersion||r.sessionId!==pending.sessionId||r.line!==pending.actual?.line||r.bout!==pending.actual?.bout||JSON.stringify(r.pendingValues)!==JSON.stringify(pending.actual.values)||typeof r.head!=='string')throw Error('review mismatch');
 return r;
}
async function resolveConflict(use){
 if(busy||!held||!pending||!comparison)return;busy=true;
 try{
  const fresh=await readConflict();
  if(JSON.stringify(fresh)!==JSON.stringify(comparison)){showConflict();$('status').textContent='Saved result changed. Review again.';return;}
  if(use){
   if(JSON.stringify(fresh.savedValues)===JSON.stringify(fresh.pendingValues))throw Error('no change');
   const command={id:id(),epoch:state.epoch,expectedVersion:fresh.version,type:'correct',sessionId:fresh.sessionId,actual:{...pending.actual,id:id(),supersedes:fresh.head}};
   outbox.write({scope:state.scope,command});pending=command;
  }else{
   await refresh();if(state.version!==fresh.version){showConflict();$('status').textContent='Saved result changed. Review again.';return;}
   selected=pending.sessionId;outbox.write(null);pending=null;
  }
  comparison=null;held=false;conflictPanel.hidden=true;
  if(!use){busy=false;unlockUI();renderSaved();renderActive();$('status').textContent='Saved result kept. Pending draft cleared.';}
 }catch{$('status').textContent='Unable to resolve. Original action retained.';}
 finally{busy=false;}
 if(use&&!held&&pending)await sendPending();
}
$('retry-command').onclick=sendPending;
try{
 await refresh();outbox=await openPersonalOutbox(state.scope,state.epoch);pending=outbox.pending?.command??null;
 if(pending){selected=pending.sessionId??null;renderSaved();renderActive();lockUI();$('retry-command').hidden=false;$('status').textContent='Pending workout action retained. Retry same action.';}
 else renderSaved();
}catch{state=null;outbox=null;lockUI();$('status').textContent='Saved workouts or local storage unavailable.';}
