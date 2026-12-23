import {buildRunningSession,generateFartlek} from "./running-session-planner.mjs";
const rejects=fn=>{try{fn();return false;}catch{return true;}};
const randomFor=seed=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
export function runningSessionPlannerTests(){
 const spec={totalSeconds:1200,easySeconds:[60,120],fastSeconds:[20,60],maxFastSeconds:360};
 const valid=s=>s.totalSeconds===1200&&s.segments[0].effort==="easy"&&s.segments.at(-1).effort==="easy"&&s.segments.reduce((a,x)=>a+x.target.value,0)===1200&&s.segments.every((x,i)=>x.effort===(i%2?"faster":"easy")&&x.target.unit==="s"&&x.target.value>=(i%2?20:60)&&x.target.value<=(i%2?60:120))&&s.fastSeconds===s.segments.filter(x=>x.effort==="faster").reduce((a,x)=>a+x.target.value,0)&&s.fastSeconds<=360;
 const samples=Array.from({length:200},(_,i)=>generateFartlek(spec,randomFor(i+1)));
 const t=value=>({value,unit:"s"});
 const build=main=>buildRunningSession({warmup:t(600),main,cooldown:t(300)},randomFor(42));
 const continuous=build({mode:"continuous",target:t(1200)});
 const runwalk=build({mode:"run-walk",rounds:3,work:t(120),recovery:t(60)});
 const circuit=build({mode:"custom-circuit",rounds:2,stations:[{label:"Jog",target:t(60)},{label:"Walk",target:t(30)},{label:"Faster",target:t(15)}]});
 const fartlek=build({mode:"random-fartlek",...spec});
 const mixed=buildRunningSession({main:{mode:"continuous",target:{value:5,unit:"km"}},cooldown:t(300)});
 return [
 ["200 generated schedules respect exact duration, bounds, alternation and cap",samples.every(valid)],
 ["random draws yield varied schedules; same source is reproducible",new Set(samples.map(x=>JSON.stringify(x.segments))).size>1&&JSON.stringify(generateFartlek(spec,randomFor(42)))===JSON.stringify(generateFartlek(spec,randomFor(42)))],
 ["exact tight bounds need no truncation",generateFartlek({totalSeconds:140,easySeconds:[60,60],fastSeconds:[20,20]},()=>0).segments.map(s=>s.target.value).join(",")==="60,20,60"],
 ["impossible bounds and invalid inputs rejected",[{...spec,totalSeconds:50},{...spec,maxFastSeconds:1},{...spec,easySeconds:[120,60]},{...spec,fastSeconds:[0,60]},{...spec,totalSeconds:12.5}].every(s=>rejects(()=>generateFartlek(s)))],
 ["continuous run is one main effort with optional warm and cool",continuous.totalSeconds===2100&&continuous.segments.map(s=>s.section).join(",")==="warmup,main,cooldown"],
 ["run walk repeats, no unintended final recovery",runwalk.totalSeconds===1380&&runwalk.segments.filter(s=>s.section==="main").map(s=>s.label).join(",")==="Run,Walk,Run,Walk,Run"],
 ["custom circuit retains order and rounds",circuit.totalSeconds===1110&&circuit.segments.filter(s=>s.section==="main").map(s=>s.label).join(",")==="Jog,Walk,Faster,Jog,Walk,Faster"],
 ["fartlek boundaries preserve warm-up and cool-down, no execution authorization",fartlek.totalSeconds===2100&&fartlek.mainFastSeconds<=360&&fartlek.segments[0].section==="warmup"&&fartlek.segments.at(-1).section==="cooldown"&&!fartlek.saveAuthorized&&!fartlek.executionAuthorized],
 ["distance effort has no fabricated duration",mixed.totalSeconds===null&&mixed.knownTimeSeconds===300&&mixed.segments[0].target.unit==="km"],
 ["invalid circuit and unsupported targets rejected",rejects(()=>build({mode:"custom-circuit",rounds:0,stations:[]}))&&rejects(()=>build({mode:"continuous",target:{value:5,unit:"pace"}}))]
 ].map(([name,pass])=>({name,pass}));
}
