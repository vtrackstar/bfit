const $=id=>document.getElementById(id),uid=()=>crypto.randomUUID(),epoch='fixture-clock-'+uid(),newId=()=> 'fixture-ui-'+uid(),name=a=>({'fixture-b':'Jordan','fixture-c':'Sam','fixture-d':'Casey'})[a]??'Fictional athlete';
let view=null,pending=null,busy=false,startedAt=null;
const tick=()=>Math.floor(performance.now());
const status=(t,e=false)=>{$('status').textContent=t;$('status').className=e?'error':'';};
const add=(p,tag,t,c)=>{const e=document.createElement(tag);e.textContent=t;if(c)e.className=c;p.append(e);return e;};
const button=(p,label,fn,disabled=false,cls='')=>{const b=add(p,'button',label,cls);b.type='button';b.disabled=disabled||busy||pending!==null;b.addEventListener('click',fn);return b;};
const st=()=>view?.stations[0];
const seconds=ms=>ms===null?'Not recorded':(ms/1000).toFixed(3)+' s';
function render(){
 $('retry').hidden=!pending;$('retry').disabled=busy;$('refresh').disabled=busy;if(!view)return;
 const s=st(),c=s.controls,root=$('controls'),cap=$('captures'),results=$('results');root.replaceChildren();cap.replaceChildren();results.replaceChildren();
 const fresh=s.revision===0,own=startedAt!==null;
 if(view.phaseChanges?.length){add(root,'p','Practice changed: '+view.phaseChanges[0].label+' · '+view.phaseChanges[0].reason+'. Original timing station inactive.');}
 else if(c.closed){add(root,'p',c.interrupted?'Clock interrupted. Previously captured results retained.':'Heat closed. Review remaining captures.');}
 else if(fresh){button(root,'Start heat',()=>send({kind:'start',epoch,tick:tick(),trial:null}),false,'primary');}
 else if(!own){add(root,'p','Clock continuity unavailable. Interrupt before starting another heat.');button(root,'Mark clock interrupted',()=>send({kind:'interrupt',epoch}),false,'primary');}
 else{
  for(const cp of c.checkpoints)button(root,'Capture '+cp.distance+' '+c.unit,()=>send({kind:'capture',epoch,tick:tick(),checkpoint:cp.id}),false,'primary');
  button(root,'Close heat',()=>send({kind:'close'}));
 }
 if(!c.unmatched.length)add(cap,'p','No unassigned captures.');
 for(const u of c.unmatched){
  const row=add(cap,'div','','entry'),cp=c.checkpoints.find(x=>x.id===u.checkpoint);
  add(row,'p',cp.distance+' '+c.unit+' capture');
  const l=add(row,'label','Assign to athlete');const sel=document.createElement('select');sel.id='capture-'+u.capture;l.htmlFor=sel.id;
  const blank=add(sel,'option','Choose athlete');blank.value='';
  for(const r of s.rows){if(r.state!=='dns'&&!(r.state==='dnf'&&u.checkpoint===c.checkpoints.at(-1).id)&&r.splits.some(p=>p.checkpoint===u.checkpoint&&p.capture===null)){const o=add(sel,'option',name(r.athlete));o.value=r.trial;}}
  sel.disabled=busy||pending!==null;row.append(sel);
  const assign=button(row,'Assign capture',()=>send({kind:'attribute',capture:u.capture,previous:u.head,trial:sel.value}),true);
  sel.addEventListener('change',()=>{assign.disabled=busy||pending!==null||!sel.value;});
 }
 for(const r of s.rows){const row=add(results,'div','','entry');add(row,'h3',name(r.athlete));add(row,'p','Status: '+r.state);for(const split of r.splits){add(row,'p',split.distance+' '+c.unit+': '+seconds(split.cumulativeMilliseconds)+(split.segmentMilliseconds===null?'':' · segment '+seconds(split.segmentMilliseconds)));if(split.capture&&split.attributionHead)button(row,'Unassign '+split.distance+' '+c.unit+' capture for '+name(r.athlete),()=>send({kind:'attribute',capture:split.capture,previous:split.attributionHead,trial:null}));}add(row,'strong','Finish: '+seconds(r.finishMilliseconds));}
}
function send(event){if(busy||pending)return;perform({id:newId(),base:st().revision,event});}
async function perform(payload){if(busy||pending&&payload!==pending)return;pending=payload;busy=true;status('Saving…');render();
 try{const r=await fetch('/api/runner-action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});if(!r.ok)throw Error();const x=await r.json();view=x.view;if(payload.event.kind==='start')startedAt=payload.event.tick;pending=null;status(x.receipt.retry?'Already saved.':'Saved.');}
 catch{status('Save not confirmed. Retry the same action or refresh to inspect.',true);}finally{busy=false;render();if(pending)$('retry').focus();}
}
async function refresh(){if(busy)return;busy=true;render();try{const r=await fetch('/api/runner');if(!r.ok)throw Error();view=await r.json();status(pending?'Refreshed. Retry same action.':'Station up to date.');}catch{status('Unable to refresh station.',true);}finally{busy=false;render();}}
$('refresh').addEventListener('click',refresh);$('retry').addEventListener('click',()=>{if(pending)perform(pending);});setInterval(()=>{const s=st();$('clock').textContent=startedAt===null||!s||s.controls.closed?'—':seconds(Math.max(0,tick()-startedAt));},100);refresh();
