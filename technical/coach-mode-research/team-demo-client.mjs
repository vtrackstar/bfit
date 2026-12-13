const practicePrefix=/^\/practice\/fixture-practice-\d{4}-\d{2}-\d{2}(?=\/)/.exec(location.pathname)?.[0]??'';
const scopedFetch=(url,opts)=>fetch(practicePrefix+url,opts);
import {watchSnapshot} from './practice-sync-client.mjs';
const $=id=>document.getElementById(id);
let view=null,busy=false,pending=null,pendingPath='/api/phase';
let attendance=null,attendanceDraft=new Map(),attendancePending=null,attendanceBusy=false,attendanceFilter='all',attendanceConflict=null;
const add=(p,tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;p.append(e);return e;};
function status(text,error=false){$('status').textContent=text;$('status').className=error?'error':'';}
function control(p,label,fn,disabled=false){const e=add(p,'button',label,'primary');e.type='button';e.disabled=busy||pending!==null||disabled;e.addEventListener('click',fn);return e;}
function phase(group,block,action){perform({id:'fixture-ui-'+crypto.randomUUID(),base:view.flowRevision,group,block,action});}
function workText(w){if(!w)return 'Individual tracking not configured';const parts=[];if(w.fieldAttempts)parts.push(w.recordedAttempts+' of '+w.fieldAttempts+' attempts recorded',w.valid+' valid',w.unrecordedAttempts+' unrecorded');if(w.timedTrials)parts.push(w.finishedTrials+' of '+w.timedTrials+' timed trials finished',w.unmatchedCaptures+' unmatched captures');return parts.join(' · ');}
function render(){
 $('refresh').disabled=busy;$('retry').hidden=!pending;$('retry').disabled=busy;
 if(!view)return;
 const a=view.attendance;$('attendance').textContent=a.present+' present · '+a.absent+' absent · '+a.partial+' partial · '+a.unknown+' unknown';
 const groups=$('groups'),shared=$('shared'),management=$('management');groups.replaceChildren();shared.replaceChildren();management.replaceChildren();
 const activeCount=view.groups.filter(g=>g.progress.state==='active').length,readyCount=view.groups.filter(g=>g.progress.current===null).length;
 $('practice-glance').textContent=activeCount+' active · '+(view.groups.length-activeCount-readyCount)+' waiting to start a phase · '+readyCount+' ready for shared activities';
 let unresolved=0,unmatched=0,unconfigured=0;
 function coverage(p,b){const el=add(p,'div','','block');add(el,'h3',b.label);if(b.substitution)add(el,'p','Replaces '+b.substitution.originalLabel+' · '+b.substitution.reason+(b.substitution.interrupted?' · original activity interrupted':'')+(b.replacementWork?' · tracked replacement':' · replacement not individually tracked'),'meta');add(el,'p',workText(b.work),'meta');if(b.replacementWork){const w=b.replacementWork;add(el,'p',w.exercise+' · target '+w.target+' '+w.metric+' · '+w.recorded+' of '+w.planned+' replacement results recorded','meta');unresolved+=w.unrecorded;}if(b.work){unresolved+=b.work.unrecordedAttempts+b.work.openTrials+b.work.unresolvedTrials+b.work.unfinished;unmatched+=b.work.unmatchedCaptures;}else if(!b.replacementWork)unconfigured++;}
 for(const g of view.groups){
  const el=add(groups,'section','');const h=add(el,'h2',g.label);h.id='heading-'+g.id;el.setAttribute('aria-labelledby',h.id);
  add(el,'p',g.athletes+' athlete'+(g.athletes===1?'':'s')+' · '+g.progress.finishedBlocks+' of '+g.progress.totalBlocks+' phases finished');
  const curr=g.blocks.find(b=>b.block===g.progress.current);
  if(curr){add(el,'p',(g.progress.state==='active'?'Current: ':'Next: ')+curr.label);control(el,(g.progress.state==='active'?'Finish ':'Start ')+curr.label,()=>phase(g.id,curr.block,g.progress.state==='active'?'finish':'start'));}
  else add(el,'p','Group ready for shared activities');
  if(curr){const next=g.blocks[g.blocks.indexOf(curr)+1];if(next)add(el,'p','After this: '+next.label,'meta group-next');
   for(const o of view.stationShortcuts??[])if(o.block===curr.block&&!curr.substitution){const link=add(el,'a','Go to '+o.label+' recording','station-shortcut');link.href=practicePrefix+o.path;}}

  if(curr&&g.progress.state==='waiting'){
   const d=add(el,'details','');add(d,'summary','Modify upcoming activity');
   const input=(label,key)=>{const l=add(d,'label',label);const x=document.createElement('input');x.id=key+'-'+g.id;l.htmlFor=x.id;x.maxLength=120;x.disabled=busy||!!pending;d.append(x);return x;};
   const label=input('Replacement activity','replacement'),reason=input('Reason for change','reason');
   const exercise=input('Optional tracked exercise','exercise'),target=input('Target total repetitions','target');target.type='number';target.min=1;target.max=86400;
   add(d,'p','Optional total-repetition tracking. Leave exercise blank for an untracked alternative. Original station results stay unchanged.','meta');
   control(d,'Confirm temporary substitution',()=>{if(!label.value.trim()||!reason.value.trim()||exercise.value.trim()&&(!Number.isSafeInteger(Number(target.value))||Number(target.value)<1||Number(target.value)>86400)){status('Enter activity and reason.',true);return;}perform({id:'fixture-ui-'+crypto.randomUUID(),base:view.flowRevision,group:g.id,block:curr.block,action:'substitute',replacement:{label:label.value,resource:null,reason:reason.value,...(exercise.value.trim()?{work:{exercise:exercise.value,metric:'reps',target:Number(target.value)}}:{})}});});
  }
  if(curr?.replacementWork&&g.progress.state==='active'){
   const d=add(el,'details','');add(d,'summary','Record replacement results');
   d.addEventListener('toggle',async()=>{
    if(!d.open||d.dataset.loaded)return;d.dataset.loaded='1';
    try{const r=await scopedFetch('/api/replacements');if(!r.ok)throw Error();const x=await r.json();if(x.flowRevision!==view.flowRevision)throw Error();
     for(const row of x.rows.filter(r=>r.block===curr.block)){
      const card=add(d,'div','','block'),names={'fixture-e':'Taylor','fixture-a':'Alex','fixture-b':'Jordan','fixture-c':'Sam','fixture-d':'Casey'};
      add(card,'h3',names[row.athlete]??'Fictional athlete');add(card,'p',row.state===null?'Not recorded':row.state==='not-performed'?'Not performed':row.value+' '+row.work.metric);
      const l=add(card,'label','Actual '+row.work.metric),v=document.createElement('input');v.id='replacement-result-'+row.athlete;l.htmlFor=v.id;v.type='number';v.min=0;v.max=86400;v.value=row.value??'';card.append(v);
      const send=(state,value)=>perform({id:'fixture-ui-'+crypto.randomUUID(),base:x.flowRevision,action:'replacement-record',group:g.id,block:curr.block,athlete:row.athlete,previous:row.head,state,value});
      control(card,'Record actual',()=>{if(v.value===''||!Number.isSafeInteger(+v.value)||+v.value<0||+v.value>86400){status('Enter a valid measured result.',true);return;}send('recorded',+v.value);});
      control(card,'Mark not performed',()=>send('not-performed',null));
     }
    }catch{add(d,'p','Refresh to review current replacement records.');}
   });
  }
  for(const b of g.blocks)coverage(el,b);
 }
 const eligible=view.groups.filter(g=>g.progress.current!==null);
 if(eligible.length){
  const section=add(management,'section','');const heading=add(section,'h2','Rain-day group changes');heading.id='rain-group-change';section.setAttribute('aria-labelledby',heading.id);
  const d=add(section,'details','');add(d,'summary','Replace multiple current activities');
  const selected=[];
  for(const g of eligible){
   const b=g.blocks.find(x=>x.block===g.progress.current),active=g.progress.state==='active';
   const l=add(d,'label','');const checkbox=document.createElement('input');checkbox.type='checkbox';l.append(checkbox,document.createTextNode(' '+g.label+' — '+b.label+(active?' (active)':' (upcoming)')));
   const input=document.createElement('input');input.id='rain-'+g.id;input.maxLength=120;const label=add(d,'label','Replacement for '+g.label);label.htmlFor=input.id;d.append(input);
   selected.push({g,b,active,checkbox,input});
  }
  const l=add(d,'label','Reason for all changes');const reason=document.createElement('input');reason.id='rain-reason';reason.maxLength=120;l.htmlFor=reason.id;d.append(reason);
  const ack=add(d,'label','');const cb=document.createElement('input');cb.type='checkbox';ack.append(cb,document.createTextNode(' I confirmed affected coaches stopped recording and synchronized pending results.'));
  add(d,'p','Active heats must be closed or interrupted and called field athletes returned or recorded first. Existing records stay intact. Replacements start as separate untracked activities.','meta');
  const btn=control(d,'Apply selected rain-day changes',()=>{
   const chosen=selected.filter(x=>x.checkbox.checked);
   if(!chosen.length||!reason.value.trim()||chosen.some(x=>!x.input.value.trim())||!cb.checked){status('Choose groups, replacement activities and confirm recordings.',true);return;}
   perform({id:'fixture-ui-'+crypto.randomUUID(),base:view.flowRevision,action:'replace-batch',confirmDrained:true,changes:chosen.map(x=>({group:x.g.id,block:x.b.block,interrupt:x.active,replacement:{label:x.input.value,resource:null,reason:reason.value}}))});
  },true);
  cb.addEventListener('change',()=>{btn.disabled=!cb.checked||busy||!!pending;});
 }
 for(const o of (view.fieldOwnership??[]).filter(o=>o.station==='fixture-field')){
  const el=add(management,'section','');const h=add(el,'h2','Field station handoff');h.id='handoff-'+o.station;el.setAttribute('aria-labelledby',h.id);
  const owner=o.owner==='fixture-assistant'?'Assistant':'Backup assistant',to=o.owner==='fixture-assistant'?'fixture-backup-assistant':'fixture-assistant';
  add(el,'p','Current recording coach: '+owner);const d=add(el,'details','');add(d,'summary','Change recording coach');
  const l=add(d,'label','Handoff reason');const reason=document.createElement('input');reason.id='handoff-reason-'+o.station;reason.maxLength=120;l.htmlFor=reason.id;d.append(reason);
  const ack=add(d,'label','');const cb=document.createElement('input');cb.type='checkbox';ack.append(cb,document.createTextNode(' I confirmed the previous coach synchronized all pending recordings.'));
  const b=control(d,'Confirm station handoff',()=>{if(!reason.value.trim()||!cb.checked){status('Confirm pending recordings and enter reason.',true);return;}perform({id:'fixture-ui-'+crypto.randomUUID(),station:o.station,base:o.generation,from:o.owner,to,reason:reason.value,confirmDrained:true},'/api/handoff');},true);
  cb.addEventListener('change',()=>{b.disabled=!cb.checked||busy||!!pending;});
 }
 for(const o of (view.timingOwnership??[]).filter(o=>o.station==='fixture-heat')){
  const el=add(management,'section',''),h=add(el,'h2','Timing station handoff');h.id='timing-'+o.station;el.setAttribute('aria-labelledby',h.id);
  const first=o.owner==='fixture-runner-timer',to=first?'fixture-backup-timer':'fixture-runner-timer';
  add(el,'p','Recording coach: '+(first?'Runner timer':'Backup timer'));
  if(!o.canTransfer){add(el,'p','Clock active — close or interrupt before changing coaches.');continue;}
  const d=add(el,'details','');add(d,'summary','Change timing coach');
  const l=add(d,'label','Timing handoff reason'),reason=document.createElement('input');reason.id='timing-reason';reason.maxLength=120;l.htmlFor=reason.id;d.append(reason);
  const ack=add(d,'label',''),cb=document.createElement('input');cb.type='checkbox';ack.append(cb,document.createTextNode(' I confirmed pending timing captures are synchronized.'));
  const b=control(d,'Confirm timing handoff',()=>{if(!reason.value.trim()||!cb.checked){status('Confirm captures and enter reason.',true);return;}perform({id:'fixture-ui-'+crypto.randomUUID(),station:o.station,base:o.generation,from:o.owner,to,reason:reason.value,confirmDrained:true},'/api/timing-handoff');},true);
  cb.onchange=()=>{b.disabled=!cb.checked||busy||!!pending;};
 }
 if(view.customField?.length){
  const section=add(management,'section',''),heading=add(section,'h2','Custom field stations');heading.id='custom-field-stations';section.setAttribute('aria-labelledby',heading.id);
  for(const o of view.customField){
   const box=add(section,'div','','block');add(box,'h3',o.label??'Field station');add(box,'p',(o.groupLabel??'')+' · Recording coach: '+o.ownerRole);
   for(const role of ['primary','backup']){const link=add(box,'a','Open '+role+' field station');link.href=practicePrefix+'/field/'+encodeURIComponent(o.station)+'/'+role;add(box,'p','');}
   const d=add(box,'details','');add(d,'summary','Change custom field coach');const l=add(d,'label','Custom field handoff reason'),reason=document.createElement('input');reason.id='field-reason-'+o.station;l.htmlFor=reason.id;reason.maxLength=120;d.append(reason);
   const ack=add(d,'label',''),cb=document.createElement('input');cb.type='checkbox';ack.append(cb,document.createTextNode(' I confirmed pending field recordings are synchronized.'));
   const b=control(d,'Confirm custom field handoff',()=>{if(!reason.value.trim()||!cb.checked){status('Confirm recordings and enter reason.',true);return;}perform({id:'fixture-ui-'+crypto.randomUUID(),station:o.station,base:o.generation,from:o.ownerRole==='primary'?o.primary:o.backup,to:o.ownerRole==='primary'?o.backup:o.primary,reason:reason.value,confirmDrained:true},'/api/handoff');},true);cb.onchange=()=>{b.disabled=!cb.checked||busy||!!pending;};
  }
 }
 if(view.customTiming?.length){
  const section=add(management,'section',''),heading=add(section,'h2','Custom timing stations');heading.id='custom-timing-stations';section.setAttribute('aria-labelledby',heading.id);
  for(const o of view.customTiming){
   const box=add(section,'div','','block');add(box,'h3',o.label??'Timing station');add(box,'p',(o.groupLabel??'')+' · Recording coach: '+o.ownerRole);
   for(const role of ['primary','backup']){const link=add(box,'a','Open '+role+' timing station');link.href=practicePrefix+'/timing/'+encodeURIComponent(o.station)+'/'+role;add(box,'p','');}
   if(!o.canTransfer){add(box,'p','Clock active — close or interrupt before changing coaches.');continue;}
   const d=add(box,'details','');add(d,'summary','Change custom timing coach');const l=add(d,'label','Custom handoff reason'),reason=document.createElement('input');reason.id='custom-reason-'+o.station;l.htmlFor=reason.id;reason.maxLength=120;d.append(reason);
   const ack=add(d,'label',''),cb=document.createElement('input');cb.type='checkbox';ack.append(cb,document.createTextNode(' I confirmed pending timing captures are synchronized.'));
   const b=control(d,'Confirm custom timing handoff',()=>{if(!reason.value.trim()||!cb.checked){status('Confirm captures and enter reason.',true);return;}perform({id:'fixture-ui-'+crypto.randomUUID(),station:o.station,base:o.generation,from:o.ownerRole==='primary'?o.primary:o.backup,to:o.ownerRole==='primary'?o.backup:o.primary,reason:reason.value,confirmDrained:true},'/api/timing-handoff');},true);
   cb.onchange=()=>{b.disabled=!cb.checked||busy||!!pending;};
  }
 }
 $('management-empty').hidden=management.childElementCount!==0;
 const sp=view.shared.progress;
 if(!sp.groupsReady)add(shared,'p','Waiting for all groups to finish.');
 if(sp.current)control(shared,(sp.state==='active'?'Finish ':'Start ')+sp.current.label,()=>phase('shared',sp.current.id,sp.state==='active'?'finish':'start'),!sp.groupsReady);
 else add(shared,'p','Shared activities complete.');
 for(const b of view.shared.blocks)coverage(shared,b);
 $('review-link').hidden=!view.ended;
 $('review').textContent=(view.ended?'Practice phases finished. ':'Practice in progress. ')+unresolved+' unresolved individual records · '+unmatched+' unmatched captures · '+unconfigured+' phases without individual tracking. Review before publishing history.';
}

