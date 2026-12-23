import {mountQuickTimer} from "../shared/workout-import/quick-timer-ui.mjs";
import {createIntervalTimer,tickIntervalTimer,controlIntervalTimer,timerRemaining,timerPreferences} from "../shared/workout-import/personal-interval-timer.mjs";
import { inspectGuestAuthority as inspectAuthority, mutateGuestAuthority as mutateAuthority } from "../runtime/guest-record-authority.mjs";
import { createProgramContractCandidate } from "../shared/workout-import/program-contract-candidate.mjs";
import { createPersonalProgramRecord } from "../shared/workout-import/personal-records-candidate.mjs";
import { createManualGroupingCandidate } from "../shared/workout-import/manual-grouping-candidate.mjs";
import { addExerciseReference, addSimilarExerciseSuggestions, canStartFlexibleRepetitionSession, createManualWorkoutProgramCandidate, attachExerciseLibraryPicker, MANUAL_TRACKING_PROFILES, manualWorkoutDefaultMetric } from "../shared/workout-import/manual-workout-candidate.mjs";
import { createPersonalLocalStore } from "../shared/workout-import/personal-store-adapter-candidate.mjs";
import { createPersonalAttemptRecord } from "../shared/workout-import/personal-records-candidate.mjs";
import { createTrainingPlanSourceDetails } from "../shared/workout-import/training-plan-source-details.mjs";
import { prepareSavedPersonalSession, restoreActivePersonalSession } from "../shared/workout-import/saved-program-runner.mjs";
import { startPersonalEngineSession, restorePersonalEngineSession, recordPersonalEngineResult, savePersonalEngineSubstitution, completePersonalEngineWorkItem, skipPersonalEngineWorkItem } from "../shared/workout-import/personal-engine-runner-candidate.mjs";
import { startSessionRun, recordSet, skipCurrentSet, finishCurrentMovement, finishSessionRun } from "../shared/workout-import/native-session-runner-candidate.mjs";

const store=createPersonalLocalStore({inspectAuthority,mutateAuthority});
const library=document.querySelector("#library");
const runner=document.querySelector("#runner");
const historyContent=document.querySelector("#history-content");
const statusNode=document.querySelector("#status");
const manualMovements=document.querySelector("#manual-movements");
const manualName=document.querySelector("#manual-workout-name");
const manualType=document.querySelector("#manual-workout-type");
const manualMixedGroup=document.querySelector("#manual-mixed-group");
const manualMixedControls=document.querySelector("#manual-mixed-group-controls");
const manualCategory=()=>manualType.value==="mixed"?manualMixedGroup.value:manualType.value;
const addManualMovementButton=document.querySelector("#add-manual-movement");
const saveManualWorkout=document.querySelector("#save-manual-workout");
const manualEntry=document.querySelector("#manual-entry");
const manualReviewButton=document.querySelector("#review-manual-workout");
const manualOrganizer=document.querySelector("#manual-organizer");
const manualOrganizerList=document.querySelector("#manual-organizer-list");
const manualOrganizerStatus=document.querySelector("#manual-organizer-status");
const manualOrganizerBack=document.querySelector("#manual-organizer-back");
const manualOrganizerSave=document.querySelector("#manual-organizer-save");
const manualGroupActions=document.querySelector("#manual-group-actions");
const manualGroupSettings=document.querySelector("#manual-group-settings");
const manualGroupPreview=document.querySelector("#manual-group-preview");
let manualGroups=[],manualGroupSelection=new Set(),pendingManualGroup=null;
const manualSetOverrides=new Map();
let manualSaving=false;
let current=null;
let runnerAnnouncement=null;
let restTimerInterval=null;
let activeRestTimer=null;
let quickClock=null,quickTool=null;
const wakeTimer=()=>activeRestTimer??quickClock;
// Device preferences only. Never store sessions, results or identities here.
const timerPreferenceKey="personal.timer.preferences.v1";
let restPreferences=timerPreferences();
try{restPreferences=timerPreferences(JSON.parse(localStorage.getItem(timerPreferenceKey)));}catch{}
function saveTimerPreferences(p){
  restPreferences=timerPreferences(p);
  try{localStorage.setItem(timerPreferenceKey,JSON.stringify(restPreferences));}
  catch{status("Timer settings will apply only while this page stays open.");}
}
let timerAudio=null,wakeLock=null,wakeRequest=0;
const timerActive=()=>activeRestTimer&&["running","paused"].includes(activeRestTimer.status);
const restRemaining=()=>timerActive()?timerRemaining(activeRestTimer,Date.now()):null;
let pendingEngineRecoverySeconds=null;
const makeId=prefix=>prefix+"_"+crypto.randomUUID();
function restDurationSeconds(rest){
  if(!rest||!Number.isFinite(rest.value)||rest.value<=0)return null;
  const unit=String(rest.unit??"").trim().toLowerCase();
  const factor=["s","sec","second","seconds"].includes(unit)?1:["min","mins","minute","minutes"].includes(unit)?60:null;
  if(!factor)return null;
  const seconds=Math.round(rest.value*factor);
  return Number.isSafeInteger(seconds)&&seconds>0&&seconds<=7200?seconds:null;
}
function formatClock(seconds){
  return Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
}
function releaseWakeLock(){
  ++wakeRequest;
  if(wakeLock){const old=wakeLock;wakeLock=null;void old.release().catch(()=>{});}
}
async function syncWakeLock(){
  if(!restPreferences.keepAwake||wakeTimer()?.status!=="running"||document.hidden||!navigator.wakeLock?.request){releaseWakeLock();return;}
  if(wakeLock&&!wakeLock.released)return;
  const request=++wakeRequest;
  try{
    const lock=await navigator.wakeLock.request("screen");
    if(request!==wakeRequest||!restPreferences.keepAwake||wakeTimer()?.status!=="running"||document.hidden){await lock.release();return;}
    wakeLock=lock;lock.addEventListener("release",()=>{if(wakeLock===lock)wakeLock=null;});
  }catch{if(request===wakeRequest)status("Screen wake lock unavailable. Keep the workout open for timer alerts.");}
}
async function enableTimerAudio(){
  try{
    const Context=window.AudioContext??window.webkitAudioContext;
    if(!Context)return false;
    timerAudio??=new Context();
    if(timerAudio.state!=="running")await timerAudio.resume();
    return timerAudio.state==="running";
  }catch{return false;}
}
function playTimerCue(cue,{preview=false}={}){
  if(document.hidden)return;
  if(restPreferences.sound&&timerAudio?.state==="running"){
    try{
      const audio=timerAudio,osc=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime;
      osc.type="sine";osc.frequency.value=cue.type==="finish"?1047:cue.type==="switch"?(cue.kind==="faster"||cue.kind==="work"?988:440):cue.type==="halfway"?660:880;
      const amplitude={quiet:0.07,normal:0.17,high:0.32}[restPreferences.volume];
      gain.gain.setValueAtTime(0.001,t);gain.gain.exponentialRampToValueAtTime(amplitude,t+0.015);gain.gain.exponentialRampToValueAtTime(0.001,t+0.19);
      osc.connect(gain);gain.connect(audio.destination);osc.start(t);osc.stop(t+0.2);
      osc.onended=()=>{osc.disconnect();gain.disconnect();};
    }catch{/* Visual countdown remains available. */}
  }
  if(restPreferences.vibration&&typeof navigator.vibrate==="function"&&!preview){
    try{navigator.vibrate(cue.type==="finish"?[120,80,120]:70);}catch{/* unsupported */}
  }
}
function clearRestClock(){
  if(restTimerInterval!==null){clearInterval(restTimerInterval);restTimerInterval=null;}
  activeRestTimer=null;releaseWakeLock();
  if(typeof navigator.vibrate==="function")try{navigator.vibrate(0);}catch{}
}
function stopRestTimer(){
  clearRestClock();
  pendingEngineRecoverySeconds=null;
}
function leaveWorkout(){
  stopRestTimer();
  current=null;
  runner.classList.add("hidden");
  void loadLibrary();
}
function updateRestDisplay(finished=false){
  const active=!!timerActive(),paused=activeRestTimer?.status==="paused";
  const display=runner.querySelector("#rest-countdown"),start=runner.querySelector("#start-rest-timer"),skip=runner.querySelector("#skip-rest-timer");
  if(display&&(active||finished))display.textContent=formatClock(active?restRemaining():0);
  if(start&&(active||finished))start.textContent=active?"Restart rest timer":"Start rest again";
  if(skip)skip.disabled=!active;
  const pause=runner.querySelector("#pause-rest-timer");if(pause){pause.disabled=!active;pause.textContent=paused?"Resume":"Pause";}
  for(const id of ["#subtract-rest-timer","#add-rest-timer"]){const control=runner.querySelector(id);if(control)control.disabled=!active;}
}
function tickRestClock(){
  if(!timerActive())return;
  const next=tickIntervalTimer(activeRestTimer,Date.now(),{audible:!document.hidden});
  activeRestTimer=next.state;next.cues.forEach(cue=>playTimerCue(cue));
  if(activeRestTimer.status==="finished"){
    clearRestClock();updateRestDisplay(true);status("Rest complete. Get ready for your next set.");
  }else updateRestDisplay();
}
function startRestTimer(seconds){
  const activeState=current?.engineRun?.state??current?.state;
  if(!current||activeState?.status!=="active"||!Number.isSafeInteger(seconds)||seconds<1||seconds>7200||!runner.querySelector("#rest-countdown"))return;
  clearRestClock();
  activeRestTimer=createIntervalTimer([{label:"Recovery",seconds,kind:"rest"}],Date.now(),{mode:"rest",preferences:restPreferences});
  updateRestDisplay();restTimerInterval=setInterval(tickRestClock,250);void syncWakeLock();
}
function changeRestClock(action){
  if(!timerActive())return;
  const next=controlIntervalTimer(activeRestTimer,action,Date.now());activeRestTimer=next.state;
  if(!timerActive()){clearRestClock();updateRestDisplay(true);return;}
  updateRestDisplay();void syncWakeLock();
}
function createRestTimerPanel(seconds,{typed=false,prescribed=seconds}={}){
  const timer=el("section","","rest-timer");
  timer.append(el("strong",typed?"Recovery timer":"Rest timer"));
  const display=el("output",formatClock(restRemaining()??seconds),"rest-countdown");
  display.id="rest-countdown";display.setAttribute("aria-label","Rest time remaining");display.setAttribute("aria-live","off");timer.append(display);
  const controls=el("div","","rest-timer-controls");
  const start=button(timerActive()?"Restart rest timer":typed?"Start recovery timer":"Start rest timer",()=>{if(restPreferences.sound)void enableTimerAudio();startRestTimer(prescribed??seconds);},true);start.id="start-rest-timer";
  const skip=button(typed?"Skip recovery":"Skip rest",()=>{
    clearRestClock();updateRestDisplay(true);
    const first=runner.querySelector("#actual-reps")??runner.querySelector("#engine-actual-value")??runner.querySelector("#engine-actual-distance")??runner.querySelector("#engine-actual-time");
    if(first){try{first.focus({preventScroll:true});}catch{first.focus();}}
    status(typed?"Recovery skipped. Continue when ready.":"Rest skipped. Continue when ready.");
  },true);skip.id="skip-rest-timer";skip.disabled=!timerActive();
  const pause=button(activeRestTimer?.status==="paused"?"Resume":"Pause",()=>{if(restPreferences.sound)void enableTimerAudio();changeRestClock(activeRestTimer?.status==="paused"?"resume":"pause");},true);pause.id="pause-rest-timer";
  const minus=button("−15 seconds",()=>changeRestClock("subtract15"),true);minus.id="subtract-rest-timer";
  const plus=button("+15 seconds",()=>changeRestClock("add15"),true);plus.id="add-rest-timer";
  for(const control of [pause,minus,plus])control.disabled=!timerActive();
  controls.append(start,skip,pause,minus,plus);timer.append(controls);
  const settings=el("details","","rest-timer-settings");settings.append(el("summary","Timer preferences"));
  const note=el("p","This browser can remember your settings. Reloading stops workout recovery. Keep the app open for alerts. Device volume and browser restrictions apply; locked-screen alerts are not guaranteed.","muted");
  const update=(key,value)=>{saveTimerPreferences({...restPreferences,[key]:value});if(activeRestTimer)activeRestTimer={...activeRestTimer,preferences:restPreferences};quickTool?.refreshPreferences();};
  for(const [key,label] of [["sound","Sound alerts"],["vibration","Vibrate (supported devices)"],["halfway","Halfway beep"],["finalCountdown","Final 3-second countdown"],["autoStart","Start recovery automatically after saving"],["keepAwake","Keep screen awake (supported devices)"]]){
    const wrap=el("label","","timer-option"),input=el("input");input.type="checkbox";input.checked=restPreferences[key];
    if(key==="vibration"&&typeof navigator.vibrate!=="function"||key==="keepAwake"&&!navigator.wakeLock?.request){input.checked=false;input.disabled=true;}
    input.addEventListener("change",()=>{update(key,input.checked);if(key==="sound"&&input.checked)void enableTimerAudio().then(ok=>{if(!ok)note.textContent="Audio unavailable until enabled by a supported browser interaction. The visual timer still works.";});if(key==="keepAwake")void syncWakeLock();});
    wrap.append(input,document.createTextNode(label));settings.append(wrap);
  }
  const volumeLabel=el("label","Alert volume"),volume=el("select");
  volume.setAttribute("aria-label","Alert volume");
  for(const value of ["quiet","normal","high"]){const option=el("option",value);option.value=value;volume.append(option);}
  volume.value=restPreferences.volume;volume.addEventListener("change",()=>update("volume",volume.value));volumeLabel.append(volume);settings.append(volumeLabel);
  settings.append(button("Preview sound",async()=>{if(!restPreferences.sound){note.textContent="Enable Sound alerts before previewing.";return;}if(await enableTimerAudio())playTimerCue({type:"finish"},{preview:true});else note.textContent="Audio is unavailable. Visual alerts remain available.";},true),note);timer.append(settings);return timer;
}
document.addEventListener("visibilitychange",()=>{if(document.hidden)releaseWakeLock();else{if(timerActive()){const next=tickIntervalTimer(activeRestTimer,Date.now(),{audible:false});activeRestTimer=next.state;if(!timerActive()){clearRestClock();updateRestDisplay(true);status("Recovery completed while away.");}else updateRestDisplay();}void syncWakeLock();}});
window.addEventListener("pagehide",()=>{clearRestClock();quickTool?.suspend();});
const now=()=>new Date().toISOString();
const el=(tag,text,className)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=String(text);if(className)node.className=className;return node;};
const button=(text,handler,secondary=false)=>{const node=el("button",text,secondary?"secondary":"");node.type="button";node.addEventListener("click",handler);return node;};
const status=text=>{statusNode.textContent=text;};
const range=value=>value.min===value.max?String(value.min):value.min+"–"+value.max;
function formatEngineQuantity(value){
  if(value===null||value===undefined)return "not specified";
  if(Array.isArray(value)&&value.length===2)return range({min:value[0],max:value[1]});
  if(typeof value==="object"){
    if(Number.isFinite(value.value))return String(value.value)+(value.unit?" "+value.unit:"");
    if(Number.isFinite(value.min)&&Number.isFinite(value.max))return range(value)+(value.unit?" "+value.unit:"");
    return Object.entries(value).map(([key,item])=>key+": "+formatEngineQuantity(item)).join(" · ");
  }
  return String(value);
}
function formatEngineTarget(item){
  if(item.substitution&&item.measure==="reps")return "Original plan: "+formatEngineQuantity(item.target)+" reps";
  if(item.measure==="distance-and-time")return "Target: "+formatEngineQuantity(item.target.distance)+" in "+formatEngineQuantity(item.target.time);
  if(item.measure==="interval")return "Work: "+formatEngineQuantity(item.target.work)+" · Recovery: "+formatEngineQuantity(item.target.recovery);
  const label={reps:"Reps",contacts:"Contacts",duration:"Duration",distance:"Distance",interval:"Work"}[item.measure]??"Target";
  return label+": "+formatEngineQuantity(item.target);
}
const formatDate=value=>{try{return new Date(value).toLocaleString();}catch{return value;}};

