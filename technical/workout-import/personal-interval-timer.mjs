// Local timer state machine. Caller supplies a monotonic-in-session timestamp.
// Never logs exercise performance, starts a workout or requests device permission.
const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const fail=message=>{throw Error(message);};
export const TIMER_DEFAULTS=Object.freeze({sound:false,volume:"normal",vibration:false,halfway:false,finalCountdown:false,autoStart:true,keepAwake:false});
// Normalize user preferences without requesting audio, vibration or wake-lock permissions.
export function timerPreferences(value={}){
 const p={...TIMER_DEFAULTS};
 for(const key of ["sound","vibration","halfway","finalCountdown","autoStart","keepAwake"])if(typeof value?.[key]==="boolean")p[key]=value[key];
 if(["quiet","normal","high"].includes(value?.volume))p.volume=value.volume;
 return p;
}
// Bound both individual whole-second segments and total elapsed time; these are timer representation limits, not training dosage advice.
function validateSegments(segments){
 if(!Array.isArray(segments)||segments.length<1||segments.length>203)fail("Choose 1–203 timed segments.");
 let total=0;
 const result=segments.map(s=>{
  if(!s||typeof s.label!=="string"||!s.label.trim()||s.label.length>120||/[\u0000-\u001f\u007f]/.test(s.label)||!integer(s.seconds,1,86400))fail("Each segment needs a name and positive whole-second duration.");
  total+=s.seconds;
  return {label:s.label.trim(),seconds:s.seconds,kind:["work","rest","easy","faster","walk","warmup","cooldown"].includes(s.kind)?s.kind:"work"};
 });
 if(total>86400)fail("Total timer duration exceeds 24 hours.");
 return result;
}
const timestamp=t=>{if(!integer(t,0,Number.MAX_SAFE_INTEGER-86400000))fail("Invalid timer clock.");return t;};
const copy=s=>({...s,flags:[...s.flags]});
const result=(state,cues=[])=>({state,cues});
const deadline=(s)=>s.startedAt+s.durationMs;
// The realized timeline is retained in state. The clock is supplied in milliseconds while segment targets are in seconds.
export function createIntervalTimer(segments,now,{preferences={},mode="circuit"}={}){
 const list=validateSegments(segments);timestamp(now);
 if(!["rest","circuit","running","countdown"].includes(mode))fail("Invalid timer mode.");
 return {version:1,mode,segments:list,index:0,status:"running",startedAt:now,durationMs:list[0].seconds*1000,remainingMs:null,lastNow:now,flags:[],preferences:timerPreferences(preferences)};
}
// Use the latest observed clock value so rollback cannot increase remaining time; round up only for display.
export function timerRemaining(state,now){
 timestamp(now);
 if(state.status==="paused")return Math.ceil(state.remainingMs/1000);
 if(state.status!=="running")return 0;
 return Math.max(0,Math.ceil((deadline(state)-Math.max(now,state.lastNow))/1000));
}
// Advance from a supplied boundary and reset cue flags for the next segment; a finished timeline does not record completed exercise.
function advance(s,at){
 if(s.index===s.segments.length-1)return {...s,status:"finished",lastNow:at,remainingMs:0};
 const index=s.index+1;
 return {...s,index,startedAt:at,durationMs:s.segments[index].seconds*1000,remainingMs:null,flags:[]};
}
export function tickIntervalTimer(state,now,{audible=true}={}){
 timestamp(now);
 const s=copy(state),t=Math.max(now,s.lastNow);
 if(s.status!=="running")return result({...s,lastNow:t});
 const previous=s.lastNow;
 let next=s,transitions=0,finalBoundary=null;
 // Use original deadlines; background throttling does not stretch the workout.
 while(next.status==="running"&&deadline(next)<=t){
  finalBoundary=deadline(next);next=advance(next,finalBoundary);transitions++;
 }
 next.lastNow=t;
 // Suppress old/multiple alerts on returning from suspension. One current cue
 // at most, and only if the boundary was crossed within the freshness window.
 if(transitions){
  const cues=audible&&t-finalBoundary<=1250?[{type:next.status==="finished"?"finish":"switch",kind:next.status==="finished"?null:next.segments[next.index].kind}]:[];
  return result(next,cues);
 }
 // Cue thresholds are optional and suppressed for very short intervals.
 const thresholds=[];
 if(next.preferences.halfway&&next.durationMs>=4000)thresholds.push(["halfway",next.startedAt+next.durationMs/2]);
 if(next.preferences.finalCountdown&&next.durationMs>=4000)for(const seconds of [3,2,1])thresholds.push(["count-"+seconds,deadline(next)-seconds*1000]);
 const cues=[];
 for(const [name,at] of thresholds){
  // Record crossed thresholds even when audio is suppressed so a resumed timer cannot replay old cues.
  if(next.flags.includes(name)||t<at)continue;
  next.flags.push(name);
  if(audible&&previous<=at&&t-at<=750)cues.push({type:name});
 }
 // Coincident halfway and countdown cues resolve to one countdown cue.
 return result(next,cues.slice(-1));
}
export function controlIntervalTimer(state,action,now){
 timestamp(now);
 // Reconcile without playing delayed audio before a user action.
 let s=tickIntervalTimer(state,now,{audible:false}).state;
 const t=s.lastNow;
 if(action==="restart")return result(createIntervalTimer(s.segments,t,{mode:s.mode,preferences:s.preferences}));
 if(action==="stop")return result({...s,status:"stopped",remainingMs:0});
 if(action==="pause"&&s.status==="running")return result({...s,status:"paused",remainingMs:Math.max(0,deadline(s)-t)});
 // Rebase the active segment on the current clock while preserving elapsed work before the pause.
 if(action==="resume"&&s.status==="paused")return result({...s,status:"running",startedAt:t-(s.durationMs-s.remainingMs),remainingMs:null});
 // A user-directed skip changes timer position only; a paused timeline must remain paused.
 if(action==="skip"&&["running","paused"].includes(s.status)){
  const next=advance(s,t);
  if(next.status==="paused")next.remainingMs=next.durationMs;
  return result(next);
 }
 if((action==="add15"||action==="subtract15")&&["running","paused"].includes(s.status)){
  const remaining=s.status==="paused"?s.remainingMs:Math.max(0,deadline(s)-t);
  // Bound adjustments to the current segment and keep at least one second on subtraction when feasible; never extend a nearly finished timer by subtracting.
  const delta=action==="add15"?Math.min(15000,86400000-s.durationMs):Math.min(0,Math.max(-15000,1000-remaining));
  if(delta===0)return result(s);
  s.durationMs+=delta;
  if(s.status==="paused")s.remainingMs+=delta;
  // Once a halfway/countdown cue has played, adjusting rest does not replay it.
  return tickIntervalTimer(s,t,{audible:false});
 }
 return result(s);
}
// Only explicitly timed running segments can drive this timer; distance completion belongs to the manual recording path.
export function timerFromRunningTimeline(plan,now,preferences={}){
 if(!plan||!Array.isArray(plan.segments)||plan.segments.some(s=>s.target?.unit!=="s"))fail("Distance-based efforts require manual completion; no estimated duration.");
 const segments=plan.segments.map(s=>({label:s.label,seconds:s.target.value,kind:s.section==="warmup"?"warmup":s.section==="cooldown"?"cooldown":s.effort==="faster"?"faster":s.effort==="easy"?"easy":s.effort==="walk"?"walk":"work"}));
 return createIntervalTimer(segments,now,{mode:"running",preferences});
}

