// PRIVATE integration only; no production training admission. Mounts inside
// the released app's actual Today and Progress screens, not a new app/route.
import {metricTypes,movements,toCanonical,displayValue,targetsForSet,intensityFields,validTargets,dateOffset,sleepPerformance} from "../runtime/personal-shared-transaction.fixture.mjs";
import {inspectFixture,mutateFixture} from "../runtime/common-transaction.fixture.mjs";
import {createLayoutAwarePersonalTransaction} from "../runtime/personal-page-authority.fixture.mjs";
const id=()=> "fixture-"+crypto.randomUUID();
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
function add(parent,tag,text){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;parent.append(e);return e;}
function button(parent,text,fn,primary=false){const b=add(parent,"button",text);b.type="button";b.dataset.bfitFocusAction="true";if(primary)b.className="primary";b.addEventListener("click",fn);return b;}
function targetText(d,bout=1){
 const targets=targetsForSet(d,bout);
 const type=metricTypes[d.metric];
 const values=type.metrics.filter(m=>Object.hasOwn(targets,m.key)).map(m=>targets[m.key]+" "+m.unit);
 if(Object.hasOwn(targets,"effortPct"))values.push(targets.effortPct+"% planned effort");
 if(Object.hasOwn(targets,"loadPct")){
  const unit=type.metrics.find(m=>m.key==="load").unit;
  const approx=Number((targets.referenceLoad*targets.loadPct/100).toFixed(3));
  values.push(targets.loadPct+"% of "+targets.referenceLoad+" "+unit+" reference (about "+approx+" "+unit+")");
 }
 return values.join(" · ");
}
function field(parent,label,kind,attrs){const l=add(parent,"label",label),x=add(parent,kind);x.id="bfit-personal-field-"+crypto.randomUUID();l.htmlFor=x.id;for(const [k,v] of Object.entries(attrs))x.setAttribute(k,v);return x;}
export function mountPersonalFixture(host,{tab,isCurrent,canRecord}){
 if(location.hostname!=="127.0.0.1"||location.protocol!=="http:"||!host.isConnected||!["Today","Progress"].includes(tab)||host.querySelector("[data-bfit-personal-fixture]"))return;
 const panel=add(host,"section");panel.dataset.bfitPersonalFixture="true";panel.className="bfit-focused-panel";panel.setAttribute("aria-label","Custom workout private test");
 const title=add(panel,"h2","Custom workouts");add(panel,"p","Private test only. Use fictional records.");
 const status=add(panel,"p","Checking saved sessions…");status.setAttribute("role","status");
 const safetyPanel=add(panel,"section");safetyPanel.setAttribute("aria-label","Custom workout safety");
 const body=add(panel,"div");let state=null,selected=null,busy=false,pending=null,stopPending=null,timerCleanup=null;
 const alive=()=>panel.isConnected&&isCurrent();
 const tx=createLayoutAwarePersonalTransaction({inspect:()=>inspectFixture(indexedDB),mutate:x=>mutateFixture(indexedDB,x)});
 const writable=()=>alive()&&canRecord()&&tab==="Today"&&state?.safety?.ok===true&&!state.safety.blocked&&!stopPending;
 function items(){return state.sessions.filter(s=>state.definitions.some(d=>d.sessionId===s.id)).map(s=>({...s,...state.definitions.find(d=>d.sessionId===s.id)}));}
 function heads(s){return state.report.attemptHeads.filter(a=>a.session===s.id);}
 function replacements(s){return state.extras.filter(x=>x.sessionId===s.id);}
 function attemptFor(s,l,bout,status,metrics=[]){
  return {id:id(),tenant:"fixture-local-integration",subject:"fixture-local-person",plan:s.plan,revision:s.revision,session:s.id,line:l.id,bout,kind:l.kind,status,basis:l.basis,protocol:l.protocol,metrics,supersedes:null};
 }
 async function refresh(){const next=await tx.read();if(!alive())return false;if(next.status!=="ready"){status.textContent="Saved workouts need review. Nothing has been reset.";body.replaceChildren();state=null;drawSafety();return false;}state=next;return true;}
 const timerKey="bfit-personal-loopback-timer-draft-v1";
 function forgetTimer(){try{sessionStorage.removeItem(timerKey);}catch{}}
 function clearTimer(){timerCleanup?.();timerCleanup=null;}
 function lock(){clearTimer();for(const e of body.querySelectorAll("button,input,select"))e.disabled=true;}
 function drawSafety(){
  safetyPanel.replaceChildren();
  if(tab!=="Today"||!state)return;
  const q=state.safety;
  if(stopPending){
   add(safetyPanel,"p","Stay paused. The concern has not been confirmed.").setAttribute("role","alert");
   button(safetyPanel,"Retry concern save",()=>void reportStop(stopPending),true);return;
  }
  if(!q?.ok){add(safetyPanel,"p","Safety records need review. Do not continue training.").setAttribute("role","alert");return;}
  if(q.blocked){
   add(safetyPanel,"p","Training paused. Do not continue affected exercise; seek qualified healthcare advice.").setAttribute("role","alert");
   if(q.active.some(h=>h.source!=="personal-custom"))add(safetyPanel,"p","Review concerns reported in their original guide.");
   for(const h of q.active.filter(h=>h.source==="personal-custom")){
    const box=add(safetyPanel,"fieldset");add(box,"legend","Review custom workout concern · "+h.day);
    if(today()<=h.day){add(box,"p","Return review is not available on the same day.");continue;}
    const a=field(box,"I consulted a qualified healthcare professional and returning is consistent with their advice.","input",{type:"checkbox"});
    const s=field(box,"I have no concerning symptoms now.","input",{type:"checkbox"});
    const b=button(box,"Record return review",async()=>{
     if(busy||!alive()||!a.checked||!s.checked)return;busy=true;b.disabled=true;
     const result=await tx.reviewReturn({id:h.id,expectedRevision:state.revision,advice:a.checked,safeNow:s.checked});
     busy=false;if(!alive())return;
     if(await refresh()){status.textContent=result.status==="saved"?"Return review recorded. Other safety checks still apply.":"Return not confirmed. Stay paused.";draw();}
    });
   }
   return;
  }
  const details=add(safetyPanel,"details");add(details,"summary","Pain or unsure about safety?");
  add(details,"p","Stop the affected exercise. If you are unsure whether training is safe, pause training.");
  button(details,"Stop: pain or concerning symptoms",()=>void reportStop({id:crypto.randomUUID(),answer:"pain"}));
  button(details,"Stop: unsure whether training is safe",()=>void reportStop({id:crypto.randomUUID(),answer:"unsure"}));
 }
 async function reportStop(action){
  if(!alive()||tab!=="Today"||stopPending&&stopPending.id!==action.id)return;
  // Stop immediately, even if the workout save is still awaiting confirmation.
  stopPending=action;lock();forgetTimer();drawSafety();for(const b of safetyPanel.querySelectorAll("button"))b.disabled=true;
  const result=await tx.reportConcern(action);
  if(!alive())return;
  if(result.status!=="saved"){status.textContent="Concern not confirmed. Stay paused and retry.";drawSafety();return;}
  stopPending=null;
  if(await refresh()){pending=null;status.textContent="Concern saved. Training paused.";draw();}
 }

 async function submit(type,fields,onSaved){
  if(!writable()||busy||pending||!state)return;busy=true;lock();
  pending={command:{id:id(),epoch:1,expectedVersion:state.ledgerVersion,type,...fields},expectedRevision:state.revision};
  await settle(onSaved);
 }
 async function submitBlock(commands){
  if(!writable()||busy||pending||!state)return;
  busy=true;lock();pending={commands,expectedRevision:state.revision};
  await settle(()=>{selected=null;});
 }
 async function settle(onSaved){
  const result=await tx.submit(pending);
  if(!alive())return;
  busy=false;
  if(stopPending)return;
  if(!["saved","replayed"].includes(result.status)){
   status.textContent=result.reason==="workout capacity reserved"?"Not enough available workout space. Existing records are preserved; review saved sessions before continuing.":"Save not confirmed. Check the exact action before continuing.";
   body.replaceChildren();
   const controls=add(body,"div");controls.className="bfit-focused-actions";
   button(controls,"Check same save",()=>{if(!writable()||busy)return;busy=true;lock();void settle(onSaved);},true);
   button(controls,"Review saved sessions",async()=>{if(busy)return;busy=true;lock();const ok=await refresh();busy=false;if(!ok)return;pending=null;selected=null;status.textContent="Reviewed saved sessions. No action was repeated.";draw();});
   return;
  }
  pending=null;forgetTimer();if(!await refresh())return;
  onSaved?.();status.textContent="Custom workout saved.";draw();
 }
 function schedule(definition,lines,plan,revision,date){
  if(!writable())return;
  const order=Math.max(0,...state.sessions.filter(s=>s.date===date).map(s=>s.order))+1;
  const session={id:id(),plan,revision,date,order,kind:"training",lines:lines.map((line,i)=>({...line,id:id(),order:i+1}))};
  void submit("assign",{session,definition},()=>{selected=session.id;});
 }
 function sleepEditor(){
  const form=add(body,"form");add(form,"h3","Optional sleep log");
  add(form,"p","Record how long you slept before waking on this date. No readiness score or training recommendation is generated.");
  const date=field(form,"Date you woke up","input",{type:"date",required:"",max:today()});date.value=today();
  const hours=field(form,"Sleep hours","input",{type:"number",min:"0",max:"24",step:"1"});
  const minutes=field(form,"Additional minutes","input",{type:"number",min:"0",max:"59",step:"1"});
  function prefill(){
   const previous=state.sleep.find(r=>r.date===date.value);
   hours.value=previous?String(Math.floor(previous.minutes/60)):"";
   minutes.value=previous?String(previous.minutes%60):"";
  }
  date.addEventListener("change",prefill);prefill();
  async function save(value){
   if(!alive()||busy||!state||!date.reportValidity()||date.value>today())return;
   busy=true;status.textContent="Saving sleep entry…";lock();
   const outcome=await tx.saveSleep({date:date.value,minutes:value,expectedRevision:state.revision});
   busy=false;if(!alive())return;
   if(await refresh()){status.textContent=outcome.status==="saved"?"Sleep log saved.":"Sleep save not confirmed. Review saved values before retry.";draw();}
  }
  button(form,"Save sleep duration",()=>form.requestSubmit(),true);
  const confirmation=field(form,"Remove the saved sleep entry for this date","input",{type:"checkbox"});
  button(form,"Remove sleep entry",()=>{if(confirmation.checked)void save(null);});
  button(form,"Cancel",()=>draw());
  form.addEventListener("submit",e=>{
   e.preventDefault();
   if(!form.reportValidity()||hours.value===""&&minutes.value==="")return;
   const n=(hours.value===""?0:hours.valueAsNumber)*60+(minutes.value===""?0:minutes.valueAsNumber);
   if(!Number.isInteger(n)||n<0||n>1440){status.textContent="Enter no more than 24 hours.";return;}
   void save(n);
  });
 }
 function progressSummary(all){
  const summary=add(body,"section");add(summary,"h3","Personal progress");
  const end=today(),d=new Date(end+"T00:00:00Z");d.setUTCDate(d.getUTCDate()-27);const start=d.toISOString().slice(0,10);
  const sessions=all.filter(s=>s.date>=start&&s.date<=end&&s.lifecycle!=="cancelled");
  const recorded=sessions.filter(s=>s.lifecycle==="closed"&&["completed","partial"].includes(s.completion));
  const dates=new Set(recorded.map(s=>s.date));
  add(summary,"p","Last 28 days · "+dates.size+" training days · "+recorded.length+" sessions recorded");
  const sleep=state.sleep.filter(r=>r.date>=start&&r.date<=end);
  const details=add(summary,"details");add(details,"summary","Sleep and performance");
  if(!sleep.length){add(details,"p","No sleep entries in the last 28 days. Logging is optional.");return;}
  add(details,"p","Sleep logged on "+sleep.length+" days · average "+(sleep.reduce((a,r)=>a+r.minutes,0)/sleep.length/60).toFixed(1)+" hours");
  const list=add(details,"details");add(list,"summary","Saved sleep entries");
  for(const r of sleep.slice().reverse())add(list,"p",r.date+" · "+Math.floor(r.minutes/60)+" h "+r.minutes%60+" min");
  const groups=sleepPerformance({sleep:state.sleep,sessions:all,attempts:state.report.attemptHeads,start,end});
  const eligible=groups.filter(g=>g.correlation!==null);
  if(!eligible.length){add(details,"p","Not enough comparable paired days yet. At least 7 days with variation in both sleep and the same exercise measurement are needed.");return;}
  add(details,"p","Descriptive associations only; not causal, predictive or a readiness score. Other training and life factors may explain changes.");
  for(const g of eligible.slice(0,20)){
   const source=all.find(s=>s.plan===g.plan&&s.revision===g.revision&&s.lines.some(l=>l.protocol===g.protocol));
   if(!source)continue;
   const movement=movements(source.definition)[source.lines.findIndex(l=>l.protocol===g.protocol)];
   add(details,"p",movement.movement+" · "+g.basis+" · Set "+g.bout+" · "+g.metric+" · "+g.pairs.length+" paired days · r = "+g.correlation.toFixed(2));
  }
 }
 function quickActivity(){
  const form=add(body,"form");add(form,"h3","Quick activity");
  add(form,"p","Choose an activity. You can record time only, or time and distance, without building a workout.");
  const activity=field(form,"Activity","select",{});
  for(const [key,name] of [["walk","Walk"],["run","Run"],["cycle","Cycling"],["mobility","Mobility"]]){const o=add(activity,"option",name);o.value=key;}
  const track=field(form,"Include distance","input",{type:"checkbox"});
  activity.addEventListener("change",()=>{track.disabled=activity.value==="mobility";if(track.disabled)track.checked=false;});
  const date=field(form,"Activity date","input",{type:"date",required:""});date.value=today();
  button(form,"Prepare activity",()=>form.requestSubmit(),true);
  button(form,"Cancel",()=>draw());
  form.addEventListener("submit",e=>{
   e.preventDefault();if(!form.reportValidity()||!["walk","run","cycle","mobility"].includes(activity.value))return;
   const key=activity.value,metric=key==="mobility"?"mobility-duration":track.checked?"timed-distance":"duration";
   const name={walk:"Walk",run:"Run",cycle:"Cycling",mobility:"Mobility"}[key]+(track.checked?" (time + distance)":" (time)");
   const identity="fixture-quick-"+key+"-"+metric;
   const definition={name,movements:[{movement:name,metric,basis:"total"}]};
   const lines=[{kind:metricTypes[metric].kind,basis:"total",protocol:identity+"-protocol",bouts:1}];
   schedule(definition,lines,identity,1,date.value);
  });
 }
 // Disposable tab-local draft, not part of training authority or sync.
 // Restore only for the exact physical slot and shared revision, always paused.
 function mountTimer(parent,measurement,scope){
  clearTimer();
  const box=add(parent,"details");add(box,"summary","Timer");
  const mode=field(box,"Timer type","select",{});
  for(const [v,label] of [["stopwatch","Stopwatch"],["countdown","Countdown"],["rest","Rest countdown"],["interval","Work / rest intervals"]]){const o=add(mode,"option",label);o.value=v;}
  const target=field(box,"Countdown seconds","input",{type:"number",min:"1",max:"86400",step:"1",value:"60"});
  const config=add(box,"div");
  const work=field(config,"Work seconds","input",{type:"number",min:"1",max:"3600",step:"1",value:"30"});
  const rest=field(config,"Rest seconds","input",{type:"number",min:"1",max:"3600",step:"1",value:"30"});
  const rounds=field(config,"Rounds","input",{type:"number",min:"1",max:"100",step:"1",value:"5"});
  const phaseText=add(box,"p");phaseText.setAttribute("aria-live","polite");
  const time=add(box,"output","00:00");time.setAttribute("aria-label","Timer display");
  const note=add(box,"p","Timer is a utility only. A recovered timer is paused; review before resuming.");note.setAttribute("role","status");
  let elapsed=0,started=null,last=null,interval=null,ended=false,phase="work",round=1,checkpointAt=0;
  const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
  const isInterval=()=>mode.value==="interval";
  const limit=()=>mode.value==="stopwatch"?86400000:isInterval()?(phase==="work"?work:rest).valueAsNumber*1000:target.valueAsNumber*1000;
  const format=ms=>{const seconds=Math.max(0,Math.floor(ms/1000));return String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0");};
  const total=()=>Math.min(limit(),elapsed+(started===null?0:Math.max(0,last-started)));
  function persist(){
   try{
    if(!writable()||!box.isConnected)return;
    sessionStorage.setItem(timerKey,JSON.stringify({v:1,scope,mode:mode.value,target:target.valueAsNumber,work:work.valueAsNumber,rest:rest.valueAsNumber,rounds:rounds.valueAsNumber,phase,round,elapsed:Math.floor(total()),ended}));
   }catch{note.textContent="Timer draft recovery unavailable. Training records are unaffected.";}
  }
  function restore(){
   try{
    const raw=sessionStorage.getItem(timerKey);if(!raw)return;
    const d=JSON.parse(raw);
    if(d?.v!==1||JSON.stringify(d.scope)!==JSON.stringify(scope)||!["stopwatch","countdown","rest","interval"].includes(d.mode)||!integer(d.target,1,86400)||!integer(d.work,1,3600)||!integer(d.rest,1,3600)||!integer(d.rounds,1,100)||!integer(d.round,1,d.rounds)||!["work","rest"].includes(d.phase)||typeof d.ended!=="boolean"||!integer(d.elapsed,0,86400000)){forgetTimer();return;}
    mode.value=d.mode;target.value=String(d.target);work.value=String(d.work);rest.value=String(d.rest);rounds.value=String(d.rounds);phase=d.phase;round=d.round;
    if(d.elapsed>limit()||d.ended&&d.elapsed!==limit()||!d.ended&&d.elapsed===limit()||isInterval()&&phase==="rest"&&round===d.rounds||isInterval()&&d.ended&&(phase!=="work"||round!==d.rounds)){
     forgetTimer();mode.value="stopwatch";target.value="60";work.value="30";rest.value="30";rounds.value="5";phase="work";round=1;return;
    }
    elapsed=d.elapsed;ended=d.ended;box.open=true;note.textContent="Timer draft recovered. Paused; no time added during interruption.";
   }catch{forgetTimer();}
  }
  const render=()=>{
   const valid=Number.isFinite(limit())&&limit()>0;
   time.textContent=valid?format(mode.value==="stopwatch"?total():Math.ceil(Math.max(0,limit()-total())/1000)*1000):"--:--";
   phaseText.textContent=isInterval()?"Round "+round+" of "+rounds.value+" · "+(phase==="work"?"Work":"Rest"):"";
   config.hidden=!isInterval();
   toggle.textContent=started!==null?"Pause timer":elapsed>0?"Resume timer":isInterval()&&(round>1||phase==="rest")?"Start next interval":"Start timer";
   toggle.disabled=ended;
   const locked=started!==null||elapsed>0||ended||isInterval()&&(round>1||phase==="rest");
   mode.disabled=locked;target.disabled=mode.value==="stopwatch"||isInterval()||locked;
   for(const x of [work,rest,rounds])x.disabled=!isInterval()||locked;
   if(use)use.disabled=started!==null||elapsed<=0||mode.value==="rest"||isInterval();
  };
  function pause(reason,at=performance.now()){
   if(started!==null){elapsed=Math.min(limit(),elapsed+Math.max(0,at-started));started=null;last=null;}
   if(interval!==null){clearInterval(interval);interval=null;}
   if(elapsed>=limit()){
    if(isInterval()&&!(phase==="work"&&round===rounds.valueAsNumber)){
     if(phase==="work")phase="rest";else{phase="work";round++;}
     elapsed=0;note.textContent="Interval finished. Start the next phase when ready.";
    }else{ended=true;note.textContent="Timer complete. Review before recording any result.";}
   }else if(reason)note.textContent=reason;
   render();persist();
  }
  function tick(){
   if(!alive()||!box.isConnected){dispose();return;}
   if(started===null)return;
   const now=performance.now();
   if(!writable()||document.hidden||now-last>2500){pause("Timer paused after an interruption. Review elapsed time.",last);return;}
   last=now;
   if(total()>=limit())pause(null,now);else{render();if(now-checkpointAt>=1000){checkpointAt=now;persist();}}
  }
  const toggle=button(box,"Start timer",()=>{
   if(!writable()||busy||document.hidden)return;
   if(started!==null){const now=performance.now();pause("Timer paused.",now-last>2500?last:now);return;}
   if(ended||(!isInterval()&&mode.value!=="stopwatch"&&!target.reportValidity())||(isInterval()&&![work,rest,rounds].every(x=>x.reportValidity())))return;
   started=last=checkpointAt=performance.now();note.textContent="Timer running.";interval=setInterval(tick,100);render();persist();
  },true);
  button(box,"Reset timer",()=>{pause();elapsed=0;ended=false;phase="work";round=1;forgetTimer();note.textContent="Timer reset. No result recorded.";render();});
  const use=measurement?button(box,"Use elapsed time",()=>{
   if(!writable()||started!==null||elapsed<=0||mode.value==="rest"||isInterval()||!measurement.isConnected)return;
   measurement.value=String(Math.min(Number(measurement.max),Math.floor(elapsed/1000)));
   note.textContent="Elapsed time copied to the actual field. Review and save the set separately.";
  }):null;
  mode.addEventListener("change",()=>{elapsed=0;ended=false;phase="work";round=1;forgetTimer();render();});
  for(const x of [target,work,rest,rounds])x.addEventListener("input",()=>{forgetTimer();render();});
  function hidden(){if(document.hidden&&started!==null)pause("Timer paused while screen was hidden.",last);}
  function leaving(){if(started!==null)pause("Timer paused on exit.",last);}
  document.addEventListener("visibilitychange",hidden);window.addEventListener("pagehide",leaving);
  function dispose(){
   if(started!==null&&box.isConnected)pause("Timer paused.",last);
   if(interval!==null)clearInterval(interval);interval=null;started=null;
   document.removeEventListener("visibilitychange",hidden);window.removeEventListener("pagehide",leaving);
  }
  timerCleanup=dispose;restore();render();
 }
 function programBuilder(templates,source=null){
  const original=source?.[0]?.block;
  const form=add(body,"form");add(form,"h3","Build a training program");
  add(form,"p","Name each week’s phase and choose the workouts to schedule. Weeks without sessions are intentionally unscheduled.");
  const name=field(form,"Program name","input",{required:"",maxlength:"80"});
  const start=field(form,"First day of program","input",{type:"date",required:""});start.value=today();
  const weeks=field(form,"Program weeks","input",{type:"number",min:"1",max:"12",step:"1",required:""});weeks.value=String(original?.weeks??3);
  if(original){name.value=original.name;add(form,"p","Copy of the original program pattern. Individual date changes, cancellations and completed results are not copied.");}
  const phaseBox=add(form,"div"),phaseValues=new Map((original?.phases??Array(original?.weeks??0).fill(original?.phase)).map((p,i)=>[i,p])),phaseInputs=[];
  const container=add(form,"div"),rows=[];
  let reviewed=null;
  const preview=add(form,"div");preview.setAttribute("aria-live","polite");
  function invalidate(){reviewed=null;preview.replaceChildren();}
  function updateWeeks(){
   for(const [i,x] of phaseInputs.entries())phaseValues.set(i,x.value);
   phaseInputs.length=0;phaseBox.replaceChildren();
   const n=weeks.valueAsNumber;
   if(!Number.isInteger(n)||n<1||n>12)return;
   for(let i=0;i<n;i++){
    const x=field(phaseBox,"Week "+(i+1)+" phase","input",{required:"",maxlength:"80"});
    x.value=phaseValues.get(i)??"Training";phaseInputs.push(x);
   }
   for(const r of rows)r.week.max=String(n);
   invalidate();
  }
  function addSlot(initial=null){
   const row=add(container,"fieldset");add(row,"legend","Program session "+(rows.length+1));
   const week=field(row,"Program week","input",{type:"number",min:"1",max:weeks.value,step:"1",required:""});week.value="1";
   const day=field(row,"Day of week","select",{});
   for(let i=1;i<=7;i++){const o=add(day,"option","Day "+i);o.value=String(i);}
   const workout=field(row,"Saved workout","select",{});
   for(const t of templates){const o=add(workout,"option",t.definition.name+" (v"+t.revision+")");o.value=t.plan+"@"+t.revision;}
   if(initial){week.value=String(initial.block.week);day.value=String(initial.block.day);workout.value=initial.plan+"@"+initial.revision;}
   const entry={row,week,day,workout};rows.push(entry);
   entry.remove=button(row,"Remove program session",()=>{if(rows.length===1)return;rows.splice(rows.indexOf(entry),1);row.remove();renumber();invalidate();});
   renumber();invalidate();
  }
  function renumber(){rows.forEach((r,i)=>{r.row.querySelector("legend").textContent="Program session "+(i+1);r.remove.disabled=rows.length===1;});more.disabled=rows.length>=32;}
  const more=button(form,"Add program session",()=>{if(rows.length<32)addSlot();});
  updateWeeks();if(source)source.slice().sort((a,b)=>a.block.week-b.block.week||a.block.slot-b.block.slot).forEach(addSlot);else addSlot();
  weeks.addEventListener("change",updateWeeks);form.addEventListener("input",invalidate);form.addEventListener("change",invalidate);
  function build(){
   if(!form.reportValidity()||!name.value.trim()||phaseInputs.length!==weeks.valueAsNumber||phaseInputs.some(x=>!x.value.trim())||!dateOffset(start.value,7*weeks.valueAsNumber-1))return null;
   const pattern=rows.map(r=>({week:r.week.valueAsNumber,day:Number(r.day.value),template:templates.find(t=>t.plan+"@"+t.revision===r.workout.value)})).sort((a,b)=>a.week-b.week||a.day-b.day);
   if(pattern.some(p=>!p.template))return null;
   const phases=phaseInputs.map(x=>x.value.trim()),counts=phases.map((_,i)=>pattern.filter(p=>p.week===i+1).length);
   if(counts.some(n=>n>8)){status.textContent="Limit this private test to eight sessions per week.";return null;}
   const orders=new Map();for(const s of state.sessions)orders.set(s.date,Math.max(orders.get(s.date)??0,s.order));
   const blockId=id(),commands=[],slots=new Map();
   for(const p of pattern){
    const t=p.template,date=dateOffset(start.value,(p.week-1)*7+p.day-1),order=(orders.get(date)??0)+1;orders.set(date,order);
    const slot=(slots.get(p.week)??0)+1;slots.set(p.week,slot);
    const session={id:id(),plan:t.plan,revision:t.revision,date,order,kind:"training",lines:t.lines.map(l=>({...l,id:id()}))};
    const block={id:blockId,name:name.value.trim(),phase:phases[p.week-1],start:start.value,weeks:weeks.valueAsNumber,week:p.week,day:p.day,slot,mode:"custom",phases,counts};
    commands.push({id:id(),epoch:1,expectedVersion:state.ledgerVersion+commands.length,type:"assign",session,definition:t.definition,block});
   }
   return commands;
  }
  button(form,"Review training program",()=>{
   preview.replaceChildren();reviewed=build();if(!reviewed)return;
   add(preview,"h4",reviewed.length+" program sessions ready to schedule");
   const b=reviewed[0].block;
   for(let week=1;week<=b.weeks;week++){
    add(preview,"h5","Week "+week+" · "+b.phases[week-1]);
    const sessions=reviewed.filter(c=>c.block.week===week);
    if(!sessions.length)add(preview,"p","No scheduled sessions");
    for(const c of sessions)add(preview,"p",c.session.date+" · Session "+c.session.order+" · "+c.definition.name+" (v"+c.session.revision+")");
   }
   button(preview,"Confirm and schedule program",()=>{if(reviewed)void submitBlock(reviewed);},true);
  },true);
  button(form,"Cancel",()=>draw());name.focus();
 }
 function blockBuilder(templates){
  const form=add(body,"form");add(form,"h3","Schedule a training block");
  add(form,"p","Choose saved workout versions for a repeating week. Add two or more on one day if needed. Unlisted days stay free.");
  const name=field(form,"Block name","input",{required:"",maxlength:"80"});
  const phase=field(form,"Phase name","input",{required:"",maxlength:"80"});phase.value="Training";
  const start=field(form,"First day of block","input",{type:"date",required:""});start.value=today();
  const weeks=field(form,"Weeks to repeat","input",{type:"number",min:"1",max:"4",step:"1",required:""});weeks.value="2";
  const rows=[],container=add(form,"div");
  function addSlot(){
   const row=add(container,"fieldset");add(row,"legend","Weekly session "+(rows.length+1));
   const day=field(row,"Day of week","select",{});
   for(let i=1;i<=7;i++){const o=add(day,"option","Day "+i);o.value=String(i);}
   const workout=field(row,"Saved workout","select",{});
   for(const t of templates){const o=add(workout,"option",t.definition.name+" (v"+t.revision+")");o.value=t.plan+"@"+t.revision;}
   const entry={row,day,workout};rows.push(entry);
   entry.remove=button(row,"Remove weekly session",()=>{if(rows.length===1)return;rows.splice(rows.indexOf(entry),1);row.remove();renumber();});
   renumber();
  }
  function renumber(){rows.forEach((r,i)=>{r.row.querySelector("legend").textContent="Weekly session "+(i+1);r.remove.disabled=rows.length===1;});more.disabled=rows.length>=8;}
  const more=button(form,"Add weekly session",()=>{if(rows.length<8)addSlot();});addSlot();
  const preview=add(form,"div");preview.setAttribute("aria-live","polite");
  let reviewed=null;
  function invalidate(){reviewed=null;preview.replaceChildren();}
  form.addEventListener("input",invalidate);form.addEventListener("change",invalidate);
  more.addEventListener("click",invalidate);container.addEventListener("click",e=>{if(e.target instanceof HTMLButtonElement)invalidate();});
  function build(){
   if(!form.reportValidity()||!name.value.trim()||!phase.value.trim())return null;
   const pattern=rows.map(r=>({day:Number(r.day.value),template:templates.find(t=>t.plan+"@"+t.revision===r.workout.value)})).sort((a,b)=>a.day-b.day);
   if(pattern.some(p=>!p.template)||!dateOffset(start.value,7*weeks.valueAsNumber-1))return null;
   const orders=new Map();for(const s of state.sessions)orders.set(s.date,Math.max(orders.get(s.date)??0,s.order));
   const blockId=id(),commands=[];
   for(let week=1;week<=weeks.valueAsNumber;week++)for(const [i,p] of pattern.entries()){
    const t=p.template,date=dateOffset(start.value,(week-1)*7+p.day-1),order=(orders.get(date)??0)+1;orders.set(date,order);
    const session={id:id(),plan:t.plan,revision:t.revision,date,order,kind:"training",lines:t.lines.map(l=>({...l,id:id()}))};
    const block={id:blockId,name:name.value.trim(),phase:phase.value.trim(),start:start.value,weeks:weeks.valueAsNumber,week,day:p.day,slot:i+1};
    commands.push({id:id(),epoch:1,expectedVersion:state.ledgerVersion+commands.length,type:"assign",session,definition:t.definition,block});
   }
   return commands;
  }
  button(form,"Review training block",()=>{
   preview.replaceChildren();reviewed=build();if(!reviewed)return;
   add(preview,"h4",reviewed.length+" sessions ready to schedule");
   for(const c of reviewed)add(preview,"p",c.session.date+" · Session "+c.session.order+" · "+c.definition.name+" (v"+c.session.revision+")");
   button(preview,"Confirm and schedule block",()=>{if(reviewed)void submitBlock(reviewed);},true);
  },true);
  button(form,"Cancel",()=>draw());name.focus();
 }
 function builder(source=null,mode="new"){
  const form=add(body,"form");
  if(source)add(form,"p",mode==="revision"?"Create a new version for a new session. Existing scheduled and completed sessions keep their original version.":"Create an independent workout from this version. Existing sessions stay unchanged.");
  const name=field(form,"Workout name","input",{required:"",maxlength:"80"});
  if(source)name.value=source.definition.name;
  const container=add(form,"div"),rows=[];
  function addMovement(initial=null,line=null){
   const group=add(container,"fieldset");add(group,"legend","Exercise "+(rows.length+1));
   const movement=field(group,"Exercise","input",{required:"",maxlength:"80"});
   const type=field(group,"Track","select",{});for(const [key,m] of Object.entries(metricTypes)){const option=add(type,"option",m.label);option.value=key;}
   const slots=field(group,"Sets / tracking slots","input",{type:"number",min:"1",max:"20",step:"1",required:""});slots.value="1";
   const details=add(group,"details");add(details,"summary","Advanced options");
   const basis=field(details,"Side","select",{});
   for(const [value,label] of [["total","Total / bilateral"],["left","Left"],["right","Right"]]){const o=add(basis,"option",label);o.value=value;}
   type.addEventListener("change",()=>{const allowed=["strength","isometric"].includes(metricTypes[type.value]?.kind);if(!allowed)basis.value="total";basis.disabled=!allowed;});
   const targetDetails=add(group,"details");add(targetDetails,"summary","Optional targets");
   add(targetDetails,"p","Leave blank if unspecified. Changing tracking type or target mode clears targets. Changing set count in individual mode clears individual targets.");
   const variable=field(targetDetails,"Different targets for each set","input",{type:"checkbox"});
   const targetFields=add(targetDetails,"div");
   const row={group,movement,type,slots,basis,variable,targets:[],setTargets:[]};
   function targetInputs(parent){
    const track=metricTypes[type.value];
    const make=(where,m)=>({key:m.key,input:field(where,"Target "+m.label,"input",{type:"number",min:"0",max:String(m.max),step:m.step,inputmode:m.step==="1"?"numeric":"decimal"})});
    const basic=track.metrics.map(m=>make(parent,m));
    const extra=add(parent,"details");add(extra,"summary","Intensity targets");
    add(extra,"p","Planned effort is subjective, not measured. For a reference-load percentage, enter both values and leave the direct weight target blank.");
    return [...basic,...intensityFields(track).map(m=>make(extra,m))];
   }
   function updateTargets(){
    targetFields.replaceChildren();row.targets=[];row.setTargets=[];
    if(!variable.checked){row.targets=targetInputs(targetFields);return;}
    const n=slots.valueAsNumber;
    if(!Number.isInteger(n)||n<1||n>20){add(targetFields,"p","Enter a valid set count first.");return;}
    for(let i=1;i<=n;i++){
     const set=add(targetFields,"fieldset");add(set,"legend","Set "+i+" targets");row.setTargets.push(targetInputs(set));
    }
   }
   updateTargets();type.addEventListener("change",updateTargets);variable.addEventListener("change",updateTargets);
   slots.addEventListener("change",()=>{if(variable.checked&&row.setTargets.length!==slots.valueAsNumber)updateTargets();});rows.push(row);
   if(initial&&line){
    movement.value=initial.movement;type.value=initial.metric;
    type.dispatchEvent(new Event("change"));basis.value=initial.basis;
    if(initial.basis!=="total")details.open=true;
    slots.value=String(line.bouts);variable.checked=Array.isArray(initial.setTargets);updateTargets();
    const restore=(fields,values)=>{for(const t of fields)if(Object.hasOwn(values??{},t.key)){
     t.input.value=String(values[t.key]);t.input.closest("details").open=true;
    }};
    if(initial.setTargets)row.setTargets.forEach((fields,i)=>restore(fields,initial.setTargets[i]));
    else restore(row.targets,initial.targets);
    if(initial.targets||initial.setTargets)targetDetails.open=true;
   }
   const remove=button(group,"Remove exercise",()=>{if(rows.length<2)return;rows.splice(rows.indexOf(row),1);group.remove();renumber();});
   row.remove=remove;renumber();
  }
  function renumber(){rows.forEach((r,i)=>{r.group.querySelector("legend").textContent="Exercise "+(i+1);r.remove.disabled=rows.length===1;});if(addMore)addMore.disabled=rows.length>=20;}
  const addMore=button(form,"Add exercise",()=>{if(rows.length<20)addMovement();});
  if(source)movements(source.definition).forEach((m,i)=>addMovement(m,source.lines[i]));else addMovement();
  const date=field(form,"Workout date","input",{type:"date",required:""});date.value=today();
  const controls=add(form,"div");controls.className="bfit-focused-actions";
  button(controls,mode==="revision"?"Save new workout version":mode==="copy"?"Save workout copy":"Save custom workout",()=>form.requestSubmit(),true);button(controls,"Cancel",()=>draw());
  form.addEventListener("submit",e=>{e.preventDefault();if(!form.reportValidity()||!name.value.trim()||rows.some(r=>!r.movement.value.trim()||!Object.hasOwn(metricTypes,r.type.value)))return;
   if(rows.reduce((n,r)=>n+r.slots.valueAsNumber,0)>60){status.textContent="Limit this private test to 60 tracking slots.";return;}
   const def={name:name.value.trim(),movements:rows.map(r=>{
    const values=fields=>Object.fromEntries(fields.filter(t=>t.input.value!=="").map(t=>[t.key,t.input.valueAsNumber]));
    const basic={movement:r.movement.value.trim(),metric:r.type.value,basis:r.basis.value};
    if(r.variable.checked){
     const setTargets=r.setTargets.map(fields=>{const v=values(fields);return Object.keys(v).length?v:null;});
     return {...basic,...(setTargets.some(v=>v!==null)?{setTargets}:{})};
    }
    const targets=values(r.targets);return {...basic,...(Object.keys(targets).length?{targets}:{})};
   })};
   if(def.movements.some(m=>m.targets&&!validTargets(m.targets,metricTypes[m.metric])||m.setTargets&&m.setTargets.some(v=>v!==null&&!validTargets(v,metricTypes[m.metric])))){
    status.textContent="Review intensity targets: use a positive reference load with its percentage, or a direct load, not both.";return;
   }
   const lines=def.movements.map((m,i)=>({kind:metricTypes[m.metric].kind,basis:m.basis,protocol:id(),bouts:rows[i].slots.valueAsNumber}));
   const plan=mode==="revision"?source.plan:id();
   const revision=mode==="revision"?source.revision+1:1;
   schedule(def,lines,plan,revision,date.value);
  });
  name.focus();
 }
 function active(s){
  const definitions=movements(s.definition),observations=heads(s),extras=replacements(s);
  add(body,"h3",s.definition.name);
  add(body,"p",s.date+" · Session "+s.order);
  add(body,"p","Workout version "+s.revision);
  if(s.block)add(body,"p",s.block.name+" · "+s.block.phase+" · Planned week "+s.block.week+" of "+s.block.weeks);
  if(s.date!==s.originalDate||s.order!==s.originalOrder)add(body,"p","Originally scheduled: "+s.originalDate+" · Session "+s.originalOrder);
  const controls=add(body,"div");controls.className="bfit-focused-actions";
  button(controls,"Back to custom workouts",()=>{selected=null;draw();});
  const overview=add(body,"details");add(overview,"summary","Workout overview");
  for(const [i,l] of s.lines.entries()){
   const d=definitions[i],done=observations.filter(a=>a.line===l.id).length;
   add(overview,"p",d.movement+(d.basis==="total"?"":" · "+d.basis)+" · "+done+" of "+l.bouts+" recorded");
   if(d.setTargets){
    for(let bout=1;bout<=l.bouts;bout++)if(targetText(d,bout))add(overview,"p","Set "+bout+" target: "+targetText(d,bout));
   }else if(targetText(d))add(overview,"p","Target per set: "+targetText(d));
  }
  if(s.lifecycle==="scheduled"){
   const n=s.lines.reduce((sum,l)=>sum+l.bouts,0),c=state.capacity;
   const canStart=c.fits&&c.remaining>=c.reserved+n+2&&c.remainingChars>=c.reservedChars+(n+2)*c.perCommandChars;
   const startButton=button(controls,"Start custom session",()=>void submit("start",{sessionId:s.id}),true);
   startButton.disabled=!canStart;
   if(!canStart)add(body,"p","Not enough reserved recording space to start this workout. Existing records are preserved.").setAttribute("role","status");
   const changes=add(body,"details");add(changes,"summary","Change scheduled session");
   add(changes,"p","Moving or cancelling this session keeps its original prescription and program slot. Other sessions are not changed.");
   const move=field(changes,"New session date","input",{type:"date",min:today(),required:""});move.value=s.date<today()?today():s.date;
   button(changes,"Move session",()=>{
    if(!move.reportValidity()||move.value===s.date||move.value<today())return;
    const order=Math.max(0,...state.sessions.filter(x=>x.date===move.value).map(x=>x.order))+1;
    void submit("reschedule",{sessionId:s.id,date:move.value,order});
   });
   const confirmation=field(changes,"Cancel this unstarted session; keep its record","input",{type:"checkbox"});
   button(changes,"Confirm cancellation",()=>{if(confirmation.checked)void submit("cancel",{sessionId:s.id});});
   return;
  }
  if(s.lifecycle==="cancelled"){add(body,"p","Session cancelled. No training credit recorded.");return;}
  if(s.lifecycle==="closed"){add(body,"p","Session "+s.completion);return;}
  if(!state.capacity.fits){
   add(body,"p","This earlier session exceeds the available recording reserve. Do not continue recording. Review saved work; you may explicitly finish only with the participation already recorded.").setAttribute("role","alert");
   const participated=observations.some(a=>["completed","partial","invalid"].includes(a.status));
   button(controls,participated?"Finish partial session":"Finish without recorded training",()=>void submit("close",{sessionId:s.id,completion:participated?"partial":"missed"}));
   return;
  }
  let next,line,index,replacement=null,linked=null;
  // Each planned slot stays identifiable. If replaced, resolve the original
  // explicitly as skipped, then record the distinct replacement before advancing.
  outer:for(const [i,l] of s.lines.entries())for(let n=1;n<=l.bouts;n++){
   const extra=extras.find(x=>x.replacesLineId===l.id&&x.replacesBout===n);
   if(!observations.some(a=>a.line===l.id&&a.bout===n)){next=n;line=l;index=i;linked=extra;break outer;}
   if(extra&&!observations.some(a=>a.line===extra.line.id&&a.bout===1)){next=1;line=extra.line;index=i;replacement=extra;break outer;}
  }
  const participated=observations.some(a=>["completed","partial","invalid"].includes(a.status));
  if(next===undefined){
   add(body,"p","All tracking slots recorded.");
   const completion=observations.every(a=>a.status==="completed")?"completed":participated?"partial":"missed";
   button(controls,"Finish custom session",()=>void submit("close",{sessionId:s.id,completion}),true);return;
  }
  const d=replacement?.definition??definitions[index],m=metricTypes[d.metric];
  const form=add(body,"form");form.className="bfit-focused-panel";form.dataset.bfitActiveView="true";
  const prompt=add(form,"h3",d.movement+" · Set "+next+" of "+line.bouts);prompt.tabIndex=-1;
  if(d.basis!=="total")add(form,"p",d.basis==="left"?"Left side":"Right side");
  if(s.lines.length>1)add(form,"p","Exercise "+(index+1)+" of "+s.lines.length);
  if(replacement)add(form,"p","Temporary replacement for "+definitions[index].movement+" · Set "+replacement.replacesBout);
  if(targetText(d,next))add(form,"p","Target: "+targetText(d,next));
  if(linked){
   add(form,"p","Replacement selected: "+linked.definition.movement+". The original set will not count as performed.");
   button(form,"Skip original and continue",()=>void submit("log",{attempt:attemptFor(s,line,next,"skipped")}),true);
   return;
  }
  const inputs=m.metrics.map(v=>field(form,v.label,"input",{type:"number",min:"0",max:String(v.max),step:v.step,required:"",inputmode:v.step==="1"?"numeric":"decimal"}));
  const actions=add(form,"div");actions.className="bfit-focused-actions";
  button(actions,"Save set",()=>form.requestSubmit(),true);
  form.addEventListener("submit",e=>{e.preventDefault();if(!form.reportValidity()||inputs.some(x=>x.value===""))return;
   const attempt=attemptFor(s,line,next,"completed",m.metrics.map((v,i)=>({key:v.key,unit:v.unit==="lb"?"kg":v.unit,value:toCanonical(v,inputs[i].valueAsNumber)})));
   void submit("log",{attempt});
  });
  mountTimer(body,inputs[m.metrics.findIndex(v=>v.key==="elapsed"||v.key==="hold")]??null,{revision:state.revision,session:s.id,line:line.id,bout:next});
  const adjust=add(body,"details");add(adjust,"summary","Adjust this set");
  button(adjust,"Skip this set",()=>void submit("log",{attempt:attemptFor(s,line,next,"skipped")}));
  if(!replacement){
   add(adjust,"p","Use a temporary substitute only when safe. This does not change your saved workout. Pain or uncertainty requires the safety stop above.");
   const movement=field(adjust,"Replacement exercise","input",{maxlength:"80",required:""});
   const type=field(adjust,"Replacement tracking","select",{});
   for(const [key,t] of Object.entries(metricTypes)){const o=add(type,"option",t.label);o.value=key;}
   button(adjust,"Use temporary replacement",()=>{
    if(!movement.value.trim()||!movement.reportValidity()||!Object.hasOwn(metricTypes,type.value))return;
    const t=metricTypes[type.value],basis=["strength","isometric"].includes(t.kind)?line.basis:"total";
    const extraLine={id:id(),order:s.lines.length+extras.length+1,kind:t.kind,basis,protocol:id(),bouts:1};
    void submit("add-extra",{sessionId:s.id,line:extraLine,reason:"substitution",replacesLineId:line.id,replacesBout:next,definition:{movement:movement.value.trim(),metric:type.value,basis}});
   });
  }
  if(participated)button(actions,"Finish partial session",()=>void submit("close",{sessionId:s.id,completion:"partial"}));
  else button(actions,"Finish without recorded training",()=>void submit("close",{sessionId:s.id,completion:"missed"}));
  prompt.focus({preventScroll:true});
 }
 function draw(){
  if(!alive()||!state)return;clearTimer();body.replaceChildren();drawSafety();
  const all=items();
  if(tab==="Progress"){
   progressSummary(all);
   add(body,"h3","Custom workout history");
   for(const s of all.filter(s=>s.lifecycle==="closed").sort((a,b)=>b.date.localeCompare(a.date)||b.order-a.order)){
    const row=add(body,"section");add(row,"h4",s.definition.name);add(row,"p",s.date+" · Session "+s.order+" · "+s.completion);
    add(row,"p","Workout version "+s.revision);
    for(const a of heads(s).sort((x,y)=>s.lines.findIndex(l=>l.id===x.line)-s.lines.findIndex(l=>l.id===y.line)||x.bout-y.bout)){
     const extra=replacements(s).find(x=>x.line.id===a.line);
     const d=extra?.definition??movements(s.definition)[s.lines.findIndex(l=>l.id===a.line)];if(!d)continue;
     const text=metricTypes[d.metric].metrics.map(m=>{const v=a.metrics.find(x=>x.key===m.key);return v?displayValue(m,v.value)+" "+m.unit:null;}).filter(v=>v!==null).join(" · ");
     add(row,"p",d.movement+(d.basis==="total"?"":" · "+d.basis)+" · Set "+a.bout+": "+(text||a.status)+(extra?" · temporary replacement":""));
    }
   }
   if(!all.some(s=>s.lifecycle==="closed"))add(body,"p","No completed custom sessions yet.");return;
  }
  if(!writable()){forgetTimer();add(body,"p","Review saved records and safety before continuing.");return;}
  const s=all.find(x=>x.id===selected);if(s){active(s);return;}
  const controls=add(body,"div");controls.className="bfit-focused-actions";button(controls,"Create custom workout",()=>{body.replaceChildren();builder();},true);
  button(controls,"Quick activity",()=>{body.replaceChildren();quickActivity();});
  button(controls,"Log sleep (optional)",()=>{body.replaceChildren();sleepEditor();});
  if(!state.capacity.fits||state.capacity.remaining-state.capacity.reserved<=15||state.capacity.remainingChars-state.capacity.reservedChars<=15*state.capacity.perCommandChars)
   add(body,"p","Recording space is limited in this private test. Active sessions have reserved space; review saved records before adding more training.").setAttribute("role","status");
  add(body,"h3","Your custom sessions");
  for(const s of all.sort((a,b)=>a.date.localeCompare(b.date)||a.order-b.order)){
   const row=add(body,"section");add(row,"p",s.definition.name+" · "+s.date+" · Session "+s.order+" · "+s.lifecycle);
   button(row,"Open "+s.definition.name+" session "+s.order,()=>{selected=s.id;draw();});
  }
  const templates=[...new Map(all.map(s=>[s.plan+"@"+s.revision,s])).values()];
  if(templates.length){
   button(controls,"Schedule training block",()=>{body.replaceChildren();blockBuilder(templates);});
   button(controls,"Build training program",()=>{body.replaceChildren();programBuilder(templates);});
   const blocks=[...new Map(all.filter(s=>s.block).map(s=>[s.block.id,s.block])).values()];
   if(blocks.length){
    add(body,"h3","Training blocks");
    for(const b of blocks){
     const group=add(body,"section");add(group,"h4",b.mode==="custom"?b.name:b.name+" · "+b.phase);
     const members=all.filter(s=>s.block?.id===b.id);
     add(group,"p",b.weeks+" weeks · "+members.length+" original sessions");
     const cancelled=members.filter(s=>s.lifecycle==="cancelled").length;
     if(cancelled)add(group,"p",cancelled+" cancelled");
     button(group,"Copy program "+b.name,()=>{body.replaceChildren();programBuilder(templates,members);});
     if(b.mode==="custom"){
      const overview=add(group,"details");add(overview,"summary","Program weeks and phases");
      for(let i=0;i<b.weeks;i++)add(overview,"p","Week "+(i+1)+" · "+b.phases[i]+" · "+b.counts[i]+" sessions");
     }
    }
   }
   add(body,"h3","Reuse a workout");
   for(const s of templates){
    const row=add(body,"section"),label=s.definition.name+" (v"+s.revision+")";
    const family=templates.filter(t=>t.plan===s.plan),latest=Math.max(...family.map(t=>t.revision));
    add(row,"h4",label);
    button(row,"Repeat "+s.definition.name+" today"+(family.length>1?" (v"+s.revision+")":""),()=>schedule(s.definition,s.lines,s.plan,s.revision,today()));
    const edit=add(row,"details");add(edit,"summary","Manage "+label);
    if(s.revision===latest)button(edit,"Create new version of "+label,()=>{body.replaceChildren();builder(s,"revision");});
    button(edit,"Copy "+label,()=>{body.replaceChildren();builder(s,"copy");});
   }
  }
 }
 void refresh().then(ok=>{if(ok){status.textContent="Your saved custom workouts";draw();}});
}