function manualField(labelText, value, type="text", min=null, step=null){
  const label=el("label",labelText), input=el("input");
  input.type=type;input.value=value;
  if(min!==null)input.min=String(min);
  if(step!==null)input.step=String(step);
  label.append(input);return {label,input};
}
const manualSelections=new WeakMap();
const manualControls=new WeakMap();
function attachManualLibraryPicker(panel,input,getMetric){
  return attachExerciseLibraryPicker(panel,input,{getMetric,onSelect:selection=>manualSelections.set(panel,selection),onClear:()=>manualSelections.delete(panel)});
}
function addManualMovement(){
  if(manualMovements.children.length>=30){
    addManualMovementButton.disabled=true;
    addManualMovementButton.textContent="30-item limit reached";
    status("A single workout can contain up to 30 items. Remove an item before adding another.");
    return;
  }
  const index=[...manualMovements.children].reduce((maximum,node)=>Math.max(maximum,Number(node.dataset.index)||0),0)+1;
  const panel=el("section","","movement manual-movement");
  panel.dataset.index=String(index);
  panel.append(el("h3","Exercise or activity "+index));
  const name=manualField("Exercise or activity name","");
  name.input.maxLength=120;name.input.placeholder="e.g. Back squat";
  const sets=manualField("Sets","","number",1,1);
  sets.input.placeholder="e.g. 3";
  const reps=manualField("Reps per set","","number",1,1);
  reps.input.placeholder="e.g. 8";
  const help=(field,text,suffix)=>{
    const id="manual-"+index+"-"+suffix;
    const note=el("p",text,"field-help");
    note.id=id;
    field.input.setAttribute("aria-describedby",id);
    return note;
  };
  const nameHelp=help(name,"Search the Exercise Library or enter your own name. Choose a suggestion to link it to Progress. Select the tracking method that matches the movement. For repetitions enter total reps per set. Use Import a workout for multi-week plans and more complex prescriptions.","name");
  const setsHelp=help(sets,"Sets are how many rounds you repeat. Example: 3 sets means you do the exercise three times.","sets");
  const repsHelp=help(reps,"Reps are how many times you repeat the movement in one set. Example: 8 reps means do it eight times, then rest.","reps");
  const metricLabel=el("label","How will you track it?"), metric=document.createElement("select");
  metric.setAttribute("aria-label","How will you track it?");
  for(const [value,{label}] of Object.entries(MANUAL_TRACKING_PROFILES)){
    const option=el("option",label);option.value=value;metric.append(option);
  }
  metricLabel.append(metric);
  metric.value=manualWorkoutDefaultMetric(manualCategory());
  const libraryPicker=attachManualLibraryPicker(panel,name.input,()=>metric.value);
  const load=manualField("Weight used","0","number",0,0.1);
  const loadHelp=el("p","Enter the weight you will use for this exercise. Choose lb or kg below. If you are not adding weight, leave this option off.","field-help");
  const unitLabel=el("label","Weight unit"), unit=document.createElement("select");
  unit.setAttribute("aria-label","Weight unit");
  for(const value of ["lb","kg"]){const option=el("option",value);option.value=value;unit.append(option);}
  unitLabel.append(unit);
  const rest=manualField("Rest between sets (seconds)","90","number",0,1);
  const restHelp=help(rest,"How long to recover before the next set. You can keep the 90-second starting value or change it.","rest");
  const tempo=manualField("Tempo (optional)","");
  tempo.input.maxLength=80;tempo.input.placeholder="e.g. 3-1-X-0";
  const tempoHelp=el("p","Tempo describes how quickly you lower, pause, and lift. Leave this blank if you are not sure.","field-help");
  const distance=manualField("Distance per effort","","number",0.001,0.001);
  distance.input.dataset.manualField="distance";
  const distanceUnitLabel=el("label","Distance unit"),distanceUnit=document.createElement("select");
  distanceUnit.setAttribute("aria-label","Distance unit");
  for(const value of ["m","km","mi","yd"]){const option=el("option",value);option.value=value;distanceUnit.append(option);}
  distanceUnitLabel.append(distanceUnit);
  const time=manualField("Time per effort (seconds)","","number",0.01,0.01);
  time.input.dataset.manualField="seconds";
  const contacts=manualField("Jump contacts per set","","number",1,1);
  contacts.input.dataset.manualField="contacts";
  const setLabel=sets.label.firstChild,restLabel=rest.label.firstChild,timeLabel=time.label.firstChild;
  const show=(visible,...nodes)=>{for(const node of nodes){node.classList.toggle("hidden",!visible);for(const field of node.querySelectorAll("input,select"))field.disabled=!visible;}};
  let restTouched=false,dirty=false;
  const updateFields=()=>{
    const profile=MANUAL_TRACKING_PROFILES[metric.value],repetition=profile.measure==="reps",weighted=metric.value==="loaded-repetitions";
    setLabel.textContent=profile.countLabel;
    setsHelp.textContent=profile.countLabel==="Sets"?"Sets are how many rounds you repeat. Example: 3 sets means you do the exercise three times.":"Enter the number of "+profile.countLabel.toLowerCase()+" to perform.";
    show(repetition,reps.label,repsHelp,tempo.label,tempoHelp);show(weighted,load.label,loadHelp,unitLabel);
    show(["distance","distance-and-time"].includes(profile.measure),distance.label,distanceUnitLabel);
    show(["duration","distance-and-time","hold","interval"].includes(profile.measure),time.label);
    show(profile.measure==="contacts",contacts.label);
    timeLabel.textContent=profile.measure==="hold"?"Hold per set (seconds)":profile.measure==="interval"?"Work per interval (seconds)":profile.measure==="distance-and-time"?"Target time per effort (seconds)":"Duration per effort (seconds)";
    restLabel.textContent=profile.measure==="interval"?"Recovery between intervals (seconds)":"Rest between "+profile.countLabel.toLowerCase()+" (seconds)";
    restHelp.textContent=profile.measure==="interval"?"Enter recovery seconds after each interval. Enter 0 if no recovery is planned.":"How long to recover before the next set or effort. Leave blank if no recovery target is specified.";
    if(!restTouched)rest.input.value=repetition?"90":"";
  };
  rest.input.addEventListener("input",()=>{restTouched=true;});
  const remove=button("Remove this item",()=>{if(manualSetOverrides.has(panel)){status("Remove individual set customization in Review & organize before removing this exercise.");return;}if(manualGroups.some(group=>group.members.includes(panel))){status("Ungroup this exercise in Review & organize before removing it.");return;}const neighbor=panel.nextElementSibling??panel.previousElementSibling;panel.remove();[...manualMovements.children].forEach((node,i)=>node.querySelector("h3").textContent="Exercise or activity "+(i+1));addManualMovementButton.disabled=manualMovements.children.length>=30;addManualMovementButton.textContent=addManualMovementButton.disabled?"30-item limit reached":"Add exercise or activity";(neighbor?.querySelector("input")??addManualMovementButton).focus();},true);
  panel.append(name.label,nameHelp,libraryPicker.message,libraryPicker.suggestions,metricLabel,sets.label,setsHelp,reps.label,repsHelp,load.label,loadHelp,unitLabel,rest.label,restHelp,tempo.label,tempoHelp,distance.label,distanceUnitLabel,time.label,contacts.label,remove);
  const number=field=>field.input.value.trim()===""?null:Number(field.input.value);
  manualControls.set(panel,{metric,isDirty:()=>dirty,setDefault:()=>{metric.value=manualWorkoutDefaultMetric(manualCategory());updateFields();},
    read:()=>{const selection=manualSelections.get(panel);return {name:name.input.value.trim(),librarySelection:selection?.name===name.input.value.trim()?selection:null,sets:number(sets),metric:metric.value,reps:number(reps),load:number(load),unit:unit.value,restSeconds:number(rest),tempo:tempo.input.value.trim()||null,distance:number(distance),distanceUnit:distanceUnit.value,seconds:number(time),contacts:number(contacts)};}});
  panel.addEventListener("input",()=>{dirty=true;});
  panel.addEventListener("change",()=>{dirty=true;});
  metric.addEventListener("change",()=>{updateFields();void libraryPicker.refresh();});
  updateFields();
  manualMovements.append(panel);
  addManualMovementButton.disabled=manualMovements.children.length>=30;
  addManualMovementButton.textContent=addManualMovementButton.disabled?"30-item limit reached":"Add exercise or activity";
  if(addManualMovementButton.disabled)status("This workout has reached the 30-item limit. Remove an item to add another.");
}
function readManualDraft({grouped=true}={}){
  const name=manualName.value.trim();
  const rows=[...manualMovements.querySelectorAll(".manual-movement")];
  if(!name||!rows.length)throw new Error("Enter a workout name and add at least one exercise or activity.");
  if(rows.length>30)throw new Error("A single workout can contain up to 30 items.");
  const movements=rows.map(row=>manualControls.get(row).read());
  const input={name,workoutType:manualType.value,movements};
  const candidate=grouped&&(manualGroups.length||manualSetOverrides.size)?createManualGroupingCandidate(input,manualGroupSpecs(rows),manualSetSpecs(rows)):createManualWorkoutProgramCandidate(input);
  if(candidate.status!=="REVIEW_REQUIRED"||!candidate.candidate)throw new Error(candidate.reason??"This workout needs correction before saving.");
  return {name,rows,candidate,input};
}
function closeManualOrganizer({focus=true}={}){
  manualOrganizer.classList.add("hidden");
  manualEntry.classList.remove("hidden");
  manualOrganizerList.replaceChildren();manualGroupActions.replaceChildren();manualGroupSettings.replaceChildren();manualGroupPreview.replaceChildren();
  manualGroupSelection.clear();pendingManualGroup=null;manualGroupSettings.classList.add("hidden");
  manualOrganizerStatus.textContent="";
  if(focus)manualReviewButton.focus();
}
function manualGroupSpecs(rows,groups=manualGroups){
  return groups.map(({members,...settings})=>({...settings,members:members.map(row=>rows.indexOf(row)).sort((a,b)=>a-b)}));
}
function groupForRow(row){return manualGroups.find(group=>group.members.includes(row));}
function manualSetSpecs(rows,overrides=manualSetOverrides){return [...overrides].map(([row,sets])=>({movementIndex:rows.indexOf(row),sets}));}
function showManualSetEditor(row){
  const movement=manualControls.get(row).read();
  if(groupForRow(row)||!["repetitions","loaded-repetitions","mobility-reps"].includes(movement.metric))return;
  pendingManualGroup={type:"individual sets"};
  manualGroupSettings.replaceChildren();manualGroupSettings.classList.remove("hidden");
  const title=el("h4","Customize sets — "+movement.name);title.tabIndex=-1;
  manualGroupSettings.append(title,el("p","Each set can have its own target. Leave maximum reps blank for a fixed target. Warm-up and drop are labels, not automatic instructions. Rest 0 means no planned recovery. Enter either RPE (1–10) or RIR (reps in reserve), or neither.","muted"));
  const weighted=movement.metric==="loaded-repetitions";
  const defaults=Array.from({length:movement.sets},()=>({type:"working",reps:movement.reps,load:weighted?movement.load:null,unit:weighted?movement.unit:null,restSeconds:movement.restSeconds,tempo:movement.tempo}));
  const old=manualSetOverrides.get(row),initial=old?.length===movement.sets?old:defaults;
  if(old&&old.length!==movement.sets)manualGroupSettings.append(el("p","Set count changed. Applying this editor replaces the previous customization; Cancel keeps it unchanged.","muted"));
  const fields=[];
  for(const [i,set] of initial.entries()){
    const card=el("fieldset");card.append(el("legend","Set "+(i+1)));
    const typeLabel=el("label","Set type"),type=el("select");
    for(const value of ["working","warm-up","drop"]){const option=el("option",value);option.value=value;type.append(option);}
    type.value=set.type;typeLabel.append(type);card.append(typeLabel);
    const add=(label,value,kind,min,step)=>{const field=manualField(label,value??"",kind,min,step);card.append(field.label);return field.input;};
    const reps=add("Reps or minimum reps",set.repsRange?.[0]??set.reps,"number",1,1);
    const max=add("Maximum reps (optional)",set.repsRange?.[1],"number",1,1);
    const load=weighted?add("Weight ("+movement.unit+")",set.load,"number",0,0.01):null;
    const rest=add("Rest (seconds)",set.restSeconds,"number",0,1);
    const tempo=add("Tempo (optional)",set.tempo,"text");
    const rpe=add("RPE target (optional)",set.rpe,"number",1,0.5);
    const rir=add("RIR target (optional)",set.rir,"number",0,1);
    fields.push({type,reps,max,load,rest,tempo,rpe,rir});manualGroupSettings.append(card);
  }
  const notice=el("p","","muted");notice.setAttribute("role","status");manualGroupSettings.append(notice);
  manualGroupSettings.append(button("Apply individual sets",()=>{
    try{
      const number=field=>field&&field.value.trim()!==""?Number(field.value):null;
      const sets=fields.map(({type,reps,max,load,rest,tempo,rpe,rir})=>{
        const high=number(max),low=number(reps);
        return {type:type.value,reps:high===null?low:null,repsRange:high===null?null:[low,high],load:number(load),unit:weighted?movement.unit:null,restSeconds:number(rest),tempo:tempo.value.trim()||null,rpe:number(rpe),rir:number(rir)};
      });
      const {rows,input}=readManualDraft({grouped:false}),next=new Map(manualSetOverrides);next.set(row,sets);
      const reviewed=createManualGroupingCandidate(input,manualGroupSpecs(rows),manualSetSpecs(rows,next));
      if(reviewed.status!=="REVIEW_REQUIRED")throw Error(reviewed.reason);
      manualSetOverrides.set(row,sets);manualGroupSelection.delete(row);pendingManualGroup=null;renderManualOrganizer();
      document.querySelector("#manual-organizer-heading").focus();
    }catch(error){notice.textContent=String(error?.message??error);}
  }),button("Cancel set changes",()=>{pendingManualGroup=null;renderManualOrganizer();document.querySelector("#manual-organizer-heading").focus();},true));
  manualOrganizerList.querySelectorAll("button,input").forEach(control=>control.disabled=true);
  manualGroupActions.querySelectorAll("button").forEach(control=>control.disabled=true);
  manualOrganizerSave.disabled=true;manualOrganizerBack.disabled=true;title.focus();
}
function showManualGroupEditor(draft,existing=null){
  pendingManualGroup=draft;
  manualGroupSettings.replaceChildren();
  manualGroupSettings.classList.remove("hidden");
  const title=el("h4",(existing?"Edit ":"Create ")+draft.type);
  title.tabIndex=-1;manualGroupSettings.append(title,el("p","Group members must have the same number of sets or efforts as rounds. Enter recovery explicitly; 0 means no planned recovery. Original exercise targets are kept if you ungroup.","muted"));
  const fields={};
  for(const [key,label,max] of [["rounds","Rounds",100],["transitionSeconds","Rest between exercises (seconds)",7200],["roundRestSeconds","Rest between rounds (seconds)",7200],["finalRestSeconds","Rest after final round (seconds)",7200]]){
    const field=manualField(label,draft[key]??"","number",key==="rounds"?1:0,1);
    field.input.max=String(max);field.input.id="manual-group-"+key;
    fields[key]=field.input;manualGroupSettings.append(field.label);
  }
  const notice=el("p","","muted");notice.setAttribute("role","status");manualGroupSettings.append(notice);
  manualGroupSettings.append(button("Apply group",()=>{
    try{
      const {rows,input}=readManualDraft({grouped:false});
      const group={...draft};
      for(const [key,field] of Object.entries(fields))group[key]=field.value.trim()===""?null:Number(field.value);
      const next=[...manualGroups.filter(g=>g!==existing),group];
      const result=createManualGroupingCandidate(input,manualGroupSpecs(rows,next),manualSetSpecs(rows));
      if(result.status!=="REVIEW_REQUIRED")throw Error(result.reason);
      manualGroups=next;manualGroupSelection.clear();pendingManualGroup=null;renderManualOrganizer();
      document.querySelector("#manual-organizer-heading").focus();
    }catch(error){notice.textContent=String(error?.message??error);}
  }),button("Cancel group changes",()=>{pendingManualGroup=null;renderManualOrganizer();document.querySelector("#manual-organizer-heading").focus();},true));
  manualOrganizerList.querySelectorAll("button,input").forEach(control=>control.disabled=true);
  manualGroupActions.querySelectorAll("button").forEach(control=>control.disabled=true);
  manualOrganizerSave.disabled=true;manualOrganizerBack.disabled=true;title.focus();
}
function renderManualOrganizer(){
  const {name,rows,candidate,input}=readManualDraft({grouped:false});
  const movements=candidate.candidate.sessions[0].movements;
  const grouped=(manualGroups.length||manualSetOverrides.size)?createManualGroupingCandidate(input,manualGroupSpecs(rows),manualSetSpecs(rows)):null;
  manualOrganizerList.replaceChildren();manualGroupActions.replaceChildren();manualGroupSettings.replaceChildren();manualGroupPreview.replaceChildren();
  manualGroupSettings.classList.add("hidden");
  manualOrganizerStatus.textContent=name+" · "+rows.length+" exercise(s)"+(grouped&&grouped.status!=="REVIEW_REQUIRED"?" · Review group settings: "+grouped.reason:"");
  manualOrganizerSave.disabled=!!grouped&&grouped.status!=="REVIEW_REQUIRED";
  manualOrganizerBack.disabled=false;
  const units=[];
  for(const row of rows){
    const group=groupForRow(row);
    if(group){if(!units.some(unit=>unit.group===group))units.push({group,rows:rows.filter(r=>group.members.includes(r))});}
    else units.push({group:null,rows:[row]});
  }
  const moveUnit=(unit,direction)=>{
    const i=units.indexOf(unit),j=i+direction;if(j<0||j>=units.length||manualSaving)return;
    [units[i],units[j]]=[units[j],units[i]];
    manualMovements.append(...units.flatMap(x=>x.rows));
    [...manualMovements.children].forEach((node,index)=>node.querySelector("h3").textContent="Exercise or activity "+(index+1));
    renderManualOrganizer();
    const position=[...manualMovements.children].indexOf(unit.rows[0]);
    const current=manualOrganizerList.children[position];
    (current?.querySelector(direction<0?".manual-move-up:not(:disabled)":".manual-move-down:not(:disabled)")??current?.querySelector("button:not(:disabled)"))?.focus();
    manualOrganizerStatus.textContent=(unit.group?unit.group.type:manualControls.get(unit.rows[0]).read().name)+" moved to position "+(position+1)+".";
  };
  function refreshGroupActions(){
    const indexes=rows.map((r,i)=>manualGroupSelection.has(r)?i:-1).filter(i=>i>=0);
    const consecutive=indexes.every((v,i)=>i===0||v===indexes[i-1]+1);
    manualGroupActions.replaceChildren(el("p",indexes.length+" selected. Select consecutive ungrouped exercises.","muted"));
    for(const type of ["superset","circuit"]){
      const action=button("Create "+type,()=>{
        const members=indexes.map(i=>rows[i]);
        const counts=members.map(row=>manualControls.get(row).read().sets);
        showManualGroupEditor({type,members,rounds:counts.every(n=>n===counts[0])?counts[0]:null});
      },true);
      action.disabled=!consecutive||(type==="superset"?indexes.length!==2:indexes.length<3);
      manualGroupActions.append(action);
    }
  }
  rows.forEach((row,i)=>{
    const m=movements[i],p=m.prescription??{},group=groupForRow(row),unit=units.find(x=>x.rows.includes(row)),unitIndex=units.indexOf(unit),first=unit.rows[0]===row;
    const item=el("li","","manual-order-item");item.dataset.manualOrderIndex=String(i);
    if(group){
      item.classList.add("manual-group-member");
      if(first){
        item.append(el("h4",(group.type==="superset"?"Superset":"Circuit")+" · "+group.rounds+" rounds"));
        item.append(el("p","Transition "+group.transitionSeconds+" s · Between rounds "+group.roundRestSeconds+" s · Final recovery "+group.finalRestSeconds+" s","muted"));
        item.append(button("Edit group",()=>showManualGroupEditor({...group},group),true),button("Ungroup",()=>{manualGroups=manualGroups.filter(g=>g!==group);renderManualOrganizer();document.querySelector("#manual-organizer-heading").focus();},true));
      }
    }else if(!manualSetOverrides.has(row)){
      const label=el("label","","manual-group-select"),check=el("input");check.type="checkbox";check.checked=manualGroupSelection.has(row);
      check.addEventListener("change",()=>{if(check.checked)manualGroupSelection.add(row);else manualGroupSelection.delete(row);refreshGroupActions();});
      label.append(check,document.createTextNode("Select "+m.name));item.append(label);
    }
    item.append(el("strong",String(i+1)+". "+m.name));
    const labels={sets:"Sets / efforts",reps:"Reps",load:"Weight",distance:"Distance",time:"Time",contacts:"Contacts",hold:"Hold",intervals:"Intervals",work:"Work",recovery:"Recovery",rest:group?"Original rest":"Rest",tempo:"Tempo"};
    const parts=Object.entries(labels).filter(([key])=>p[key]!=null&&!(key==="sets"&&p.intervals!=null)).map(([key,label])=>label+" "+formatEngineQuantity(p[key]));
    item.append(el("p",parts.join(" · ")||"See entered prescription","muted"));
    if(!group&&["repetitions","loaded-repetitions","mobility-reps"].includes(manualControls.get(row).read().metric)){
      item.append(button(manualSetOverrides.has(row)?"Edit individual sets":"Customize individual sets",()=>showManualSetEditor(row),true));
    }
    if(manualSetOverrides.has(row)){
      item.append(el("p","Individual prescriptions · "+manualSetOverrides.get(row).length+" sets. Ungrouped only.","muted"),button("Remove individual customization",()=>{manualSetOverrides.delete(row);renderManualOrganizer();document.querySelector("#manual-organizer-heading").focus();},true));
    }
    if(first){
      const actions=el("div","","manual-order-actions");
      for(const [direction,label] of [[-1,"Move up"],[1,"Move down"]]){
        const control=button(label,()=>moveUnit(unit,direction),true);control.classList.add(direction<0?"manual-move-up":"manual-move-down");
        control.setAttribute("aria-label",label+" "+(group?group.type:m.name));control.disabled=direction<0?unitIndex===0:unitIndex===units.length-1;actions.append(control);
      }
      item.append(actions);
    }
    if(group){
      const inside=el("div","","manual-order-actions"),memberIndex=unit.rows.indexOf(row);
      for(const [direction,label] of [[-1,"Move earlier in group"],[1,"Move later in group"]]){
        const control=button(label,()=>{
          const neighbor=unit.rows[memberIndex+direction];if(!neighbor||manualSaving)return;
          if(direction<0)manualMovements.insertBefore(row,neighbor);else manualMovements.insertBefore(neighbor,row);
          [...manualMovements.children].forEach((node,index)=>node.querySelector("h3").textContent="Exercise or activity "+(index+1));
          renderManualOrganizer();document.querySelector("#manual-organizer-heading").focus();
        },true);
        control.setAttribute("aria-label",label+" "+m.name);control.disabled=direction<0?memberIndex===0:memberIndex===unit.rows.length-1;inside.append(control);
      }
      item.append(inside);
    }
    manualOrganizerList.append(item);
  });
  refreshGroupActions();
  if(grouped?.status==="REVIEW_REQUIRED"){
    const details=el("details"),summary=el("summary","Exact execution order ("+grouped.queue.items.length+" work items)"),list=el("ol");
    list.id="manual-execution-preview";
    for(const item of grouped.queue.items)list.append(el("li",item.movementName+" · "+(item.sourceSetDetail?.setType?item.sourceSetDetail.setType+" · ":"")+formatEngineQuantity(item.target)+(item.prescribedLoad!=null?" · "+formatEngineQuantity(item.prescribedLoad):"")+" · Rest "+formatEngineQuantity(item.rest)+(item.effort?" · "+item.effort:"")));
    details.append(summary,list);manualGroupPreview.append(details);
  }
}
function openManualOrganizer(){
  try{
    renderManualOrganizer();
    manualEntry.classList.add("hidden");
    manualOrganizer.classList.remove("hidden");
    document.querySelector("#manual-organizer-heading").focus();
  }catch(error){status(String(error?.message??error));}
}
async function saveManualWorkoutRecord(){
  if(manualSaving||pendingManualGroup)return;
  manualSaving=true;
  saveManualWorkout.disabled=true;
  manualOrganizerSave.disabled=true;
  manualOrganizerBack.disabled=true;
  manualOrganizerList.querySelectorAll("button").forEach(control=>control.disabled=true);
  try{
    const {name,rows,candidate}=readManualDraft();
    const executionMetricBySourceRow=candidate.executionMetricBySourceRow;
    const data=await store.read(indexedDB);
    if(data.status!=="ready")throw new Error("Your Personal records need review before another workout can be saved. No changes were made.");
    const program=createPersonalProgramRecord(candidate,{name,createdAt:now(),idFactory:()=>makeId("bfit_manual"),executionMetricBySourceRow});
    const saved=await store.saveProgram(indexedDB,program,{expectedRevision:data.revision});
    if(saved?.ok!==true)throw new Error(saved?.error??"The workout was not saved. Refresh and try again.");
    const readback=await store.read(indexedDB);
    if(readback.status!=="ready"||!readback.programs.some(item=>item.id===program.id&&item.sessions.length===1&&item.source.enginePlan?.sessions?.[0]?.movements?.length===rows.length&&JSON.stringify(item.source.enginePlan)===JSON.stringify(program.source.enginePlan)))throw new Error("Saved workout did not match local readback. Refresh before continuing.");
    manualGroups=[];manualSetOverrides.clear();closeManualOrganizer({focus:false});
    manualName.value="";manualMovements.replaceChildren();addManualMovement();
    renderLibrary(readback);renderHistory(readback.attempts,readback.programs);
    status("One workout saved to your Personal library on this device.");
  }catch(error){status(String(error?.message??error));}
  finally{manualSaving=false;saveManualWorkout.disabled=false;manualOrganizerSave.disabled=false;manualOrganizerBack.disabled=false;if(!manualOrganizer.classList.contains("hidden")){try{renderManualOrganizer();}catch(error){manualOrganizerSave.disabled=true;manualOrganizerStatus.textContent=String(error?.message??error);}}}
}
function formatSessionDuration(startedAt,completedAt){
  const start=Date.parse(startedAt),end=completedAt?Date.parse(completedAt):Date.now();
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<start)return null;
  const minutes=Math.floor((end-start)/60000);
  if(minutes<1)return "Less than 1 min";
  const hours=Math.floor(minutes/60),remaining=minutes%60;
  return hours?hours+" hr "+remaining+" min":minutes+" min";
}
function historicalMovementLabel(entry,movement){
  const substitution=movement?.sourceDetails?.additionalFields?.bfitSubstitution;
  const original=String(substitution?.originalExercise??"").trim();
  const changedAt=Date.parse(substitution?.changedAt??"");
  const recordedAt=Date.parse(entry?.recordedAt??"");
  const predatesSubstitution=!!original&&Number.isFinite(changedAt)&&Number.isFinite(recordedAt)&&recordedAt<changedAt;
  const movementName=entry?.movementName??(predatesSubstitution?original:movement?.name)??"Exercise";
  const substitutionLabel=substitution&&!predatesSubstitution&&movementName===movement?.name&&original&&
    movementName.toLowerCase()!==original.toLowerCase()
    ?" (substituted from "+original+(substitution.reason?": "+substitution.reason:"")+")":"";
  return movementName+substitutionLabel;
}
function renderHistory(attempts,programs=[]){
  historyContent.replaceChildren();
  if(!attempts.length){historyContent.append(el("p","No workout sessions recorded yet. Complete a session and it will appear here.","muted"));return;}
  const programById=new Map(programs.map(program=>[program.id,program]));
  for(const attempt of [...attempts].sort((a,b)=>b.startedAt.localeCompare(a.startedAt)).slice(0,20)){
    const program=programById.get(attempt.programId);
    const session=program?.sessions.find(item=>item.id===attempt.sessionId);
    const movementById=new Map((session?.movements??[]).map(movement=>[movement.id,movement]));
    const row=el("article","","history-row");
    const label=attempt.status==="active"?"In progress":attempt.status==="completed"?"Completed":"Partially completed";
    const heading=el("div","","history-row-heading");
    heading.append(el("strong",program?.name??"Saved workout"),el("span",label,"history-status"));
    row.append(heading);
    row.append(el("p",session?.sourceSessionLabel??(session?"Session "+(session.order+1):"Workout session"),"history-session-name"));
    const duration=formatSessionDuration(attempt.startedAt,attempt.completedAt);
    const engineEntries=attempt.engineEntries??[];
    const engineSession=program?.source?.enginePlan?.sessions?.[session?.order];
    const movementCount=new Set([...attempt.entries,...attempt.skipped].map(entry=>entry.movementId)).size+
      new Set(engineEntries.map(entry=>entry.movementIndex)).size;
    const repCount=attempt.entries.reduce((sum,entry)=>sum+(Number.isFinite(entry.reps)?entry.reps:0),0)+
      engineEntries.filter(entry=>entry.measure==="reps").reduce((sum,entry)=>sum+(Number.isFinite(entry.actual?.value)?entry.actual.value:0),0);
    const meta=[formatDate(attempt.startedAt),duration,movementCount+" movements",
      repCount?repCount+" reps logged":null,attempt.entries.length+" sets saved",
      engineEntries.length?engineEntries.length+" typed work items":null,attempt.skipped.length+" skipped"].filter(Boolean).join(" · ");
    row.append(el("p",meta,"muted"));
    const details=document.createElement("details");
    details.className="history-details";
    const summary=el("summary","Review session details");
    details.append(summary);
    const completed=el("div","","history-detail-group");
    completed.append(el("h4","Completed sets"));
    if(attempt.entries.length){
      const list=el("ul");
      for(const entry of attempt.entries){
        const movement=movementById.get(entry.movementId);
        const movementLabel=historicalMovementLabel(entry,movement);
        const load=entry.load!==null&&entry.load!==undefined?" · "+entry.load+" "+entry.loadUnit+(entry.loadBasis==="per-implement"?" each":""):"";
        const flags=entry.belowTarget?" · below target":entry.aboveTarget?" · above target":"";
        list.append(el("li",movementLabel+" · Set "+(entry.setIndex+1)+": "+entry.reps+" reps"+load+flags));
      }
      completed.append(list);
    }else completed.append(el("p","No sets recorded.","muted"));
    details.append(completed);
    const skipped=el("div","","history-detail-group");
    skipped.append(el("h4","Skipped sets"));
    if(attempt.skipped.length){
      const list=el("ul");
      for(const item of attempt.skipped){
        const movement=movementById.get(item.movementId);
        const movementLabel=historicalMovementLabel(item,movement);
        list.append(el("li",movementLabel+" · Set "+(item.setIndex+1)+": "+item.reason));
      }
      skipped.append(list);
    }else skipped.append(el("p","No sets skipped.","muted"));
    details.append(skipped);
    if(attempt.engineSubstitutions?.length){
      const changes=el("div","","history-detail-group");
      changes.append(el("h4","Exercise changes"));
      const list=el("ul");
      for(const change of attempt.engineSubstitutions){
        const movement=engineSession?.movements?.[change.movementIndex];
        const station=movement?.prescription?.stations?.[change.circuitStationIndex];
        const original=station?.name??change.originalExercise??movement?.name;
        list.append(el("li",original+" → "+change.selectedExercise+" · "+change.reason));
      }
      changes.append(list);details.append(changes);
    }
    if(engineEntries.length){
      const typed=el("div","","history-detail-group");
      typed.append(el("h4","Shared-engine results"));
      const list=el("ul");
      for(const entry of engineEntries){
        const movement=engineSession?.movements?.[entry.movementIndex];
        const actual=entry.actual&&typeof entry.actual==="object"
          ? Object.entries(entry.actual).map(([key,value])=>key+": "+(value?.value??value)+(value?.unit?" "+value.unit:"")).join(" · ")
          : String(entry.actual??entry.status);
        const flags=entry.belowTarget===true?" · below target":entry.aboveTarget===true?" · above target":"";
        const context=entry.context??{};
        const workLabel=context.circuitName?" · "+context.circuitName+" · Round "+context.circuitRound+" · Station "+context.circuitStationNumber:
          context.protocolSegmentIndex!==null&&context.protocolSegmentIndex!==undefined?" · Sprint segment "+(context.protocolSegmentIndex+1)+(context.repNumber?" · Effort "+context.repNumber:""):
          context.kind==="sprint"?" · Sprint segment "+(context.setNumber??1)+(context.repNumber?" · Effort "+context.repNumber:""):
          context.repNumber?" · Set "+context.setNumber+" · Rep "+context.repNumber:
          context.setNumber?" · Set "+context.setNumber:"";
        const restLabel=context.rest?" · Recovery "+formatEngineQuantity(context.rest):"";
        const substitution=context.substitution;
        const substitutionLabel=substitution?" · Substituted from "+substitution.originalExercise+" to "+substitution.selectedExercise+" ("+substitution.reason+")":"";
        list.append(el("li",(context.movementName??movement?.name??"Movement")+workLabel+" · "+entry.measure+": "+actual+flags+restLabel+substitutionLabel));
      }
      typed.append(list);details.append(typed);
    }
    if(attempt.remainingMovementIds.length){
      const remaining=el("div","","history-detail-group");
      remaining.append(el("h4","Remaining movements"));
      const list=el("ul");
      for(const id of attempt.remainingMovementIds)list.append(el("li",movementById.get(id)?.name??"Exercise"));
      remaining.append(list);
      details.append(remaining);
    }
    row.append(details);
    historyContent.append(row);
  }
}
// The saved engine plan is canonical when native tracking represents only a subset.
function savedEngineMovements(program,session){
  return program.source?.enginePlan?.sessions?.[session.order]?.movements??[];
}
function usesCompleteEnginePlan(program,session){
  const movements=savedEngineMovements(program,session);
  // Equal movement counts do not imply equal prescriptions. Native targets
  // cannot represent set-specific loads, reps, protocols or circuit stations.
  return movements.length>session.movements.length||movements.some(m=>{
    const p=m.prescription??{};
    return ["setDetails","setEntries","protocolSegments","stations"].some(key=>Array.isArray(p[key])&&p[key].length>0);
  });
}
function savedDisplayMovements(program,session){
  return usesCompleteEnginePlan(program,session)?savedEngineMovements(program,session):session.movements;
}
function formatSavedSetDetails(prescription){
  const details=prescription?.setDetails??prescription?.setEntries??[];
  if(!Array.isArray(details))return [];
  return details.map((detail,index)=>{
    const p={...(detail.prescription??{}),...detail};
    const reps=p.repsValue??p.reps??p.repsRaw??p.rawReps;
    const load=p.loadValue??p.load??p.loadRaw;
    const unit=p.load?.unit??p.loadUnit??prescription.loadUnit;
    const loadText=load==null?null:typeof load==="object"?formatEngineQuantity(load):String(load)+(unit?" "+unit:Number.isFinite(load)?" (unit unspecified)":"");
    const parts=[reps==null?null:"Reps "+formatEngineQuantity(reps),loadText==null?null:"Load "+loadText,
      p.rest==null?null:"Rest "+formatEngineQuantity(p.rest),p.tempo==null?null:"Tempo "+formatEngineQuantity(p.tempo),p.notes??null].filter(Boolean);
    return (details.length===1?"Shared set target":"Set "+(p.setNumber??index+1))+": "+(parts.join(" · ")||"See source");
  });
}
function createSessionPreview(program,session){
  const movements=savedDisplayMovements(program,session);
  if(!movements.length)return null;
  const preview=document.createElement("details");
  preview.className="session-preview";
  const summary=el("summary","Preview workout · "+movements.length+" movement(s)");
  preview.append(summary);
  const list=el("ul");
  for(const movement of movements){
    const name=String(movement.name??movement.movementName??"Movement").trim()||"Movement";
    let prescription="";
    if(movement.target){
      const target=movement.target;
      const sets=target.sets!==undefined&&target.sets!==null?formatEngineQuantity(target.sets):null;
      const reps=target.reps!==undefined&&target.reps!==null?formatEngineQuantity(target.reps):null;
      prescription=[sets?sets+" sets":null,reps?reps+" reps":null,
        target.load!==undefined&&target.load!==null?"Load "+formatEngineQuantity(target.load):null,
        target.rest!==undefined&&target.rest!==null?"Rest "+formatEngineQuantity(target.rest):null,
        ...["distance","duration","pace","intensity","tempo","hold","height","implement"].filter(key=>target[key]!==undefined&&target[key]!==null).map(key=>key[0].toUpperCase()+key.slice(1)+" "+formatEngineQuantity(target[key]))].filter(Boolean).join(" · ");
    }else{
      const p=movement.prescription??{};
      prescription=[p.sets?formatEngineQuantity(p.sets)+" sets":null,p.reps?formatEngineQuantity(p.reps)+" reps":null,
        p.tempo??null,p.rest?"Rest "+formatEngineQuantity(p.rest):null,
        ...["load","distance","duration","pace","intensity","hold","height","implement"].filter(key=>p[key]!==undefined&&p[key]!==null).map(key=>key[0].toUpperCase()+key.slice(1)+" "+formatEngineQuantity(p[key]))].filter(Boolean).join(" · ");
    }
    const item=el("li",prescription?name+" · "+prescription:name);
    const context=[movement.kind??movement.prescription?.kind,movement.role,movement.group?"Group "+movement.group:null].filter(Boolean).join(" · ");
    if(context)item.append(el("p",context,"preview-context"));
    if(movement.cues)item.append(el("p","Coaching cue: "+movement.cues,"preview-coaching-note"));
    if(movement.purpose)item.append(el("p","Purpose: "+movement.purpose,"preview-coaching-note"));
    const setDetails=formatSavedSetDetails(movement.prescription);
    if(setDetails.length){const setList=el("ul");for(const detail of setDetails)setList.append(el("li",detail));item.append(setList);}
    const stations=movement.prescription?.stations??[];
    if(stations.length){
      const stationList=el("ul");
      const stationFields=["sets","reps","contacts","load","loadRange","loadUnit","distance","time","hold","work","recovery","rest","effort","intensity","tempo","height","implement","equipment","surface","pace","landingNotes","sideBasis","notes","protocol"];
      const summarizeStationPrescription=prescription=>stationFields
        .filter(key=>prescription[key]!==undefined&&prescription[key]!==null)
        .map(key=>key[0].toUpperCase()+key.slice(1)+" "+formatEngineQuantity(prescription[key])).join(" · ");
      for(const station of stations){
        const stationName=typeof station==="string"?station:String(station?.name??station?.movementName??"Station");
        const inherited={...(movement.prescription??{})};
        for(const key of ["stations","rounds","intervals","sets","setDetails","setEntries"])delete inherited[key];
        const own=station&&typeof station==="object"&&station.prescription&&typeof station.prescription==="object"
          ? station.prescription : {};
        const effective={...inherited,...own};
        const stationSummary=summarizeStationPrescription(effective);
        const stationItem=el("li",stationSummary?stationName+" · "+stationSummary:stationName);
        const details=effective.setDetails??effective.setEntries;
        if(Array.isArray(details)&&details.length){
          const roundList=el("ul");
          details.forEach((detail,index)=>{
            const nested=detail&&typeof detail.prescription==="object"?detail.prescription:{};
            const round={...effective,...nested,...detail};
            const roundSummary=summarizeStationPrescription(round);
            if(roundSummary)roundList.append(el("li",(details.length===1?"Shared round target":"Round "+(index+1))+": "+roundSummary));
          });
          if(roundList.children.length)stationItem.append(roundList);
        }
        stationList.append(stationItem);
      }
      item.append(stationList);
    }
    list.append(item);
  }
  preview.append(list);
  return preview;
}
function weekTablePrescription(movement){
  const target=movement.target??movement.prescription??{};
  const fields=["sets","reps","load","loadRange","loadUnit","distance","time","duration","pace","intensity","tempo","rest","hold","height","implement","contacts","work","recovery","effort","equipment","surface","sideBasis","protocol","rounds","intervals"];
  const parts=fields.filter(key=>target[key]!==undefined&&target[key]!==null&&target[key]!=="")
    .map(key=>key[0].toUpperCase()+key.slice(1)+" "+formatEngineQuantity(target[key]));
  parts.push(...formatSavedSetDetails(movement.prescription));
  const stations=movement.prescription?.stations??[];
  for(const station of stations){
    const name=typeof station==="string"?station:String(station?.name??station?.movementName??"Station");
    const own=station&&typeof station==="object"&&station.prescription&&typeof station.prescription==="object"?station.prescription:{};
    const stationParts=fields.filter(key=>own[key]!==undefined&&own[key]!==null&&own[key]!=="")
      .map(key=>key[0].toUpperCase()+key.slice(1)+" "+formatEngineQuantity(own[key]));
    parts.push(name+(stationParts.length?" ("+stationParts.join("; ")+")":""));
  }
  const sourceDetails=movement.sourceDetails??{};
  for(const label of ["plannedPrescription","plyometricPrescription","contactCounts"]){
    const value=sourceDetails[label];
    if(value===undefined||value===null)continue;
    const rendered=typeof value==="object"
      ?Object.entries(value).map(([key,item])=>key+": "+formatEngineQuantity(item)).join(" · ")
      :String(value).trim();
    if(rendered)parts.push(label==="contactCounts"?"Contacts: "+rendered:rendered);
  }
  return parts.join(" · ")||"Prescription not specified in source";
}
function createSavedWeekTables(program){
  const sessions=[...program.sessions].sort((a,b)=>a.order-b.order);
  const groups=new Map();
  for(const session of sessions){
    const rawWeek=session.sourceContext?.week;
    const key=rawWeek===undefined||rawWeek===null||String(rawWeek).trim()===""?"Program schedule":"Week "+String(rawWeek).trim();
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(session);
  }
  const section=el("section","","saved-week-tables");
  section.append(el("h3","Weekly workout view"));
  section.append(el("p","This view is built from the saved BFIT workout record. Source days and missing prescriptions are kept visible; BFIT does not fill in details that were not provided.","muted"));
  for(const [week,savedSessions] of groups){
    const details=document.createElement("details");
    details.className="saved-week";
    const summary=el("summary",week+" · "+savedSessions.length+" day(s)");
    details.append(summary);
    const scroll=el("div","","saved-week-scroll");
    const table=document.createElement("table");
    table.className="saved-week-table";
    const head=document.createElement("thead"),headRow=document.createElement("tr");
    for(const label of ["Training day","Exercise / activity","Prescription","Notes"])headRow.append(el("th",label));
    head.append(headRow);table.append(head);
    const body=document.createElement("tbody");
    for(const session of savedSessions){
      const day=[session.sourceSessionLabel??("Session "+(session.order+1)),
        session.sourceContext?.day??null,session.sourceContext?.date??null].filter(Boolean).join(" · ");
      const context=[session.sourceContext?.phase?"Phase "+session.sourceContext.phase:null,
        session.sourceContext?.week?"Week "+session.sourceContext.week:null,
        session.dayType==="incomplete"?"Incomplete source day":session.dayType==="rest"?"Rest day":null].filter(Boolean).join(" · ");
      const movements=savedDisplayMovements(program,session);
      const displayedSourceRows=new Set(movements.map(m=>m.sourceRow??m.sourceDetails?.sourceRow).filter(Number.isSafeInteger));
      const sessionSourceRows=new Set((session.sourceRows??[]).map(row=>row.sourceRow));
      const sourceOnly=(program.source?.trainingPlan?.nonExecutableRows??[]).filter(row=>
        row.date===session.sourceContext?.date&&sessionSourceRows.has(row.sourceRow)&&!displayedSourceRows.has(row.sourceRow));
      if(!movements.length&&!sourceOnly.length){
        const row=document.createElement("tr");
        row.append(el("td",day),el("td",session.dayType==="rest"?"Rest / recovery":session.dayType==="incomplete"?"Source day retained; no mapped movements":"No exercises listed"),
          el("td","No prescription recorded"),el("td",context||"No additional notes in saved record"));
        body.append(row);continue;
      }
      for(const movement of movements){
        const row=document.createElement("tr");
        const name=String(movement.name??movement.movementName??"Movement").trim()||"Movement";
        const sourceDetails=movement.sourceDetails??{};
        const notes=[movement.group?"Group "+movement.group:null,movement.role??null,movement.kind??null,
          movement.cues??sourceDetails.keyCue??null,movement.purpose??sourceDetails.purpose??null,
          sourceDetails.section??null,sourceDetails.sourceLabel??null,movement.notes??null].filter(Boolean);
        row.append(el("td",day+(context?"\n"+context:"")),el("td",name),el("td",weekTablePrescription(movement)),
          el("td",notes.join(" · ")||"—"));
        body.append(row);
      }
      for(const source of sourceOnly){
        const row=document.createElement("tr");
        const notes=[source.section,source.keyCue,source.purpose,
          source.disposition==="preserved-unmapped-source"?"Source retained; not mapped for execution":"Source note; not an executable movement"].filter(Boolean);
        row.append(el("td",day+(context?"\n"+context:"")),
          el("td",source.label??"Source instruction"),
          el("td",source.prescriptionText??"Prescription not specified in source"),
          el("td",notes.join(" · ")));
        body.append(row);
      }
    }
    table.append(body);scroll.append(table);details.append(scroll);section.append(details);
  }
  return section;
}
function renderLibrary(data){
  library.replaceChildren();
  if(!data.programs.length){
    const empty=el("section","","panel");
    empty.append(el("h2","No workouts saved yet"),el("p","Import a workout file or build one below. Saved workouts will appear here."));
    const link=el("a","Import a workout");link.href="./import.html";link.className="action";empty.append(link);
    library.append(empty);return;
  }
  for(const program of data.programs){
    const panel=el("section","","panel");
    panel.append(el("h2",program.name),el("p",program.sessions.length+" saved session(s) · Added "+formatDate(program.createdAt),"muted"));
    const trainingPlan=program.source?.trainingPlan;
    if(trainingPlan)panel.append(createTrainingPlanSourceDetails(document,trainingPlan,program.sessions));
    panel.append(createSavedWeekTables(program));
    for(const session of [...program.sessions].sort((a,b)=>a.order-b.order)){
      const section=el("div","","movement");
      const title=session.sourceSessionLabel??("Session "+(session.order+1));
      section.append(el("h3",title));
      const context=[session.sourceContext?.phase? "Phase "+session.sourceContext.phase:null,session.sourceContext?.week? "Week "+session.sourceContext.week:null,session.sourceContext?.day??session.sourceContext?.date??null].filter(Boolean).join(" · ");
      section.append(el("p",context||session.dayType,"muted"));
      const preview=createSessionPreview(program,session);
      if(preview)section.append(preview);
      if(session.dayType==="incomplete"&&!session.movements.length&&program.source?.enginePlan?.sessions?.[session.order]?.movements?.length){
        const attempts=data.attempts.filter(a=>a.programId===program.id&&a.sessionId===session.id);
        const active=attempts.filter(a=>a.status==="active");
        const action=button(active.length?"Resume typed workout":"Start typed workout",()=>void startEngineSession(program,session,data));
        if(active.length>1)action.disabled=true;
        section.append(el("p","This session is ready in the shared workout engine. Results save to your Personal history.","muted"),action);
      }else if(session.dayType==="incomplete"||session.dayType!=="training"||!session.movements.length){
        section.append(el("p",session.dayType==="incomplete"?"Source day retained, but no executable movements were mapped. See the original schedule and notes above.":"This is a rest or blank day. No workout was created for it.","muted"));
      }else{
        const attempts=data.attempts.filter(a=>a.programId===program.id&&a.sessionId===session.id);
        const active=attempts.filter(a=>a.status==="active");
        const action=button(active.length===1?"Resume session":active.length>1?"Review active attempts":"Start session",()=>void startSession(program,session,data));
        if(active.length>1)action.disabled=true;
        const completedCount=attempts.filter(a=>a.status==="completed").length;
        const partialCount=attempts.filter(a=>a.status==="completed-with-skips").length;
        const activeCount=attempts.filter(a=>a.status==="active").length;
        const attemptSummary=attempts.length?[attempts.length+" attempt(s)",completedCount+" completed",partialCount+" partial",activeCount+" in progress"].join(" · "):"No sessions recorded yet";
        section.append(el("p",attemptSummary,"muted"),action);
        if(canStartFlexibleRepetitionSession(program,session,data.attempts,{reviewLoaded:true})){
          const flexible=button("Start with today-only exercise changes",()=>void startFlexibleRepetitionSession(program,session),true);
          section.append(flexible,el("p","Optional: use the shared runner to change exercises for this attempt only. Your saved workout stays unchanged.","muted"));
        }
      }
      panel.append(section);
    }
    library.append(panel);
  }
}
async function loadLibrary(){
  const data=await store.read(indexedDB);
  if(data.status!=="ready"){
    library.replaceChildren(el("p","Your saved programs need a local-record check before they can be opened.","muted"));
    historyContent.replaceChildren(el("p","Workout history is unavailable until the local records are checked.","muted"));
    status("Saved Personal records could not be validated. No changes were made.");
    return;
  }
  renderLibrary(data);
  renderHistory(data.attempts,data.programs);
  status(data.programs.length+" saved workout(s) available on this device.");
}
function focusRunnerHeading(){
  const heading=runner.querySelector("h2");
  if(!heading)return false;
  heading.tabIndex=-1;
  try{heading.focus({preventScroll:true});}catch{heading.focus();}
  return document.activeElement===heading;
}
function focusRunnerNextControl(){
  const preferred=["#actual-reps","#engine-actual-value","#engine-actual-distance","#engine-actual-time","#actual-load","#actual-distance","#actual-time"];
  const visible=element=>!!element&&!element.disabled&&element.getClientRects().length>0;
  let control=preferred.map(selector=>runner.querySelector(selector)).find(visible);
  if(!control)control=[...runner.querySelectorAll("input:not([type=hidden]), textarea, select, button:not([disabled])")].find(visible);
  if(!control)return false;
  try{control.focus({preventScroll:true});}catch{control.focus();}
  return document.activeElement===control;
}
async function persistState(nextState){
  if(!current)return false;
  const previousEntryCount=current.state.entries.length;
  try{
    const attempt=createPersonalAttemptRecord(current.program,current.session.id,nextState,{attemptId:current.attemptId,idFactory:()=>makeId("bfit_attempt")});
    const saved=await store.saveAttempt(indexedDB,attempt,{expectedRevision:current.revision});
    if(saved?.ok!==true){
      status(saved?.error??"Your records changed. Refresh and review the session before continuing.");
      return false;
    }
    const readback=await store.read(indexedDB);
    const savedAttempt=readback.status==="ready"?readback.attempts.find(item=>item.id===current.attemptId&&item.programId===current.program.id):null;
    const readbackProblems=[];
    if(readback.status!=="ready")readbackProblems.push("local record validation failed");
    else if(!savedAttempt)readbackProblems.push("attempt missing after save");
    else {
      if(savedAttempt.id!==attempt.id||savedAttempt.programId!==attempt.programId||savedAttempt.sessionId!==attempt.sessionId)readbackProblems.push("attempt identity differs");
      if(savedAttempt.status!==attempt.status)readbackProblems.push("status "+savedAttempt.status+" != "+attempt.status);
      if(savedAttempt.startedAt!==attempt.startedAt||savedAttempt.completedAt!==attempt.completedAt)readbackProblems.push("session timestamps differ");
      if(JSON.stringify(savedAttempt.entries)!==JSON.stringify(attempt.entries))readbackProblems.push("saved set values differ");
      if(JSON.stringify(savedAttempt.skipped)!==JSON.stringify(attempt.skipped))readbackProblems.push("saved skip values differ");
      if(JSON.stringify(savedAttempt.remainingMovementIds)!==JSON.stringify(attempt.remainingMovementIds))readbackProblems.push("remaining movement list differs");
      if(readback.revision!==saved.revision)readbackProblems.push("local revision changed during readback");
    }
    if(readbackProblems.length){
      status("The saved set did not match local readback. Keep the current records unchanged and refresh. ("+readbackProblems.join("; ")+")");
      return false;
    }
    current.revision=readback.revision;
    current.state=nextState;
    renderHistory(readback.attempts,readback.programs);
    renderRunner();
    if(nextState.entries.length>previousEntryCount)focusRunnerNextControl();
    status("Set saved to this device. Your session history is up to date.");
    return true;
  }catch(error){
    status("The set was not saved: "+String(error?.message??error));
    return false;
  }
}
async function startFlexibleRepetitionSession(program,session){
  try{
    const latest=await store.read(indexedDB);
    const saved=latest.status==="ready"?latest.programs.find(p=>p.id===program.id):null;
    const savedSession=saved?.sessions.find(s=>s.id===session.id);
    if(!savedSession||!canStartFlexibleRepetitionSession(saved,savedSession,latest.attempts,{reviewLoaded:true})){status("This workout cannot start in today-only mode. Refresh your library and resume any unfinished session.");return;}
    await startEngineSession(saved,savedSession,latest);
  }catch(error){status(String(error?.message??error));}
}
async function startEngineSession(program,session,data){
  try{
    const active=data.attempts.some(a=>a.programId===program.id&&a.sessionId===session.id&&a.status==="active");
    const run=active
      ? await restorePersonalEngineSession({store,idb:indexedDB,programId:program.id,sessionId:session.id})
      : await startPersonalEngineSession({store,idb:indexedDB,programId:program.id,sessionId:session.id,idFactory:()=>makeId("bfit_attempt"),startedAt:now()});
    run.priorAttempts=priorAttemptsFor(data,program,session);
    current={program,session,engineRun:run};
    renderRunner();
    focusRunnerHeading();
    status(active?"Resumed your typed workout.":"Typed workout started. Results save to your Personal history.");
  }catch(error){status(String(error?.message??error));}
}
async function startSession(program,session,data){
  const existing=data.attempts.filter(a=>a.programId===program.id&&a.sessionId===session.id&&a.status==="active");
  // Do not switch an existing native attempt to the typed runner or lose its history.
  if(existing.length===1&&Array.isArray(existing[0].engineEntries)){
    return startEngineSession(program,session,data);
  }
  if(existing.length===0&&usesCompleteEnginePlan(program,session)){
    return startEngineSession(program,session,data);
  }
  const prepared=prepareSavedPersonalSession(program,session.id);
  if(prepared.status!=="READY_FOR_RUNNER_REVIEW"){status(prepared.reason??"This session cannot be started safely.");return;}
  const active=data.attempts.filter(a=>a.programId===program.id&&a.sessionId===session.id&&a.status==="active");
  if(active.length>1){status("More than one unfinished attempt exists. Review your saved history before starting another.");return;}
  const currentRevision=data.revision;
  if(active.length===1){
    try{
      current={program,session,plan:prepared.plan,state:restoreActivePersonalSession(session,prepared.plan,active[0]),attemptId:active[0].id,revision:currentRevision,priorAttempts:priorAttemptsFor(data,program,session)};
      renderRunner();focusRunnerHeading();status("Resumed your saved session.");
    }catch(error){current=null;status("This saved session needs review before it can resume: "+String(error?.message??error));}
    return;
  }
  const attemptId=makeId("bfit_attempt");
  const state=startSessionRun(prepared.plan,{startedAt:now()});
  current={program,session,plan:prepared.plan,state,attemptId,revision:currentRevision,priorAttempts:priorAttemptsFor(data,program,session)};
  if(await persistState(state)){
    status("Session started. Your progress is saved as you record each set.");
    focusRunnerHeading();
  }else current=null;
}
function renderExerciseChangeForm(panel,heading,movement){
  panel.querySelector(".exercise-change-form")?.remove();
  const form=el("form","","exercise-change-form");
  form.noValidate=true;
  form.append(el("h4","Change exercise"));
  form.append(el("p","Your current sets, reps, load, rest and tempo will stay the same. Choose a substitute that safely matches those targets.","muted"));
  const nameLabel=el("label","Replacement exercise name");
  const name=document.createElement("input");
  name.id="replacement-exercise-name";name.maxLength=120;name.required=true;name.placeholder="e.g. Goblet squat";
  const alternatives=[...new Map(current.program.sessions.flatMap(session=>session.movements)
    .map(item=>String(item.name??"").trim()).filter(value=>value&&value.toLowerCase()!==movement.name.toLowerCase())
    .map(value=>[value.toLowerCase(),value])).values()].sort((a,b)=>a.localeCompare(b));
  if(alternatives.length){
    const suggestions=document.createElement("datalist");suggestions.id="bfit-exercise-suggestions";
    for(const value of alternatives){const option=el("option");option.value=value;suggestions.append(option);}
    name.setAttribute("list",suggestions.id);form.append(suggestions);
    const help=el("p","Suggestions from other sessions in this workout. You can also search the library or type any exercise name.","muted");help.id="bfit-exercise-suggestion-help";name.setAttribute("aria-describedby",help.id);form.append(help);
  }
  const picker=attachExerciseLibraryPicker(form,name,{uniqueOnly:true,excludeName:movement.name});
  nameLabel.append(name);
  const reasonLabel=el("label","Why are you changing it? (required)");
  const reason=document.createElement("input");
  reason.id="replacement-exercise-reason";reason.maxLength=240;reason.required=true;reason.placeholder="e.g. No barbell available";
  reasonLabel.append(reason);
  const save=button("Save exercise change",async()=>{
    const replacement=name.value.trim(),why=reason.value.trim();
    if(!replacement){status("Enter the replacement exercise name.");name.focus();return;}
    if(!why){status("Add a short reason so your workout history keeps the context.");reason.focus();return;}
    if(replacement.toLowerCase()===movement.name.toLowerCase()){status("Enter a different exercise name.");name.focus();return;}
    save.disabled=true;save.textContent="Saving exercise…";
    try{
      const sourceDetails=movement.sourceMovement?.sourceDetails??{
        section:null,sourceLabel:movement.name,plannedPrescription:null,keyCue:null,purpose:null,
        lookupKey:null,plyometricPrescription:null,contactCounts:null,additionalFields:{}
      };
      const updatedMovement={...current.session.movements[current.state.activeMovementIndex],name:replacement,
        sourceDetails:{...sourceDetails,additionalFields:{...(sourceDetails.additionalFields??{}),
          bfitSubstitution:{originalExercise:movement.name,reason:why,changedAt:now()}}}};
      const updatedSession={...current.session,movements:current.session.movements.map((item,index)=>index===current.state.activeMovementIndex?updatedMovement:item)};
      const updatedProgram={...current.program,updatedAt:now(),sessions:current.program.sessions.map(item=>item.id===current.session.id?updatedSession:item)};
      status("Saving exercise change to this device…");
      const saved=await store.updateProgram(indexedDB,updatedProgram,{expectedRevision:current.revision});
      if(saved?.ok!==true)throw new Error(saved?.error??"The exercise change was not saved.");
      const readback=await store.read(indexedDB);
      const confirmed=readback.status==="ready"?readback.programs.find(item=>item.id===updatedProgram.id):null;
      const confirmedSession=confirmed?.sessions.find(item=>item.id===current.session.id);
      if(!confirmedSession||confirmedSession.movements[current.state.activeMovementIndex]?.name!==replacement)throw new Error("The saved exercise change did not match local readback. Refresh before continuing.");
      const prepared=prepareSavedPersonalSession(confirmed,confirmedSession.id);
      if(prepared.status!=="READY_FOR_RUNNER_REVIEW")throw new Error(prepared.reason??"The updated exercise needs review before continuing.");
      current.program=confirmed;current.session=confirmedSession;current.plan=prepared.plan;current.revision=readback.revision;
      renderRunner();focusRunnerNextControl();
      status(replacement+" saved to this workout on this device. The original exercise and reason are retained in the workout record.");
    }catch(error){status(String(error?.message??error));}
    finally{if(save.isConnected){save.disabled=false;save.textContent="Save exercise change";}}
  });
  const cancel=button("Cancel",()=>form.remove(),true);
  form.append(nameLabel,picker.message,picker.suggestions);
  addSimilarExerciseSuggestions(form,name,{name:movement.name,link:exerciseLink(movement.sourceMovement,movement.name)});
  form.append(el("p","This change updates the saved workout, not just today. Review the retained targets before saving.","muted"),reasonLabel,save,cancel);
  heading.insertAdjacentElement("afterend",form);
  name.focus();
}
function renderEngineExerciseChangeForm(panel,heading,item){
  panel.querySelector(".engine-exercise-change-form")?.remove();
  const form=el("form","","engine-exercise-change-form");
  form.noValidate=true;
  form.append(el("h4","Change exercise"));
  form.append(el("p","The planned exercise and its targets stay in your program. BFIT records the replacement and your reason with the work you log.","muted"));
  const nameLabel=el("label","Replacement exercise name");
  const name=document.createElement("input");
  name.maxLength=120;name.required=true;name.placeholder="e.g. Goblet squat";
  const alternatives=[...new Set(current.program.source?.enginePlan?.sessions?.flatMap(session=>session.movements??[])
    .flatMap(movement=>[movement.name,...(movement.prescription?.stations??[]).map(station=>typeof station==="string"?station:station?.name)])
    .map(value=>String(value??"").trim()).filter(value=>value&&value.toLowerCase()!==(item.originalMovementName??item.movementName).toLowerCase()))].sort((a,b)=>a.localeCompare(b));
  if(alternatives.length){
    const suggestions=document.createElement("datalist");suggestions.id="bfit-engine-exercise-suggestions";
    for(const value of alternatives){const option=el("option");option.value=value;suggestions.append(option);}
    name.setAttribute("list",suggestions.id);form.append(suggestions);
    form.append(el("p","Suggestions from other exercises in this workout. You can also type a different name.","muted"));
  }
  const picker=item.measure==="reps"?attachExerciseLibraryPicker(form,name,{uniqueOnly:true,excludeName:item.movementName}):null;
  const loaded=item.prescribedLoad!=null||Array.isArray(item.prescribedLoadRange);
  let acknowledgement=null;
  if(loaded){
    const note=el("p","The original weight belongs to the planned exercise. Choose a suitable weight for the replacement; BFIT does not convert loads. The existing tracking unit and load basis remain unchanged. If they do not suit the replacement, cancel and choose another exercise.","muted");
    const label=el("label","","timer-option");
    acknowledgement=document.createElement("input");acknowledgement.type="checkbox";acknowledgement.required=true;
    label.append(acknowledgement,document.createTextNode("I reviewed the replacement weight and tracking units."));
    form.append(note,label);
  }
  nameLabel.append(name);
  const reasonLabel=el("label","Why are you changing it? (required)");
  const reason=document.createElement("input");reason.maxLength=240;reason.required=true;reason.placeholder="e.g. No barbell available";
  reasonLabel.append(reason);
  const save=button("Save exercise change",async()=>{
    const replacement=name.value.trim(),why=reason.value.trim();
    if(!replacement){status("Enter the replacement exercise name.");name.focus();return;}
    if(!why){status("Add a short reason so your history keeps the context.");reason.focus();return;}
    if(acknowledgement&&!acknowledgement.checked){status("Review the replacement weight and tracking units before saving.");acknowledgement.focus();return;}
    save.disabled=true;save.textContent="Saving exercise change…";
    try{
      await savePersonalEngineSubstitution(current.engineRun,{
        movementIndex:item.movementIndex,circuitStationIndex:item.circuitStationIndex??null,
        selectedExercise:replacement,reason:why,updatedAt:now()
      });
      const refreshed=await store.read(indexedDB);
      if(refreshed.status==="ready")renderHistory(refreshed.attempts,refreshed.programs);
      renderRunner();focusRunnerNextControl();
      status("Exercise change saved to this device. The original exercise and prescription remain intact, and the replacement will still be there if you leave and resume the workout.");
    }catch(error){status(String(error?.message??error));}
    finally{if(save.isConnected){save.disabled=false;save.textContent="Save exercise change";}}
  });
  const cancel=button("Cancel",()=>form.remove(),true);
  form.append(nameLabel);if(picker){form.append(picker.message,picker.suggestions);addSimilarExerciseSuggestions(form,name,{name:item.movementName,link:exerciseLink(item,item.movementName)});}
  form.append(el("p","This change applies to the remaining work in this attempt only. Review the retained targets before saving.","muted"));
  form.append(reasonLabel,save,cancel);
  heading.insertAdjacentElement("afterend",form);
  name.focus();
}
function priorAttemptsFor(data,program,session){
  return data.attempts.filter(attempt=>attempt.programId===program.id&&attempt.sessionId===session.id&&attempt.status!=="active")
    .sort((a,b)=>String(b.startedAt).localeCompare(String(a.startedAt)));
}
function previousEngineResult(item,attempts){
  for(const attempt of attempts??[]){
    const entry=(attempt.engineEntries??[]).find(candidate=>
      candidate.workIndex===item.workIndex&&candidate.movementIndex===item.movementIndex&&
      candidate.setIndex===item.setIndex&&candidate.measure===item.measure&&candidate.status!=="skipped"&&
      (candidate.context?.movementName??"").trim().toLowerCase()===(item.movementName??"").trim().toLowerCase());
    if(entry)return {attempt,entry};
  }
  return null;
}
function previousNativeSet(movement,setIndex,attempts){
  for(const attempt of attempts??[]){
    const entry=attempt.entries.find(candidate=>candidate.movementId===movement.id&&candidate.setIndex===setIndex);
    if(entry)return {attempt,entry};
  }
  return null;
}
function previousDateLabel(attempt){
  const date=new Date(attempt.startedAt);
  return Number.isNaN(date.getTime())?"Previous session":date.toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"});
}
function formatPreviousEngineActual(actual){
  if(actual&&typeof actual==="object")return Object.entries(actual).map(([key,value])=>
    key+": "+formatEngineQuantity(value)).join(" · ");
  return formatEngineQuantity(actual);
}
// Read-only view of the active run; never advances or writes a training record.
function exerciseLink(source,name){
  const fields=source?.sourceDetails?.additionalFields;
  const link=fields?.bfitLibrarySelection;
  return !source?.substitution&&!fields?.bfitSubstitution&&link?.name===name?link:null;
}
let liveOverviewOpen=false;
function renderLiveOverview({rows,completed,skipped,total,unit,next=[]}){
  const details=el("details","","live-workout-overview");
  details.open=liveOverviewOpen;
  details.append(el("summary","Workout overview · "+completed+"/"+total+" "+unit+" completed"));
  details.addEventListener("toggle",()=>{liveOverviewOpen=details.open;});
  details.append(el("p",completed+" completed · "+skipped+" skipped · "+Math.max(0,total-completed-skipped)+" remaining","muted"));
  const list=el("ol","","live-overview-list");
  for(const row of rows){
    const li=el("li");li.append(el("strong",row.name));
    const state=row.active?"Current":row.completed===row.total?"Completed":row.completed+row.skipped===row.total?"Finished with skips":row.completed||row.skipped?"In progress":"Upcoming";
    li.append(el("p",state+" · "+row.completed+"/"+row.total+" completed"+(row.skipped?" · "+row.skipped+" skipped":""),"muted"));
    if(row.target)li.append(el("p",row.target,"muted"));
    addExerciseReference(li,row.link);
    if(row.original)li.append(el("p","Planned: "+row.original,"muted"));
    list.append(li);
  }
  details.append(list);
  if(next.length){
    details.append(el("h4","Quick Prep — upcoming work"));
    const upcoming=el("ol");
    for(const item of next){const li=el("li",item.text);addExerciseReference(li,item.link);upcoming.append(li);}
    details.append(upcoming);
  }
  return details;
}
function typedLiveOverview(queue,state){
  const rows=new Map(),next=[];
  let completed=0,skipped=0;
  // The execution contract appends one entry per queue item in exact order.
  queue.items.forEach((item,index)=>{
    const entry=state.entries[index],name=entry?.movementName??item.movementName;
    const key=JSON.stringify([item.movementIndex,item.circuitStationIndex??null,name]);
    if(!rows.has(key))rows.set(key,{name,link:exerciseLink(item,name),total:0,completed:0,skipped:0,active:false,original:entry?.substitution?.originalExercise??item.substitution?.originalExercise??null});
    const row=rows.get(key);row.total++;
    if(entry){if(entry.status==="skipped"){row.skipped++;skipped++;}else{row.completed++;completed++;}}
    if(state.status==="active"&&index===state.activeIndex)row.active=true;
    if(state.status==="active"&&index>state.activeIndex&&next.length<3)next.push({link:exerciseLink(item,item.movementName),text:item.movementName+" · "+formatEngineTarget(item)+(item.prescribedLoad?" · "+(item.substitution?"Original load: ":"")+formatEngineQuantity(item.prescribedLoad):"")+(item.circuitRound!=null?" · Round "+item.circuitRound:"")});
  });
  return {rows:[...rows.values()],completed,skipped,total:queue.items.length,unit:"work items",next};
}
function nativeLiveOverview(plan,state){
  const rows=plan.movements.map((movement,index)=>{
    const entries=state.entries.filter(entry=>entry.movementIndex===index),skips=state.skipped.filter(entry=>entry.movementIndex===index);
    const target=movement.target;
    return {name:movement.name,link:exerciseLink(movement.sourceMovement,movement.name),total:target.sets.max,completed:entries.length,skipped:skips.length,active:state.status==="active"&&index===state.activeMovementIndex,target:range(target.reps)+" reps",original:movement.sourceMovement?.sourceDetails?.additionalFields?.bfitSubstitution?.originalExercise??null};
  });
  const next=state.status==="active"?plan.movements.slice(state.activeMovementIndex+1,state.activeMovementIndex+4).map(m=>({link:exerciseLink(m.sourceMovement,m.name),text:m.name+" · "+range(m.target.sets)+" sets × "+range(m.target.reps)+" reps"})):[];
  return {rows,completed:state.entries.length,skipped:state.skipped.length,total:rows.reduce((sum,row)=>sum+row.total,0),unit:"sets",next};
}
function renderEngineRunner(){
  const run=current.engineRun, state=run.state, queue=run.queue;
  const panel=el("section","","panel");
  const runnerHeading=el("h2",current.program.name);runnerHeading.tabIndex=-1;
  panel.append(runnerHeading,el("p",current.session.sourceSessionLabel??("Session "+(current.session.order+1)),"muted"));
  const announcement=el("p",state.status==="active"?"Workout ready.":"Session completed and saved.","sr-only");
  announcement.id="runner-announcement";runnerAnnouncement=announcement;announcement.setAttribute("aria-live","polite");announcement.setAttribute("aria-atomic","true");panel.append(announcement);
  const overview=typedLiveOverview(queue,state),total=overview.total,done=overview.completed;
  const progress=el("div","","session-progress");
  progress.append(el("strong","Workout progress"),el("span",done+" of "+total+" work items completed"+(overview.skipped?" · "+overview.skipped+" skipped":""),"muted"));
  const meter=document.createElement("progress");meter.max=Math.max(1,total);meter.value=done;meter.setAttribute("aria-label","Workout work items completed");
  progress.append(meter);panel.append(progress,renderLiveOverview(overview));
  if(state.status!=="active"){
    panel.append(el("p","Session "+state.status.replaceAll("-"," ")+". Typed results are saved in Personal history."));
    const list=el("ul");
    for(const entry of state.entries){
      const value=entry.status==="skipped"?"Skipped"+(entry.notes?": "+entry.notes:""):entry.actual&&typeof entry.actual==="object"
        ? Object.entries(entry.actual).map(([key,item])=>key+": "+formatEngineQuantity(item)).join(" · ")
        : String(entry.actual??"Completed");
      const context=entry.circuitName?" · "+entry.circuitName+" · Round "+entry.circuitRound+" · Station "+entry.circuitStationNumber:
        entry.protocolSegmentIndex!==null&&entry.protocolSegmentIndex!==undefined?" · Sprint segment "+(entry.protocolSegmentIndex+1)+(entry.repNumber?" · Effort "+entry.repNumber:""):
        entry.repNumber?" · Set "+entry.setNumber+" · Rep "+entry.repNumber:
        entry.setNumber?" · Set "+entry.setNumber:"";
      const substitution=entry.substitution?" · Substituted from "+entry.substitution.originalExercise+" to "+entry.substitution.selectedExercise+" ("+entry.substitution.reason+")":"";
      list.append(el("li",entry.movementName+context+" · "+entry.measure+": "+value+substitution));
    }
    panel.append(list,button("Back to my programs",leaveWorkout,true));
    runner.append(panel);return;
  }
  const item=queue.items[state.activeIndex];
  if(!item){announceRunnerStep(null,"No work items remain.");panel.append(el("p","No work items remain."));runner.append(panel);return;}
  announceRunnerStep(item.movementName,formatEngineTarget(item));
  const movementHeading=el("div","","runner-movement-heading");
  movementHeading.append(el("h3",item.movementName));
  const exerciseOptions=document.createElement("details");
  exerciseOptions.className="exercise-options";
  const exerciseOptionsTrigger=el("summary","⋮");
  exerciseOptionsTrigger.setAttribute("aria-label","Exercise options");
  exerciseOptionsTrigger.title="Exercise options";
  const exerciseOptionsMenu=el("div","","exercise-options-menu");
  exerciseOptionsMenu.append(button("Change exercise",()=>{
    exerciseOptions.open=false;
    renderEngineExerciseChangeForm(panel,movementHeading,item);
  },true));
  addExerciseReference(exerciseOptionsMenu,exerciseLink(item,item.movementName));
  exerciseOptions.append(exerciseOptionsTrigger,exerciseOptionsMenu);
  movementHeading.append(exerciseOptions);
  panel.append(movementHeading);
  if(item.substitution?.originalExercise){
    panel.append(el("p","Substituted from "+item.substitution.originalExercise,"muted"));
    panel.append(el("p","Reason: "+item.substitution.reason,"muted"));
  }
  panel.append(el("p",[item.kind,item.role,item.group?"Group "+item.group:null].filter(Boolean).join(" · "),"muted"));
  if(item.circuitName)panel.append(el("p",item.circuitName+" · Round "+item.circuitRound+" · Station "+item.circuitStationNumber,"muted"));
  else if(item.protocolSegmentIndex!==null&&item.protocolSegmentIndex!==undefined)panel.append(el("p","Sprint segment "+(item.protocolSegmentIndex+1)+" · Effort "+item.repNumber,"muted"));
  else if(item.kind==="sprint")panel.append(el("p","Sprint segment "+(item.setNumber??1)+(item.repNumber?" · Effort "+item.repNumber:""),"muted"));
  else if(item.repNumber!==null&&item.repNumber!==undefined)panel.append(el("p","Set "+item.setNumber+" · Rep "+item.repNumber,"muted"));
  else if(item.setNumber!==null&&item.setNumber!==undefined)panel.append(el("p","Set "+item.setNumber,"muted"));
  panel.append(el("p","Work item "+(state.activeIndex+1)+" of "+total,"muted"));
  panel.append(el("p",formatEngineTarget(item),"target"));
  if(item.sourceSetDetail?.setType)panel.append(el("p","Set type: "+item.sourceSetDetail.setType,"muted"));
  const previous=previousEngineResult(item,run.priorAttempts);
  if(previous){
    const last=el("section","","previous-performance");
    last.append(el("strong","Last time · "+previousDateLabel(previous.attempt)),
      el("p",formatPreviousEngineActual(previous.entry.actual),"previous-performance-value"));
    panel.append(last);
  }
  const keyPrescriptionRows=[
    ["Tempo",item.tempo??item.prescription?.tempo],
    ["Hold",item.hold??item.prescription?.hold],
    ["Intensity",item.intensity??item.prescription?.intensity],
    ["Effort target",item.effort??item.prescription?.effort],
    ["Cadence",item.cadence??item.prescription?.cadence],
    [item.substitution?"Original planned load (not a replacement recommendation)":"Target load",item.prescribedLoad],
    ["Recovery",item.rest]
  ].filter(([,value])=>value!==null&&value!==undefined&&value!=="");
  const additionalPrescriptionRows=[
    ["Protocol",item.prescription?.protocol??item.protocol],
    ["Surface",item.prescription?.surface??item.surface],
    ["Equipment",item.prescription?.equipment??item.equipment],
    ["Implement",item.prescription?.implement??item.implement],
    ["Side",item.prescription?.sideBasis??item.prescription?.side??item.sideBasis],
    ["Landing notes",item.prescription?.landingNotes??item.landingNotes],
    [item.substitution?"Original recorded load range":"Load range",item.prescribedLoadRange],
    ["Load basis",item.loadBasis??item.prescription?.loadBasis],
    ["Coaching notes",item.notes??item.prescription?.notes]
  ].filter(([,value])=>value!==null&&value!==undefined&&value!=="");
  if(keyPrescriptionRows.length||additionalPrescriptionRows.length){
    const details=el("section","","engine-prescription");
    details.append(el("h4","Prescription details"));
    if(keyPrescriptionRows.length){
      const list=el("dl");
      for(const [label,value] of keyPrescriptionRows){
        const term=el("dt",label),description=el("dd",formatEngineQuantity(value));
        list.append(term,description);
      }
      details.append(list);
    }
    if(additionalPrescriptionRows.length){
      const more=document.createElement("details");
      more.className="engine-additional-prescription";
      const summary=el("summary","More coaching details ("+additionalPrescriptionRows.length+")");
      more.append(summary);
      const list=el("dl");
      for(const [label,value] of additionalPrescriptionRows){
        const term=el("dt",label),description=el("dd",formatEngineQuantity(value));
        list.append(term,description);
      }
      more.append(list);details.append(more);
    }
    panel.append(details);
  }
  if(item.cues)panel.append(el("p","Coaching cue: "+item.cues,"muted"));
  if(item.purpose)panel.append(el("p","Purpose: "+item.purpose,"muted"));
  const nextItem=queue.items[state.activeIndex+1];
  if(nextItem){
    const next=el("section","","engine-up-next");
    next.append(el("strong","Up next"),el("p",nextItem.movementName,"engine-up-next-name"));
    const nextContext=nextItem.circuitName
      ? nextItem.circuitName+" · Round "+nextItem.circuitRound+" · Station "+nextItem.circuitStationNumber
      : nextItem.protocolSegmentIndex!==null&&nextItem.protocolSegmentIndex!==undefined
        ? "Sprint segment "+(nextItem.protocolSegmentIndex+1)+(nextItem.repNumber?" · Effort "+nextItem.repNumber:"")
        : nextItem.kind==="sprint" ? "Sprint segment "+(nextItem.setNumber??1)+(nextItem.repNumber?" · Effort "+nextItem.repNumber:"")
        : nextItem.repNumber!==null&&nextItem.repNumber!==undefined
          ? "Set "+nextItem.setNumber+" · Rep "+nextItem.repNumber
          : nextItem.setNumber!==null&&nextItem.setNumber!==undefined ? "Set "+nextItem.setNumber : null;
    if(nextContext)next.append(el("p",nextContext,"muted"));
    const nextType=[nextItem.kind,nextItem.role,nextItem.group?"Group "+nextItem.group:null].filter(Boolean).join(" · ");
    if(nextType)next.append(el("p",nextType,"muted"));
    next.append(el("p",formatEngineTarget(nextItem),"muted"));
    panel.append(next);
  }
  const prescribedRestSeconds=restDurationSeconds(item.rest);
  const displayedRestSeconds=restRemaining()??pendingEngineRecoverySeconds??prescribedRestSeconds;
  if(displayedRestSeconds!==null)panel.append(createRestTimerPanel(displayedRestSeconds,{typed:true,prescribed:prescribedRestSeconds}));
  const fields={};
  const addNumber=(key,label,target=null,unit=null)=>{
    const wrap=el("label",label+(unit?" ("+unit+")":""));
    const discrete=["reps","contacts"].includes(item.measure)&&key==="value";
    const input=document.createElement("input");input.type="number";input.min=discrete?"1":"0";input.step=discrete?"1":"any";input.required=true;input.inputMode=discrete?"numeric":"decimal";input.id="engine-actual-"+key;input.setAttribute("aria-describedby","engine-actual-help");
    if(target!==null&&target!==undefined&&!item.substitution)input.placeholder="Target: "+formatEngineQuantity(target);
    wrap.append(input);panel.append(wrap);fields[key]=input;
  };
  if(item.measure==="distance-and-time"){
    addNumber("distance","Actual distance",item.target.distance,item.target.distance?.unit);
    addNumber("time","Actual time",item.target.time,item.target.time?.unit);
  }else{
    const target=item.measure==="interval"?item.target?.work:item.target;
    addNumber("value","Actual "+({reps:"reps",contacts:"contacts",duration:"duration",distance:"distance",interval:"work"}[item.measure]??item.measure),target,target?.unit??target?.value?.unit);
    if(item.measure==="interval"&&item.target?.recovery!=null)
      addNumber("recovery","Actual recovery",item.target.recovery,item.target.recovery?.unit??item.target.recovery?.value?.unit);
  }
  if(item.prescription?.height!==null&&item.prescription?.height!==undefined)
    addNumber("height","Actual height",item.prescription.height,item.prescription.height?.unit??null);
  if(Number.isFinite(item.prescribedLoad)||(item.prescribedLoad&&Number.isFinite(item.prescribedLoad.value))||Array.isArray(item.prescribedLoadRange)){
    addNumber("load","Actual load",item.prescribedLoad,item.prescribedLoad?.unit??item.prescribedLoadUnit??null);
    if(item.substitution)panel.append(el("p","Record the actual weight using the original tracking basis: "+(item.loadBasis??item.prescription?.loadBasis??"as prescribed")+". Do not copy the original weight unless appropriate.","muted"));
  }
  const actualHelp=el("p",item.substitution?"Enter what you actually completed for the replacement. Original targets are retained for comparison, not recommended replacement targets.":"Enter what you actually completed. The target is a guide, not an automatic entry.","muted");
  actualHelp.id="engine-actual-help";panel.append(actualHelp);
  const effort=document.createElement("input");effort.type="text";effort.maxLength=80;
  const effortLabel=el("label","Effort (optional)");effortLabel.append(effort);panel.append(effortLabel);
  const notes=document.createElement("textarea");notes.maxLength=1000;
  const notesLabel=el("label","Training notes (optional)");notesLabel.append(notes);panel.append(notesLabel);
  const save=button("Save result",async()=>{
    const actual={};
    for(const [key,input] of Object.entries(fields)){
      if(!input.value.trim()||!Number.isFinite(Number(input.value))||Number(input.value)<0){status("Enter a valid actual result before saving.");input.focus();return;}
      if(key==="value"&&["reps","contacts"].includes(item.measure)&&!Number.isSafeInteger(Number(input.value))){
        status(item.measure==="reps"?"Repetitions must be a whole number.":"Contacts must be a whole number.");
        input.focus();return;
      }
      const targetValue=key==="distance"?item.target.distance:key==="time"?item.target.time:
        key==="recovery"?item.target.recovery:key==="height"?item.prescription.height:
        item.measure==="interval"?item.target.work:item.target;
      const unit=targetValue?.unit??targetValue?.value?.unit??null;
      if(key==="distance"||key==="time"||key==="recovery"||key==="height")actual[key]={value:Number(input.value),unit};
      else if(key==="load")actual.load={value:Number(input.value),unit:item.prescribedLoad?.unit??item.prescribedLoadUnit??null};
      else actual.value={value:Number(input.value),unit};
    }
    actual.effort=effort.value.trim()||null;actual.notes=notes.value.trim()||null;
    save.disabled=true;save.textContent="Saving result…";
    try{
      const result=await recordPersonalEngineResult(run,actual,{recordedAt:now()});
      clearRestClock();
      pendingEngineRecoverySeconds=!result.completed&&current?.engineRun?.state?.status==="active"?prescribedRestSeconds:null;
      renderRunner();
      focusRunnerNextControl();
      const recoveryToStart=pendingEngineRecoverySeconds;pendingEngineRecoverySeconds=null;
      if(restPreferences.autoStart&&recoveryToStart!==null)startRestTimer(recoveryToStart);
      const refreshed=await store.read(indexedDB);
      if(refreshed.status==="ready")renderHistory(refreshed.attempts,refreshed.programs);
      status(result.completed?"Workout completed and saved to Personal history.":"Typed result saved to Personal history.");
    }catch(error){status(String(error?.message??error));}
    finally{if(save.isConnected){save.disabled=false;save.textContent="Save result";}}
  });
  for(const input of [...Object.values(fields),effort,notes])input.addEventListener("keydown",event=>{
    if(event.key==="Enter"&&event.target.tagName!=="TEXTAREA"){event.preventDefault();save.click();}
  });
  const skipReasonLabel=el("label","Why are you skipping? (optional)");
  const skipReason=document.createElement("input");skipReason.type="text";skipReason.maxLength=160;
  skipReason.placeholder="e.g. Equipment unavailable";
  skipReasonLabel.append(skipReason);panel.append(skipReasonLabel);
  const skip=button("Skip this work item",async()=>{
    skip.disabled=true;skip.textContent="Saving skip…";
    try{
      const reason=skipReason.value.trim()||"Skipped by user";
      const result=await skipPersonalEngineWorkItem(run,reason,{recordedAt:now()});
      renderRunner();
      focusRunnerNextControl();
      const refreshed=await store.read(indexedDB);
      if(refreshed.status==="ready")renderHistory(refreshed.attempts,refreshed.programs);
      status(result.completed?"Workout finished with skipped work. Skip saved to Personal history.":"Work item skipped and saved to Personal history.");
    }catch(error){status(String(error?.message??error));}
    finally{if(skip.isConnected){skip.disabled=false;skip.textContent="Skip this work item";}}
  },true);
  if(item.target===null||item.target===undefined){
    panel.append(button("Mark completed as written",async()=>{
      try{
        const result=await completePersonalEngineWorkItem(run,"Completed as written",{recordedAt:now()});
        renderRunner();
        focusRunnerNextControl();
        const refreshed=await store.read(indexedDB);
        if(refreshed.status==="ready")renderHistory(refreshed.attempts,refreshed.programs);
        status(result.completed?"Workout completed and saved to Personal history.":"Work item completed and saved to Personal history.");
      }catch(error){status(String(error?.message??error));}
    }));
  }else panel.append(save);
  panel.append(skip,el("p","Your saved work stays on this device. You can resume this session from My Workouts.","muted"),button("Save and leave workout",leaveWorkout,true));
  runner.append(panel);
}
function announceRunnerStep(movementName,target){
  if(!runnerAnnouncement)return;
  runnerAnnouncement.textContent=movementName?movementName+(target?". "+target:""):String(target??"Workout session updated.");
}
function renderRunner(){
  if(current&&quickTool?.isActive())quickTool.stop("Quick timer stopped because a saved workout opened.");
  if(timerActive()&&(current?.engineRun?.state??current?.state)?.status!=="active")clearRestClock();
  runner.replaceChildren();
  runnerAnnouncement=null;
  if(!current){runner.classList.add("hidden");return;}
  runner.classList.remove("hidden");
  if(current.engineRun){renderEngineRunner();return;}
  const panel=el("section","","panel");
  const runnerHeading=el("h2",current.program.name);
  runnerHeading.tabIndex=-1;
  panel.append(runnerHeading,el("p",current.session.sourceSessionLabel??("Session "+(current.session.order+1)),"muted"));
  const announcement=el("p","Workout ready.","sr-only");
  announcement.id="runner-announcement";runnerAnnouncement=announcement;announcement.setAttribute("aria-live","polite");announcement.setAttribute("aria-atomic","true");panel.append(announcement);
  const context=[current.session.sourceContext?.phase? "Phase "+current.session.sourceContext.phase:null,current.session.sourceContext?.week? "Week "+current.session.sourceContext.week:null,current.session.sourceContext?.day??current.session.sourceContext?.date??null].filter(Boolean).join(" · ");
  if(context)panel.append(el("p",context,"muted"));
  const totalSets=current.plan.movements.reduce((sum,item)=>sum+item.target.sets.max,0);
  const overview=nativeLiveOverview(current.plan,current.state),loggedSets=overview.completed;
  const progressWrap=el("div","","session-progress");
  const progressHeading=el("div","","session-progress-heading");
  progressHeading.append(el("strong","Workout progress"),el("span",loggedSets+" of "+totalSets+" sets completed"+(overview.skipped?" · "+overview.skipped+" skipped":""),"muted"));
  const progress=document.createElement("progress");progress.max=Math.max(1,totalSets);progress.value=Math.min(loggedSets,totalSets);progress.setAttribute("aria-label","Workout sets completed");
  progressWrap.append(progressHeading,progress);
  if(current.state.status==="active"){
    progressWrap.append(el("p","Movement "+Math.min(current.state.activeMovementIndex+1,current.plan.movements.length)+" of "+current.plan.movements.length,"muted"));
  }
  panel.append(progressWrap,renderLiveOverview(overview));
  if(current.state.status!=="active"){
    panel.append(el("p",current.state.entries.length+" sets completed · "+current.state.skipped.length+" sets skipped.","muted"));
    const hasUnfinishedWork=current.state.skipped.length>0||(Array.isArray(current.state.remainingMovements)&&current.state.remainingMovements.length>0);
    const completedCleanly=current.state.status==="completed"&&!hasUnfinishedWork;
    const completionMessage=completedCleanly?"Session completed and saved.":"Session saved with skipped or unfinished work. Review what you completed and what remains.";
    announceRunnerStep(null,completionMessage);
    panel.append(el("p",completionMessage));
    const review=el("section","","session-review");
    review.append(el("h3","Session review"));
    const recorded=el("div","","session-review-group");
    recorded.append(el("h4","Completed sets"));
    if(current.state.entries.length){
      const list=el("ul");
      for(const entry of current.state.entries){
        const details=[entry.reps+" reps",entry.load!==undefined?entry.load+" "+entry.loadUnit:null].filter(Boolean).join(" · ");
        const flags=entry.belowTarget?" · below target":entry.aboveTarget?" · above target":"";
        list.append(el("li",entry.movementName+" · Set "+(entry.setIndex+1)+": "+details+flags));
      }
      recorded.append(list);
    }else recorded.append(el("p","No sets were recorded.","muted"));
    review.append(recorded);
    const skipped=el("div","","session-review-group");
    skipped.append(el("h4","Skipped sets"));
    if(current.state.skipped.length){
      const list=el("ul");
      for(const item of current.state.skipped)list.append(el("li",item.movementName+" · Set "+(item.setIndex+1)+": "+item.reason));
      skipped.append(list);
    }else skipped.append(el("p","No sets were skipped.","muted"));
    review.append(skipped);
    if(Array.isArray(current.state.remainingMovements)&&current.state.remainingMovements.length){
      const remaining=el("div","","session-review-group");
      remaining.append(el("h4","Not completed"));
      const list=el("ul");
      for(const name of current.state.remainingMovements)list.append(el("li",name));
      remaining.append(list);
      review.append(remaining);
    }
    panel.append(review);
    panel.append(button("Back to my programs",leaveWorkout,true));
    runner.append(panel);return;
  }
  const movement=current.plan.movements[current.state.activeMovementIndex];
  if(!movement){
    panel.append(el("p","No active movement remains. End the session to save its final status."));
    panel.append(button("Finish session",()=>void endSession(),true));
    runner.append(panel);return;
  }
  const target=movement.target;
  announceRunnerStep(movement.name,"Set "+(current.state.activeSetIndex+1)+" of "+target.sets.max+". Target: "+target.reps.min+(target.reps.max!==target.reps.min?" to "+target.reps.max:"")+" reps.");
  const movementHeading=el("div","","runner-movement-heading");
  movementHeading.append(el("h3",movement.name));
  const exerciseOptions=document.createElement("details");
  exerciseOptions.className="exercise-options";
  const exerciseOptionsTrigger=el("summary","⋮");
  exerciseOptionsTrigger.setAttribute("aria-label","Exercise options");
  exerciseOptionsTrigger.title="Exercise options";
  const exerciseOptionsMenu=el("div","","exercise-options-menu");
  exerciseOptionsMenu.append(button("Change exercise",()=>{
    exerciseOptions.open=false;
    if(current.state.activeSetIndex!==0||current.state.entries.some(entry=>entry.movementIndex===current.state.activeMovementIndex)||current.state.skipped.some(entry=>entry.movementIndex===current.state.activeMovementIndex)){
      status("Change this exercise before logging its first set. Previously recorded sets stay attached to the original exercise.");
      return;
    }
    renderExerciseChangeForm(panel,movementHeading,movement);
  },true));
  addExerciseReference(exerciseOptionsMenu,exerciseLink(movement.sourceMovement,movement.name));
  exerciseOptions.append(exerciseOptionsTrigger,exerciseOptionsMenu);
  movementHeading.append(exerciseOptions);
  panel.append(movementHeading);
  const sourceMovement=movement.sourceMovement??{};
  const savedSourceMovement=current.session.movements?.[current.state.activeMovementIndex]??{};
  const substitution=(sourceMovement.sourceDetails??savedSourceMovement.sourceDetails)?.additionalFields?.bfitSubstitution;
  if(substitution?.originalExercise){
    panel.append(el("p","Substituted from "+substitution.originalExercise,"muted"));
    if(substitution.reason)panel.append(el("p","Reason for change: "+substitution.reason,"muted"));
  }
  if(sourceMovement.group)panel.append(el("p","Program group: "+sourceMovement.group,"muted"));
  if(sourceMovement.role||sourceMovement.kind)panel.append(el("p",[sourceMovement.role,sourceMovement.kind].filter(Boolean).join(" · "),"muted"));
  const nextMovement=current.plan.movements[current.state.activeMovementIndex+1];
  if(nextMovement){
    const preview=el("div","","next-movement");
    preview.append(el("span","Up next","muted"),el("strong",nextMovement.name));
    const nextGroup=nextMovement.sourceMovement?.group;
    if(nextGroup)preview.append(el("span","Program group "+nextGroup,"muted"));
    panel.append(preview);
  }
  panel.append(el("p","Target sets: "+range(target.sets),"muted"));
  panel.append(el("p","Set "+(current.state.activeSetIndex+1)+" of "+target.sets.max,"muted"));
  panel.append(el("p","Target: "+range(target.reps)+" reps","target"));
  const previous=previousNativeSet(current.session.movements[current.state.activeMovementIndex],current.state.activeSetIndex,current.priorAttempts);
  if(previous){
    const parts=[previous.entry.reps+" reps"];
    if(previous.entry.load!==null&&previous.entry.load!==undefined)parts.push(previous.entry.load+" "+previous.entry.loadUnit);
    const last=el("section","","previous-performance");
    last.append(el("strong","Last time · "+previousDateLabel(previous.attempt)),
      el("p",parts.join(" · "),"previous-performance-value"));
    panel.append(last);
  }
  if(target.metric==="loaded-repetitions"){
    panel.append(el("p","Target load: "+target.load.value+" "+target.load.unit+" · "+target.loadBasis+" · "+target.sideBasis,"muted"));
  }
  if(target.rest)panel.append(el("p","Rest: "+target.rest.value+" "+target.rest.unit,"muted"));
  const prescribedRestSeconds=restDurationSeconds(target.rest);
  const displayedRestSeconds=restRemaining()??prescribedRestSeconds;
  if(displayedRestSeconds!==null)panel.append(createRestTimerPanel(displayedRestSeconds,{prescribed:prescribedRestSeconds}));
  if(target.tempo)panel.append(el("p","Tempo: "+target.tempo,"muted"));
  const repsLabel=el("label","Reps completed");
  const reps=document.createElement("input");reps.id="actual-reps";reps.type="number";reps.min="1";reps.step="1";reps.required=true;reps.inputMode="numeric";
  reps.placeholder="Target: "+range(target.reps)+" reps";
  reps.setAttribute("aria-describedby","actual-reps-help");
  repsLabel.append(reps);panel.append(repsLabel);
  const repsHelp=el("p","Enter what you actually completed. The target above is a guide, not an automatic entry.","muted");repsHelp.id="actual-reps-help";
  panel.append(repsHelp);
  let load=null;
  if(target.metric==="loaded-repetitions"){
    const loadLabel=el("label","Actual load ("+target.load.unit+")");
    load=document.createElement("input");load.id="actual-load";load.type="number";load.min="0";load.step="0.1";load.required=true;load.inputMode="decimal";
    load.placeholder="Target: "+target.load.value+" "+target.load.unit;
    loadLabel.append(load);panel.append(loadLabel);
  }
  const save=button("Save set",async()=>{
    const actualReps=Number(reps.value);
    if(!reps.value.trim()||!Number.isSafeInteger(actualReps)||actualReps<1){
      status("Enter the number of reps you completed (a whole number of at least 1) before saving.");
      reps.focus();
      return;
    }
    const actual={reps:actualReps};
    if(load){
      const actualLoad=Number(load.value);
      if(!load.value.trim()||!Number.isFinite(actualLoad)||actualLoad<0){
        status("Enter the actual weight used (0 or more) before saving.");
        load.focus();
        return;
      }
      actual.load=actualLoad;actual.loadUnit=target.load.unit;actual.loadBasis=target.loadBasis;actual.sideBasis=target.sideBasis;
    }
    save.disabled=true;
    save.textContent="Saving set…";
    try{
      const next=recordSet(current.state,current.plan,actual,{recordedAt:now()});
      status("Saving set to this device…");
      const saved=await persistState(next);
      if(saved)focusRunnerNextControl();
      if(saved){clearRestClock();if(restPreferences.autoStart&&prescribedRestSeconds!==null&&current?.state.status==="active")startRestTimer(prescribedRestSeconds);else updateRestDisplay();}
    }catch(error){status(String(error?.message??error));}
    finally{
      if(save.isConnected){save.disabled=false;save.textContent="Save set";}
    }
  });
  for(const input of [reps,load].filter(Boolean)){
    input.addEventListener("keydown",event=>{
      if(event.key==="Enter"){
        event.preventDefault();
        save.click();
      }
    });
  }
  panel.append(save);
  const reasonLabel=el("label","Reason for skipping or finishing early (required)");
  const reason=document.createElement("input");reason.id="skip-reason";reason.maxLength=240;reason.placeholder="e.g. Ran out of time or stopped due to discomfort";
  reasonLabel.append(reason);panel.append(reasonLabel);
  const skip=button("Skip this set",async()=>{
    if(!reason.value.trim()){status("Enter a reason before skipping a set.");reason.focus();return;}
    await runRunnerAction(skip,"Skipping set…",()=>skipCurrentSet(current.state,current.plan,reason.value,{recordedAt:now()}));
  },true);
  panel.append(skip);
  const finishMovement=button("Finish this movement",async()=>{
    if(!reason.value.trim()){status("Enter a reason before finishing a movement early.");reason.focus();return;}
    await runRunnerAction(finishMovement,"Finishing movement…",()=>finishCurrentMovement(current.state,current.plan,reason.value,{recordedAt:now()}));
  },true);
  panel.append(finishMovement);
  const endEarly=document.createElement("details");
  endEarly.className="end-session-confirmation";
  const endEarlySummary=el("summary","End session early");
  endEarly.append(endEarlySummary);
  endEarly.append(el("p","Your completed sets and skipped-set reasons will stay in your workout history. Any remaining work will be marked incomplete. You cannot resume this attempt after ending it.","muted"));
  endEarly.append(button("End session and save incomplete work",event=>void endSession(event.currentTarget),true));
  panel.append(endEarly);
  panel.append(el("p","Your saved work stays on this device. You can resume this session from My Workouts.","muted"),button("Save and leave workout",leaveWorkout,true));
  runner.append(panel);
}
async function runRunnerAction(control,pendingLabel,makeNext){
  if(!current||control.disabled)return;
  const originalLabel=control.textContent;
  control.disabled=true;
  control.textContent=pendingLabel;
  try{
    const next=makeNext();
    status("Saving workout update to this device…");
    await persistState(next);
  }catch(error){status(String(error?.message??error));}
  finally{
    if(control.isConnected){control.disabled=false;control.textContent=originalLabel;}
  }
}
async function endSession(control=null){
  if(!current||current.state.status!=="active"||control?.disabled)return;
  const originalLabel=control?.textContent;
  if(control){control.disabled=true;control.textContent="Ending session…";}
  try{
    const next=finishSessionRun(current.state,current.plan,now());
    status("Saving unfinished work to this device…");
    await persistState(next);
  }catch(error){status(String(error?.message??error));}
  finally{
    if(control?.isConnected){control.disabled=false;control.textContent=originalLabel;}
  }
}
function updateMixedControls(){
  const mixed=manualType.value==="mixed";
  manualMixedControls.classList.toggle("hidden",!mixed);
  manualMixedGroup.disabled=!mixed;
}
updateMixedControls();
addManualMovement();
manualType.addEventListener("change",()=>{
  updateMixedControls();
  for(const row of manualMovements.children){const controls=manualControls.get(row);if(!controls?.isDirty())controls?.setDefault();}
  status("Workout type sets the starting tracking method for new exercises. Existing entered items are unchanged.");
});
manualMixedGroup.addEventListener("change",()=>{
  if(manualType.value!=="mixed")return;
  const controls=manualControls.get(manualMovements.lastElementChild);
  if(controls&&!controls.isDirty())controls.setDefault();
  status("New exercises will start with "+manualMixedGroup.selectedOptions[0].textContent+" tracking. Existing entered items are unchanged.");
});
addManualMovementButton.addEventListener("click",addManualMovement);
manualReviewButton.addEventListener("click",openManualOrganizer);
manualOrganizerBack.addEventListener("click",()=>closeManualOrganizer());
manualOrganizerSave.addEventListener("click",()=>void saveManualWorkoutRecord());
saveManualWorkout.addEventListener("click",()=>{if(manualGroups.length||manualSetOverrides.size)openManualOrganizer();else void saveManualWorkoutRecord();});
quickTool=mountQuickTimer(document.querySelector("#quick-timer-content"),{
 canStart:()=>!current&&!timerActive(),onCue:playTimerCue,enableAudio:enableTimerAudio,
 getPreferences:()=>restPreferences,setPreferences:p=>{saveTimerPreferences(p);if(activeRestTimer)activeRestTimer={...activeRestTimer,preferences:p};void syncWakeLock();},
 onClock:state=>{quickClock=state;void syncWakeLock();}
});
void loadLibrary();
