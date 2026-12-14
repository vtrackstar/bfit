const $=id=>document.getElementById(id);
let view=null,busy=false,pending=null;
let attendance=null,attendanceDraft=new Map(),attendancePending=null,attendanceBusy=false,attendanceConflict=null;
const status=(s,error=false)=>{$('status').textContent=s;$('status').className=error?'error':'';};
const attendanceStatus=(s,error=false)=>{$('attendance-status').textContent=s;$('attendance-status').className=error?'error':'';};
const add=(p,tag,value,cls)=>{const e=document.createElement(tag);e.textContent=value;if(cls)e.className=cls;p.append(e);return e;};
const uiId=()=> 'fixture-ui-'+crypto.randomUUID();
const athleteName=a=>({'fixture-a':'Alex','fixture-b':'Jordan','fixture-c':'Sam','fixture-d':'Casey','fixture-e':'Taylor'}[a]??'Assigned athlete');
const attendanceValue=v=>v??'unknown';
function render(){
 $('refresh').disabled=busy||!!pending||attendanceBusy||!!attendancePending||!!attendanceConflict||attendanceDraft.size>0;
 $('retry').hidden=!pending;$('retry').disabled=busy;
 const root=$('group-view');root.replaceChildren();
 if(!view){add(root,'p','No group schedule loaded.');renderAttendance();return;}
 if(!view.groups.length){add(root,'p','No active group assignment.');renderAttendance();return;}
 for(const g of view.groups){
  const section=add(root,'section','');const h=add(section,'h3',g.label);h.id='group-'+g.id;section.setAttribute('aria-labelledby',h.id);
  add(section,'p',g.athleteCount+' assigned athlete'+(g.athleteCount===1?'':'s'),'meta');
  add(section,'p',g.finishedBlocks+' of '+g.totalBlocks+' phases finished');
  if(g.current){
   add(section,'p',(g.state==='active'?'Current activity: ':'Next activity: ')+g.current.label);
   if(g.next)add(section,'p','After this: '+g.next.label,'meta');
   const b=add(section,'button',g.state==='active'?'Finish '+g.current.label:'Start '+g.current.label,'primary');
   b.type='button';b.disabled=busy||!!pending||attendanceBusy||!!attendancePending||!!attendanceConflict||attendanceDraft.size>0;
   b.onclick=()=>submit({id:uiId(),base:view.flowRevision,group:g.id,block:g.current.id,action:g.state==='active'?'finish':'start'});
  }else add(section,'p','Your assigned phases are complete. The head coach manages whole-team activities.');
 }
 renderAttendance();
}
function attendanceAction(root,label,fn,disabled=false){
 const b=add(root,'button',label);b.type='button';b.disabled=disabled||attendanceBusy||busy||!!pending;b.onclick=fn;return b;
}
function renderAttendance(){
 const root=$('attendance-controls');root.replaceChildren();
 if(attendanceConflict){
  const original=attendanceConflict.original;
  add(root,'h3','Review unsaved attendance');
  if(!attendanceConflict.latest){
   attendanceAction(root,'Load current attendance for comparison',inspectAttendanceConflict);
   attendanceAction(root,'Discard held attendance changes',()=>{attendanceConflict=null;attendanceDraft.clear();attendanceStatus('Held attendance changes discarded.');renderAttendance();});
  }else{
   const latest=attendanceConflict.latest,chosen=new Set();
   for(const event of original.events){
    const current=latest.rows.find(r=>r.athlete===event.athlete),row=add(root,'section','');
    add(row,'h3',athleteName(event.athlete));
    if(!current){add(row,'p','Attendance access is no longer available for this athlete.');continue;}
    add(row,'p','Current: '+attendanceValue(current.attendance)+' · Requested: '+attendanceValue(event.state));
    if(current.attendance===event.state){add(row,'p','Already matches the requested attendance.');continue;}
    if(!current.canEdit||latest.locked){add(row,'p','This attendance entry is now read only.');continue;}
    const label=add(row,'label',''),box=document.createElement('input');box.type='checkbox';box.disabled=attendanceBusy;
    label.append(box,document.createTextNode(' Use requested attendance for '+athleteName(event.athlete)));
    box.onchange=()=>{if(box.checked)chosen.add(event.athlete);else chosen.delete(event.athlete);apply.disabled=attendanceBusy||!chosen.size;};
   }
   const apply=attendanceAction(root,'Stage selected changes for review',()=>{
    attendance=latest;attendanceDraft=new Map(original.events.filter(e=>chosen.has(e.athlete)).map(e=>[e.athlete,e.state]));
    attendanceConflict=null;attendanceStatus('Selected changes staged. Review and save them.');renderAttendance();
   },true);
   attendanceAction(root,'Discard held attendance changes',()=>{attendance=latest;attendanceConflict=null;attendanceDraft.clear();attendanceStatus('Held attendance changes discarded.');renderAttendance();});
  }
  return;
 }
 if(!attendance){attendanceAction(root,'Load group attendance',loadAttendance);return;}
 if(!attendance.rows.length){add(root,'p','No athletes in this assigned group currently have an attendance grant.');return;}
 for(const row of attendance.rows){
  const section=add(root,'section','');add(section,'h3',athleteName(row.athlete));
  add(section,'p','Current attendance: '+attendanceValue(attendanceDraft.has(row.athlete)?attendanceDraft.get(row.athlete):row.attendance),'meta');
  const label=add(section,'label','Attendance status'),select=document.createElement('select');select.id='group-attendance-'+row.athlete;
  for(const [value,name] of [['unknown','Unknown'],['present','Present'],['absent','Absent'],['partial','Partial']]){const option=add(select,'option',name);option.value=value;}
  select.value=attendanceValue(attendanceDraft.has(row.athlete)?attendanceDraft.get(row.athlete):row.attendance);
  select.disabled=attendanceBusy||!!attendancePending||attendance.locked||!row.canEdit;label.htmlFor=select.id;label.append(select);
  select.onchange=()=>{const value=select.value==='unknown'?null:select.value;if(value===row.attendance)attendanceDraft.delete(row.athlete);else attendanceDraft.set(row.athlete,value);renderAttendance();};
 }
 const locked=attendance.locked||attendanceBusy||!!attendancePending;
 const save=attendanceAction(root,'Save attendance changes',()=>{
  const events=attendance.rows.filter(r=>attendanceDraft.has(r.athlete)).map(r=>({id:uiId(),athlete:r.athlete,previous:r.attendanceHead,state:attendanceDraft.get(r.athlete)}));
  if(!events.length)return;saveAttendance({id:uiId(),stream:'attendance',streamBase:attendance.revision,events});
 },locked||!attendanceDraft.size);
 attendanceAction(root,'Discard unsaved attendance changes',()=>{attendanceDraft.clear();attendanceStatus('Unsaved attendance changes discarded.');renderAttendance();},locked||!attendanceDraft.size);
 if(attendancePending)attendanceAction(root,'Retry attendance save',()=>saveAttendance(attendancePending),false);
 attendanceAction(root,'Reload attendance',loadAttendance,locked||attendanceDraft.size>0);
 if(attendance.locked)attendanceStatus('Practice review approved. Attendance is read only.');
}
async function refresh(){
 if(busy||pending||attendanceBusy||attendancePending||attendanceDraft.size||attendanceConflict)return;
 busy=true;render();
 try{
  const [gr,ar]=await Promise.all([fetch('/api/group',{cache:'no-store'}),fetch('/api/group-attendance',{cache:'no-store'})]);
  if(!gr.ok||!ar.ok)throw Error();view=await gr.json();attendance=await ar.json();
  status('Group schedule up to date.');attendanceStatus('Group attendance up to date.');
 }catch{status('Group schedule unavailable. Refresh when connected.',true);attendanceStatus('Authorized attendance unavailable.');}
 finally{busy=false;render();}
}
async function submit(payload){
 if(busy||pending&&payload!==pending||attendanceBusy||attendancePending||attendanceConflict||attendanceDraft.size)return;
 pending=payload;busy=true;render();status('Saving group progress…');
 try{
  const r=await fetch('/api/group-phase',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  if(!r.ok)throw Error();const x=await r.json();view=x.view;pending=null;status(x.receipt.retry?'Group progress already saved.':'Group progress saved.');
 }catch{status('Save not confirmed. Retry the exact group action.',true);}
 finally{busy=false;render();}
}
async function loadAttendance(){
 if(attendanceBusy||attendancePending||attendanceDraft.size||attendanceConflict||busy||pending)return;
 attendanceBusy=true;renderAttendance();
 try{const r=await fetch('/api/group-attendance',{cache:'no-store'});if(!r.ok)throw Error();attendance=await r.json();attendanceStatus('Group attendance up to date.');}
 catch{attendanceStatus('Authorized attendance unavailable. Try again when connected.',true);}
 finally{attendanceBusy=false;renderAttendance();render();}
}
async function inspectAttendanceConflict(){
 if(attendanceBusy||!attendanceConflict||busy||pending)return;attendanceBusy=true;renderAttendance();
 try{const r=await fetch('/api/group-attendance',{cache:'no-store'});if(!r.ok)throw Error();attendanceConflict.latest=await r.json();attendanceStatus('Compare current and requested attendance.');}
 catch{attendanceStatus('Current attendance unavailable. Original changes are retained.',true);}
 finally{attendanceBusy=false;renderAttendance();}
}
async function saveAttendance(payload){
 if(attendanceBusy||busy||pending||attendancePending&&payload!==attendancePending)return;
 attendancePending=payload;attendanceBusy=true;renderAttendance();attendanceStatus('Saving attendance…');
 try{
  const r=await fetch('/api/group-attendance',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  if(r.status===409){attendanceConflict={original:payload,latest:null};attendancePending=null;attendanceStatus('Attendance save held. Original changes retained for comparison.',true);return;}
  if(!r.ok)throw Error();const x=await r.json();attendance=x.attendance;attendanceDraft.clear();attendanceConflict=null;attendancePending=null;attendanceStatus(x.receipt.retry?'Attendance already saved.':'Attendance saved.');
 }catch{attendanceStatus('Save not confirmed. Retry the exact attendance save.',true);}
 finally{attendanceBusy=false;renderAttendance();render();}
}
$('refresh').addEventListener('click',refresh);
$('retry').addEventListener('click',()=>{if(pending)submit(pending);});
refresh();
