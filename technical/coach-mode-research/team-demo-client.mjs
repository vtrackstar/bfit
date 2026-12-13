import {watchSnapshot} from './practice-sync-client.mjs';
const $=id=>document.getElementById(id);
let view=null,busy=false,pending=null,pendingPath='/api/phase';
const add=(p,tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;p.append(e);return e;};
function status(text,error=false){$('status').textContent=text;$('status').className=error?'error':'';}
function control(p,label,fn,disabled=false){const e=add(p,'button',label,'primary');e.type='button';e.disabled=busy||pending!==null||disabled;e.addEventListener('click',fn);return e;}
function phase(group,block,action){perform({id:'fixture-ui-'+crypto.randomUUID(),base:view.flowRevision,group,block,action});}
function workText(w){if(!w)return 'Individual tracking not configured';const parts=[];if(w.fieldAttempts)parts.push(w.recordedAttempts+' of '+w.fieldAttempts+' attempts recorded',w.valid+' valid',w.unrecordedAttempts+' unrecorded');if(w.timedTrials)parts.push(w.finishedTrials+' of '+w.timedTrials+' timed trials finished',w.unmatchedCaptures+' unmatched captures');return parts.join(' · ');}
function render(){
 $('refresh').disabled=busy;$('retry').hidden=!pending;$('retry').disabled=busy;
 if(!view)return;
 const a=view.attendance;$('attendance').textContent=a.present+' present · '+a.absent+' absent · '+a.partial+' partial · '+a.unknown+' unknown';
 const groups=$('groups'),shared=$('shared');groups.replaceChildren();shared.replaceChildren();
 let unresolved=0,unmatched=0,unconfigured=0;
 function coverage(p,b){const el=add(p,'div','','block');add(el,'h3',b.label);if(b.substitution)add(el,'p','Replaces '+b.substitution.originalLabel+' · '+b.substitution.reason+' · replacement not individually tracked','meta');add(el,'p',workText(b.work),'meta');if(b.work){unresolved+=b.work.unrecordedAttempts+b.work.openTrials+b.work.unresolvedTrials+b.work.unfinished;unmatched+=b.work.unmatchedCaptures;}else unconfigured++;}
 for(const g of view.groups){
  const el=add(groups,'section','');const h=add(el,'h2',g.label);h.id='heading-'+g.id;el.setAttribute('aria-labelledby',h.id);
  add(el,'p',g.athletes+' athlete'+(g.athletes===1?'':'s')+' · '+g.progress.finishedBlocks+' of '+g.progress.totalBlocks+' phases finished');
  const curr=g.blocks.find(b=>b.block===g.progress.current);
  if(curr){add(el,'p',(g.progress.state==='active'?'Current: ':'Next: ')+curr.label);control(el,(g.progress.state==='active'?'Finish ':'Start ')+curr.label,()=>phase(g.id,curr.block,g.progress.state==='active'?'finish':'start'));}
  else add(el,'p','Group ready for shared activities');
  if(curr&&g.progress.state==='waiting'){
   const d=add(el,'details','');add(d,'summary','Modify upcoming activity');
   const input=(label,key)=>{const l=add(d,'label',label);const x=document.createElement('input');x.id=key+'-'+g.id;l.htmlFor=x.id;x.maxLength=120;x.disabled=busy||!!pending;d.append(x);return x;};
   const label=input('Replacement activity','replacement'),reason=input('Reason for change','reason');
   add(d,'p','Use an untracked alternative with no reserved facility. Original station results stay unchanged.','meta');
   control(d,'Confirm temporary substitution',()=>{if(!label.value.trim()||!reason.value.trim()){status('Enter activity and reason.',true);return;}perform({id:'fixture-ui-'+crypto.randomUUID(),base:view.flowRevision,group:g.id,block:curr.block,action:'substitute',replacement:{label:label.value,resource:null,reason:reason.value}});});
  }
  for(const b of g.blocks)coverage(el,b);
 }
 for(const o of view.fieldOwnership??[]){
  const el=add(groups,'section','');const h=add(el,'h2','Field station handoff');h.id='handoff-'+o.station;el.setAttribute('aria-labelledby',h.id);
  const owner=o.owner==='fixture-assistant'?'Assistant':'Backup assistant',to=o.owner==='fixture-assistant'?'fixture-backup-assistant':'fixture-assistant';
  add(el,'p','Current recording coach: '+owner);const d=add(el,'details','');add(d,'summary','Change recording coach');
  const l=add(d,'label','Handoff reason');const reason=document.createElement('input');reason.id='handoff-reason-'+o.station;reason.maxLength=120;l.htmlFor=reason.id;d.append(reason);
  const ack=add(d,'label','');const cb=document.createElement('input');cb.type='checkbox';ack.append(cb,document.createTextNode(' I confirmed the previous coach synchronized all pending recordings.'));
  const b=control(d,'Confirm station handoff',()=>{if(!reason.value.trim()||!cb.checked){status('Confirm pending recordings and enter reason.',true);return;}perform({id:'fixture-ui-'+crypto.randomUUID(),station:o.station,base:o.generation,from:o.owner,to,reason:reason.value,confirmDrained:true},'/api/handoff');},true);
  cb.addEventListener('change',()=>{b.disabled=!cb.checked||busy||!!pending;});
 }
 const sp=view.shared.progress;
 if(!sp.groupsReady)add(shared,'p','Waiting for all groups to finish.');
 if(sp.current)control(shared,(sp.state==='active'?'Finish ':'Start ')+sp.current.label,()=>phase('shared',sp.current.id,sp.state==='active'?'finish':'start'),!sp.groupsReady);
 else add(shared,'p','Shared activities complete.');
 for(const b of view.shared.blocks)coverage(shared,b);
 $('review-link').hidden=!view.ended;
 $('review').textContent=(view.ended?'Practice phases finished. ':'Practice in progress. ')+unresolved+' unresolved individual records · '+unmatched+' unmatched captures · '+unconfigured+' phases without individual tracking. Review before publishing history.';
}
async function refresh(){if(busy)return;busy=true;render();try{const r=await fetch('/api/head');if(!r.ok)throw Error();view=await r.json();status(pending?'Refreshed. Retry same action to confirm.':'Practice up to date.');}catch{status('Unable to refresh practice.',true);}finally{busy=false;render();}}
async function perform(payload,path='/api/phase'){if(busy||pending&&payload!==pending)return;busy=true;pending=payload;pendingPath=path;status('Saving…');render();try{const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});if(!r.ok)throw Error();const x=await r.json();view=x.view;pending=null;status((x.receipt??x).retry?'Already saved.':'Saved.');}catch{status('Action not confirmed. Refresh or retry the same action; reload to inspect if blocked.',true);}finally{busy=false;render();(pending?$('retry'):$('refresh')).focus();}}
$('refresh').addEventListener('click',refresh);$('retry').addEventListener('click',()=>{if(pending)perform(pending,pendingPath);});refresh();

const syncIndicator=document.createElement('p');syncIndicator.id='sync-state';syncIndicator.setAttribute('role','status');syncIndicator.className='meta';$('status').after(syncIndicator);syncIndicator.textContent='Checking connection…';
watchSnapshot({snapshot:()=>view,url:'/api/head',blocked:()=>busy||!!pending||document.querySelector('details[open]')!==null,accept:next=>{if(JSON.stringify(next)!==JSON.stringify(view)){view=next;render();}},connection:message=>{syncIndicator.textContent=message;}});