// Expand each station independently with optional transition, between-round and preparation/cooldown phases.
export function buildCircuitTimerSegments({stations,rounds,prepSeconds=0,transitionSeconds=0,roundRestSeconds=0,cooldownSeconds=0}={}){
 if(!Array.isArray(stations)||stations.length<1||stations.length>30||!integer(rounds,1,100)||![prepSeconds,transitionSeconds,roundRestSeconds,cooldownSeconds].every(v=>integer(v,0,86400)))fail("Review stations, rounds and recovery durations.");
 const work=validateSegments(stations.map(s=>({...s,kind:"work"}))),segments=[];
 const add=(label,seconds,kind)=>{if(seconds>0)segments.push({label,seconds,kind});};
 add("Prepare",prepSeconds,"warmup");
 for(let round=1;round<=rounds;round++){
  for(let i=0;i<work.length;i++){segments.push({...work[i]});if(i<work.length-1)add("Transition",transitionSeconds,"rest");}
  // Between-round recovery is inserted only between rounds, not after the final work station.
  if(round<rounds)add("Between rounds",roundRestSeconds,"rest");
  if(segments.length>203)fail("Choose fewer stations or rounds (203 timed segments maximum).");
 }
 add("Cool-down",cooldownSeconds,"cooldown");
 return validateSegments(segments);
}

// Restore only a validated standalone timer. Reconcile missed deadlines silently,
// never autoplay audio or acquire a wake lock until the user resumes.
export function recoverQuickTimer(snapshot,now,preferences={}){
 const s=snapshot?.timer;
 if(s?.version!==1||!["countdown","running","circuit"].includes(s.mode)||
    !["paused","running"].includes(s.status)||typeof snapshot.surprise!=="boolean"||
    (snapshot.surprise&&s.mode!=="running"))fail("Invalid timer checkpoint.");
 // Validate the original realized timeline again before admitting checkpoint-specific mutable state.
 const base=createIntervalTimer(s.segments,now,{mode:s.mode,preferences});
 if(!integer(s.index,0,base.segments.length-1)||!integer(s.lastNow,0,now)||
    !integer(s.startedAt,0,s.lastNow)||!integer(s.durationMs,1,86400000)||
    (s.status==="paused"?!integer(s.remainingMs,1,s.durationMs):s.remainingMs!==null)||
    !Array.isArray(s.flags)||s.flags.length>4||s.flags.some(f=>!["halfway","count-1","count-2","count-3"].includes(f))||
    s.segments.some((segment,i)=>segment.kind!==base.segments[i].kind))fail("Invalid timer checkpoint.");
 const {index,status,startedAt,lastNow,durationMs,remainingMs,flags}=s;
 // Silently reconcile elapsed deadlines and restore as paused; a finished checkpoint has nothing to resume.
 const state=controlIntervalTimer({...base,index,status,startedAt,lastNow,durationMs,remainingMs,flags},"pause",now).state;
 return state.status==="paused"?{timer:state,surprise:snapshot.surprise}:null;
}
