const prefix=/^\/practice\/fixture-practice-\d{4}-\d{2}-\d{2}(?=\/)/.exec(location.pathname)?.[0]??'',req=(url,opts)=>fetch(prefix+url,opts),$=id=>document.getElementById(id);
let view=null,busy=false,pending=null;
const add=(p,t,v)=>{const e=document.createElement(t);e.textContent=v;p.append(e);return e;};
const status=(v,error=false)=>{$('status').textContent=v;$('status').className=error?'error':'';};
function section(p,title,id){const s=add(p,'section',''),h=add(s,'h2',title);h.id=id;s.setAttribute('aria-labelledby',id);return s;}
function render(){
 const root=$('main');root.replaceChildren();$('refresh').disabled=busy;$('retry').hidden=!pending;$('retry').disabled=busy;if(!view)return;
 add(root,'p',view.date+' · '+(view.sealed?'Approved practice':'Practice in progress or awaiting approval'));
 const tasks=section(root,'Needs attention','tasks');
 if(!view.items.length)add(tasks,'p','No detected exceptions.');
 for(const x of view.items){add(tasks,'p',x.count+' · '+x.label);}
 if(view.ended){const a=add(tasks,'a','Open practice review');a.href=prefix+'/review';}else{const a=add(tasks,'a','Open practice');a.href=prefix+'/';}
 const cases=section(root,'Disconnected timing captures','cases');
 if(!view.cases.length)add(cases,'p','No submitted capture conflicts.');
 for(const c of view.cases){
  const card=add(cases,'div','');add(card,'h3',c.checkpoint.replace('fixture-','')+' · '+c.state);
  add(card,'p','Original device tick: '+c.tick+' ms (not elapsed race time).');
  if(c.reason)add(card,'p','Decision reason: '+c.reason);
  if(c.state!=='pending')continue;
  add(card,'p',c.canRecover?'Original timestamp can be appended unchanged to the current open clock. Athlete attribution remains separate.':'Cannot safely append this measurement. Retain as unrecorded evidence.');
  const l=add(card,'label','Decision reason');l.htmlFor='reason-'+c.id;const reason=document.createElement('input');reason.id=l.htmlFor;reason.maxLength=500;reason.disabled=busy||!!pending;card.append(reason);
  const ack=add(card,'label',''),cb=document.createElement('input');cb.type='checkbox';cb.disabled=busy||!!pending;ack.append(cb,document.createTextNode(' I reviewed this capture and confirm the decision.'));
  for(const [decision,label,eligible] of [['recover','Recover original capture',c.canRecover],['retain-unrecorded','Retain without recording',true]]){
   const b=add(card,'button',label);b.disabled=true;
   cb.addEventListener('change',()=>{b.disabled=!eligible||!cb.checked||busy||!!pending;});
   b.onclick=()=>{if(!reason.value.trim()){status('Enter a decision reason.',true);return;}save({id:c.id,practiceRevision:view.practiceRevision,flowRevision:view.flowRevision,decision,reason:reason.value.trim(),confirm:true});};
  }
 }
}
async function refresh(){if(busy)return;busy=true;try{const r=await req('/api/inbox');if(!r.ok)throw Error();view=await r.json();status('Inbox up to date.');}catch{status('Inbox unavailable.',true);}finally{busy=false;render();}}
async function save(payload){if(busy||pending&&pending!==payload)return;busy=true;pending=payload;render();status('Saving decision…');try{const r=await req('/api/capture-decision',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});if(!r.ok){pending=null;throw Error('held');}const receipt=await r.json();const x=await req('/api/inbox');if(!x.ok)throw Error();view=await x.json();pending=null;status(receipt.retry?'Already saved.':'Decision saved.');}catch(e){status(pending?'Decision not confirmed. Retry same decision.':'Decision held. Refresh and review.',true);}finally{busy=false;render();}}
$('refresh').onclick=refresh;$('retry').onclick=()=>{if(pending)save(pending);};refresh();