const attendanceNames={'fixture-a':'Alex','fixture-b':'Jordan','fixture-c':'Sam','fixture-d':'Casey','fixture-e':'Taylor'};
const attendanceStatus=(t,error=false)=>{$('attendance-status').textContent=t;$('attendance-status').className=error?'error':'';};
const attendanceValue=v=>v??'unknown';
function renderAttendance(){
 const root=$('attendance-controls');root.replaceChildren();
 const action=(label,fn,disabled=false)=>{const b=add(root,'button',label);b.type='button';b.disabled=disabled||attendanceBusy;b.onclick=fn;return b;};
 if(attendanceConflict){
  const original=attendanceConflict.original;
  add(root,'h3','Review unsaved attendance');
  add(root,'p','The original save was held. Compare with current records before choosing changes. Nothing is automatically overwritten.');
  if(!attendanceConflict.latest){action('Load current attendance for comparison',inspectAttendanceConflict);}
  else{
   const latest=attendanceConflict.latest,chosen=new Set();
   for(const e of original.events){
    const current=latest.rows.find(r=>r.athlete===e.athlete);
    const row=add(root,'div','','block');
    if(!current){add(row,'p','A requested record is no longer available for review.');continue;}
    add(row,'h3',attendanceNames[e.athlete]??e.athlete);
    add(row,'p','Current: '+attendanceValue(current.attendance)+' · Requested: '+attendanceValue(e.state));
    if(current.attendance===e.state){add(row,'p','Already matches current attendance.');continue;}
    if(!current.canEdit){add(row,'p','Read only; cannot apply this change.');continue;}
    const lab=add(row,'label',''),box=document.createElement('input');box.type='checkbox';box.disabled=attendanceBusy;lab.append(box,document.createTextNode(' Use requested attendance for '+(attendanceNames[e.athlete]??e.athlete)));
    box.onchange=()=>{if(box.checked)chosen.add(e.athlete);else chosen.delete(e.athlete);apply.disabled=attendanceBusy||!chosen.size;};
   }
   const apply=action('Stage selected changes for review',()=>{attendance=latest;attendanceDraft=new Map(original.events.filter(e=>chosen.has(e.athlete)).map(e=>[e.athlete,e.state]));attendanceConflict=null;attendanceFilter='all';attendanceStatus('Selected changes staged against current attendance. Review and save explicitly.');renderAttendance();},true);
  }
  action('Discard held attendance changes',()=>{attendance=attendanceConflict.latest??null;attendanceConflict=null;attendanceDraft.clear();attendanceStatus('Held changes discarded.');renderAttendance();});
  return;
 }
 if(!attendance){action('Load attendance',loadAttendance);return;}
 const locked=attendanceBusy||!!attendancePending||attendance.locked;
 const filters=[...new Map(attendance.rows.map(r=>[r.group.id,r.group.label]))];
 const label=add(root,'label','Attendance group');label.htmlFor='attendance-group';const filter=document.createElement('select');filter.id='attendance-group';
 for(const [id,name] of [['all','Whole team'],...filters]){const option=add(filter,'option',name);option.value=id;}
 filter.value=attendanceFilter;filter.disabled=locked;root.append(filter);filter.onchange=()=>{attendanceFilter=filter.value;renderAttendance();};
 const visible=attendance.rows.filter(r=>attendanceFilter==='all'||r.group.id===attendanceFilter);
 const count=add(root,'p','');count.setAttribute('role','status');
 const batch=action('Mark visible unknown athletes present',()=>{for(const r of visible)if(r.canEdit&&r.attendance===null&&!attendanceDraft.has(r.athlete))attendanceDraft.set(r.athlete,'present');renderAttendance();},locked||!visible.some(r=>r.canEdit&&r.attendance===null&&!attendanceDraft.has(r.athlete)));
 const list=add(root,'div','');let save,reset;
 function update(){count.textContent=attendanceDraft.size+' unsaved change(s) across all groups';if(save)save.disabled=locked||!attendanceDraft.size;if(reset)reset.disabled=locked||!attendanceDraft.size;batch.disabled=locked||!visible.some(r=>r.canEdit&&r.attendance===null&&!attendanceDraft.has(r.athlete));}
 for(const r of visible){const row=add(list,'div','','attendance-row'),lab=add(row,'label',(attendanceNames[r.athlete]??r.athlete)+' attendance');const select=document.createElement('select');select.id='attendance-'+r.athlete;lab.htmlFor=select.id;
  for(const [value,text] of [['unknown','Unknown'],['present','Present'],['absent','Absent'],['partial','Partial']]){const o=add(select,'option',text);o.value=value;}
  select.value=attendanceDraft.has(r.athlete)?attendanceValue(attendanceDraft.get(r.athlete)):attendanceValue(r.attendance);select.disabled=locked||!r.canEdit;row.append(select);
  select.onchange=()=>{const v=select.value==='unknown'?null:select.value;if(v===r.attendance)attendanceDraft.delete(r.athlete);else attendanceDraft.set(r.athlete,v);update();};
 }
 save=action('Save attendance changes',()=>{const events=attendance.rows.filter(r=>attendanceDraft.has(r.athlete)).map(r=>({id:'fixture-ui-'+crypto.randomUUID(),athlete:r.athlete,previous:r.attendanceHead,state:attendanceDraft.get(r.athlete)}));if(events.length)saveAttendance({id:'fixture-ui-'+crypto.randomUUID(),stream:'attendance',streamBase:attendance.revision,events});},locked||!attendanceDraft.size);
 reset=action('Discard unsaved attendance changes',()=>{attendanceDraft.clear();renderAttendance();attendanceStatus('Unsaved changes discarded.');},locked||!attendanceDraft.size);
 if(attendancePending)action('Retry attendance save',()=>saveAttendance(attendancePending));
 action('Reload attendance',()=>{if(attendanceDraft.size&&!attendancePending){attendanceStatus('Save or discard unsaved changes before reloading.',true);return;}loadAttendance();},!!attendancePending);
 if(attendance.locked)attendanceStatus('Practice review approved. Attendance is read only.');
 update();
}
async function inspectAttendanceConflict(){
 if(attendanceBusy||!attendanceConflict)return;attendanceBusy=true;renderAttendance();
 try{const r=await scopedFetch('/api/attendance');if(!r.ok)throw Error();attendanceConflict.latest=await r.json();attendanceStatus('Compare current and requested attendance.');}
 catch{attendanceStatus('Current attendance unavailable. Original changes retained in this tab.',true);}
 finally{attendanceBusy=false;renderAttendance();}
}
async function loadAttendance(){
 if(attendanceBusy||attendancePending||attendanceConflict)return;attendanceBusy=true;renderAttendance();
 try{const r=await scopedFetch('/api/attendance');if(!r.ok)throw Error();attendance=await r.json();attendanceStatus('Attendance up to date.');}
 catch{attendanceStatus('Unable to load attendance. Try again when connected.',true);}
 finally{attendanceBusy=false;renderAttendance();}
}
async function saveAttendance(payload){
 if(attendanceBusy||attendancePending&&payload!==attendancePending)return;attendancePending=payload;attendanceBusy=true;renderAttendance();attendanceStatus('Saving attendance…');
 try{const r=await scopedFetch('/api/attendance',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  if(r.status===409){attendanceConflict={original:payload,latest:null};attendancePending=null;attendanceStatus('Attendance save held. Original changes retained for comparison.',true);return;}
  if(!r.ok)throw Error();const x=await r.json();attendance=x.attendance;view=x.view;attendanceDraft.clear();attendancePending=null;render();attendanceStatus(x.receipt.retry?'Attendance already saved.':'Attendance saved.');
 }catch{attendanceStatus('Save not confirmed. Retry the exact attendance save.',true);}
 finally{attendanceBusy=false;renderAttendance();}
}
$('attendance-editor').addEventListener('toggle',()=>{if($('attendance-editor').open&&!attendance&&!attendanceBusy)loadAttendance();});

async function refresh(){if(busy)return;busy=true;render();try{const r=await scopedFetch('/api/head');if(!r.ok)throw Error();view=await r.json();status(pending?'Refreshed. Retry same action to confirm.':'Practice up to date.');}catch{status('Unable to refresh practice.',true);}finally{busy=false;render();}}
async function perform(payload,path='/api/phase'){if(busy||pending&&payload!==pending)return;busy=true;pending=payload;pendingPath=path;status('Saving…');render();try{const r=await scopedFetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});if(!r.ok)throw Error();const x=await r.json();view=x.view;pending=null;status((x.receipt??x).retry?'Already saved.':'Saved.');}catch{status('Action not confirmed. Refresh or retry the same action; reload to inspect if blocked.',true);}finally{busy=false;render();(pending?$('retry'):$('refresh')).focus();}}
$('refresh').addEventListener('click',refresh);$('retry').addEventListener('click',()=>{if(pending)perform(pending,pendingPath);});refresh();

const syncIndicator=document.createElement('p');syncIndicator.id='sync-state';syncIndicator.setAttribute('role','status');syncIndicator.className='meta';$('status').after(syncIndicator);syncIndicator.textContent='Checking connection…';
watchSnapshot({snapshot:()=>view,url:practicePrefix+'/api/head',blocked:()=>busy||!!pending||document.querySelector('#groups details[open],#shared details[open],#management details[open]')!==null,accept:next=>{if(JSON.stringify(next)!==JSON.stringify(view)){view=next;render();}},connection:message=>{syncIndicator.textContent=message;}});
