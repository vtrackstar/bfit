// Synthetic guidance only. No training credit, network, storage or medical authorization.
const MAX=86400000;
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const validId=s=>typeof s==="string"&&/^fixture-[a-z0-9-]{1,90}$/.test(s);
const clone=x=>JSON.parse(JSON.stringify(x));
export function createTimer(identity,phases){
 if(!identity||!["tenant","subject","device","packet","session","line","timer"].every(k=>validId(identity[k]))||identity.epoch!==1||!integer(identity.bout)||identity.bout<1)throw Error("identity");
 if(!Array.isArray(phases)||!phases.length||phases.length>100||phases.some(p=>!p||!["elapsed","work","rest"].includes(p.kind)||(p.kind==="elapsed"?p.ms!==null:!integer(p.ms)||p.ms===0||p.ms>MAX)))throw Error("phases");
 return {format:1,identity:clone(identity),phases:clone(phases),index:0,revision:0,status:"idle",elapsed:0,anchor:null};
}
export function viewTimer(t,now){
 if(t.format!==1||!integer(now)||!integer(t.elapsed)||!t.phases[t.index])throw Error("state");
 const delta=t.status==="running"?now-t.anchor:0;
 if(!integer(delta)||delta>MAX||t.elapsed+delta>MAX)return {status:"clock-review",elapsed:t.elapsed,remaining:null};
 const phase=t.phases[t.index],elapsed=t.elapsed+delta;
 return {status:t.status==="running"&&phase.ms!==null&&elapsed>=phase.ms?"expired":t.status,elapsed,remaining:phase.ms===null?null:Math.max(0,phase.ms-elapsed)};
}
export function transitionTimer(t,{type,revision,now}){
 if(t.format!==1||revision!==t.revision||!integer(now))throw Error("revision or clock");
 const v=viewTimer(t,now),n=clone(t);
 const change=(status,elapsed,anchor)=>Object.assign(n,{status,elapsed,anchor});
 if(type==="reset"){n.index=0;change("idle",0,null);}
 else if(type==="start"&&t.status==="idle")change("running",0,now);
 else if(type==="resume"&&t.status==="paused"&&(t.phases[t.index].ms===null||t.elapsed<t.phases[t.index].ms))change("running",t.elapsed,now);
 else if(type==="pause"&&t.status==="running"&&v.status==="running")change("paused",v.elapsed,null);
 else if(type==="hold"&&t.status==="running"&&v.status==="clock-review")change("clock-review",t.elapsed,null);
 else if(type==="review"&&t.status==="clock-review")change("paused",t.elapsed,null);
 else if(type==="next"&&v.status==="expired"&&t.index+1<t.phases.length){n.index++;change("idle",0,null);}
 else if(type==="finish"&&v.status==="expired"&&t.index===t.phases.length-1)change("finished",v.elapsed,null);
 else throw Error("invalid transition");
 n.revision++;return n;
}
