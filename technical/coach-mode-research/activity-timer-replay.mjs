// Research-only deterministic group-timer event replay; not a running clock, actual athlete observation, storage or sync authority.
function replayActivity(input,compile){
 const hold=reason=>({status:"HOLD",reason,authority:"none",writeAuthorized:false});
 const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
 try{
 if(!exact(input,["plan","events"])||!Array.isArray(input.events)||input.events.length>20000)return hold("bounded event history required");
 const plan=compile(input.plan);if(plan.status!=="REVIEW_REQUIRED")return hold("invalid plan");
 const steps=plan.steps,records=[];let index=0,phase="ready",last=null,active=0,target=steps[0].plannedSeconds,sessionStart=null,sessionEnd=null;
 for(let n=0;n<input.events.length;n++){
  const e=input.events[n];
  if(!exact(e,["seq","revision","stepId","atSeconds","action","extensionSeconds"])||e.seq!==n+1||e.revision!==plan.revision||!Number.isSafeInteger(e.atSeconds)||e.atSeconds<0||e.atSeconds>86400||last!==null&&e.atSeconds<last||phase==="ended"||!steps[index]||e.stepId!==steps[index].stepId||!["start","pause","resume","extend","finish","skip","end"].includes(e.action)||e.action!=="extend"&&e.extensionSeconds!==null)return hold("stale or invalid timer event");
  if(phase==="running")active+=e.atSeconds-last;
  if(e.action==="start"){
   if(phase!=="ready")return hold("start state");
   phase="running";if(sessionStart===null)sessionStart=e.atSeconds;
  }else if(e.action==="pause"){
   if(phase!=="running")return hold("pause state");phase="paused";
  }else if(e.action==="resume"){
   if(phase!=="paused")return hold("resume state");phase="running";
  }else if(e.action==="extend"){
   if(!["running","paused"].includes(phase)||target===null||!Number.isSafeInteger(e.extensionSeconds)||e.extensionSeconds<1||target+e.extensionSeconds>7200)return hold("invalid extension");
   target+=e.extensionSeconds;
  }else{
   if(e.action==="finish"&&phase==="ready")return hold("unstarted step cannot finish");
   if(e.action==="end"&&sessionStart===null)return hold("unstarted session cannot end");
   const status=e.action==="finish"?"finished":e.action==="skip"?"skipped":"ended-early";
   records.push({stepId:e.stepId,kind:steps[index].kind,originalPlannedSeconds:steps[index].plannedSeconds,revisedTargetSeconds:target,groupTimerActiveSeconds:phase==="ready"?null:active,status});
   if(e.action==="end"||index===steps.length-1){phase="ended";sessionEnd=e.atSeconds;index=steps.length;}
   else{index++;phase="ready";active=0;target=steps[index].plannedSeconds;}
  }
  last=e.atSeconds;
 }
 const known=records.filter(x=>x.groupTimerActiveSeconds!==null);
 const current=phase==="ended"?null:{stepId:steps[index].stepId,kind:steps[index].kind,phase,originalPlannedSeconds:steps[index].plannedSeconds,revisedTargetSeconds:target,activeSecondsAsOfLastEvent:phase==="ready"?null:active};
 return {status:"REVIEW_REQUIRED",authority:"none",sessionId:plan.sessionId,revision:plan.revision,phase,records,current,unvisitedSteps:Math.max(0,steps.length-records.length-(current?1:0)),knownClosedGroupTimerSeconds:known.length?known.reduce((n,x)=>n+x.groupTimerActiveSeconds,0):null,sessionElapsedSeconds:sessionStart!==null&&sessionEnd!==null?sessionEnd-sessionStart:null,individualParticipationSeconds:null,actualWorkload:null,writeAuthorized:false};
 }catch{return hold("invalid timer history")}
}
function replayTests(compile){
 const block=(id,seconds)=>({id:"fixture-"+id,kind:"activity",label:"Game",seconds,objectives:["fixture-agility"],instructions:"Follow coach instructions."});
 const plan={sessionId:"fixture-session",revision:3,blocks:[block("a",60),block("b",null),block("c",30)]};
 const e=(seq,step,atSeconds,action,extensionSeconds=null,revision=3)=>({seq,revision,stepId:"fixture-"+step+"/activity",atSeconds,action,extensionSeconds});
 const run=events=>replayActivity({plan,events},compile);
 const history=[e(1,"a",0,"start"),e(2,"a",20,"pause"),e(3,"a",40,"extend",15),e(4,"a",50,"resume"),e(5,"a",105,"finish")];
 const tests=[
 ["initial ready state",()=>run([]).phase==="ready"],
 ["pause exclusion and extend preserves plan",()=>{const r=run(history).records[0];return r.groupTimerActiveSeconds===75&&r.originalPlannedSeconds===60&&r.revisedTargetSeconds===75}],
 ["flexible activity manual finish",()=>run([...history,e(6,"b",110,"start"),e(7,"b",140,"finish")]).records[1].groupTimerActiveSeconds===30],
 ["flexible target remains unknown",()=>run([...history,e(6,"b",110,"start")]).current.revisedTargetSeconds===null],
 ["flexible extension requires explicit target",()=>run([...history,e(6,"b",110,"start"),e(7,"b",120,"extend",10)]).status==="HOLD"],
 ["skip before start unknown active duration",()=>run([e(1,"a",0,"skip")]).records[0].groupTimerActiveSeconds===null],
 ["skip mid activity preserves elapsed",()=>run([e(1,"a",0,"start"),e(2,"a",10,"skip")]).records[0].groupTimerActiveSeconds===10],
 ["end leaves unvisited steps",()=>{const x=run([e(1,"a",0,"start"),e(2,"a",10,"end")]);return x.phase==="ended"&&x.unvisitedSteps===2}],
 ["end does not invent individual exposure",()=>run([e(1,"a",0,"start"),e(2,"a",10,"end")]).individualParticipationSeconds===null],
 ["no workload inferred",()=>run(history).actualWorkload===null],
 ["elapsed includes pause",()=>{const x=run([...history,e(6,"b",110,"start"),e(7,"b",140,"end")]);return x.sessionElapsedSeconds===140&&x.knownClosedGroupTimerSeconds===105}],
 ["no finish without start",()=>run([e(1,"a",0,"finish")]).status==="HOLD"],
 ["no pause before start",()=>run([e(1,"a",0,"pause")]).status==="HOLD"],
 ["no double resume",()=>run([e(1,"a",0,"start"),e(2,"a",5,"resume")]).status==="HOLD"],
 ["no stale step",()=>run([e(1,"b",0,"start")]).status==="HOLD"],
 ["no stale revision",()=>run([e(1,"a",0,"start",null,2)]).status==="HOLD"],
 ["no duplicate event",()=>run([e(1,"a",0,"start"),e(1,"a",5,"pause")]).status==="HOLD"],
 ["no backward timestamp",()=>run([e(1,"a",10,"start"),e(2,"a",5,"pause")]).status==="HOLD"],
 ["no event after end",()=>run([e(1,"a",0,"start"),e(2,"a",10,"end"),e(3,"b",15,"start")]).status==="HOLD"],
 ["no auto advance on timeout",()=>{const x=run([e(1,"a",0,"start"),e(2,"a",90,"pause")]);return x.current.stepId==="fixture-a/activity"&&x.current.activeSecondsAsOfLastEvent===90}],
 ["replay deterministic",()=>JSON.stringify(run(history))===JSON.stringify(run(history))],
 ["original plan not mutated",()=>{run(history);return plan.blocks[0].seconds===60}],
 ["no write authority",()=>!run(history).writeAuthorized]
 ];return tests.map(([name,f])=>{try{return{name,pass:!!f()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {replayActivity,replayTests};
