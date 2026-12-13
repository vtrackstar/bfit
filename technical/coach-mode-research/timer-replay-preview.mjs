// Research-only monotonic timer replay for one already-started pinned work/recovery step.
// No wall-clock arithmetic, automatic completion, trusted device clock, persistence or background timer.
// A clock-epoch change freezes at the last checkpoint; missing interval is explicitly unknown.
function timerReplayPreview(input,approval,deps){
 const hold=reason=>({status:"HOLD",reason,authority:"none",draft:null,writeAuthorized:false,completionAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 try{
 if(!exact(input,["ledger","step","startEvent","targetMilliseconds","acceptedContext","accepted","baseCount","incoming","observation"])||!id(input.startEvent)||typeof input.step!=="string"||!Array.isArray(input.accepted)||!Array.isArray(input.incoming)||input.accepted.length>2000||input.incoming.length>2000||!int(input.baseCount,0,input.accepted.length)||!(input.targetMilliseconds===null||int(input.targetMilliseconds,0,3600000)))return hold("invalid timer context");
 const l=input.ledger;
 if(!l||!Array.isArray(l.incoming)||l.incoming.length!==0||!Array.isArray(l.accepted)||l.baseCount!==l.accepted.length)return hold("accepted workout cursor required");
 const replay=deps.sidedLedgerPreview(l,null,deps);
 if(replay.status!=="REVIEW_REQUIRED"||replay.cursor.state!=="started"||replay.cursor.step!==input.step||l.accepted.at(-1)?.id!==input.startEvent||l.accepted.at(-1)?.action!=="start")return hold("timer requires accepted current start");
 const context={scope:l.acceptedManifest.scope,step:input.step,startEvent:input.startEvent,targetMilliseconds:input.targetMilliseconds};
 if(!eq(input.acceptedContext,context))return hold("accepted timer configuration changed or missing");
 const step=l.acceptedManifest.steps[replay.cursor.index];
 if(step.kind==="rest"){
  if(input.targetMilliseconds!==(step.seconds===null?null:step.seconds*1000))return hold("recovery target must match pinned prescription");
 }else{
  if(!["hold","activity"].includes(step.dose.kind)||step.dose.sideBasis!=="total"&&step.measurementScope!=="one-named-side")return hold("timed work or explicit unilateral side required");
  const range=step.dose.range??[step.dose.amount,step.dose.amount];
  if(input.targetMilliseconds===null||!int(input.targetMilliseconds,range[0]*1000,range[1]*1000))return hold("explicit target within prescription required");
 }
 const events=[],byId=new Map(),epochs=new Set();
 let state="idle",epoch=null,tick=null,elapsed=0,gaps=0;
 function normalize(e){
  if(!exact(e,["id","action","epoch","tickMilliseconds"])||!id(e.id)||!id(e.epoch)||!["start","checkpoint","pause","resume","recover"].includes(e.action)||!int(e.tickMilliseconds,0,Number.MAX_SAFE_INTEGER))throw Error("invalid timer event");
  return {id:e.id,action:e.action,epoch:e.epoch,tickMilliseconds:e.tickMilliseconds};
 }
 function append(e){
  if(byId.has(e.id))throw Error("duplicate accepted timer event");
  if(state==="idle"){
   if(e.action!=="start")throw Error("initial start required");
   epoch=e.epoch;epochs.add(epoch);tick=e.tickMilliseconds;state="running";
  }else if(e.action==="recover"){
   if(e.epoch===epoch||epochs.has(e.epoch))throw Error("new clock epoch required");
   if(state==="running")gaps++;
   state="paused";epoch=e.epoch;epochs.add(epoch);tick=e.tickMilliseconds;
  }else{
   if(e.epoch!==epoch||e.tickMilliseconds<tick)throw Error("clock discontinuity");
   if(e.action==="checkpoint"||e.action==="pause"){
    if(state!=="running")throw Error("timer not running");
    elapsed+=e.tickMilliseconds-tick;state=e.action==="pause"?"paused":"running";
   }else if(e.action==="resume"){
    if(state!=="paused")throw Error("timer not paused");
    state="running";
   }else throw Error("duplicate timer start");
   tick=e.tickMilliseconds;
  }
  if(!int(elapsed,0,86400000))throw Error("timer duration bound");
  byId.set(e.id,{event:e,index:events.length});events.push(e);
 }
 for(const e of input.accepted)append(normalize(e));
 const incoming=new Set();let fresh=0,retries=0,lastRetry=-1;
 for(const raw of input.incoming){
  const e=normalize(raw);if(incoming.has(e.id))return hold("duplicate incoming timer event");incoming.add(e.id);
  const old=byId.get(e.id);
  if(old){if(fresh||old.index>=input.accepted.length||old.index<=lastRetry||!eq(old.event,e))return hold("timer event collision");lastRetry=old.index;retries++;}
  else{if(input.baseCount!==input.accepted.length)return hold("stale timer writer");append(e);fresh++;}
 }
 if(events.length>2000)return hold("timer event bound");
 const o=input.observation;
 if(!exact(o,["epoch","tickMilliseconds"])||!id(o.epoch)||!int(o.tickMilliseconds,0,Number.MAX_SAFE_INTEGER))return hold("explicit clock observation required");
 let displayed=elapsed,needsRecovery=false;
 if(state!=="idle"){
  if(o.epoch!==epoch){if(epochs.has(o.epoch))return hold("old clock epoch observation");needsRecovery=true;}
  else{
   if(o.tickMilliseconds<tick)return hold("backward clock observation");
   if(state==="running")displayed+=o.tickMilliseconds-tick;
  }
 }
 if(!int(displayed,0,86400000))return hold("timer observation bound");
 const target=input.targetMilliseconds,view={state:needsRecovery?"recovery-required":state,checkpointedMilliseconds:elapsed,displayedMilliseconds:displayed,remainingMilliseconds:target===null?null:Math.max(0,target-displayed),targetReached:target===null?null:displayed>=target,unknownRunningIntervals:gaps+(needsRecovery&&state==="running"?1:0)};
 // A live observation is not a durable checkpoint. Expiry only changes display.
 const challenge=JSON.stringify(["bfit-timer-replay-v1",l.acceptedManifest,input.step,input.startEvent,target,l.accepted,input.accepted,input.baseCount,input.incoming,o]);
 const common={status:"REVIEW_REQUIRED",authority:"none",challenge,view,counts:{retries,proposed:fresh},draft:null,completionAuthorized:false,writeAuthorized:false,actualHistoryChanged:false};
 if(approval===null)return common;
 if(!exact(approval,["challenge","confirm"])||approval.challenge!==challenge||approval.confirm!==true)return hold("stale timer review");
 return {...common,status:"REVIEWED_DRAFT_ONLY",draft:{context,events,state,epoch,tickMilliseconds:tick,checkpointedMilliseconds:elapsed,unknownRunningIntervals:gaps},idempotent:fresh===0};
 }catch{return hold("invalid timer replay");}
}
function timerReplayTests(deps){
 const scope={tenant:"fixture-org",subject:"fixture-athlete",program:"fixture-plan",assignment:"fixture-assignment",block:"fixture-block",revision:1,attempt:"fixture-attempt"};
 const f=(side="total")=>{
  const manifestInput={mode:"typed-or-sprint",input:{scope:{...scope},prescription:{date:"2027-01-04",session:"fixture-am",order:1,role:"main",exercise:"Hold",kind:"sets-hold",sets:[1,1],dose:[15,20],sideBasis:side,load:null,notes:""},setCount:1,betweenSetsSeconds:null}};
  const base=deps.multimodalManifest(manifestInput,deps),m={manifestInput,policies:side==="total"?[]:[{step:base.steps[0].key,order:["left","right"],betweenSidesSeconds:null}]},acceptedManifest=deps.sidedManifest(m,deps),step=acceptedManifest.steps[0].key,startEvent="fixture-work-start";
  return {ledger:{manifestInput:m,acceptedManifest,accepted:[{id:startEvent,step,action:"start",result:null}],baseCount:1,incoming:[]},step,startEvent,targetMilliseconds:15000,acceptedContext:{scope:acceptedManifest.scope,step,startEvent,targetMilliseconds:15000},accepted:[],baseCount:0,incoming:[],observation:{epoch:"fixture-clock-a",tickMilliseconds:1000}};
 };
 const e=(n,action,tick,epoch="fixture-clock-a")=>({id:"fixture-timer-"+n,action,epoch,tickMilliseconds:tick});
 const run=(x,a=null)=>timerReplayPreview(x,a,deps);
 const confirm=x=>run(x,{challenge:run(x).challenge,confirm:true});
 const tests=[
 ["idle target not elapsed",()=>run(f()).view.remainingMilliseconds===15000],
 ["running observation not durable checkpoint",()=>{const x=f();x.incoming=[e(1,"start",0)];const r=confirm(x);return r.view.displayedMilliseconds===1000&&r.draft.checkpointedMilliseconds===0}],
 ["checkpoint replay recovers elapsed",()=>{const x=f();x.accepted=[e(1,"start",0),e(2,"checkpoint",5000)];x.baseCount=2;x.observation.tickMilliseconds=7000;return run(x).view.displayedMilliseconds===7000&&run(x).view.checkpointedMilliseconds===5000}],
 ["pause excludes paused interval",()=>{const x=f();x.incoming=[e(1,"start",0),e(2,"pause",4000)];x.observation.tickMilliseconds=20000;return run(x).view.displayedMilliseconds===4000}],
 ["resume continues elapsed",()=>{const x=f();x.incoming=[e(1,"start",0),e(2,"pause",4000),e(3,"resume",10000)];x.observation.tickMilliseconds=12000;return run(x).view.displayedMilliseconds===6000}],
 ["countdown expiry never completes workout",()=>{const x=f();x.incoming=[e(1,"start",0)];x.observation.tickMilliseconds=16000;const r=confirm(x);return r.view.targetReached&&r.view.remainingMilliseconds===0&&!r.completionAuthorized&&!r.actualHistoryChanged&&x.ledger.accepted.length===1}],
 ["new epoch freezes at durable checkpoint",()=>{const x=f();x.accepted=[e(1,"start",0),e(2,"checkpoint",4000)];x.baseCount=2;x.observation={epoch:"fixture-clock-b",tickMilliseconds:900};const r=run(x);return r.view.state==="recovery-required"&&r.view.displayedMilliseconds===4000&&r.view.unknownRunningIntervals===1}],
 ["recovery requires explicit resume",()=>{const x=f();x.incoming=[e(1,"start",0),e(2,"checkpoint",4000),e(3,"recover",100,"fixture-clock-b")];x.observation={epoch:"fixture-clock-b",tickMilliseconds:2000};const r=confirm(x);return r.view.state==="paused"&&r.draft.checkpointedMilliseconds===4000&&r.draft.unknownRunningIntervals===1}],
 ["paused reboot does not invent running gap",()=>{const x=f();x.incoming=[e(1,"start",0),e(2,"pause",4000),e(3,"recover",100,"fixture-clock-b")];x.observation={epoch:"fixture-clock-b",tickMilliseconds:2000};return run(x).view.unknownRunningIntervals===0}],
 ["backward monotonic tick rejected",()=>{const x=f();x.incoming=[e(1,"start",1000),e(2,"checkpoint",999)];return run(x).status==="HOLD"}],
 ["unannounced epoch event rejected",()=>{const x=f();x.incoming=[e(1,"start",0),e(2,"checkpoint",100,"fixture-clock-b")];return run(x).status==="HOLD"}],
 ["old clock epoch cannot return",()=>{const x=f();x.incoming=[e(1,"start",0),e(2,"recover",100,"fixture-clock-b"),e(3,"recover",200,"fixture-clock-a")];return run(x).status==="HOLD"}],
 ["identical retry idempotent",()=>{const x=f();x.accepted=[e(1,"start",0)];x.incoming=x.accepted;return confirm(x).idempotent&&confirm(x).draft.events.length===1}],
 ["stale timer writer rejected",()=>{const x=f();x.accepted=[e(1,"start",0)];x.incoming=[e(2,"checkpoint",500)];return run(x).status==="HOLD"}],
 ["modified accepted event ID held",()=>{const x=f();x.accepted=[e(1,"start",0)];x.incoming=[e(1,"start",50)];return run(x).status==="HOLD"}],
 ["selected target must be in range",()=>{const x=f();x.targetMilliseconds=21000;x.acceptedContext.targetMilliseconds=21000;return run(x).status==="HOLD"}],
 ["explicit side timer supported",()=>run(f("per-leg")).status==="REVIEW_REQUIRED"],
 ["no timer on unstarted workout",()=>{const x=f();x.ledger.accepted=[];x.ledger.baseCount=0;return run(x).status==="HOLD"}],
 ["completed step no longer timer eligible",()=>{const x=f();x.ledger.accepted.push({id:"fixture-done",step:x.step,action:"complete",result:{kind:"hold",amount:15,sideBasis:"total",load:null}});x.ledger.baseCount=2;return run(x).status==="HOLD"}],
 ["stale challenge rejected",()=>{const x=f(),r=run(x);x.observation.tickMilliseconds++;return run(x,{challenge:r.challenge,confirm:true}).status==="HOLD"}],
 ["timer target cannot be changed after configuration",()=>{const x=f();x.accepted=[e(1,"start",0)];x.baseCount=1;x.targetMilliseconds=18000;return run(x).status==="HOLD"}],
 ["timer config cannot be reused across steps",()=>{const x=f();x.acceptedContext.step="other";return run(x).status==="HOLD"}],
 ["timer config cannot be reused across attempts",()=>{const x=f();x.acceptedContext.scope={...x.acceptedContext.scope,attempt:"fixture-other"};return run(x).status==="HOLD"}],
 ["known recovery target must match",()=>{const x=f("per-leg");x.ledger.manifestInput.policies[0].betweenSidesSeconds=15;x.ledger.acceptedManifest=deps.sidedManifest(x.ledger.manifestInput,deps);const work=x.ledger.acceptedManifest.steps[0].key;x.step=x.ledger.acceptedManifest.steps[1].key;x.startEvent="fixture-rest-start";x.ledger.accepted=[{id:"fixture-work-start",step:work,action:"skip",result:null},{id:x.startEvent,step:x.step,action:"start",result:null}];x.ledger.baseCount=2;x.acceptedContext={scope:x.ledger.acceptedManifest.scope,step:x.step,startEvent:x.startEvent,targetMilliseconds:15000};return run(x).status==="REVIEW_REQUIRED"}],
 ["unknown recovery stopwatch has no target",()=>{const x=f("per-leg"),work=x.ledger.acceptedManifest.steps[0].key;x.step=x.ledger.acceptedManifest.steps[1].key;x.startEvent="fixture-rest-start";x.ledger.accepted=[{id:"fixture-work-start",step:work,action:"skip",result:null},{id:x.startEvent,step:x.step,action:"start",result:null}];x.ledger.baseCount=2;x.targetMilliseconds=null;x.acceptedContext={scope:x.ledger.acceptedManifest.scope,step:x.step,startEvent:x.startEvent,targetMilliseconds:null};x.incoming=[e(1,"start",0)];const r=run(x);return r.view.displayedMilliseconds===1000&&r.view.remainingMilliseconds===null&&r.view.targetReached===null}],
 ["no authority or actual history change",()=>{const r=confirm(f());return !r.writeAuthorized&&!r.completionAuthorized&&!r.actualHistoryChanged}],
 ["input unchanged",()=>{const x=f(),s=JSON.stringify(x);confirm(x);return JSON.stringify(x)===s}]
 ];return tests.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {timerReplayPreview,timerReplayTests};
