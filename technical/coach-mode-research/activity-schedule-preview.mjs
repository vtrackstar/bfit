// Research-only explicit ordered activity/circuit schedule. No real timer, authorization, or inferred individual exposure.
function activitySchedule(input){
 const hold=reason=>({status:"HOLD",reason,authority:"none",writeAuthorized:false});
 const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,70}$/.test(x);
 const text=x=>typeof x==="string"&&x.trim().length>0&&x.length<=500;
 const int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
 const duration=x=>x===null||int(x,0,3600);
 try{
 if(!exact(input,["sessionId","revision","blocks"])||!id(input.sessionId)||!int(input.revision,1,1e9)||!Array.isArray(input.blocks)||!input.blocks.length||input.blocks.length>100)return hold("bounded explicit session required");
 const seen=new Set(),steps=[],blockSummaries=[];
 const emit=(block,path,kind,seconds,extra={})=>{
  if(steps.length>=5000)throw Error("step limit");
  const stepId=block.id+"/"+path;
  steps.push({stepId,blockId:block.id,kind,plannedSeconds:seconds,...extra});
 };
 for(const b of input.blocks){
  if(!b||!id(b.id)||seen.has(b.id))return hold("duplicate or invalid block");
  seen.add(b.id);const start=steps.length;
  if(b.kind==="activity"){
   if(!exact(b,["id","kind","label","seconds","objectives","instructions"])||!text(b.label)||!duration(b.seconds)||b.seconds===0||!text(b.instructions)||!Array.isArray(b.objectives)||b.objectives.length>12||!b.objectives.every(id)||new Set(b.objectives).size!==b.objectives.length)return hold("invalid activity");
   emit(b,"activity","activity",b.seconds,{label:b.label,objectives:[...b.objectives],instructions:b.instructions});
  }else if(b.kind==="transition"){
   if(!exact(b,["id","kind","label","seconds"])||!text(b.label)||!duration(b.seconds))return hold("invalid transition");
   emit(b,"transition","transition",b.seconds,{label:b.label});
  }else if(b.kind==="circuit"){
   if(!exact(b,["id","kind","label","stations","laps","setsPerStation","timing","reverseTimingLaps","reverseStationLaps","restPlacement","lapRestSeconds","stationRestSeconds"])||!text(b.label)||!Array.isArray(b.stations)||!b.stations.length||b.stations.length>100||!int(b.laps,1,20)||!int(b.setsPerStation,1,30)||!Array.isArray(b.timing)||b.timing.length!==b.setsPerStation||!b.timing.every(t=>exact(t,["work","rest"])&&int(t.work,1,3600)&&duration(t.rest))||!["between-sets","after-each-set","none"].includes(b.restPlacement)||!duration(b.lapRestSeconds)||!duration(b.stationRestSeconds))return hold("explicit circuit timing and boundary policy required");
   for(const a of [b.reverseTimingLaps,b.reverseStationLaps])if(!Array.isArray(a)||a.some(n=>!int(n,1,b.laps))||new Set(a).size!==a.length)return hold("invalid reversal selection");
   const stationIds=new Set();
   for(const s of b.stations){if(!exact(s,["id","label","objectives"])||!id(s.id)||stationIds.has(s.id)||!text(s.label)||!Array.isArray(s.objectives)||s.objectives.length>12||!s.objectives.every(id)||new Set(s.objectives).size!==s.objectives.length)return hold("invalid station");stationIds.add(s.id);}
   if(b.restPlacement==="none"&&b.timing.some(t=>t.rest!==0))return hold("unused rest values require review");
   for(let lap=1;lap<=b.laps;lap++){
    const stations=b.reverseStationLaps.includes(lap)?[...b.stations].reverse():b.stations;
    const timing=b.reverseTimingLaps.includes(lap)?[...b.timing].reverse():b.timing;
    for(let si=0;si<stations.length;si++){
     const s=stations[si];
     for(let set=1;set<=timing.length;set++){
      const t=timing[set-1],path="lap-"+lap+"/"+s.id+"/set-"+set;
      emit(b,path+"/work","work",t.work,{lap,stationId:s.id,set,label:s.label,objectives:[...s.objectives]});
      if(b.restPlacement==="after-each-set"||b.restPlacement==="between-sets"&&set<timing.length)
       emit(b,path+"/rest","set-rest",t.rest,{lap,stationId:s.id,set});
     }
     if(si<stations.length-1)emit(b,"lap-"+lap+"/"+s.id+"/transition","station-rest",b.stationRestSeconds,{lap,stationId:s.id});
    }
    if(lap<b.laps)emit(b,"lap-"+lap+"/rest","lap-rest",b.lapRestSeconds,{lap});
   }
  }else return hold("unsupported block");
  const part=steps.slice(start);
  blockSummaries.push({id:b.id,kind:b.kind,knownSeconds:part.reduce((n,s)=>n+(s.plannedSeconds??0),0),complete:part.every(s=>s.plannedSeconds!==null),steps:part.length});
 }
 const total=steps.reduce((n,s)=>n+(s.plannedSeconds??0),0);
 if(total>86400)return hold("session duration limit");
 return {status:"REVIEW_REQUIRED",authority:"none",sessionId:input.sessionId,revision:input.revision,steps,blockSummaries,knownPlannedSeconds:total,complete:steps.every(s=>s.plannedSeconds!==null),individualExposure:null,writeAuthorized:false};
 }catch{return hold("invalid or excessive schedule")}
}
function scheduleTests(){
 const s=(id,label)=>({id:"fixture-"+id,label,objectives:["fixture-movement"]});
 const c=(extra={})=>({id:"fixture-circuit",kind:"circuit",label:"Circuit",stations:[s("a","Station A"),s("b","Station B")],laps:2,setsPerStation:3,timing:[{work:20,rest:10},{work:25,rest:10},{work:30,rest:10}],reverseTimingLaps:[],reverseStationLaps:[],restPlacement:"between-sets",lapRestSeconds:60,stationRestSeconds:0,...extra});
 const game=(extra={})=>({id:"fixture-game",kind:"activity",label:"Mirror game",seconds:300,objectives:["fixture-reactive"],instructions:"Follow a partner's movements.",...extra});
 const run=blocks=>activitySchedule({sessionId:"fixture-session",revision:1,blocks});
 const work=x=>x.steps.filter(s=>s.kind==="work");
 const tests=[
 ["game duration without repetition requirement",()=>run([game()]).knownPlannedSeconds===300&&run([game()]).individualExposure===null],
 ["flexible activity stays unknown",()=>!run([game({seconds:null})]).complete],
 ["objectives are tags not measured exposures",()=>run([game()]).steps[0].objectives[0]==="fixture-reactive"&&run([game()]).individualExposure===null],
 ["lap station set expansion",()=>work(run([c()])).length===12],
 ["variable work seconds ordered",()=>work(run([c()])).slice(0,3).map(s=>s.plannedSeconds).join(",")==="20,25,30"],
 ["reverse timing only on chosen lap",()=>work(run([c({reverseTimingLaps:[2]})])).slice(6,9).map(s=>s.plannedSeconds).join(",")==="30,25,20"],
 ["reverse timing does not reverse station order",()=>work(run([c({reverseTimingLaps:[2]})]))[6].stationId==="fixture-a"],
 ["explicit station reversal independent",()=>work(run([c({reverseStationLaps:[2]})]))[6].stationId==="fixture-b"],
 ["between-sets excludes terminal rest",()=>run([c()]).steps.filter(s=>s.kind==="set-rest").length===8],
 ["after-each-set explicit terminal rest",()=>run([c({restPlacement:"after-each-set"})]).steps.filter(s=>s.kind==="set-rest").length===12],
 ["lap rest only between laps",()=>run([c()]).steps.filter(s=>s.kind==="lap-rest").length===1],
 ["station transition only between stations",()=>run([c()]).steps.filter(s=>s.kind==="station-rest").length===2],
 ["known total independently checked",()=>run([c()]).knownPlannedSeconds===440],
 ["unknown rest not zero",()=>!run([c({lapRestSeconds:null})]).complete],
 ["explicit zero rest complete",()=>run([c({lapRestSeconds:0})]).complete],
 ["rest policy cannot silently drop rest",()=>run([c({restPlacement:"none"})]).status==="HOLD"],
 ["timing count mismatch held",()=>run([c({setsPerStation:2})]).status==="HOLD"],
 ["duplicate station IDs held",()=>run([c({stations:[s("a","One"),s("a","Two")]})]).status==="HOLD"],
 ["duplicate block IDs held",()=>run([game(),game()]).status==="HOLD"],
 ["duplicate reversal held",()=>run([c({reverseTimingLaps:[2,2]})]).status==="HOLD"],
 ["outside reversal held",()=>run([c({reverseTimingLaps:[3]})]).status==="HOLD"],
 ["step identities unique and deterministic",()=>{const a=run([c()]),b=run([c()]);return new Set(a.steps.map(s=>s.stepId)).size===a.steps.length&&JSON.stringify(a)===JSON.stringify(b)}],
 ["mixed game circuit transition",()=>run([game(),c(),{id:"fixture-transition",kind:"transition",label:"Water",seconds:60}]).knownPlannedSeconds===800],
 ["bounds reject excessive expansion",()=>run([c({laps:20,setsPerStation:30,timing:Array.from({length:30},()=>({work:20,rest:10})),stations:Array.from({length:20},(_,i)=>s("s"+i,"Station"))})]).status==="HOLD"],
 ["no write authority",()=>run([c()]).authority==="none"&&!run([c()]).writeAuthorized]
 ];return tests.map(([name,f])=>{try{return{name,pass:!!f()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {activitySchedule,scheduleTests};
