// Fictional offline workout timer controls; no result creation or training credit.
import {viewTimer} from './durable-guidance-timer.fixture.mjs';
export function mountOfflineTimer({section,el,button,store,batch,index,target,timerIdentity=null,allowDelete=true}){
 const p=batch.packet,timerId=timerIdentity??'fixture-guide-'+p.baseVersion+'-'+p.downloadedAt+'-'+index;
 const panel=el('section',null,{'aria-label':'Guidance timer '+(index+1)});
 const status=el('p','Checking timer…',{id:'offline-timer-status-'+(index+1)});
 const controls=el('div'),duration=el('input',null,{type:'number',min:'1',max:'3600',step:'1',value:'60','aria-label':'Timer seconds '+(index+1)});
 const label=el('label','Optional countdown seconds (not prescribed)');label.append(duration);
 panel.append(el('h4','Optional guidance timer'),status,controls);
 section.append(panel);
 let state=null,busy=false,reading=false,interval=null,readError=false;
 const feedback=el('p','',{role:'status'});panel.append(feedback);
 const fmt=ms=>{const s=Math.max(0,Math.ceil(ms/1000));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};
 const paint=()=>{
  if(!panel.isConnected)return;
  if(readError){status.textContent='Timer unavailable. Refresh to review saved state.';return;}
  if(!state){status.textContent='No saved timer.';return;}
  if(state.blocked||state.retired){status.textContent='Timer held — workout unavailable.';return;}
  const v=viewTimer(state.timer,Date.now());
  status.textContent=({idle:'Ready',running:'Running',expired:'Time elapsed — confirm finish',paused:'Paused','clock-review':'Review interrupted timer',finished:'Finished'})[v.status]+' · '+fmt(v.remaining===null?v.elapsed:v.remaining);
 };
 const updateControls=()=>{
  if(!panel.isConnected)return;
  controls.replaceChildren();
  const add=(label,fn)=>controls.append(button(label,fn,busy));
  add('Refresh timer '+(index+1),()=>refresh(true));
  if(readError)return;
  if(!state){controls.append(label);add('Create countdown '+(index+1),()=>{
   const seconds=Number(duration.value);
   if(!Number.isSafeInteger(seconds)||seconds<1||seconds>3600){status.textContent='Enter 1–3600 seconds.';return;}
   mutate({type:'create',sessionId:p.sessionId,lineId:target.lineId,bout:target.bout,phases:[{kind:'rest',ms:seconds*1000}]});
  });add('Create stopwatch '+(index+1),()=>mutate({type:'create',sessionId:p.sessionId,lineId:target.lineId,bout:target.bout,phases:[{kind:'elapsed',ms:null}]}));return;}
  const t=state.timer,rev=t.revision;
  if(state.blocked||state.retired)return;
  const v=viewTimer(t,Date.now()),act=(type)=>()=>mutate({type,revision:rev});
  if(v.status==='idle')add('Start timer '+(index+1),act('start'));
  if(v.status==='running')add('Pause timer '+(index+1),act('pause'));
  if(v.status==='paused')add('Resume timer '+(index+1),act('resume'));
  if(v.status==='expired')add('Finish timer '+(index+1),act('finish'));
  if(v.status==='clock-review')add('Review timer '+(index+1),act(t.status==='clock-review'?'review':'hold'));
  if(v.status!=='idle')add('Reset timer '+(index+1),act('reset'));
  if(allowDelete)add('Remove timer '+(index+1),()=>{if(window.confirm('Remove this guidance timer? Workout results will not change.'))mutate({type:'delete',revision:rev,confirmed:true});});
 };
 async function refresh(force=false){
  if(reading||busy&&!force||!panel.isConnected)return;
  reading=true;const old=JSON.stringify(state),error=readError;
  try{state=await store.timer({type:'read',timerId});readError=false;}catch{readError=true;}
  finally{reading=false;paint();if(force||error!==readError||old!==JSON.stringify(state))updateControls();schedule();}
 }
 async function mutate(action){
  if(busy||reading)return;busy=true;feedback.textContent='';updateControls();
  try{state=await store.timer({...action,timerId});readError=false;}catch{readError=true;feedback.textContent='Timer action not saved. Review the current state.';}
  finally{busy=false;await refresh(true);}
 }
 let lastStatus=null;
 function schedule(){
  if(interval!==null){clearTimeout(interval);interval=null;}
  if(!panel.isConnected||state?.timer.status!=='running'||state?.blocked)return;
  interval=setTimeout(()=>{
   if(!panel.isConnected)return;
   if(document.visibilityState==='visible'){
    const v=viewTimer(state.timer,Date.now()).status;
    if(v!==lastStatus){lastStatus=v;updateControls();}
    refresh();
   }else schedule();
  },1000);
 }
 // Initialize after the enclosing workout is attached. No periodic work for idle timers.
 queueMicrotask(()=>refresh(true));
}
