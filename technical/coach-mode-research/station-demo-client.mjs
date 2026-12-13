const practicePrefix=/^\/practice\/fixture-practice-\d{4}-\d{2}-\d{2}(?=\/)/.exec(location.pathname)?.[0]??'';
const scopedFetch=(url,opts)=>fetch(practicePrefix+url,opts);
import {watchSnapshot} from './practice-sync-client.mjs';
import {openFieldOutbox} from './field-outbox.mjs';
const $=id=>document.getElementById(id);
const names={'fixture-e':'Taylor','fixture-a':'Alex','fixture-b':'Jordan','fixture-c':'Sam','fixture-d':'Casey','fixture-athlete-1':'Alex','fixture-athlete-2':'Jordan','fixture-athlete-3':'Sam'};
const name=a=>names[a]??'Fictional athlete';
const custom=/^\/field\/(fixture-[a-z0-9-]{1,80})\/(primary|backup)$/.exec(location.pathname.slice(practicePrefix.length)),customApi=custom?'/api/field/'+custom[1]+'/'+custom[2]:null;
const backup=location.pathname.endsWith('/backup'),stateUrl=customApi??(backup?'/api/backup':'/api/state'),actionUrl=customApi?customApi+'/action':backup?'/api/backup-action':'/api/action';
let view=null,pending=null,busy=false,mark='',outbox=null,scope=null,storageBlocked=false,conflict=false;
const status=(message,error=false)=>{$('status').textContent=message;$('status').className=error?'error':'';};
const add=(parent,tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;parent.append(e);return e;};
const button=(parent,label,fn,cls='')=>{const b=add(parent,'button',label,cls);b.type='button';b.disabled=busy||pending!==null||storageBlocked||!outbox;b.addEventListener('click',fn);return b;};
const newId=()=> 'fixture-ui-'+crypto.randomUUID();
const streams=()=>({field:view.stations.find(s=>s.kind==='field'),queue:view.stations.find(s=>s.kind==='queue')});
function render(){
 $('retry').hidden=!pending;$('retry').disabled=busy||storageBlocked||conflict;$('refresh').disabled=busy;
 $('pending-field').textContent=storageBlocked?'Local recording storage unavailable. Close other station tabs or inspect the retained action.':pending?(pending.kind==='record'?'Pending result: '+pending.state+(pending.value===null?'':' · '+pending.value):'Pending queue action: '+pending.kind)+(conflict?' · Conflict held. Ask head coach to review; original action retained.':' · Retained on this device.'):'No pending field actions.';
 $('copy-pending').hidden=!pending;$('copy-pending').disabled=busy;
 if(!view)return;
 const {field,queue}=streams(),turn=$('turn'),list=$('queue'),results=$('results');
 turn.replaceChildren();list.replaceChildren();results.replaceChildren();
 const recorded=field.rows.filter(r=>r.state!==null),bySlot=new Map(field.rows.map(r=>[r.slot,r]));
 const drills=[...new Set(field.rows.map(r=>r.drill))];if(drills.length>1)document.querySelector('h1').textContent='Field technique station';
 $('progress').textContent=recorded.length+' of '+field.rows.length+' attempts recorded';
 const active=queue.rows.find(r=>r.slot===queue.controls.active),next=queue.rows.find(r=>r.slot===queue.controls.next);
 const record=(state,value)=>perform({kind:'record',id:newId(),slot:active.slot,fieldBase:field.revision,queueBase:queue.revision,state,value});
 const queueAction=(kind,extra)=>perform({kind,id:newId(),queueBase:queue.revision,...extra});
 if(view.ownership?.some(o=>!o.canRecord)){add(turn,'p','Station handed to another coach. View only.');}
 else if(view.phaseChanges?.length){add(turn,'p','Practice changed: '+view.phaseChanges[0].label+' · '+view.phaseChanges[0].reason+'. Original recording station inactive.');}
 else if(active){
  add(turn,'p',name(active.athlete),'athlete');add(turn,'p','Attempt '+active.attempt);
  const protocol=bySlot.get(active.slot);
  if(!protocol){add(turn,'p','Recording protocol unavailable. Refresh station.');return;}
  add(turn,'p',protocol.drill+(protocol.implement?' · '+protocol.implement.mass+' '+protocol.implement.unit+' implement':'')+(typeof protocol.release==='boolean'?' · '+(protocol.release?'Release':'No release'):'')+(protocol.approach?' · '+(protocol.approach.steps===null?'Approach not specified':protocol.approach.steps+' approach steps')+' · '+(protocol.approach.landing?'Landing':'No landing'):''));
  if(protocol.metric==='completion'){
   add(turn,'p','Completion only — no distance or other measurement.');
   button(turn,'Complete & next',()=>record('completed',null),'primary');button(turn,'Pass',()=>record('pass',null));
  }else{
   const caption=protocol.metric==='distance'?'Distance ('+(protocol.unit==='m'?'meters':protocol.unit)+')':protocol.metric==='count'?'Repetitions':'Time ('+protocol.unit+')';
   const lab=add(turn,'label',caption);lab.htmlFor='distance';
   const input=document.createElement('input');input.id='distance';input.inputMode=protocol.metric==='count'?'numeric':'decimal';input.type='number';input.min=protocol.metric==='count'?'0':'0.01';input.step=protocol.metric==='count'?'1':'any';input.placeholder=protocol.metric==='distance'?'2.85':'';input.value=mark;input.disabled=busy||pending!==null||storageBlocked||!outbox;turn.append(input);
   const save=button(turn,'Record & next',()=>record('valid',Number(mark)),'primary');
   const validate=()=>{mark=input.value;const v=Number(mark);save.disabled=busy||pending!==null||storageBlocked||!outbox||!mark.trim()||!Number.isFinite(v)||(protocol.metric==='count'?v<0||!Number.isSafeInteger(v):v<=0);};input.addEventListener('input',validate);validate();
   const row=add(turn,'div','','row actions');if(protocol.kind!=='test')button(row,'Foul',()=>record('foul',null));button(row,'Pass',()=>record('pass',null));button(row,'No measurement',()=>record('unmeasured',null));
  }
  button(turn,'Return to queue',()=>queueAction('return',{slot:active.slot}));
 }else if(next){
  add(turn,'p',name(next.athlete),'athlete');add(turn,'p','Ready for next attempt');add(turn,'p','Attempt '+next.attempt+' · '+(bySlot.get(next.slot)?.drill??'Planned drill'),'meta');
  button(turn,'Call next athlete',()=>queueAction('call',{slot:next.slot}),'primary');
 }else add(turn,'p',recorded.length===field.rows.length?'All attempts recorded':'No waiting athlete. Return an away athlete.');
 renderQueue(field,queue,bySlot,queueAction);
 if(!recorded.length)add(results,'p','No results yet.');
 for(const r of recorded){const e=add(results,'div','','entry');add(e,'strong',name(r.athlete));add(e,'div',r.drill+' · '+(r.state==='valid'?r.value+' '+r.unit:r.state));}
}
function renderQueue(field,queue,bySlot,queueAction){
 const list=$('queue'),filter=$('queue-filter').value,query=$('queue-search').value.trim().toLowerCase();list.replaceChildren();
 const totals={waiting:0,away:0,active:0,served:0};for(const r of queue.rows)if(Object.hasOwn(totals,r.state))totals[r.state]++;
 $('queue-summary').textContent=totals.waiting+' waiting · '+totals.active+' active · '+totals.away+' away · '+totals.served+' served';
 let pendingAfter=false;const movable=new Set();for(let i=queue.rows.length-1;i>=0;i--){const r=queue.rows[i];if(pendingAfter)movable.add(r.slot);if(r.state==='waiting'||r.state==='away')pendingAfter=true;}
 let shown=0;
 for(const r of queue.rows){
  const drill=bySlot.get(r.slot)?.drill??'';
  if(filter!=='all'&&r.state!==filter||query&&!(name(r.athlete)+' '+drill).toLowerCase().includes(query))continue;
  shown++;
  const e=add(list,'div','','entry');add(e,'strong',name(r.athlete));add(e,'div',drill+' · Attempt '+r.attempt+' · '+r.state,'meta');
  if(!view.ownership?.some(o=>!o.canRecord)&&!view.phaseChanges?.length&&(r.state==='waiting'||r.state==='away')){
   const row=add(e,'div','','row actions');
   if(r.state==='waiting'){
    button(row,'Temporarily away',()=>queueAction('availability',{athlete:r.athlete,away:true}));
    if(movable.has(r.slot))button(row,'Move to end',()=>queueAction('move',{slot:r.slot,before:null}));
   }else button(row,'Return',()=>queueAction('availability',{athlete:r.athlete,away:false}));
  }
 }
 if(!shown)add(list,'p','No attempts match this view. Change the filter or search.');
}
function updateQueueFilter(){
 if(!view)return;const {field,queue}=streams();renderQueue(field,queue,new Map(field.rows.map(r=>[r.slot,r])),(kind,extra)=>perform({kind,id:newId(),queueBase:queue.revision,...extra}));
}
$('queue-filter').addEventListener('change',updateQueueFilter);$('queue-search').addEventListener('input',updateQueueFilter);
async function ensureOutbox(next){
 if(outbox){if(next.fieldOutboxScope!==scope){storageBlocked=true;throw Error('scope changed');}return;}
 if(storageBlocked)throw Error('storage blocked');
 try{outbox=await openFieldOutbox(next.fieldOutboxScope);scope=next.fieldOutboxScope;pending=outbox.pending;}catch(e){storageBlocked=true;throw e;}
}
async function refresh(){
 if(busy)return;busy=true;render();
 try{const r=await scopedFetch(stateUrl);if(!r.ok)throw Error();const next=await r.json();await ensureOutbox(next);view=next;status(pending?(conflict?'Original action retained. Head coach review required.':'Pending field action retained. Retry same action to synchronize.'):'Station up to date.');}
 catch{status(storageBlocked?'Field storage unavailable. Close other station tabs or review local data.':'Unable to load station. Refresh when connected.',true);}
 finally{busy=false;render();}
}
async function perform(payload){
 if(busy||storageBlocked||!outbox||conflict||pending&&payload!==pending)return;
 if(!pending){payload={...payload,...(view?.ownership?.length?{generation:view.ownership[0].generation}:{}),scope};try{outbox.write(payload);pending=payload;}catch{storageBlocked=true;status('Local storage unavailable. Action not sent.',true);render();return;}}
 busy=true;status('Saving…');render();
 try{const r=await scopedFetch(actionUrl,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(pending)});if(!r.ok){if(r.status===409){conflict=true;status('Action held. Original action retained; ask head coach to review.',true);return;}throw Error();}const data=await r.json();await ensureOutbox(data.view);view=data.view;outbox.write(null);pending=null;mark='';status(data.receipt.retry?'Already saved.':'Saved.');}
 catch{status('Save not confirmed. Retry the same action; do not enter it again.',true);}
 finally{busy=false;render();if(pending&&!conflict)$('retry').focus();else if(!pending){const target=$('turn').querySelector('input:not(:disabled),button.primary:not(:disabled)');target?.focus();}}
}
$('retry').addEventListener('click',()=>{if(pending)perform(pending);});$('refresh').addEventListener('click',refresh);
$('copy-pending').addEventListener('click',async()=>{if(!pending)return;try{await navigator.clipboard.writeText(JSON.stringify(pending));status('Pending action copied for coach review. Local copy retained.');}catch{status('Clipboard unavailable. Original action remains on this device.',true);}});
refresh();

const syncIndicator=document.createElement('p');syncIndicator.id='sync-state';syncIndicator.setAttribute('role','status');syncIndicator.className='meta';$('status').after(syncIndicator);syncIndicator.textContent='Checking connection…';
watchSnapshot({snapshot:()=>view,url:practicePrefix+stateUrl,blocked:()=>busy||!!pending||mark!=='',accept:next=>{if(outbox&&next.fieldOutboxScope!==scope){storageBlocked=true;status('Station scope changed. Original local data retained.',true);render();return;}if(outbox&&JSON.stringify(next)!==JSON.stringify(view)){view=next;render();}},connection:message=>{syncIndicator.textContent=message;}});
