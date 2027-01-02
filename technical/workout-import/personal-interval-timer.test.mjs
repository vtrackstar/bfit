import {recoverQuickTimer,createIntervalTimer,tickIntervalTimer,controlIntervalTimer,timerRemaining,timerPreferences,timerFromRunningTimeline,buildCircuitTimerSegments} from "./personal-interval-timer.mjs";
import {buildRunningSession} from "./running-session-planner.mjs";
export function personalIntervalTimerTests(){
 const tests=[],check=(name,fn)=>{try{tests.push({name,pass:!!fn()});}catch(e){tests.push({name,pass:false,error:String(e?.message??e)});}};
 // Use a deterministic caller-controlled millisecond clock so cue and remaining-time assertions do not depend on scheduling latency.
 const rest=()=>createIntervalTimer([{label:"Rest",seconds:30,kind:"rest"}],1000,{mode:"rest",preferences:{halfway:true,finalCountdown:true}});
 // Repeated ticks after the same threshold must not generate duplicate cues.
 check("deadline countdown and exactly-once halfway cue",()=>{let x=tickIntervalTimer(rest(),16000);return timerRemaining(x.state,16000)===15&&x.cues[0]?.type==="halfway"&&tickIntervalTimer(x.state,16250).cues.length===0;});
 check("three final countdown cues and single finish",()=>{let s=rest(),out=[];for(const now of [28000,28250,29000,30000,31000,31250]){const x=tickIntervalTimer(s,now);s=x.state;out.push(...x.cues.map(c=>c.type));}return out.join(",")==="count-3,count-2,count-1,finish"&&s.status==="finished";});
 check("pause and resume preserve remaining time, not wall time",()=>{let s=controlIntervalTimer(rest(),"pause",11000).state;s=controlIntervalTimer(s,"resume",61000).state;return timerRemaining(s,61000)===20&&tickIntervalTimer(s,81000).state.status==="finished";});
 check("adjust rest and never replay halfway",()=>{let s=tickIntervalTimer(rest(),16000).state;s=controlIntervalTimer(s,"add15",16000).state;return timerRemaining(s,16000)===30&&tickIntervalTimer(s,24000).cues.length===0&&controlIntervalTimer(s,"subtract15",24000).state.durationMs===30000;});
 check("short timers do not emit halfway or countdown bursts",()=>{const s=createIntervalTimer([{label:"Short",seconds:2}],0,{preferences:{halfway:true,finalCountdown:true}});return tickIntervalTimer(s,1000).cues.length===0&&tickIntervalTimer(s,2000).cues[0]?.type==="finish";});
 // A clock moving backwards cannot extend the active segment.
 check("clock rollback never increases remaining time",()=>{const s=tickIntervalTimer(rest(),11000).state;return timerRemaining(s,5000)===20&&tickIntervalTimer(s,5000).state.lastNow===11000;});
 // Background suspension must preserve original deadlines and suppress stale cues rather than replaying missed alerts.
 check("late resume skips stale cues and preserves circuit deadlines",()=>{const s=createIntervalTimer([{label:"A",seconds:10},{label:"Recovery",seconds:5,kind:"rest"},{label:"B",seconds:10}],0);const x=tickIntervalTimer(s,18000);return x.state.index===2&&timerRemaining(x.state,18000)===7&&x.cues.length===0&&tickIntervalTimer(x.state,30000).state.status==="finished";});
 check("skip, stop and restart are explicit and do not log work",()=>{let s=createIntervalTimer([{label:"A",seconds:10},{label:"B",seconds:5}],0);s=controlIntervalTimer(s,"skip",2000).state;if(s.index!==1||timerRemaining(s,2000)!==5)return false;s=controlIntervalTimer(s,"stop",3000).state;return s.status==="stopped"&&controlIntervalTimer(s,"restart",4000).state.index===0;});
 check("serialized active timeline restores exact remaining interval",()=>{const s=tickIntervalTimer(rest(),17000).state;const restored=JSON.parse(JSON.stringify(s));return JSON.stringify(tickIntervalTimer(restored,18000))===JSON.stringify(tickIntervalTimer(s,18000));});
 check("fartlek uses one realized schedule and exact duration",()=>{const plan=buildRunningSession({warmup:{value:60,unit:"s"},main:{mode:"random-fartlek",totalSeconds:140,easySeconds:[60,60],fastSeconds:[20,20]},cooldown:{value:30,unit:"s"}},()=>0);const s=timerFromRunningTimeline(plan,0);return s.segments.map(x=>x.kind).join(",")==="warmup,easy,faster,easy,cooldown"&&tickIntervalTimer(s,230000).state.status==="finished";});
 // A distance target is not a time target; no guessed pace may enter the timer contract.
 check("distance-based running is never converted into guessed seconds",()=>{try{timerFromRunningTimeline(buildRunningSession({main:{mode:"continuous",target:{value:5,unit:"km"}}}),0);return false;}catch{return true;}});
 check("unsupported preferences normalize to safe defaults",()=>{const p=timerPreferences({sound:"yes",volume:"maximum",vibration:true,halfway:true});return !p.sound&&p.volume==="normal"&&p.vibration&&p.halfway;});
 // Verify the ordered phase semantics and exact duration, including separate transition and between-round rest.
 check("circuit repeats individual station durations with separate transition and round recovery",()=>{const s=buildCircuitTimerSegments({stations:[{label:"A",seconds:10},{label:"B",seconds:20}],rounds:2,prepSeconds:5,transitionSeconds:3,roundRestSeconds:8,cooldownSeconds:4});return s.map(x=>x.label).join(",")==="Prepare,A,Transition,B,Between rounds,A,Transition,B,Cool-down"&&s.reduce((sum,x)=>sum+x.seconds,0)===83;});
 check("zero optional rest creates no empty or final recovery interval",()=>buildCircuitTimerSegments({stations:[{label:"A",seconds:10}],rounds:2}).map(x=>x.label).join(",")==="A,A");
 check("circuit limits reject invalid station duration and excess segments",()=>[{stations:[{label:"A",seconds:0}],rounds:1},{stations:Array.from({length:30},()=>({label:"A",seconds:1})),rounds:100}].every(input=>{try{buildCircuitTimerSegments(input);return false;}catch{return true;}}));
 check("subtract near finish cannot add time",()=>controlIntervalTimer(createIntervalTimer([{label:"A",seconds:5}],0),"subtract15",4500).state.durationMs===5000);
 check("paused skip retains pause and exact reviewed timeline",()=>{
  const initial=createIntervalTimer([{label:"Easy",seconds:30},{label:"Fast",seconds:20}],0);
  const paused=controlIntervalTimer(initial,"pause",4000).state;
  const skipped=controlIntervalTimer(paused,"skip",8000).state;
  const longer=controlIntervalTimer(skipped,"add15",9000).state;
  const restart=controlIntervalTimer(longer,"restart",10000).state;
  return skipped.status==="paused"&&timerRemaining(skipped,9000)===20&&timerRemaining(longer,10000)===35&&restart.index===0&&JSON.stringify(initial.segments)===JSON.stringify(restart.segments);
 });
 // Recovery must retain the same realized randomized schedule rather than sample a new one, and must wait for explicit resume.
 check("reload keeps the realized surprise timeline, catches up silently and waits for resume",()=>{
  const timer=timerFromRunningTimeline(buildRunningSession({main:{mode:"random-fartlek",totalSeconds:140,easySeconds:[60,60],fastSeconds:[20,20]}},()=>0),0);
  const saved=JSON.parse(JSON.stringify({timer,surprise:true}));
  const r=recoverQuickTimer(saved,65000);
  return r.surprise&&r.timer.index===1&&r.timer.status==="paused"&&timerRemaining(r.timer,80000)===15&&JSON.stringify(r.timer.segments)===JSON.stringify(timer.segments)&&recoverQuickTimer(saved,140000)===null;
 });
 check("paused checkpoint survives elapsed time and rejects invalid indices, clocks and durations",()=>{
  const timer=controlIntervalTimer(createIntervalTimer([{label:"A",seconds:30}],0),"pause",3000).state;
  const restore=patch=>recoverQuickTimer({timer:{...timer,...patch},surprise:false},100000);
  return restore({}).timer.remainingMs===27000&&[{index:1},{durationMs:-1},{lastNow:100001},{remainingMs:32000},{flags:["unknown"]}].every(x=>{try{restore(x);return false;}catch{return true;}});
 });
 return tests;
}
