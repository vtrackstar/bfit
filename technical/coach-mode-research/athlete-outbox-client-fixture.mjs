// Minimal loopback qualification surface, NOT the production athlete UI.
import {openAthleteOutbox} from './athlete-outbox-fixture.mjs';
const $=id=>document.getElementById(id),prefix=location.pathname;
let state=null,outbox=null,pending=null,busy=false,held=false;
const status=t=>{$('status').textContent=t;};
const digest=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(x)))),b=>b.toString(16).padStart(2,'0')).join('');
function render(){
 $('save').disabled=busy||!outbox||!!pending||!state;$('retry').disabled=busy||held||!pending;
 $('pending').textContent=pending?'One pending workout action retained on this device.':'No pending workout action.';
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
  if(receipt.status==='conflict'){held=true;status('Conflict held. Original action retained.');return;}
  if(receipt.status==='absent'){
   await post('/record',x);
   receipt=await post('/receipt',x);
  }
  if(!match(receipt)||receipt.status!=='confirmed'||receipt.revision!==x.command.base+1)throw Error('unverified receipt');
  persist(null);status('Saved. Receipt verified.');
  try{const next=await getState();if(next.scope!==state.scope)throw Error('scope changed');state=next;}catch{state=null;}
 }catch(e){if(e.held){held=true;status('Access or action held. Original action retained.');}else status('Save not confirmed. Retry same action.');}
 finally{busy=false;render();}
}
$('save').onclick=()=>{
 if(busy||!outbox||pending||!state)return;
 const amount=Number($('reps').value);if(!$('reps').value.trim()||!Number.isSafeInteger(amount)||amount<0||amount>999){status('Enter actual repetitions.');return;}
 const step=state.steps.find(s=>s.kind==='work'),actual=state.actuals.find(a=>a.step===step.key&&a.status==='recorded'),id='fixture-ui-'+crypto.randomUUID(),result={kind:'reps',amount,sideBasis:'total',load:null};
 const command=actual?{id,base:state.revision,kind:'correction',events:[{id:id+'-edit',step:step.key,previous:actual.head,reason:'entry-error',result}]}:{id,base:state.revision,kind:'work',events:[{id:id+'-start',step:step.key,action:'start',result:null},{id:id+'-done',step:step.key,action:'complete',result}]};
 try{persist({scope:state.scope,command});send();}catch{outbox=null;status('Storage unavailable. Recording stopped.');render();}
};
$('retry').onclick=send;
try{state=await getState();outbox=await openAthleteOutbox(state.scope);pending=outbox.pending;status(pending?'Pending workout action retained. Retry same action.':'Ready.');}
catch{status('Access or local storage unavailable.');}
render();
