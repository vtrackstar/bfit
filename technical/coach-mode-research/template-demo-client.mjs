const practicePrefix=/^\/practice\/fixture-practice-\d{4}-\d{2}-\d{2}(?=\/)/.exec(location.pathname)?.[0]??'';
const scopedFetch=(url,opts)=>fetch(practicePrefix+url,opts);
const $=id=>document.getElementById(id);
let data=null,selected=null,review=null,selection=null,busy=false,pending=null,stagedStations=[],draftForm=null;
const add=(p,t,v)=>{const e=document.createElement(t);e.textContent=v;p.append(e);return e;};
const status=(t,e=false)=>{$('status').textContent=t;$('status').className=e?'error':'';};
function section(p,title){const s=add(p,'section',''),h=add(s,'h2',title);h.id='s-'+p.children.length;s.setAttribute('aria-labelledby',h.id);return s;}
function button(p,t,fn,disabled=false,primary=false){const b=add(p,'button',t);b.type='button';b.disabled=busy||!!pending||disabled;if(primary)b.className='primary';b.onclick=fn;return b;}
function field(p,t,key,type,value=''){const l=add(p,'label',t),x=document.createElement('input');l.htmlFor=key;x.id=key;x.type=type;x.value=value;x.disabled=busy||!!pending;p.append(x);return x;}
function check(p,t){const l=add(p,'label',''),x=document.createElement('input');x.type='checkbox';x.disabled=busy||!!pending;l.append(x,document.createTextNode(' '+t));return x;}
async function get(url){const r=await scopedFetch(url);if(!r.ok)throw Error();return r.json();}
async function action(url,payload,apply,message){if(busy||pending&&pending.payload!==payload)return;pending={url,payload,apply,message};busy=true;render();status('Saving…');try{const r=await scopedFetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});if(!r.ok){pending=null;status('Action held. Review the selection and try again.',true);return;}const x=await r.json();await apply(x);pending=null;status(x.retry?'Already saved.':message);}catch{status('Save not confirmed. Retry the same action.',true);}finally{busy=false;render();if(pending)$('retry').focus();}}
async function load(){busy=true;try{data=await get('/api/templates');status('Up to date.');}catch{status('Unable to load templates.',true);}finally{busy=false;render();}}
async function choose(t){if(busy||pending)return;busy=true;try{selected=await get('/api/template?id='+encodeURIComponent(t.template)+'&version='+t.version);review=null;selection=null;stagedStations=[];draftForm=null;status('Template selected.');}catch{status('Template unavailable.',true);}finally{busy=false;render();}}
function render(){
 $('retry').hidden=!pending;$('retry').disabled=busy;const root=$('main');root.replaceChildren();if(!data)return;
 add(root,'p','Save a reusable practice, select its athletes and date, then review before creating.');
 const save=section(root,'Save original practice');const label=field(save,'Template name','template-name','text');label.maxLength=120;
 add(save,'p','Saves the original planned activities and station setup, not attendance, results or temporary changes.');
 button(save,'Save as new template',()=>{if(!label.value.trim()){status('Enter a template name.',true);return;}action('/api/template-save',{template:'fixture-template-'+crypto.randomUUID(),baseVersion:0,label:label.value.trim()},async()=>{data=await get('/api/templates');},'Template saved.');},false,true);
 const lib=section(root,'Saved templates');
 if(!data.templates.length)add(lib,'p','No saved templates yet.');
 for(const t of data.templates){button(lib,t.label+' · v'+t.version,()=>choose(t));}
 if(selected){
  const s=section(root,'Create from '+selected.label+' · v'+selected.version);
  if(!review){
   const date=field(s,'New practice date','practice-date','date','2027-02-08');
   add(s,'p','Step 1: Choose a date and attending athletes. Step 2: Optional changes. Step 3: Review and create.');
   const rosterSummary=add(s,'p','');rosterSummary.id='roster-summary';rosterSummary.setAttribute('role','status');
   const quick=add(s,'div','');
   const choices=data.roster.map(r=>({r,check:check(s,r.name+' — '+(r.group==='fixture-throws'?'Throws':'Runners'))}));
   const updateRoster=()=>{const count=choices.filter(x=>x.check.checked).length;rosterSummary.textContent=count+' of '+choices.length+' athletes selected';};
   for(const x of choices)x.check.addEventListener('change',updateRoster);
   button(quick,'Select all athletes',()=>{for(const x of choices)x.check.checked=true;updateRoster();});
   for(const g of selected.body.groups)button(quick,'Select '+g.label,()=>{for(const x of choices)if(x.r.group===g.id)x.check.checked=true;updateRoster();});
   button(quick,'Clear athlete selection',()=>{for(const x of choices)x.check.checked=false;updateRoster();});
   const groupDetails=add(s,'details','');add(groupDetails,'summary','Change practice group for an athlete');
   add(groupDetails,'p','Optional: each attending athlete belongs to exactly one rotation group in this practice. Saved template groups remain unchanged.');
   const groupFields=choices.map(({r})=>{const l=add(groupDetails,'label',r.name+' practice group'),v=add(groupDetails,'select','');v.id='group-for-'+r.id;l.htmlFor=v.id;for(const g of selected.body.groups){const o=add(v,'option',g.label);o.value=g.id;}v.value=r.group;v.disabled=busy||!!pending;return {r,v};});
   const groupLib=add(s,'details','');add(groupLib,'summary','Reusable training groups');
   add(groupLib,'p','Use a saved group to select athletes, then review each individual and their rotation group. Saving a selection requires current practice roster access.');
   const groupSelect=add(groupLib,'select','');groupSelect.id='practice-saved-group';const groupLabel=add(groupLib,'label','Saved training group');groupLabel.htmlFor=groupSelect.id;groupLib.insertBefore(groupLabel,groupSelect);
   const opt=(select,label,value)=>{const o=add(select,'option',label);o.value=value;};opt(groupSelect,'Choose a group','');
   const saved=data.savedGroups,visible=saved.groups.filter(g=>g.members.every(id=>data.roster.some(r=>r.id===id)));
   for(const g of visible)opt(groupSelect,(g.parent?'↳ ':'')+g.label+' ('+g.members.length+')',g.id);
   const destination=add(groupLib,'select','');destination.id='practice-group-destination';const destLabel=add(groupLib,'label','Place selected group in');destLabel.htmlFor=destination.id;groupLib.insertBefore(destLabel,destination);
   opt(destination,'Keep existing rotation choices','');for(const g of selected.body.groups)opt(destination,g.label,g.id);
   const groupName=field(groupLib,'New saved group name','practice-group-name','text');groupName.maxLength=80;
   const parent=add(groupLib,'select','');parent.id='practice-group-parent';const parentLabel=add(groupLib,'label','Saved parent group (optional)');parentLabel.htmlFor=parent.id;groupLib.insertBefore(parentLabel,parent);opt(parent,'No parent','');for(const g of visible.filter(g=>g.parent===null))opt(parent,g.label,g.id);
   for(const x of [groupSelect,destination,parent])x.disabled=busy||!!pending;
   button(groupLib,'Add saved group to practice',()=>{const g=visible.find(g=>g.id===groupSelect.value);if(!g){status('Choose a saved group.',true);return;}for(const item of choices)if(g.members.includes(item.r.id))item.check.checked=true;if(destination.value)for(const item of groupFields)if(g.members.includes(item.r.id))item.v.value=destination.value;updateRoster();status('Saved group added. Review individual rotation choices.');},!visible.length);
   const command=(kind,group)=>{draftForm=rememberForm();action('/api/practice-group-save',{id:'fixture-group-'+crypto.randomUUID(),base:saved.revision,rosterChallenge:saved.rosterChallenge,kind,group},async x=>{data={...data,savedGroups:x};},kind==='archive'?'Saved group archived.':'Training group saved.');};
   const members=()=>choices.filter(x=>x.check.checked).map(x=>x.r.id);
   function validMembers(){const ids=members();if(!ids.length||ids.some(id=>!saved.eligible.includes(id))){status('Select only athletes authorized in this practice to save a group.',true);return null;}return ids;}
   button(groupLib,'Save selected athletes as group',()=>{const ids=validMembers();if(!ids)return;if(!groupName.value.trim()){status('Enter a saved group name.',true);return;}command('save',{id:'fixture-group-'+crypto.randomUUID(),label:groupName.value.trim(),parent:parent.value||null,members:ids});});
   button(groupLib,'Update saved group members',()=>{const g=visible.find(g=>g.id===groupSelect.value),ids=validMembers();if(!g||!ids)return;command('save',{...g,members:ids});},!visible.length);
   button(groupLib,'Archive saved group',()=>{const g=visible.find(g=>g.id===groupSelect.value);if(!g){status('Choose a saved group.',true);return;}command('archive',{id:g.id});},!visible.length);
   const assistants=check(s,'Assign fictional field and timing assistants');
   const details=add(s,'details','');add(details,'summary','Adjust untracked activity names');
   const blocks=[...selected.body.groups.flatMap(g=>g.blocks),...selected.body.shared].filter(b=>!selected.body.bindings.some(x=>x.block===b.id));
   const fields=blocks.map(b=>({b,input:field(details,'Replace '+b.label+' ('+b.id.replace('fixture-','')+')','adjust-'+b.id,'text','')}));
   add(details,'p','Activity name edits apply only to untracked phases in the new practice.');
   const stationDetails=add(s,'details','');add(stationDetails,'summary','Adjust timing and throwing stations');
   add(stationDetails,'p','Optional. Changes apply only to the new practice, never to previous measurements.');
   const stationFields=[],sequenceFields=[];
   for(const st of selected.body.streams){
    if(st.kind==='heat'){
     const original=st.configuration.checkpoints.map(c=>c.distance).join(', ');
     const input=field(stationDetails,'Timing checkpoints ('+st.configuration.unit+', comma separated)','timing-'+st.id,'text',original);
     stationFields.push(()=>{if(input.value.trim()===original)return null;const parts=input.value.split(',').map(v=>v.trim());if(parts.some(v=>!v||!/^\d+(\.\d+)?$/.test(v)))throw Error();const distances=parts.map(Number);if(JSON.stringify(distances)===JSON.stringify(st.configuration.checkpoints.map(c=>c.distance)))return null;return {stream:st.id,distances};});
    }
    if(st.kind==='field'){
     const use=check(stationDetails,'Use jump technique sequence instead of current field drills');
     const useThrow=check(stationDetails,'Use shot-put technique sequence instead of current field drills');
     const short=field(stationDetails,'Short approach steps','short-'+st.id,'number','4'),takeoff=field(stationDetails,'Takeoff approach steps','takeoff-'+st.id,'number','8');
     const counts=['Broad jump attempts','Short approach jump attempts','Takeoff-only attempts'].map((label,i)=>field(stationDetails,label,'jump-count-'+st.id+'-'+i,'number','3'));
     for(const f of [short,takeoff,...counts]){f.min='1';f.max='100';f.step='1';f.disabled=true;}
     const originalShot=st.configuration.protocols.find(p=>p.implement?.type==='fixture-shot')?.implement;
     const shotMass=field(stationDetails,'Shot-put technique implement mass','throw-mass-'+st.id,'number',String(originalShot?.mass??12));shotMass.min='0.01';shotMass.max='100';shotMass.step='any';
     const shotUnit=field(stationDetails,'Shot-put technique implement unit (lb or kg)','throw-unit-'+st.id,'text',originalShot?.unit??'lb');
     const throwCounts=['Punch drill attempts','Half-turn drill attempts','Full throw sequence attempts'].map((label,i)=>field(stationDetails,label,'throw-count-'+st.id+'-'+i,'number','3'));
     for(const f of throwCounts){f.min='1';f.max='100';f.step='1';}
     const punchRelease=check(stationDetails,'Punch drill includes release'),halfRelease=check(stationDetails,'Half-turn drill includes release');
     punchRelease.checked=true;halfRelease.checked=false;
     const disabled=()=>busy||!!pending;
     const sync=()=>{
      for(const f of [short,takeoff,...counts])f.disabled=!use.checked||disabled();
      for(const f of [shotMass,shotUnit,...throwCounts,punchRelease,halfRelease])f.disabled=!useThrow.checked||disabled();
      for(const f of stationDetails.querySelectorAll('[id^="mass-'+st.id+'-"],[id^="attempts-'+st.id+'-"]'))f.disabled=use.checked||useThrow.checked||disabled();
     };
     use.onchange=()=>{if(use.checked)useThrow.checked=false;sync();};useThrow.onchange=()=>{if(useThrow.checked)use.checked=false;sync();};sync();
     sequenceFields.push(()=>{if(!useThrow.checked)return null;const mass=Number(shotMass.value),unit=shotUnit.value.trim(),attempts=throwCounts.map(f=>Number(f.value));if(!Number.isFinite(mass)||mass<=0||mass>100||!['lb','kg'].includes(unit)||attempts.some(n=>!Number.isSafeInteger(n)||n<1||n>100))throw Error();return {stream:st.id,sequence:'throw-technique',mass,unit,attempts,punchRelease:punchRelease.checked,halfRelease:halfRelease.checked};});
     sequenceFields.push(()=>{if(!use.checked)return null;const values=[short,takeoff,...counts].map(f=>Number(f.value));if(values.some(v=>!Number.isSafeInteger(v)||v<1||v>100))throw Error();return {stream:st.id,sequence:'jump-technique',shortSteps:values[0],takeoffSteps:values[1],attempts:values.slice(2)};});
     for(const [i,protocol] of st.configuration.protocols.entries()){
     const count=st.configuration.attemptCounts?.[i]??1,attempts=field(stationDetails,protocol.drill+' attempts per athlete','attempts-'+st.id+'-'+i,'number',String(count));attempts.min='1';attempts.max='100';attempts.step='1';
     stationFields.push(()=>{if(use.checked||useThrow.checked)return null;const v=Number(attempts.value);if(!attempts.value||!Number.isSafeInteger(v)||v<1||v>100)throw Error();return v===count?null:{stream:st.id,protocolIndex:i,attempts:v};});
     if(!['throw','drill'].includes(protocol.kind)||!protocol.implement)continue;
     const original=protocol.implement,mass=field(stationDetails,protocol.drill+' implement mass ('+original.unit+')','mass-'+st.id+'-'+i,'number',String(original.mass));
     mass.min='0.01';mass.max='100';mass.step='any';
     stationFields.push(()=>{if(use.checked||useThrow.checked)return null;const v=Number(mass.value);if(!mass.value||!Number.isFinite(v)||v<=0||v>100)throw Error();return v===original.mass?null:{stream:st.id,protocolIndex:i,mass:v,unit:original.unit};});
    }
   }
   }
   const custom=add(s,'details','');add(custom,'summary','Add a practice station');
   add(custom,'p','Configure activities, timing or field technique stations. Add each to the draft, then review the entire practice together. Timing stations use the listed split distances in meters. Select fictional assistants above to enable mobile recording and backup-coach handoff for new timing stations. Without assistants, new timing stations remain head-coach backend only.');
   const customName=field(custom,'New station name','custom-name','text','');customName.maxLength=120;
   const option=(parent,label,value)=>{const o=add(parent,'option',label);o.value=value;};
   function select(parent,label,id){const l=add(parent,'label',label),v=add(parent,'select','');v.id=id;l.htmlFor=id;v.disabled=busy||!!pending;return v;}
   const customGroup=select(custom,'Station group','custom-group');for(const g of selected.body.groups)option(customGroup,g.label,g.id);option(customGroup,'Whole team','shared');
   const customResource=select(custom,'Station resource','custom-resource');option(customResource,'None','');for(const r of selected.body.resources)option(customResource,r.label,r.id);
   const customPosition=field(custom,'Position in group rotation','custom-position','number','1');customPosition.min='1';customPosition.max='40';customPosition.step='1';
   const customDistances=field(custom,'Timing checkpoints (m, blank for untracked activity)','custom-distances','text','');
   const fieldPreset=select(custom,'Field station type (optional)','custom-field-preset');option(fieldPreset,'None — activity or timing','');option(fieldPreset,'Long jump technique','jump-technique');option(fieldPreset,'Shot-put technique','throw-technique');
   const fieldCounts=['First drill attempts','Second drill attempts','Final drill attempts'].map((l,i)=>field(custom,l,'custom-field-count-'+i,'number','3'));
   const fieldShort=field(custom,'Field short approach steps','custom-field-short','number','4'),fieldTakeoff=field(custom,'Field takeoff steps','custom-field-takeoff','number','8'),fieldMass=field(custom,'Field shot mass','custom-field-mass','number','12'),fieldUnit=select(custom,'Field shot unit','custom-field-unit');option(fieldUnit,'lb','lb');option(fieldUnit,'kg','kg');
   const punch=check(custom,'Field punch includes release'),half=check(custom,'Field half-turn includes release');punch.checked=true;
   const syncField=()=>{const lock=busy||!!pending,kind=fieldPreset.value;customDistances.disabled=lock||!!kind;for(const x of fieldCounts)x.disabled=lock||!kind;for(const x of [fieldShort,fieldTakeoff])x.disabled=lock||kind!=='jump-technique';for(const x of [fieldMass,fieldUnit,punch,half])x.disabled=lock||kind!=='throw-technique';};fieldPreset.onchange=syncField;syncField();
   const stationInputs=[customName,customGroup,customResource,customPosition,customDistances,fieldPreset,...fieldCounts,fieldShort,fieldTakeoff,fieldMass,fieldUnit,punch,half];
   const defaults=stationInputs.map(x=>({value:x.value,checked:x.checked}));
   function readStation(){
    const label=customName.value.trim(),raw=customDistances.value.trim(),preset=fieldPreset.value;
    if(!label){if(raw||preset)throw Error('Enter a station name.');return null;}
    const parts=raw?raw.split(',').map(v=>v.trim()):null,position=Number(customPosition.value);
    if(!Number.isSafeInteger(position)||position<1||position>40||parts?.some(v=>!/^\d+(\.\d+)?$/.test(v)))throw Error('Enter a valid station position and timing distances.');
    const key=crypto.randomUUID(),base={stream:'fixture-custom-stream-'+key,block:'fixture-custom-block-'+key,group:customGroup.value,label,resource:customResource.value||null,position};
    if(preset){
     const jump=preset==='jump-technique',attempts=fieldCounts.map(x=>Number(x.value)),shortSteps=Number(fieldShort.value),takeoffSteps=Number(fieldTakeoff.value),mass=Number(fieldMass.value);
     if(parts)throw Error('Clear timing checkpoints for a field station.');
     if(attempts.some(n=>!Number.isSafeInteger(n)||n<1||n>100)||jump&&[shortSteps,takeoffSteps].some(n=>!Number.isSafeInteger(n)||n<1||n>100)||!jump&&(!Number.isFinite(mass)||mass<=0||mass>100))throw Error('Enter valid field attempt counts, approach steps or implement mass.');
     return {kind:'add-field',...base,queue:'fixture-custom-queue-'+key,preset,attempts,shortSteps:jump?shortSteps:null,takeoffSteps:jump?takeoffSteps:null,mass:jump?null:mass,unit:jump?null:fieldUnit.value,punchRelease:jump?null:punch.checked,halfRelease:jump?null:half.checked};
    }
    const distances=parts?parts.map(Number):null;
    if(distances&&(distances.length>30||distances.some((v,i)=>!Number.isFinite(v)||v<=0||v>100000||i&&v<=distances[i-1])))throw Error('Timing distances must increase and be greater than zero.');
    return {kind:'add-station',...base,distances};
   }
   function resetStation(){stationInputs.forEach((x,i)=>{x.value=defaults[i].value;if(x.type==='checkbox')x.checked=defaults[i].checked;});syncField();}
   const stageButton=button(custom,'Add station to draft',()=>{try{const next=readStation();if(!next)throw Error('Enter a station name.');if(stagedStations.length>=8)throw Error('Use no more than eight new stations per review.');stagedStations.push(next);resetStation();showStaged();status('Station added to draft. Not created yet.');}catch(e){status(e.message,true);}});
   const stagedList=add(custom,'div','');
   function showStaged(){stagedList.replaceChildren();add(stagedList,'h3','Draft stations ('+stagedStations.length+')');
    for(const [i,x] of stagedStations.entries()){const row=add(stagedList,'div','');add(row,'p',x.label+' · '+(selected.body.groups.find(g=>g.id===x.group)?.label??'Whole team')+' · position '+x.position+' · '+(x.kind==='add-field'?x.preset==='jump-technique'?'Long jump technique':'Shot-put technique':x.distances?x.distances.join(' / ')+' m':'Untracked activity'));button(row,'Remove '+x.label+' from draft',()=>{stagedStations.splice(i,1);showStaged();status('Station removed from draft.');});}
   }
   showStaged();
   // Preserve the unsubmitted form across server review errors or explicit Change selection.
   const formControls=()=>[...s.querySelectorAll('input,select')];
   const rememberForm=()=>({controls:formControls().map(x=>({value:x.value,checked:x.checked})),details:[...s.querySelectorAll('details')].map(x=>x.open)});
   if(draftForm){const controls=formControls();if(controls.length===draftForm.controls.length){controls.forEach((x,i)=>{const v=draftForm.controls[i].value;if(x.tagName!=='SELECT'||[...x.options].some(o=>o.value===v))x.value=v;if(x.type==='checkbox')x.checked=draftForm.controls[i].checked;});for(const x of controls)if(x.onchange)x.onchange();[...s.querySelectorAll('details')].forEach((x,i)=>x.open=!!draftForm.details[i]);}}
   updateRoster();
   button(s,'Review new practice',()=>{
    const athletes=choices.filter(x=>x.check.checked).map(x=>x.r.id),adjustments=fields.filter(x=>x.input.value.trim()&&x.input.value.trim()!==x.b.label).map(x=>({block:x.b.id,label:x.input.value.trim()}));
    if(!date.value||!athletes.length){status('Choose a date and athletes.',true);return;}
    let stationEdits;try{stationEdits=[...stationFields,...sequenceFields].map(f=>f()).filter(Boolean);}catch{status('Enter valid timing distances, implement masses and attempt counts.',true);return;}
    try{const last=readStation();stationEdits.push(...stagedStations,...(last?[last]:[]));if(stationEdits.length>30||stagedStations.length+(last?1:0)>8)throw Error('Use no more than eight new stations per review.');}catch(e){status(e.message,true);return;}
    const groupAssignments=groupFields.filter(x=>athletes.includes(x.r.id)).map(({r,v})=>({athlete:r.id,group:v.value}));
    const missing=selected.body.groups.filter(g=>!groupAssignments.some(x=>x.group===g.id));if(missing.length){status('Select or move at least one athlete to each rotation group: '+missing.map(g=>g.label).join(', ')+'.',true);return;}
    const payload={template:selected.template,version:selected.version,date:date.value,athletes,adjustments,assistants:assistants.checked,stationEdits,groupAssignments};
    draftForm=rememberForm();action('/api/template-preview',payload,x=>{review=x;selection=payload;},'Preview ready.');
   },false,true);
  }else{
   add(s,'p','Step 3: Review this new practice before saving.');
   add(s,'p',review.date+' · '+review.summary.athletes+' athletes · '+review.summary.stations+' stations');
   for(const g of review.groups){add(s,'h3',g.label+' — '+g.athletes.join(', '));add(s,'p',g.activities.join(' → '));}
   add(s,'p','Whole team: '+review.shared.join(' → '));
   for(const c of review.changes)add(s,'p','Adjusted: '+(c.kind?c.kind+' · ':'')+c.original+' → '+c.replacement);
   add(s,'p',review.assistants?'Field and timing assistants (including custom timing stations) will be provisioned for this roster.':'Head coach only; no assistant recording access.');
   add(s,'p','All attendance and results start unrecorded. Existing practices are unchanged.');
   const ack=check(s,'I confirm the roster and planned activities.');
   const b=button(s,'Create new practice',()=>action('/api/template-create',{selection,approval:{challenge:review.challenge,confirm:true}},async()=>{data=await get('/api/templates');selected=null;review=null;selection=null;stagedStations=[];draftForm=null;},'Practice created.'),true,true);
   ack.onchange=()=>{b.disabled=!ack.checked||busy||!!pending;};button(s,'Change selection',()=>{review=null;selection=null;render();});
  }
 }
 const future=section(root,'Created practices');
 if(!data.practices.length)add(future,'p','No new practices created yet.');
 for(const p of data.practices){const box=add(future,'div','');add(box,'h3',p.date);for(const g of p.groups)add(box,'p',g.label+' · '+g.athletes+' athletes · '+g.activities.join(' → '));add(box,'p','Whole team: '+p.shared.join(' → '));add(box,'p','Recording revision '+p.practiceRevision+' · phase revision '+p.flowRevision);const link=add(box,'a','Open practice '+p.date);link.href='/practice/'+encodeURIComponent(p.destination)+'/';}
}
$('retry').onclick=()=>{if(pending)action(pending.url,pending.payload,pending.apply,pending.message);};load();
