const $=id=>document.getElementById(id),athlete=location.pathname.startsWith('/athlete/'),api=athlete?'/api'+location.pathname:'/api/coach',uid=()=> 'fixture-ui-'+crypto.randomUUID();
let view=null,selected=new Set(),staged=new Map(),review=null,pending=null,busy=false,groupsOpen=false;
const root=$('main'),add=(p,t,v='')=>{const e=document.createElement(t);e.textContent=v;p.append(e);return e;},status=(s,error=false)=>{$('status').textContent=s;$('status').className=error?'error':'';};
const locked=()=>busy||!!pending;
function section(p,title){const s=add(p,'section'),h=add(s,'h2',title);h.id='section-'+p.children.length;s.setAttribute('aria-labelledby',h.id);return s;}
function button(p,title,fn,disabled=false,primary=false){const b=add(p,'button',title);b.type='button';b.disabled=disabled||locked();if(primary)b.className='primary';b.onclick=fn;return b;}
function field(p,label,id,type,value,min,max,step){const l=add(p,'label',label);l.htmlFor=id;const x=document.createElement('input');x.id=id;x.type=type;x.value=value??'';if(min!==undefined)x.min=min;if(max!==undefined)x.max=max;if(step!==undefined)x.step=step;x.disabled=locked();p.append(x);return x;}
function check(p,label,checked=false){const l=add(p,'label'),x=document.createElement('input');x.type='checkbox';x.checked=checked;x.disabled=locked();l.append(x,document.createTextNode(' '+label));return x;}
async function get(){const r=await fetch(api);if(!r.ok)throw Error('held');return r.json();}
async function action(path,payload,apply,message){if(busy||pending&&pending.payload!==payload)return;pending={path,payload,apply,message};busy=true;render();status('Saving…');try{const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});if(!r.ok){const e=Error('held');e.held=true;throw e;}const data=await r.json();apply(data);pending=null;status(data.receipt?.retry?'Already saved.':message);}catch(e){if(e.held){pending=null;status('Action held. Review or refresh.',true);}else status('Save not confirmed. Retry same save.',true);}finally{busy=false;render();if(pending)$('retry').focus();}}
const range=r=>r[0]===r[1]?String(r[0]):r.join('–');
const desc=v=>v.setCount+' × '+range(v.prescription.dose)+' reps · '+range(v.prescription.load.range)+' kg · '+v.betweenSetsSeconds+'s recovery';
const stagedText=v=>v.setCount+' × '+range(v.dose)+' reps · '+range(v.load.range)+' kg · '+v.betweenSetsSeconds+'s recovery';
function cardText(card){const work=card.steps.filter(s=>s.kind==='work'),w=work[0];return work.length+' × '+range(w.dose.range)+' reps · '+range(w.load.range)+' kg';}
function render(){
 $('retry').hidden=!pending;$('retry').disabled=busy;root.replaceChildren();if(!view)return;
 if(athlete){$('heading').textContent=view.name+' · Workout';const s=section(root,'Today · Squat'),card=view.workout;if(!card){add(s,'p','No assigned workout yet.');return;}add(s,'p',cardText(card));add(s,'p',card.actuals.filter(x=>x.status==='recorded'&&x.effectiveResult?.kind==='reps').length+' recorded sets');
  if(!card.attempt){button(s,'Open workout',()=>action(api+'/admit',{assignment:card.assignment,block:card.block},x=>view=x,'Workout opened.'),false,true);return;}
  if(card.cursor.state==='finished'){add(s,'p','Workout finished.');return;}
  const step=card.steps.find(x=>x.key===card.cursor.step);
  if(step.kind==='rest'){add(s,'p','Planned recovery: '+step.seconds+' seconds');const v=field(s,'Actual recovery seconds','actual-rest','number','',0,86400,1);button(s,'Record recovery',()=>{if(v.value===''||!Number.isSafeInteger(+v.value)||+v.value<0||+v.value>86400){status('Enter actual recovery.',true);return;}complete(card,step,{seconds:+v.value});},false,true);}
  else{add(s,'p','Target: '+range(step.dose.range)+' reps at '+range(step.load.range)+' kg');const reps=field(s,'Actual repetitions','actual-reps','number','',0,86400,1),load=field(s,'Actual load (kg)','actual-load','number','',0,20000,.001);button(s,'Record set',()=>{if(reps.value===''||load.value===''||!Number.isSafeInteger(+reps.value)||+reps.value<0||+reps.value>86400||!Number.isFinite(+load.value)||+load.value<0||+load.value>20000||Math.abs(+load.value*1000-Math.round(+load.value*1000))>1e-7){status('Enter actual repetitions and load.',true);return;}complete(card,step,{kind:'reps',amount:+reps.value,sideBasis:'total',load:{value:+load.value,unit:step.load.unit,basis:step.load.basis}});},false,true);}
  return;
 }
 const shared=section(root,'Shared workout');add(shared,'p','Squat · '+desc(view.shared));add(shared,'p',view.people.length+' athletes · everyone inherits this unless adjusted.');
 if(view.assigned){const s=section(root,'Assigned workouts');for(const p of view.people){const d=add(s,'div');add(d,'h3',p.name);add(d,'p',cardText(p.workout));add(d,'p',p.workout.actuals.filter(x=>x.status==='recorded'&&x.effectiveResult?.kind==='reps').length+' recorded sets');}return;}
 if(review){const s=section(root,'Confirm team assignment');add(s,'p',view.people.length+' athletes · '+review.changes.length+' adjusted · '+(view.people.length-review.changes.length)+' standard');
  for(const p of view.people){const d=add(s,'div');add(d,'h3',p.name);const v=review.changes.find(x=>x.athlete===p.id);add(d,'p',v?'Original: '+desc(v.original):'Standard: '+desc(view.shared));if(v){add(d,'p','Adjusted: '+desc(v.effective));add(d,'p','Reason: '+v.reason);}}
  const ack=check(s,'I confirm the shared and individual prescriptions.');const b=button(s,'Assign team workout',()=>action('/api/assign',{overrides:[...staged.values()],approval:{challenge:review.challenge,confirm:true}},x=>{view=x.view;review=null;staged.clear();selected.clear();},'Team workout assigned.'),true,true);ack.onchange=()=>b.disabled=locked()||!ack.checked;
  button(s,'Change adjustments',()=>{review=null;render();});return;
 }
 const s=section(root,'Adjust selected athletes');add(s,'p','Optional: select only the athletes who need a different prescription.');
 const count=add(s,'p',selected.size+' selected');count.setAttribute('role','status');const boxes=[];
 for(const p of view.people){const c=check(s,p.name,selected.has(p.id));boxes.push({p,c});c.onchange=()=>{if(c.checked)selected.add(p.id);else selected.delete(p.id);count.textContent=selected.size+' selected';apply.disabled=locked()||!selected.size;};}
 button(s,'Select all',()=>{for(const {p,c} of boxes){selected.add(p.id);c.checked=true;}count.textContent=selected.size+' selected';apply.disabled=locked();});
 button(s,'Clear selection',()=>{selected.clear();for(const {c} of boxes)c.checked=false;count.textContent='0 selected';apply.disabled=true;});
 const groupDetails=add(s,'details');groupDetails.open=groupsOpen;groupDetails.ontoggle=()=>groupsOpen=groupDetails.open;add(groupDetails,'summary','Reusable groups and subgroups');
 add(groupDetails,'p','Saved selections are private to this demo coach. They do not change roster membership, grant access, or assign workouts.');
 const groupList=view.savedGroups.groups,groupChoice=add(groupDetails,'select');groupChoice.id='saved-group';const groupLabel=add(groupDetails,'label','Saved group');groupLabel.htmlFor=groupChoice.id;groupDetails.insertBefore(groupLabel,groupChoice);
 const opt=(select,label,value)=>{const o=add(select,'option',label);o.value=value;};opt(groupChoice,'Choose a saved group','');
 for(const g of groupList)opt(groupChoice,(g.parent?'↳ ':'')+g.label+' ('+g.members.length+')',g.id);groupChoice.disabled=locked();
 const groupName=field(groupDetails,'Group name','group-name','text','');groupName.maxLength=80;
 const parentLabel=add(groupDetails,'label','Parent group (optional)');parentLabel.htmlFor='group-parent';const parent=add(groupDetails,'select');parent.id='group-parent';opt(parent,'No parent','');for(const g of groupList.filter(g=>g.parent===null))opt(parent,g.label,g.id);parent.disabled=locked();
 const groupCommand=(kind,group)=>action('/api/groups',{id:uid(),base:view.savedGroups.revision,rosterChallenge:view.savedGroups.rosterChallenge,kind,group},x=>{view=x.view;},kind==='archive'?'Group archived.':'Group saved.');
 const loadGroup=button(groupDetails,'Select saved group',()=>{const g=groupList.find(x=>x.id===groupChoice.value);if(!g)return;selected=new Set(g.members);for(const {p,c} of boxes)c.checked=selected.has(p.id);count.textContent=selected.size+' selected';apply.disabled=locked()||!selected.size;status('Saved group selected.');},true);
 const saveGroup=button(groupDetails,'Save as new group',()=>{if(!selected.size||!groupName.value.trim()){status('Select members and enter a group name.',true);return;}groupCommand('save',{id:uid(),label:groupName.value.trim(),parent:parent.value||null,members:[...selected]});});
 const updateGroup=button(groupDetails,'Update selected group membership',()=>{const g=groupList.find(x=>x.id===groupChoice.value);if(!g||!selected.size){status('Select a group and its new members.',true);return;}groupCommand('save',{id:g.id,label:g.label,parent:g.parent,members:[...selected]});},true);
 const archiveGroup=button(groupDetails,'Archive selected group',()=>{if(groupChoice.value)groupCommand('archive',{id:groupChoice.value});},true);
 groupChoice.onchange=()=>{const g=groupList.find(x=>x.id===groupChoice.value);loadGroup.disabled=updateGroup.disabled=locked()||!g;archiveGroup.disabled=locked()||!g||groupList.some(x=>x.parent===g.id);};
 const details=add(s,'fieldset');add(details,'legend','Prescription for selected athletes');
 const sets=field(details,'Sets','sets','number',3,1,100,1),lo=field(details,'Minimum reps','lo','number',5,1,999,1),hi=field(details,'Maximum reps','hi','number',5,1,999,1),wl=field(details,'Minimum load (kg)','wl','number',60,.001,10000,.001),wh=field(details,'Maximum load (kg)','wh','number',60,.001,10000,.001),rest=field(details,'Recovery seconds','rest','number',120,0,3600,1),reason=field(details,'Reason for adjustment','reason','text','');reason.maxLength=240;
 const apply=button(details,'Apply to selected',()=>{if(!selected.size||[sets,lo,hi,wl,wh,rest].some(x=>x.value===''||!x.checkValidity())||+lo.value>+hi.value||+wl.value>+wh.value||!reason.value.trim()){status('Enter valid ranges, recovery and a reason.',true);return;}
  for(const id of selected)staged.set(id,{athlete:id,block:view.block,setCount:+sets.value,dose:[+lo.value,+hi.value],load:{range:[+wl.value,+wh.value],unit:'kg',basis:'combined'},betweenSetsSeconds:+rest.value,reason:reason.value.trim()});selected.clear();render();status('Adjustments staged. Not assigned.');},!selected.size);
 const summary=section(root,'Staged adjustments');add(summary,'p',staged.size+' adjusted · '+(view.people.length-staged.size)+' standard');
 for(const p of view.people){const v=staged.get(p.id);if(!v)continue;const d=add(summary,'div');add(d,'h3',p.name);add(d,'p',stagedText(v));add(d,'p',v.reason);button(d,'Remove '+p.name+' adjustment',()=>{staged.delete(p.id);render();status('Adjustment removed.');});}
 button(summary,'Review team assignment',()=>action('/api/preview',{overrides:[...staged.values()]},x=>review=x,'Review ready.'),false,true);
}
function complete(card,step,result){const events=card.cursor.state==='ready'?[{id:uid(),step:step.key,action:'start',result:null}]:[];events.push({id:uid(),step:step.key,action:'complete',result});action(api+'/actual',{attempt:card.attempt,request:{id:uid(),base:card.revision,kind:'work',events}},x=>view=x,'Recorded.');}
$('retry').onclick=()=>{if(pending)action(pending.path,pending.payload,pending.apply,pending.message);};
try{view=await get();render();status('Up to date.');}catch{status('Unable to load.',true);}
