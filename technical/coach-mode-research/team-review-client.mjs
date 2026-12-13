const practicePrefix=/^\/practice\/fixture-practice-\d{4}-\d{2}-\d{2}(?=\/)/.exec(location.pathname)?.[0]??'';
const scopedFetch=(url,opts)=>fetch(practicePrefix+url,opts);
const $=id=>document.getElementById(id),names={'fixture-e':'Taylor','fixture-a':'Alex','fixture-b':'Jordan','fixture-c':'Sam','fixture-d':'Casey'},name=a=>names[a]??'Fictional athlete';
let view=null,busy=false,pending=null,report=null;
const id=()=> 'fixture-ui-'+crypto.randomUUID();
const add=(p,tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;p.append(e);return e;};
const status=(text,error=false)=>{$('status').textContent=text;$('status').className=error?'error':'';};
function button(p,label,fn,disabled=false,cls=''){const b=add(p,'button',label,cls);b.type='button';b.disabled=busy||pending!==null||disabled;b.addEventListener('click',fn);return b;}
function input(p,label,key,type='text',value=''){const l=add(p,'label',label);l.htmlFor=key;const e=document.createElement('input');e.id=key;e.type=type;e.value=value;e.disabled=busy||pending!==null;p.append(e);return e;}
function select(p,label,key,values){const l=add(p,'label',label);l.htmlFor=key;const e=document.createElement('select');e.id=key;for(const [v,t] of values){const o=add(e,'option',t);o.value=v;}e.disabled=busy||pending!==null;p.append(e);return e;}
function edit(stream,reason,events){perform('/api/review-edit',{id:id(),base:view.practiceRevision,stream,reason,events});}
function render(){
 $('refresh').disabled=busy;$('retry').hidden=!pending;$('retry').disabled=busy;if(!view)return;
 const s=view.summary;$('summary').textContent=s.fieldRecords+' field records · '+s.timedRecords+' timed records · '+s.unresolved+' unresolved, including '+s.unknownAttendance+' unknown attendance and '+s.unmatched+' unmatched captures.';
 const root=$('athletes'),ap=$('approval'),rc=$('report-controls'),rp=$('report-preview');root.replaceChildren();ap.replaceChildren();rc.replaceChildren();rp.replaceChildren();
 for(const a of view.athletes){
  const section=add(root,'section','');const heading=add(section,'h2',name(a.athlete));heading.id='review-'+a.athlete;section.setAttribute('aria-labelledby',heading.id);
  add(section,'p','Attendance: '+(a.attendance??'unknown'));
  if(!view.sealed){
   const sel=select(section,'Attendance status','att-'+a.athlete,[['present','Present'],['absent','Absent'],['partial','Partial']]);if(a.attendance)sel.value=a.attendance;
   const reason=input(section,'Attendance correction reason','ar-'+a.athlete);
   button(section,'Save attendance',()=>{if(!reason.value.trim()){reason.focus();status('Enter a correction reason.',true);return;}edit('attendance',reason.value,[{id:id(),athlete:a.athlete,previous:a.attendanceHead,state:sel.value}]);});
  }
  for(const r of a.replacements??[]){const e=add(section,'div','','entry');add(e,'h3','Replacement: '+r.replacement);add(e,'p',r.work.exercise+' · planned '+r.work.target+' '+r.work.metric);add(e,'p',r.state===null?'Not recorded':r.state==='not-performed'?'Not performed':'Actual: '+r.value+' '+r.work.metric);add(e,'p','Separate from the original workout.','meta');}
  for(const r of a.records){
   const e=add(section,'div','','entry');add(e,'h3',r.recordType==='field'?r.drill:'Timed trial');
   add(e,'p',r.recordType==='field'?(r.state??'unrecorded')+(r.value!==null?' · '+r.value+' '+r.unit:''):(r.state+' · '+(r.finishMilliseconds===null?'No finish recorded':r.finishMilliseconds+' ms')));
   if(!view.sealed&&r.recordType==='field'&&r.metric==='distance'){
    const value=input(e,'Corrected measurement ('+r.unit+')','v-'+r.id,'number',r.value??'');value.step='any';value.min='0';
    const why=input(e,'Measurement correction reason','why-'+r.id);
    button(e,'Save measurement correction',()=>{if(!why.value.trim()||value.value.trim()===''||!Number.isFinite(Number(value.value))||Number(value.value)<0){status('Enter a valid measurement and correction reason.',true);return;}edit(r.stream,why.value,[{id:id(),slot:r.id,previous:r.head,state:'valid',value:Number(value.value),source:'coach-reported',method:'manual',note:''}]);});
   }
  }
 }
 if(view.sealed)add(ap,'p','Review approved. Individual history drafts are retained; not published.');
 else{
  add(ap,'p','Check any missing records before approving. Approval locks this review.');
  const l=add(ap,'label','');const ack=document.createElement('input');ack.type='checkbox';ack.id='ack';l.append(ack,document.createTextNode(' I acknowledge remaining unresolved records.'));
  const approve=button(ap,'Approve review',()=>perform('/api/review-seal',{id:id(),practiceRevision:view.practiceRevision,flowRevision:view.flowRevision,acknowledgeUnresolved:ack.checked}),s.unresolved>0,'primary');
  ack.disabled=busy||pending!==null;ack.addEventListener('change',()=>{approve.disabled=busy||pending!==null||s.unresolved>0&&!ack.checked;});
 }
 if(!view.sealed)add(rc,'p','Approve review to preview and export results.');
 else{
  if(s.replacementPlanned)add(rc,'p','Replacement results can be exported separately or with all results, subject to export permissions.','meta');
  const who=select(rc,'Athletes','filter-athlete',[['all','All authorized athletes'],...view.athletes.map(a=>[a.athlete,name(a.athlete)])]);
  const stream=select(rc,'Records','filter-stream',[['all','All results and attendance'],['fixture-field','Field results'],['fixture-heat','Timed results'],['attendance','Attendance only'],...(s.replacementPlanned?[['replacements','Replacement results']]:[])]);
  button(rc,'Preview report',()=>preview({athletes:who.value==='all'?null:[who.value],streams:stream.value==='all'?null:['attendance','replacements'].includes(stream.value)?[]:[stream.value],attendance:['all','attendance'].includes(stream.value),...(s.replacementPlanned&&['all','replacements'].includes(stream.value)?{replacements:true}:{})}),false,'primary');
  if(report){
   add(rp,'h3','Report preview');add(rp,'p',report.rows.length+' exported rows · '+report.counts.fieldValid+' valid marks · '+report.counts.timedFinished+' timed finishes');
   if(report.counts.replacements)add(rp,'p',report.counts.replacements.recorded+' recorded replacement results · '+report.counts.replacements.unrecorded+' missing · '+report.counts.replacements.notPerformed+' not performed');
   add(rp,'p','Scope: '+report.scope.athletes.map(name).join(', ')+' · '+report.date);
   for(const x of report.comparable)add(rp,'p',name(x.athlete)+' · '+x.drill+' · best '+x.best+' '+x.unit+' · mean '+Number(x.mean.toFixed(3))+' '+x.unit);
   button(rp,'Download CSV',()=>{const url=URL.createObjectURL(new Blob([report.csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='bfit-practice-'+report.date+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);});
   who.addEventListener('change',()=>{report=null;rp.replaceChildren();});stream.addEventListener('change',()=>{report=null;rp.replaceChildren();});
  }
 }
}
async function refresh(){if(busy)return;busy=true;report=null;render();try{const r=await scopedFetch('/api/review');if(!r.ok)throw Error();view=await r.json();status(pending?'Refreshed. Retry same action to confirm.':'Review up to date.');}catch{status('Review is available after all phases finish.',true);}finally{busy=false;render();}}
async function perform(path,payload){if(busy||pending&&payload!==pending.payload)return;pending={path,payload};busy=true;report=null;status('Saving…');render();try{const r=await scopedFetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});if(!r.ok)throw Error();const x=await r.json();view=x.view;pending=null;status(x.receipt.retry?'Already saved.':'Saved.');}catch{status('Save not confirmed. Retry the same action or reload to inspect.',true);}finally{busy=false;render();(pending?$('retry'):$('refresh')).focus();}}
async function preview(selection){if(busy||pending)return;busy=true;report=null;status('Preparing report…');render();try{const r=await scopedFetch('/api/report',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(selection)});if(!r.ok)throw Error();report=await r.json();status('Report ready.');}catch{status('Report unavailable.',true);}finally{busy=false;render();if(report){$('filter-athlete').value=selection.athletes===null?'all':selection.athletes[0];$('filter-stream').value=selection.streams===null?'all':selection.streams.length===0?(selection.replacements?'replacements':'attendance'):selection.streams[0];}}}
$('refresh').addEventListener('click',refresh);$('retry').addEventListener('click',()=>{if(pending)perform(pending.path,pending.payload);});refresh();
