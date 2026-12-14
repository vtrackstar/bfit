// Minimal loopback qualification surface, NOT the production athlete UI.
import {openAthleteOutbox} from './athlete-outbox-fixture.mjs';
const $=id=>document.getElementById(id),prefix=location.pathname;
let state=null,outbox=null,pending=null,busy=false,held=false,conflict=false,review=null;
const status=t=>{$('status').textContent=t;};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function resultLabel(r,side){
 if(r.kind==='sprint')return (r.elapsedMilliseconds===null?'Time not recorded':r.elapsedMilliseconds/1000+' s')+' · '+r.segmentMetres+' m '+(r.measurementScope==='timed-zone-only'?'timed zone':'segment')+(r.runInMetres===null?'':' · Run-in '+r.runInMetres+' m')+(r.runOutMetres===null?'':' · Run-out '+r.runOutMetres+' m');
 const amount=r.amount+' '+({reps:'reps',hold:'s',distance:'m'}[r.kind]??'');
 return amount+(side?' · '+side:'')+(r.load?' · '+r.load.value+' '+r.load.unit+' ('+r.load.basis+')':'');
}
const digest=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(x)))),b=>b.toString(16).padStart(2,'0')).join('');
// Qualification surface edits the first explicitly bound work step only.
// Never infer an actual amount or load from the prescription.
const workStep=()=>state?.steps.find(s=>s.kind==='work');
function render(){
 const step=workStep(),kind=step?.dose?.kind,supported=['reps','hold','distance'].includes(kind)&&step.dose.sideBasis==='total'&&(step.load===null||kind==='reps'&&['kg','lb'].includes(step.load.unit)&&step.load.basis==='combined');
 $('amount-label').textContent=kind==='hold'?'Hold (seconds)':kind==='distance'?'Distance (meters)':'Repetitions';
 $('reps').step=kind==='distance'?'0.001':'1';
 $('load-fields').hidden=!supported||step.load===null;
 if(supported&&step.load)$('load-label').textContent='Actual load ('+step.load.unit+', '+step.load.basis+')';
 $('reps').disabled=busy||!!pending||!outbox||!supported;$('actual-load').disabled=$('reps').disabled;
 $('save').disabled=busy||!outbox||!!pending||!supported;$('retry').disabled=busy||held||!pending;
 $('pending').textContent=pending?'One pending workout action retained on this device.':'No pending workout action.';
 $('review-conflict').hidden=!conflict||!pending;$('review-conflict').disabled=busy;
 $('conflict-panel').hidden=!review;$('keep-saved').disabled=busy;$('use-pending').disabled=busy||!review||same(review.savedResult,review.pendingResult);
 if(review){$('comparison').textContent='Saved: '+resultLabel(review.savedResult,review.side)+'. Pending: '+resultLabel(review.pendingResult,review.side)+'.';}
}
async function getState(){const r=await fetch(prefix+'/state',{cache:'no-store'});if(!r.ok)throw Error('held');return r.json();}
async function post(path,x){const r=await fetch(prefix+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(x),cache:'no-store'});if(!r.ok){const e=Error('held');e.held=r.status===409;throw e;}return r.json();}
function persist(x){outbox.write(x);pending=x;render();}
async function send(){
 if(busy||held||!pending)return;busy=true;render();status('Checking save…');
 try{
  const x=pending,expected=await digest(x.command);
  let receipt=await post('/receipt',x);
  const match=r=>r.scope===x.scope&&r.commandDigest===expected;
  if(!match(receipt))throw Error('receipt mismatch');
  if(receipt.status==='conflict'){held=true;conflict=true;status('Conflict held. Original action retained.');return;}
  if(receipt.status==='absent'){
   await post('/record',x);
   receipt=await post('/receipt',x);
  }
  if(!match(receipt)||receipt.status!=='confirmed'||receipt.revision!==x.command.base+1)throw Error('unverified receipt');
  persist(null);conflict=false;review=null;held=false;$('reps').value='';$('actual-load').value='';status('Saved. Receipt verified.');
  try{const next=await getState();if(next.scope!==state.scope)throw Error('scope changed');state=next;}catch{state=null;}
 }catch(e){if(e.held){held=true;status('Access or action held. Original action retained.');}else status('Save not confirmed. Retry same action.');}
 finally{busy=false;render();}
}
$('save').onclick=()=>{
 if(busy||!outbox||pending||!state)return;
 const step=workStep(),kind=step?.dose?.kind;
 if(!['reps','hold','distance'].includes(kind)||step.dose.sideBasis!=='total')return;
 const validDecimal=(v,max)=>Number.isFinite(v)&&v>=0&&v<=max&&Math.abs(v*1000-Math.round(v*1000))<1e-7;
 const amount=Number($('reps').value);
 if(!$('reps').value.trim()||!validDecimal(amount,kind==='distance'?100000:86400)||kind!=='distance'&&!Number.isSafeInteger(amount)){status(kind==='reps'?'Enter actual repetitions.':'Enter a valid actual measurement.');return;}
 let load=null;
 if(step.load!==null){
  const value=Number($('actual-load').value);
  if(kind!=='reps'||step.load.basis!=='combined'||!['kg','lb'].includes(step.load.unit)||!$('actual-load').value.trim()||!validDecimal(value,20000)){status('Enter actual load.');return;}
  load={value,unit:step.load.unit,basis:step.load.basis};
 }
 const actual=state.actuals.find(a=>a.step===step.key&&a.status==='recorded'),id='fixture-ui-'+crypto.randomUUID(),result={kind,amount,sideBasis:step.dose.sideBasis,load};
 const command=actual?{id,base:state.revision,kind:'correction',events:[{id:id+'-edit',step:step.key,previous:actual.head,reason:'entry-error',result}]}:{id,base:state.revision,kind:'work',events:[{id:id+'-start',step:step.key,action:'start',result:null},{id:id+'-done',step:step.key,action:'complete',result}]};
 try{persist({scope:state.scope,command});send();}catch{outbox=null;status('Storage unavailable. Recording stopped.');render();}
};
$('retry').onclick=send;
async function readConflict(){
 const x=pending,r=await post('/conflict',x);
 if(r.scope!==x.scope||r.commandDigest!==await digest(x.command)||!Number.isSafeInteger(r.revision)||r.revision<=x.command.base||!r.savedResult||!r.pendingResult||!same(r.pendingResult,x.command.events.at(-1).result)||r.step!==x.command.events.at(-1).step||typeof r.head!=='string')throw Error('review mismatch');
 return r;
}
$('review-conflict').onclick=async()=>{
 if(busy||!conflict||!pending)return;busy=true;review=null;render();
 try{review=await readConflict();status('Review both results. Nothing changed.');}
 catch{status('Unable to review. Original action retained.');}
 finally{busy=false;render();}
};
async function resolveConflict(usePending){
 if(busy||!review||!pending)return;
 busy=true;render();
 try{
  const next=await readConflict();
  if(JSON.stringify(next)!==JSON.stringify(review)){review=null;status('Saved result changed. Review again.');return;}
  if(usePending){
   if(same(next.savedResult,next.pendingResult))throw Error('no change');
   const id='fixture-ui-'+crypto.randomUUID(),command={id,base:next.revision,kind:'correction',events:[{id:id+'-edit',step:next.step,previous:next.head,reason:'entry-error',result:next.pendingResult}]};
   // Explicit user choice, new command, new base/head. Original stale command
   // never sent; atomically replace local pending only after current review.
   persist({scope:next.scope,command});review=null;conflict=false;held=false;
  }else{
   persist(null);review=null;conflict=false;held=false;state=null;$('reps').value='';$('actual-load').value='';
   status('Saved result kept. Pending draft cleared.');
   try{state=await getState();if(state.scope!==next.scope)state=null;}catch{state=null;}
  }
 }catch{status('Unable to resolve. Pending action retained.');}
 finally{busy=false;render();}
 if(usePending&&!held&&pending&&!review)await send();
}
$('keep-saved').onclick=()=>resolveConflict(false);
$('use-pending').onclick=()=>resolveConflict(true);
try{state=await getState();outbox=await openAthleteOutbox(state.scope);pending=outbox.pending;status(pending?'Pending workout action retained. Retry same action.':'Ready.');}
catch{status('Access or local storage unavailable.');}
render();
