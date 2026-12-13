const $=id=>document.getElementById(id),athlete=location.pathname==='/athlete',uid=()=> 'fixture-ui-'+crypto.randomUUID();
let file='',rows=[],choices=[],preview=null,pin=null,assignmentReview=null,schedule=[],busy=false,pending=null,assigned=false;
const add=(p,t,v)=>{const x=document.createElement(t);x.textContent=v;p.append(x);return x;};
const status=(t,e=false)=>{$('status').textContent=t;$('status').className=e?'error':'';};
function section(root,title){const s=add(root,'section',''),h=add(s,'h2',title);h.id='s-'+root.children.length;s.setAttribute('aria-labelledby',h.id);return s;}
function button(p,label,fn,disabled=false,primary=false){const b=add(p,'button',label);b.type='button';b.disabled=disabled||busy||!!pending;if(primary)b.className='primary';b.onclick=fn;return b;}
function field(p,label,key,type,value){const l=add(p,'label',label);l.htmlFor=key;const x=document.createElement('input');x.id=key;x.type=type;x.value=value??'';x.disabled=busy||!!pending;p.append(x);return x;}
function ack(p,label){const l=add(p,'label',''),x=document.createElement('input');x.type='checkbox';x.disabled=busy||!!pending;l.append(x,document.createTextNode(' '+label));return x;}
async function get(path){const r=await fetch(path);if(!r.ok)throw Error('held');return r.json();}
async function post(path,payload){const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});if(!r.ok){const e=Error('held');e.held=true;throw e;}return r.json();}
async function action(path,payload,apply,msg){if(busy||pending&&pending.payload!==payload)return;pending={path,payload,apply,msg};busy=true;render();status('Saving…');try{const x=await post(path,payload);apply(x);pending=null;status(x.retry||x.receipt?.retry?'Already saved.':msg);}catch(e){if(e.held){pending=null;status('Action held. Review or refresh.',true);}else status('Save not confirmed. Retry same action.',true);}finally{busy=false;render();if(pending)$('retry').focus();}}
async function load(){busy=true;render();try{schedule=await get('/api/schedule');assigned=schedule.length>0;if(!athlete&&!assigned)pin=await get('/api/import-status');status('Up to date.');}catch{status('Unable to load.',true);}finally{busy=false;render();}}
function render(){
 $('retry').hidden=!pending;$('retry').disabled=busy;const root=$('main');root.replaceChildren();$('heading').textContent=athlete?'Today’s workouts':'Individual workout import';
 if(!athlete){
  if(assigned){add(root,'p','Workout assigned to Blair.');return;}
  if(!pin){const s=section(root,'1. Select a workout file');const upload=field(s,'BFit CSV file','file','file','');upload.accept='.csv,text/csv';upload.onchange=async()=>{const f=upload.files?.[0];if(!f)return;if(f.size>4000000){status('File too large.',true);return;}file=await f.text();rows=[];preview=null;action('/api/scan',{csv:file},x=>{rows=x;},'File reviewed.');};const link=add(s,'a','Example BFit CSV');link.href='/sample.csv';
   if(rows.length&&!preview){
    const r=section(root,'2. Review rows'),selected=[];
    for(const row of rows){const d=add(r,'div','');const choose=ack(d,row.exercise+' · '+(row.session==='fixture-am'?'AM':'PM'));const supported=row.kind==='sets-reps'&&row.sideBasis==='total'&&row.load===null;choose.disabled=!supported||busy||!!pending;if(!supported){add(d,'p','Requires advanced review.');continue;}
     add(d,'p',row.dose.join('–')+' repetitions per set');const sets=field(d,'Set count','sets-'+row.id,'number',row.sets[0]);sets.min=row.sets[0];sets.max=row.sets[1];const rest=field(d,'Rest seconds','rest-'+row.id,'number','');rest.min=0;selected.push({choose,sets,rest,row});
    }
    button(r,'Preview selected workouts',()=>{const chosen=selected.filter(x=>x.choose.checked);if(!chosen.length||chosen.some(x=>x.rest.value===''||x.sets.value==='')){status('Select rows and enter recovery.',true);return;}choices=chosen.map(x=>({row:x.row.id,setCount:+x.sets.value,betweenSetsSeconds:+x.rest.value,sidePolicy:null,protocol:{id:'fixture-count-protocol',version:1,method:'manual',metric:'reps',unit:'count'}}));action('/api/preview',{csv:file,choices},x=>{preview=x;},'Preview ready.');},false,true);
   }
   if(preview){const r=section(root,'3. Confirm import');add(r,'p',preview.selected.length+' selected · '+preview.omitted.length+' omitted · '+preview.otherDateRows+' other date rows · '+preview.deletedRows+' deleted rows');for(const x of choices){const row=rows.find(r=>r.id===x.row);add(r,'p',row.exercise+' · '+x.setCount+' sets · '+x.betweenSetsSeconds+' seconds recovery');}const c=ack(r,'I confirm these prescriptions for Blair.');const b=button(r,'Publish reviewed workout',()=>action('/api/publish',{id:uid(),csv:file,choices,approval:{challenge:preview.challenge,confirm:true}},x=>{pin=x;},'Workout published.'),true,true);c.onchange=()=>b.disabled=!c.checked||busy||!!pending;button(r,'Change selection',()=>{preview=null;render();});}
  }else{const s=section(root,'4. Assign to athlete');add(s,'p','Blair · reviewed workout publication');if(!assignmentReview)button(s,'Review assignment',async()=>{try{assignmentReview=await get('/api/assignment-review');render();status('Assignment ready.');}catch{status('Assignment held.',true);}});else{const a=ack(s,'Assign these workouts to Blair.');const b=button(s,'Assign workout',()=>action('/api/assign',{digest:pin.digest,request:assignmentReview},()=>{assigned=true;},'Workout assigned.'),true,true);a.onchange=()=>b.disabled=!a.checked||busy||!!pending;}}
  return;
 }
 if(!schedule.length){add(root,'p','No assigned workouts yet.');button(root,'Refresh workouts',load);return;}
 for(const card of schedule){const s=section(root,(card.session==='fixture-am'?'Morning':'Afternoon')+' · '+card.exercise);add(s,'p',card.steps.filter(x=>x.kind==='work').length+' planned sets · '+card.actuals.filter(x=>x.status==='recorded'&&x.effectiveResult?.kind==='reps').length+' recorded sets');
  if(!card.attempt){button(s,'Open workout',()=>action('/api/admit',{assignment:card.assignment,block:card.block},x=>schedule=x.schedule,'Workout opened.'),false,true);continue;}
  if(card.cursor.state==='finished'){add(s,'p','Workout finished.');continue;}
  const step=card.steps.find(x=>x.key===card.cursor.step);if(step.kind==='rest'){add(s,'p','Planned recovery: '+step.seconds+' seconds');const v=field(s,'Actual recovery seconds','rest-'+card.block,'number','');v.min=0;button(s,'Record recovery',()=>complete(card,step,{seconds:+v.value},v));}
  else if(step.dose.kind==='reps'&&step.dose.sideBasis==='total'&&step.load===null){add(s,'p','Target: '+step.dose.range.join('–')+' reps');const v=field(s,'Actual repetitions','rep-'+card.block,'number','');v.min=0;button(s,'Record set',()=>complete(card,step,{kind:'reps',amount:+v.value,sideBasis:'total',load:null},v),false,true);}
  else add(s,'p','Advanced execution not supported in this demo.');
 }
}
function complete(card,step,result,v){if(v.value===''||!Number.isSafeInteger(+v.value)||+v.value<0){status('Enter the actual amount.',true);return;}const events=card.cursor.state==='ready'?[{id:uid(),step:step.key,action:'start',result:null}]:[];events.push({id:uid(),step:step.key,action:'complete',result});action('/api/actual',{attempt:card.attempt,request:{id:uid(),base:card.revision,kind:'work',events}},x=>schedule=x.schedule,'Recorded.');}
$('retry').onclick=()=>{if(pending)action(pending.path,pending.payload,pending.apply,pending.msg);};load();
