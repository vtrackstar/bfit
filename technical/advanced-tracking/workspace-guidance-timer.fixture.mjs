// Guidance-only reviewed interval timer. No record creation, storage or network access.
const stamp=n=>Number.isSafeInteger(n)&&n>=0;
const positive=n=>Number.isFinite(n)&&n>0&&Number.isSafeInteger(n*1000);
export function intervalPlan(line){
 const c=line?.context??line?.timer;
 if(!c||c.kind!=="endurance"||typeof c.finalRecovery!=="boolean"||!positive(c.workSeconds)||!positive(c.restSeconds)||!Number.isSafeInteger(line.bouts)||line.bouts<1||line.bouts>1000)return null;
 const steps=[];
 for(let i=1;i<=line.bouts;i++){steps.push({bout:i,role:"work",seconds:c.workSeconds});if(i<line.bouts||c.finalRecovery)steps.push({bout:i,role:"recovery",seconds:c.restSeconds});}
 return steps.reduce((n,s)=>n+s.seconds,0)<=86400?steps:null;
}
export function createGuidanceTimer(line){
 const steps=intervalPlan(line);if(!steps)throw Error("unsupported interval");
 let status="idle",elapsed=0,last=null;
 const total=steps.reduce((n,s)=>n+s.seconds*1000,0);
 function snapshot(){
  let left=elapsed;
  for(const [i,s] of steps.entries()){if(left<s.seconds*1000)return {status,step:i+1,total:steps.length,bout:s.bout,role:s.role,secondsRemaining:Math.ceil((s.seconds*1000-left)/1000),trainingLogged:false};left-=s.seconds*1000;}
  return {status,step:null,total:steps.length,bout:null,role:null,secondsRemaining:0,trainingLogged:false};
 }
 function tick(now){
  if(!stamp(now)||last!==null&&now<last){status="stopped";return snapshot();}
  if(status==="running"){elapsed=Math.min(total,elapsed+now-last);if(elapsed===total)status="finished";}
  last=now;return snapshot();
 }
 function start(now){if(!stamp(now)||!["idle","stopped","finished"].includes(status))return snapshot();elapsed=0;last=now;status="running";return snapshot();}
 function pause(now){tick(now);if(status==="running")status="paused";return snapshot();}
 function resume(now){if(status!=="paused")return snapshot();tick(now);if(status==="paused")status="running";return snapshot();}
 function stop(){status="stopped";return snapshot();}
 return {start,tick,pause,resume,stop,snapshot};
}
// One visible timer per workspace. Leaving view stops it; hiding tab pauses it.
export function createTimerPanel({el,button}){
 let dispose=()=>{};
 function clear(){dispose();dispose=()=>{};}
 function mount(line,parent){
  if(!intervalPlan(line))return;
  const n=el("section"),title=el("h3","Reviewed interval timer"),display=el("p",null,{"aria-live":"off","data-interval-display":""}),status=el("p",null,{"role":"status"}),timer=createGuidanceTimer(line);
  n.append(title,el("p","Guidance only. Record actual results separately. Leaving this workout screen or reloading stops the timer; hiding the page pauses it."),display,status);
  const now=()=>Math.floor(performance.now());
  let previous="",handle=null;
  const paint=v=>{
   display.textContent=(v.role??"Complete")+" · "+v.secondsRemaining+" s"+(v.step?" · interval "+v.step+"/"+v.total:"");
   if(previous!==v.status){status.textContent="Timer "+v.status;previous=v.status;}
   start.disabled=!["idle","stopped","finished"].includes(v.status);pause.disabled=v.status!=="running";resume.disabled=v.status!=="paused";stop.disabled=!["running","paused"].includes(v.status);
   if(v.status!=="running"&&handle!==null){clearInterval(handle);handle=null;}
  };
  const run=()=>{if(handle===null)handle=setInterval(()=>paint(timer.tick(now())),200);};
  const start=button("Start interval timer",()=>{paint(timer.start(now()));run();}),pause=button("Pause interval timer",()=>paint(timer.pause(now()))),resume=button("Resume interval timer",()=>{paint(timer.resume(now()));if(timer.snapshot().status==="running")run();}),stop=button("Stop interval timer",()=>paint(timer.stop()));
  n.append(start,pause,resume,stop);parent.append(n);paint(timer.snapshot());
  const hidden=()=>{if(document.hidden&&timer.snapshot().status==="running")paint(timer.pause(now()));};
  document.addEventListener("visibilitychange",hidden);
  const old=dispose;dispose=()=>{old();timer.stop();if(handle!==null)clearInterval(handle);document.removeEventListener("visibilitychange",hidden);};
 }
 return {mount,clear};
}
export function runSyntheticTests(){
 let n=0;const ok=x=>{if(!x)throw Error("timer "+n);n++;};
 const line={bouts:2,context:{kind:"endurance",workSeconds:30,restSeconds:60,finalRecovery:false}};
 ok(intervalPlan(line).length===3);ok(intervalPlan({...line,context:{...line.context,finalRecovery:true}}).length===4);
 ok(intervalPlan({...line,context:{...line.context,restSeconds:0}})===null);ok(intervalPlan({...line,bouts:1001})===null);
 ok(intervalPlan({bouts:2,timer:line.context}).length===3);
 const t=createGuidanceTimer(line);ok(t.snapshot().status==="idle");ok(t.start(1000).secondsRemaining===30);ok(t.tick(31000).role==="recovery");ok(t.pause(41000).secondsRemaining===50);ok(t.tick(61000).secondsRemaining===50);ok(t.resume(61000).status==="running");ok(t.tick(111000).role==="work");ok(t.tick(141000).status==="finished");ok(t.snapshot().trainingLogged===false);ok(t.start(200000).secondsRemaining===30);ok(t.tick(199999).status==="stopped");ok(t.resume(200000).status==="stopped");ok(t.start(200001).status==="running");ok(t.stop().status==="stopped");ok(t.tick(999999).trainingLogged===false);return n;
}
