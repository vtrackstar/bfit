const practicePrefix=/^\/practice\/fixture-practice-\d{4}-\d{2}-\d{2}(?=\/)/.exec(location.pathname)?.[0]??'';
const scopedFetch=(url,opts)=>fetch(practicePrefix+url,opts);
import {openCaptureOutbox} from './capture-outbox.mjs';
import {watchSnapshot} from './practice-sync-client.mjs';
const $=id=>document.getElementById(id),uid=()=>crypto.randomUUID(),epoch='fixture-clock-'+uid(),newId=()=> 'fixture-ui-'+uid(),name=a=>({'fixture-a':'Alex','fixture-e':'Taylor','fixture-b':'Jordan','fixture-c':'Sam','fixture-d':'Casey'})[a]??'Fictional athlete';
const custom=/^\/timing\/(fixture-[a-z0-9-]{1,80})\/(primary|backup)$/.exec(location.pathname.slice(practicePrefix.length)),customApi=custom?'/api/timing/'+custom[1]+'/'+custom[2]:null;
const backup=location.pathname.endsWith('/runner-backup'),stateUrl=customApi??(backup?'/api/runner-backup':'/api/runner'),actionUrl=customApi?customApi+'/action':backup?'/api/runner-backup-action':'/api/runner-action';
const canRecord=()=>!view?.ownership?.some(o=>!o.canRecord);
let view=null,pending=null,busy=false,startedAt=null,queue=[],queueBlocked=false,storageBlocked=false;
let outbox=null,scope=null,diagnosis=null,caseReceipt=null;
const caseUrl=customApi?customApi+'/case':backup?'/api/backup-capture-case':'/api/capture-case';
const inspectUrl=customApi?customApi+'/inspect':backup?'/api/runner-backup-inspect':'/api/runner-inspect';
const explanations={'already-recorded':'This exact measurement is already saved. Retry to confirm the receipt.','retry-eligible':'This measurement can be retried unchanged.','revision-conflict':'The station changed while this device was disconnected. Do not change the original timestamp. Ask the head coach to review.','scope-changed':'The practice or station ownership changed. Keep this measurement for review.','ownership-changed':'Another coach owns the station. Keep this measurement for review.','request-conflict':'The request identity does not match a saved measurement. Review required.','capture-held':'The original capture cannot be accepted in the current practice state. Review required.'};
async function ensureOutbox(next){
 if(outbox){if(scope!==next.outboxScope){storageBlocked=true;throw Error('scope changed');}return;}
 if(storageBlocked)throw Error('storage blocked');
 try{outbox=await openCaptureOutbox(next.outboxScope);scope=next.outboxScope;queue=outbox.queue;queueBlocked=queue.length>0;}
 catch{storageBlocked=true;throw Error('storage unavailable or another tab owns queue');}
}
function persist(next){try{if(!outbox)throw Error();outbox.write(next);queue=next;diagnosis=null;caseReceipt=null;return true;}catch{storageBlocked=true;status('Local storage unavailable. Stop recording; unsaved captures need review.',true);return false;}}
function queueStatus(){const e=$('outbox');e.textContent=storageBlocked?'Local storage unavailable or another tab owns this queue.':queue.length?queue.length+' capture(s) pending on this device.':'No pending captures.';if(diagnosis&&queue.length)e.textContent+=' '+(explanations[diagnosis.state]??'Review required.');}
const tick=()=>Math.floor(performance.now());
const status=(t,e=false)=>{$('status').textContent=t;$('status').className=e?'error':'';};
const add=(p,tag,t,c)=>{const e=document.createElement(tag);e.textContent=t;if(c)e.className=c;p.append(e);return e;};
const button=(p,label,fn,disabled=false,cls='')=>{const b=add(p,'button',label,cls);b.type='button';b.disabled=!canRecord()||disabled||busy||pending!==null||queue.length>0||storageBlocked;b.addEventListener('click',fn);return b;};
const st=()=>view?.stations[0];
const seconds=ms=>ms===null?'Not recorded':(ms/1000).toFixed(3)+' s';
function render(){
 queueStatus();$('send-review').hidden=!queue.length||diagnosis?.state!=='revision-conflict'&&!caseReceipt;$('send-review').disabled=busy;$('send-review').textContent=caseReceipt?'Check coach decision':'Send capture for coach review';$('accept-decision').hidden=!caseReceipt||caseReceipt.state==='pending';$('accept-decision').disabled=busy||storageBlocked;$('inspect-pending').hidden=!queue.length;$('inspect-pending').disabled=busy;$('retry').hidden=!pending&&!queue.length;$('retry').disabled=busy||storageBlocked||diagnosis?.retryAllowed===false;$('refresh').disabled=busy;if(!view)return;
 const s=st(),c=s.controls,root=$('controls'),cap=$('captures'),results=$('results');root.replaceChildren();cap.replaceChildren();results.replaceChildren();
 const fresh=s.revision===0,own=startedAt!==null;
 $('timer-guide').textContent=!canRecord()?'Another coach is recording.':view.phaseChanges?.length?'The original activity was replaced.':c.closed?'Review captured times below.':fresh?'Start the heat, then tap each checkpoint when an athlete passes it.':!own?'This device cannot resume the original clock. Keep recorded times and mark the clock interrupted.':'Tap the matching checkpoint for each athlete. You can assign captures to athletes afterward.';
 $('capture-summary').textContent=c.unmatched.length?c.unmatched.length+' capture(s) awaiting athlete assignment. Select the correct athlete for each time.':'No captures to assign.';
 $('finish-summary').textContent=s.rows.filter(r=>r.state==='finished').length+' of '+s.rows.length+' athlete finishes recorded';
 if(!canRecord()){add(root,'p','Timing station assigned to another coach. View only.');}
 else if(view.phaseChanges?.length){add(root,'p','Practice changed: '+view.phaseChanges[0].label+' · '+view.phaseChanges[0].reason+'. Original timing station inactive.');}
 else if(c.closed){add(root,'p',c.interrupted?'Clock interrupted. Previously captured results retained.':'Heat closed. Review remaining captures.');}
 else if(fresh){button(root,'Start heat',()=>send({kind:'start',epoch,tick:tick(),trial:null}),false,'primary');}
 else if(!own){add(root,'p','Clock continuity unavailable. Interrupt before starting another heat.');button(root,'Mark clock interrupted',()=>send({kind:'interrupt',epoch}),false,'primary');}
 else{
  for(const cp of c.checkpoints){
   const b=add(root,'button','Capture '+cp.distance+' '+c.unit,'primary');b.type='button';
   b.disabled=!!pending||storageBlocked||queueBlocked||queue.length>=100;
   b.addEventListener('click',()=>capture(cp.id));
  }
  button(root,'Close heat',()=>send({kind:'close'}));
 }
 if(!c.unmatched.length)add(cap,'p','No unassigned captures.');
 for(const u of c.unmatched){
  const row=add(cap,'div','','entry'),cp=c.checkpoints.find(x=>x.id===u.checkpoint);
  add(row,'p',cp.distance+' '+c.unit+' capture');
  const l=add(row,'label','Assign to athlete');const sel=document.createElement('select');sel.id='capture-'+u.capture;l.htmlFor=sel.id;
  const blank=add(sel,'option','Choose athlete');blank.value='';
  for(const r of s.rows){if(r.state!=='dns'&&!(r.state==='dnf'&&u.checkpoint===c.checkpoints.at(-1).id)&&r.splits.some(p=>p.checkpoint===u.checkpoint&&p.capture===null)){const o=add(sel,'option',name(r.athlete));o.value=r.trial;}}
  sel.disabled=!canRecord()||busy||pending!==null||queue.length>0||storageBlocked;row.append(sel);
  const assign=button(row,'Assign capture',()=>send({kind:'attribute',capture:u.capture,previous:u.head,trial:sel.value}),true);
  sel.addEventListener('change',()=>{assign.disabled=!canRecord()||busy||pending!==null||queue.length>0||storageBlocked||!sel.value;});
 }
 for(const r of s.rows){const row=add(results,'div','','entry');add(row,'h3',name(r.athlete));add(row,'p','Status: '+r.state);for(const split of r.splits){add(row,'p',split.distance+' '+c.unit+': '+seconds(split.cumulativeMilliseconds)+(split.segmentMilliseconds===null?'':' · segment '+seconds(split.segmentMilliseconds)));if(split.capture&&split.attributionHead)button(row,'Unassign '+split.distance+' '+c.unit+' capture for '+name(r.athlete),()=>send({kind:'attribute',capture:split.capture,previous:split.attributionHead,trial:null}));}add(row,'strong','Finish: '+seconds(r.finishMilliseconds));}
}
function send(event){if(!canRecord()||!outbox||busy||pending||queue.length||storageBlocked)return;perform({id:newId(),base:st().revision,event,scope});}
function capture(checkpoint){
 const at=tick();if(!canRecord()||!outbox||startedAt===null||pending||queueBlocked||storageBlocked||queue.length>=100||!view||view.phaseChanges?.length||st().controls.closed)return;
 const base=queue.length?queue.at(-1).base+1:st().revision;
 const payload={id:newId(),base,scope,event:{kind:'capture',epoch,tick:at,checkpoint}};
 if(!persist([...queue,payload])){render();return;}queueStatus();
 if(!busy)drain();
}
async function drain(){
 if(busy||pending||!queue.length||storageBlocked||diagnosis?.retryAllowed===false)return;
 busy=true;queueBlocked=false;status('Saving captures…');render();
 let lastRetry=false;
 try{
  while(queue.length){
   const payload=queue[0];
   const r=await scopedFetch(actionUrl,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
   if(!r.ok)throw Error('held');const x=await r.json();view=x.view;lastRetry=x.receipt.retry;
   if(!persist(queue.slice(1)))throw Error('storage');
   queueStatus();
   // Never silently rebase pending taps over a competing writer.
   if(queue.length&&st().revision!==queue[0].base)throw Error('conflict');
  }
  status(lastRetry?'Already saved.':'Saved.');
 }catch{queueBlocked=true;status('Captures retained locally. Retry the same actions or review a conflict.',true);}
 finally{busy=false;render();if(queue.length)$('retry').focus();}
}
async function sendCase(){
 if(busy||!queue.length)return;busy=true;render();try{
 const r=await scopedFetch(caseUrl,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(queue[0])});if(!r.ok)throw Error();
 caseReceipt=await r.json();diagnosis={state:'revision-conflict',retryAllowed:false};
 status(caseReceipt.state==='pending'?'Sent for coach review. Capture retained locally.':'Coach decision: '+caseReceipt.state+'. Confirm to release local copy.');
 }catch{status('Review submission not confirmed. Capture retained locally.',true);}finally{busy=false;render();}
}
async function releaseCase(){
 if(busy||!queue.length||!caseReceipt||!['recovered','retained-unrecorded'].includes(caseReceipt.state)||caseReceipt.id!==queue[0].id)return;
 if(persist(queue.slice(1))){queueBlocked=queue.length>0;await refresh();status(queue.length?'Decision confirmed. Other pending captures retained.':'Coach decision confirmed. Local copy released.');}
}
async function inspect(){
 if(busy||!queue.length)return;busy=true;diagnosis=null;status('Inspecting pending capture…');render();
 try{const r=await scopedFetch(inspectUrl,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(queue[0])});if(!r.ok)throw Error();diagnosis=await r.json();status('Pending capture reviewed. No measurement changed.');}
 catch{status('Cannot inspect while disconnected. Pending measurements retained.',true);}
 finally{busy=false;render();}
}
async function perform(payload){if(busy||pending&&payload!==pending)return;pending=payload;busy=true;status('Saving…');render();
 try{const r=await scopedFetch(actionUrl,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});if(!r.ok)throw Error();const x=await r.json();view=x.view;if(payload.event.kind==='start')startedAt=payload.event.tick;pending=null;status(x.receipt.retry?'Already saved.':'Saved.');}
 catch{status('Save not confirmed. Retry the same action or refresh to inspect.',true);}finally{busy=false;render();if(pending)$('retry').focus();}
}
async function refresh(){if(busy)return;busy=true;render();try{const r=await scopedFetch(stateUrl);if(!r.ok)throw Error();const next=await r.json();await ensureOutbox(next);view=next;status(pending?'Refreshed. Retry same action.':queue.length?'Pending captures retained. Retry to synchronize.':'Station up to date.');}catch{status(storageBlocked?'Capture storage unavailable. Close other timing tabs or review local data.':'Unable to refresh station.',true);}finally{busy=false;render();}}
$('send-review').addEventListener('click',sendCase);$('accept-decision').addEventListener('click',releaseCase);$('inspect-pending').addEventListener('click',inspect);$('refresh').addEventListener('click',refresh);$('retry').addEventListener('click',()=>{if(pending)perform(pending);else if(queue.length)drain();});setInterval(()=>{const s=st();$('clock').textContent=!s?'Loading…':s.controls.closed?(s.controls.interrupted?'Interrupted':'Closed'):startedAt===null?(s.revision===0?'Ready':'Clock unavailable'):seconds(Math.max(0,tick()-startedAt));},100);refresh();

const syncIndicator=document.createElement('p');syncIndicator.id='sync-state';syncIndicator.setAttribute('role','status');syncIndicator.className='meta';$('status').after(syncIndicator);syncIndicator.textContent='Checking connection…';
watchSnapshot({snapshot:()=>view,url:practicePrefix+stateUrl,blocked:()=>busy||!!pending||queue.length>0||document.activeElement?.tagName==='SELECT',accept:next=>{if(outbox&&next.outboxScope!==scope){storageBlocked=true;view=next;status('Practice scope changed. Reload to review local captures.',true);render();return;}if(outbox&&next.outboxScope===scope&&JSON.stringify(next)!==JSON.stringify(view)){view=next;render();}},connection:message=>{syncIndicator.textContent=message;}});
