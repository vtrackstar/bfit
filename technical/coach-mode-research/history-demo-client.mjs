const $=id=>document.getElementById(id),athlete=location.pathname==='/athlete';
let view=null,busy=false,pending=null;
const add=(p,tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;p.append(e);return e;};
const status=(t,e=false)=>{$('status').textContent=t;$('status').className=e?'error':'';};
const fmt=r=>r?((r.elapsedMilliseconds/1000).toFixed(3)+' s'):'Not recorded';
function button(p,label,fn,disabled=false,cls=''){const b=add(p,'button',label,cls);b.type='button';b.disabled=busy||pending!==null||disabled;b.addEventListener('click',fn);return b;}
function check(p,label){const l=add(p,'label',''),c=document.createElement('input');c.type='checkbox';c.disabled=busy||pending!==null;l.append(c,document.createTextNode(' '+label));return c;}
function section(p,title){const s=add(p,'section','');const h=add(s,'h2',title);h.id='section-'+p.children.length;s.setAttribute('aria-labelledby',h.id);return s;}
function render(){
 $('heading').textContent=athlete?'Athlete history review':'Coach history proposal';$('refresh').disabled=busy;$('retry').hidden=!pending;$('retry').disabled=busy;if(!view)return;
 const root=$('main');root.replaceChildren();
 if(!athlete){
  const r=view.result,s=section(root,'Blair · 20m fly');add(s,'p','Athlete result: '+fmt(r.existing?.result));add(s,'p','Coach result: '+fmt(r.proposed));add(s,'p','Manual stopwatch · timed zone only');
  if(r.state==='held'){add(s,'p','This measurement cannot be proposed.');return;}
  const ack=check(s,'I confirm the workout step and manual timing protocol.');
  const b=button(s,'Send proposal to athlete',()=>perform('/api/offer',{id:'fixture-offer-'+crypto.randomUUID(),selection:view.selection}),true,'primary');ack.addEventListener('change',()=>{b.disabled=busy||pending!==null||!ack.checked;});
  add(s,'p','The athlete must opt in and make the decision. Sending a proposal does not change their result.','meta');return;
 }
 const s=section(root,'Current workout history');add(s,'p','Recorded result: '+fmt(view.actual));add(s,'p','History revision: '+view.revision,'meta');
 const c=section(root,'Coach result sharing');add(c,'p',view.enabled?'Sharing enabled.':'Sharing disabled.');button(c,view.enabled?'Disable sharing':'Enable sharing',()=>perform('/api/consent',{active:!view.enabled}));
 if(!view.enabled)return;
 if(!view.offers.length){add(root,'p','No proposals yet.');return;}
 for(const o of view.offers){
  const card=section(root,'Coach proposal');
  if(o.decision){add(card,'p',o.decision.canonicalWrite?'Accepted coach measurement.':o.decision.choice==='decline'?'Declined. History unchanged.':'Kept existing result. History unchanged.');continue;}
  const r=o.result;add(card,'p','Your result: '+fmt(r.existing?.result));add(card,'p','Coach result: '+fmt(r.proposed));add(card,'p','Manual timing · 20m timed zone');
  if(o.state!=='ready'){add(card,'p','Proposal expired or changed. Ask your coach to send a new one.');continue;}
  const confirm=check(card,'I confirm my decision.'),completed=r.state==='candidate'?check(card,'I completed this measured workout step.'):null;
  const actions=[];
  const choose=choice=>perform('/api/decision',{offer:o.id,choice,confirm:confirm.checked,confirmCompleted:choice==='use-coach'&&r.state==='candidate'&&completed.checked});
  if(r.state!=='matching-actual')actions.push([button(card,'Use coach result',()=>choose('use-coach'),true,'primary'),true]);
  if(r.state!=='candidate')actions.push([button(card,'Keep my result',()=>choose('keep-existing'),true),false]);
  actions.push([button(card,'Decline proposal',()=>choose('decline'),true),false]);
  const update=()=>{for(const [b,uses] of actions)b.disabled=busy||pending!==null||!confirm.checked||!!(uses&&completed&&!completed.checked);};confirm.addEventListener('change',update);completed?.addEventListener('change',update);
 }
}
async function refresh(){if(busy)return;busy=true;render();try{const r=await fetch(athlete?'/api/athlete':'/api/coach');if(!r.ok)throw Error();view=await r.json();status(pending?'Refreshed. Retry the same action to confirm.':'Up to date.');}catch{status('Unable to refresh.',true);}finally{busy=false;render();}}
async function perform(path,payload){if(busy||pending&&pending.payload!==payload)return;pending={path,payload};busy=true;render();status('Saving…');try{const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});if(!r.ok){pending=null;status('Action not accepted. Refresh to review current state.',true);return;}const x=await r.json();view=x.view;pending=null;status(x.receipt?.retry?'Already saved.':path==='/api/offer'?'Proposal sent.':'Saved.');}catch{status('Save not confirmed. Retry same action.',true);}finally{busy=false;render();(pending?$('retry'):$('refresh')).focus();}}
$('refresh').addEventListener('click',refresh);$('retry').addEventListener('click',()=>{if(pending)perform(pending.path,pending.payload);});refresh();
