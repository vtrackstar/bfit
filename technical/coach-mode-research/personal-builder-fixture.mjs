// Isolated Personal authoring preview. No actual training write or local persistence.
const $=id=>document.getElementById(id),root=$('movements');
const id=()=> 'fixture-'+crypto.randomUUID();
let templateId=id(),instance=id(),busy=false,review=null;
const types=[['reps','Repetitions'],['loaded-reps','Repetitions and weight'],['hold','Hold duration'],['distance','Distance'],['timed-distance','Distance and time']];
function control(tag,label,options){
 const wrap=document.createElement('div'),caption=document.createElement('label'),el=document.createElement(tag);
 el.id=id();caption.htmlFor=el.id;caption.textContent=label;wrap.append(caption,el);
 if(options)for(const [value,text] of options){const option=document.createElement('option');option.value=value;option.textContent=text;el.append(option);}
 return [wrap,el];
}
function clearReview(){review=null;$('review').hidden=true;$('review').replaceChildren();}
function addMovement(){
 if(root.children.length>=50)return;
 const row=document.createElement('fieldset');row.dataset.id=id();
 const legend=document.createElement('legend');legend.textContent='Exercise '+(root.children.length+1);row.append(legend);
 const [nw,name]=control('input','Exercise name');name.required=true;name.maxLength=120;name.dataset.field='name';
 const [tw,tracking]=control('select','Track',types);tracking.dataset.field='tracking';
 const [bw,basis]=control('select','Side',[['total','Total'],['left','Left'],['right','Right']]);basis.dataset.field='basis';
 const [sw,slots]=control('input','Tracking slots');slots.type='number';slots.min='1';slots.max='100';slots.step='1';slots.value='1';slots.required=true;slots.dataset.field='slots';
 const [uw,unit]=control('select','Weight unit',[['lb','Pounds (lb)'],['kg','Kilograms (kg)']]);unit.dataset.field='loadUnit';
 const remove=document.createElement('button');remove.type='button';remove.textContent='Remove exercise';
 remove.onclick=()=>{row.remove();[...root.children].forEach((r,i)=>r.querySelector('legend').textContent='Exercise '+(i+1));clearReview();};
 const update=()=>{const loaded=tracking.value==='loaded-reps',sided=['reps','loaded-reps','hold'].includes(tracking.value);uw.hidden=!loaded;unit.disabled=!loaded;bw.hidden=!sided;basis.disabled=!sided;if(!sided)basis.value='total';clearReview();};
 tracking.addEventListener('change',update);row.append(nw,tw,bw,sw,uw,remove);root.append(row);update();
}
$('add').onclick=addMovement;
$('builder').addEventListener('input',clearReview);
$('builder').onsubmit=async e=>{
 e.preventDefault();if(busy)return;clearReview();
 if(!root.children.length){$('status').textContent='Add an exercise first.';return;}
 const movements=[...root.children].map(r=>{const get=k=>r.querySelector('[data-field="'+k+'"]').value;const tracking=get('tracking');return {id:r.dataset.id,name:get('name').trim(),tracking,basis:get('basis'),slots:Number(get('slots')),loadUnit:tracking==='loaded-reps'?get('loadUnit'):null};});
 const template={id:templateId,version:1,name:$('name').value.trim(),movements};
 const draft={instance,date:$('date').value,order:Number($('order').value),kind:'training',template};
 busy=true;$('preview').disabled=true;$('status').textContent='Checking workout…';
 // Freeze fields while the request is in flight so a reviewed draft cannot
 // appear underneath changed inputs.
 const controls=[...$('builder').querySelectorAll('input,select,button')],disabled=controls.map(x=>x.disabled);controls.forEach(x=>x.disabled=true);
 try{
  const res=await fetch('/preview',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(draft)});
  if(!res.ok)throw Error('held');
  const data=await res.json();if(data.status!=='personal-session-preview-only'||data.writeAuthorized!==false||data.trainingAuthorized!==false)throw Error('held');
  review=data;const heading=document.createElement('h2');heading.textContent='Review '+template.name;$('review').append(heading);
  const info=document.createElement('p');info.textContent='Self-authored session · No prescribed targets · Nothing saved';$('review').append(info);
  for(const entry of data.context.entries){const p=document.createElement('p');p.textContent=entry.movement.name+' · '+entry.movement.slots+' tracking '+(entry.movement.slots===1?'slot':'slots')+' · '+types.find(t=>t[0]===entry.movement.tracking)[1]+(entry.movement.basis==='total'?'':' · '+entry.movement.basis)+(entry.movement.loadUnit?' · '+entry.movement.loadUnit:'');$('review').append(p);}
  $('review').hidden=false;$('status').textContent='Preview ready. Nothing saved.';
 }catch{$('status').textContent='Workout needs review. Nothing saved.';}
 finally{controls.forEach((x,i)=>x.disabled=disabled[i]);busy=false;$('preview').disabled=false;}
};
addMovement();
