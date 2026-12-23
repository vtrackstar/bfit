import {recoverQuickTimer,createIntervalTimer,tickIntervalTimer,controlIntervalTimer,timerRemaining,buildCircuitTimerSegments,timerFromRunningTimeline,timerPreferences} from "./personal-interval-timer.mjs";
import {buildRunningSession} from "./running-session-planner.mjs";
export function mountQuickTimer(root,{canStart=()=>true,onCue=()=>{},getPreferences=()=>timerPreferences(),setPreferences=()=>{},enableAudio=async()=>false,onClock=()=>{}}={}){
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 const button=(label,fn)=>{const b=el("button",label,"secondary");b.type="button";b.addEventListener("click",fn);return b;};
 const field=(parent,label,value,{min=0,max=86400,text=false}={})=>{const l=el("label",label),i=el("input");i.type=text?"text":"number";if(!text){i.min=String(min);i.max=String(max);i.step="1";}else i.maxLength=120;i.value=String(value);l.append(i);parent.append(l);return i;};
 const num=i=>{if(!i.value.trim()||!i.checkValidity()||!Number.isSafeInteger(Number(i.value)))throw Error("Enter valid whole-second durations and counts.");return Number(i.value);};
 let active=null,interval=null,review=null,reviewMode=null,hideFuture=false;
 const config=el("fieldset"),legend=el("legend","Timer setup");config.append(legend);
 const modeLabel=el("label","Timer format"),mode=el("select");mode.setAttribute("aria-label","Timer format");
 for(const [value,label] of [["countdown","Countdown"],["circuit","Circuit"],["continuous","Easy run"],["fixed-intervals","Fixed running intervals"],["run-walk","Run / walk"],["random-fartlek","Randomized fartlek"]]){const option=el("option",label);option.value=value;mode.append(option);}
 modeLabel.append(mode);config.append(modeLabel);
 const fields=el("div"),notice=el("p","","muted"),preview=el("div"),display=el("output","0:00"),phase=el("p","Not started"),controls=el("div","","quick-controls");
 display.setAttribute("aria-label","Quick timer time remaining");display.setAttribute("aria-live","off");phase.setAttribute("role","status");notice.setAttribute("role","status");config.append(fields);
 const activeNow=()=>active&&["running","paused"].includes(active.status);
 const key="personal.quick.timer.tab.v1";
 function checkpoint(){
  try{
   if(!activeNow())sessionStorage.removeItem(key);
   else{
    const {preferences,...timer}=active;
    sessionStorage.setItem(key,JSON.stringify({timer,surprise:hideFuture}));
   }
  }catch{
   try{sessionStorage.removeItem(key);}catch{}
   notice.textContent="Timer recovery is unavailable in this tab.";
  }
 }
 function clock(){checkpoint();onClock(activeNow()?active:null);}
 function recover(){
  try{
   const raw=sessionStorage.getItem(key);
   if(!raw||!canStart())return;
   if(raw.length>200000)throw Error();
   const saved=recoverQuickTimer(JSON.parse(raw),Date.now(),getPreferences());
   if(!saved){sessionStorage.removeItem(key);notice.textContent="Timer ended while you were away.";return;}
   active=saved.timer;hideFuture=saved.surprise;
   const panel=root.closest("details");
   if(panel)panel.open=true;
   review=null;preview.replaceChildren();config.hidden=true;
   notice.textContent="Recovered timer paused. Resume when ready or stop to set up another timer.";
   clock();render();
  }catch{
   try{sessionStorage.removeItem(key);}catch{}
   notice.textContent="Could not recover a timer in this tab.";
  }
 }
 function suspend(){
  if(interval!==null)clearInterval(interval);
  interval=null;
  if(activeNow()){active=tickIntervalTimer(active,Date.now(),{audible:false}).state;checkpoint();}
  onClock(null);
 }
 const time=value=>Math.floor(value/60)+":"+String(value%60).padStart(2,"0");
 function render(){
  const running=!!activeNow(),segment=active?.segments[active.index];
  adjust.hidden=!running;
  if(!running)adjust.open=false;
  config.disabled=running;start.disabled=running||!review;pause.disabled=!running;skip.disabled=!running;stop.disabled=!running;
  pause.textContent=active?.status==="paused"?"Resume":"Pause";
  if(active){
   const hidden=hideFuture&&running&&["easy","faster"].includes(segment.kind);
   display.textContent=hidden?"—":time(timerRemaining(active,Date.now()));
   const label=active.status==="finished"?"Timer complete":active.status==="stopped"?"Timer stopped":segment.label+(active.status==="paused"?" · Paused":"");
   if(phase.textContent!==label)phase.textContent=label;
  }
 }
 function finishClock(){config.hidden=false;if(interval!==null){clearInterval(interval);interval=null;}clock();render();}
 function tick(audible=true){if(!activeNow())return;const r=tickIntervalTimer(active,Date.now(),{audible:audible&&!document.hidden});active=r.state;r.cues.forEach(onCue);if(!activeNow())finishClock();else render();}
 function stopTimer(message="Timer stopped. No training results recorded."){
  if(activeNow())active=controlIntervalTimer(active,"stop",Date.now()).state;
  finishClock();notice.textContent=message;
 }
 function act(action){if(!activeNow())return;
  if(["resume","restart"].includes(action)){
   if(!canStart()){stopTimer();return;}
   if(getPreferences().sound)void enableAudio();
   if(interval===null)interval=setInterval(()=>tick(),250);
   notice.textContent="Timer running. No results will be automatically recorded.";
  }
  active=controlIntervalTimer(active,action,Date.now()).state;if(!activeNow())finishClock();else{clock();render();}}
 const start=button("Start reviewed timer",()=>{
  if(!review||!canStart()){notice.textContent="Finish or leave the saved workout before starting a quick timer.";return;}
  if(getPreferences().sound)void enableAudio();
  active=createIntervalTimer(review,Date.now(),{mode:reviewMode,preferences:getPreferences()});
  if(interval!==null)clearInterval(interval);interval=setInterval(()=>tick(),250);notice.textContent="Timer running. No results will be automatically recorded.";clock();render();
 });
 const pause=button("Pause",()=>act(active?.status==="paused"?"resume":"pause")),skip=button("Skip segment",()=>act("skip")),stop=button("Stop timer",()=>stopTimer());
 const adjust=el("details");adjust.style.gridColumn="1 / -1";
 adjust.append(el("summary","Adjust timer"),
   button("−15 seconds",()=>act("subtract15")),
   button("+15 seconds",()=>act("add15")),
   button("Restart from beginning",()=>act("restart")));
 controls.append(start,pause,skip,stop,adjust);
 function invalidate(){review=null;active=null;preview.replaceChildren();display.textContent="0:00";phase.textContent="Not started";notice.textContent="Review the timer before starting.";render();}
 let read=()=>[];
 function renderFields(){
  fields.replaceChildren();invalidate();hideFuture=false;
  if(mode.value==="countdown"){
   const seconds=field(fields,"Countdown (seconds)",60,{min:1});
   read=()=>[{label:"Countdown",seconds:num(seconds),kind:"work"}];return;
  }
  const warm=field(fields,mode.value==="circuit"?"Preparation (seconds)":"Warm-up (seconds)",0);
  const cool=field(fields,"Cool-down (seconds)",0);
  if(mode.value==="circuit"){
   const rounds=field(fields,"Rounds",3,{min:1,max:100}),transition=field(fields,"Rest between stations (seconds)",10),roundRest=field(fields,"Rest between rounds (seconds)",60);
   const list=el("div");fields.append(list);const stations=[];
   const add=()=>{
    if(stations.length>=30)return;
    const row=el("fieldset");row.append(el("legend","Station "+(stations.length+1)));
    const name=field(row,"Station name","Station "+(stations.length+1),{text:true}),duration=field(row,"Station duration (seconds)",30,{min:1});
    const station={row,name,duration};stations.push(station);
    row.append(button("Remove station",()=>{if(stations.length===1)return;stations.splice(stations.indexOf(station),1);row.remove();stations.forEach((s,i)=>s.row.querySelector("legend").textContent="Station "+(i+1));invalidate();}));
    list.append(row);invalidate();
   };
   add();add();fields.append(button("Add station",add));
   read=()=>buildCircuitTimerSegments({stations:stations.map(s=>({label:s.name.value,seconds:num(s.duration)})),rounds:num(rounds),transitionSeconds:num(transition),roundRestSeconds:num(roundRest),prepSeconds:num(warm),cooldownSeconds:num(cool)});return;
  }
  const t=value=>({value,unit:"s"}),plan=main=>timerFromRunningTimeline(buildRunningSession({warmup:num(warm)?t(num(warm)):null,main,cooldown:num(cool)?t(num(cool)):null}),0).segments;
  if(mode.value==="continuous"){
   const duration=field(fields,"Main effort (seconds)",1200,{min:1});read=()=>plan({mode:"continuous",target:t(num(duration))});return;
  }
  if(mode.value==="random-fartlek"){
   const total=field(fields,"Main effort (seconds)",1200,{min:3}),easyMin=field(fields,"Minimum easy seconds",60,{min:1}),easyMax=field(fields,"Maximum easy seconds",120,{min:1}),fastMin=field(fields,"Minimum faster seconds",20,{min:1}),fastMax=field(fields,"Maximum faster seconds",60,{min:1}),cap=field(fields,"Maximum total faster seconds (0 = no extra cap)",360);
   const label=el("label","","quick-option"),surprise=el("input");surprise.type="checkbox";surprise.checked=true;label.append(surprise,document.createTextNode("Surprise me — hide upcoming durations"));fields.append(label);
   read=()=>{hideFuture=surprise.checked;return plan({mode:"random-fartlek",totalSeconds:num(total),easySeconds:[num(easyMin),num(easyMax)],fastSeconds:[num(fastMin),num(fastMax)],maxFastSeconds:num(cap)||null});};return;
  }
  const rounds=field(fields,"Repeats",5,{min:1,max:100}),work=field(fields,mode.value==="run-walk"?"Run (seconds)":"Work (seconds)",60,{min:1}),rest=field(fields,mode.value==="run-walk"?"Walk (seconds)":"Easy recovery (seconds)",60,{min:1});
  read=()=>plan({mode:mode.value,rounds:num(rounds),work:t(num(work)),recovery:t(num(rest))});
 }
 const reviewButton=button("Review timer",()=>{
  try{
   if(activeNow())return;
   const segments=read();reviewMode=mode.value==="countdown"?"countdown":mode.value==="circuit"?"circuit":"running";
   review=createIntervalTimer(segments,0,{mode:reviewMode}).segments;active=null;preview.replaceChildren();
   preview.append(el("p","Total planned time: "+time(review.reduce((s,x)=>s+x.seconds,0))));
   if(hideFuture)preview.append(el("p","Surprise schedule ready. Pace changes are revealed as they happen.","muted"));
   else{const list=el("ol");for(const s of review)list.append(el("li",s.label+" · "+time(s.seconds)));preview.append(list);}
   notice.textContent="Review complete. Start when ready.";render();
  }catch(e){invalidate();notice.textContent=String(e?.message??e);}
 });
 config.append(reviewButton);mode.addEventListener("change",renderFields);fields.addEventListener("input",invalidate);fields.addEventListener("change",invalidate);
 const settings=el("details"),summary=el("summary","Quick timer alerts");settings.append(summary);
 const initial=getPreferences(),preferencesInputs=new Map();
 for(const [key,label] of [["sound","Sound alerts"],["vibration","Vibrate (supported devices)"],["halfway","Halfway beep"],["finalCountdown","Final 3-second countdown"],["keepAwake","Keep screen awake (supported devices)"]]){
  const l=el("label","","quick-option"),i=el("input");i.type="checkbox";i.checked=initial[key];preferencesInputs.set(key,i);
  if(key==="vibration"&&typeof navigator.vibrate!=="function"||key==="keepAwake"&&!navigator.wakeLock?.request){i.checked=false;i.disabled=true;}
  i.addEventListener("change",()=>{const p=timerPreferences({...getPreferences(),[key]:i.checked});setPreferences(p);if(active)active={...active,preferences:p};if(key==="sound"&&i.checked)void enableAudio();clock();});
  l.append(i,document.createTextNode(label));settings.append(l);
 }
 const volumeLabel=el("label","Quick timer alert volume"),volume=el("select");volume.setAttribute("aria-label","Quick timer alert volume");
 for(const value of ["quiet","normal","high"]){const option=el("option",value);option.value=value;volume.append(option);}
 volume.value=initial.volume;volume.addEventListener("change",()=>{const p=timerPreferences({...getPreferences(),volume:volume.value});setPreferences(p);if(active)active={...active,preferences:p};});
 volumeLabel.append(volume);settings.append(volumeLabel,button("Preview quick timer sound",async()=>{if(!getPreferences().sound){notice.textContent="Enable Sound alerts first.";return;}if(await enableAudio())onCue({type:"finish"},{preview:true});else notice.textContent="Audio unavailable; visual timer remains available.";}));
 function refreshPreferences(){
  const p=getPreferences();for(const [key,input] of preferencesInputs)if(!input.disabled)input.checked=p[key];
  volume.value=p.volume;if(active)active={...active,preferences:p};
 }
 settings.addEventListener("toggle",()=>{if(settings.open)refreshPreferences();});
 root.append(config,preview,phase,display,controls,settings,notice);renderFields();
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)tick(false);});
 recover();
 window.addEventListener("pageshow",event=>{if(event.persisted){active=null;phase.textContent="Not started";config.hidden=false;renderFields();recover();}});
 return {suspend,stop:stopTimer,isActive:activeNow,refreshPreferences};
}
