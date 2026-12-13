// Research-only nested circuit expansion and reviewed source bridge; uses existing scheduler and timer replay; no authorization or writes.
function nestedCircuitPlan(input,base){
 const hold=reason=>({status:"HOLD",reason,authority:"none",writeAuthorized:false});
 const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
 const integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
 const duration=x=>x===null||integer(x,0,3600);
 try{
 if(!exact(input,["sessionId","revision","circuit","circuitCount","lapBreakEvery","circuitRestSeconds"])||!integer(input.circuitCount,1,20)||!integer(input.lapBreakEvery,1,20)||!duration(input.circuitRestSeconds))return hold("explicit nested boundary policy required");
 const c=input.circuit;
 // Validate the original block, including reversal bounds and all station definitions.
 const check=base({sessionId:input.sessionId,revision:input.revision,blocks:[c]});
 if(check.status!=="REVIEW_REQUIRED"||c.kind!=="circuit"||input.lapBreakEvery>c.laps)return hold("invalid circuit template or break frequency");
 if(input.circuitCount*c.laps>100)return hold("lap expansion limit");
 const blocks=[],metadata=new Map();
 const add=(block,meta)=>{blocks.push(block);metadata.set(block.id,meta);};
 for(let circuit=1;circuit<=input.circuitCount;circuit++){
  for(let lap=1;lap<=c.laps;lap++){
   const prefix="fixture-c"+circuit+"-l"+lap;
   add({...c,id:prefix,laps:1,stations:c.reverseStationLaps.includes(lap)?[...c.stations].reverse():c.stations,timing:c.reverseTimingLaps.includes(lap)?[...c.timing].reverse():c.timing,reverseTimingLaps:[],reverseStationLaps:[],lapRestSeconds:0},{circuit,lap,boundary:null});
   if(lap<c.laps&&lap%input.lapBreakEvery===0)add({id:prefix+"-break",kind:"transition",label:"Lap break",seconds:c.lapRestSeconds},{circuit,lap,boundary:"lap-rest"});
  }
  if(circuit<input.circuitCount)add({id:"fixture-c"+circuit+"-break",kind:"transition",label:"Circuit break",seconds:input.circuitRestSeconds},{circuit,lap:c.laps,boundary:"circuit-rest"});
 }
 const plan={sessionId:input.sessionId,revision:input.revision,blocks};
 const compiled=base(plan);
 if(compiled.status!=="REVIEW_REQUIRED")return hold("expanded schedule held");
 const annotatedSteps=compiled.steps.map(s=>({...s,...metadata.get(s.blockId)}));
 return {status:"REVIEW_REQUIRED",authority:"none",plan,compiled,annotatedSteps,circuitCount:input.circuitCount,lapsPerCircuit:c.laps,individualExposure:null,writeAuthorized:false};
 }catch{return hold("invalid nested circuit")}
}
function reviewedNestedSource(input,review,base){
 const hold=reason=>({status:"HOLD",reason,authority:"none",writeAuthorized:false});
 const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
 const int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
 const duration=x=>x===null||int(x,0,3600);
 try{
 if(!exact(input,["source","choices"]))return hold("invalid source selection");
 const r=review({source:input.source,review:null},base);
 if(r.status!=="REVIEW_REQUIRED")return r;
 const p=r.proposal,c=input.choices;
 if(c===null)return {...r,nested:null};
 if(!exact(c,["snapshot","confirmed","circuitCount","lapBreakEvery","lapRestSeconds","circuitRestSeconds","stationRestSeconds","restPlacement","reverseTimingLaps","reverseStationLaps"])||c.snapshot!==r.snapshot||c.confirmed!==true||!(c.circuitCount===null||int(c.circuitCount,1,20))||!int(c.lapBreakEvery,1,p.laps)||![c.lapRestSeconds,c.circuitRestSeconds,c.stationRestSeconds].every(duration)||!["between-sets","after-each-set","none"].includes(c.restPlacement)||!Array.isArray(c.reverseTimingLaps)||!Array.isArray(c.reverseStationLaps))return hold("matching explicit source choices required");
 if(p.unknown.length)return {...r,nested:null,reason:"unmapped source lines"};
 const nested=p.lapBasis==="circuit"||p.breakBasis==="circuits";
 if(!nested&&(c.circuitCount!==1||c.circuitRestSeconds!==0))return hold("extra circuits contradict source");
 if(nested&&c.circuitCount===null)return {...r,nested:null,reason:"circuit count unresolved"};
 if(p.breakBasis==="circuits"&&c.circuitRestSeconds!==p.breakSeconds)return hold("explicit circuit break mismatch");
 if(p.breakBasis==="laps"&&(c.lapBreakEvery!==1||c.lapRestSeconds!==p.breakSeconds))return hold("explicit lap break mismatch");
 if(p.breakBasis!==null&&/^\d+ laps$/.test(p.breakBasis)&&(c.lapBreakEvery!==Number.parseInt(p.breakBasis)||c.lapRestSeconds!==p.breakSeconds))return hold("periodic break mismatch");
 if(p.breakBasis===null||p.breakBasis==="circuits"){if(c.lapBreakEvery!==1)return hold("unspecified break frequency must not be inferred");}
 const rev=[...c.reverseTimingLaps,...c.reverseStationLaps];
 if(p.reverseLap===null&&rev.length||p.reverseLap!==null&&(!rev.includes(p.reverseLap)||rev.some(n=>n!==p.reverseLap)))return hold("reversal scope mismatch");
 const stations=r.source.stations.map((s,i)=>({id:"fixture-station-"+(i+1),label:s.text.trim().replace(/^\d+\.\s*/,""),objectives:[]}));
 const circuit={id:"fixture-imported-circuit",kind:"circuit",label:p.label,stations,laps:p.laps,setsPerStation:p.setsPerStation,timing:p.timing,reverseTimingLaps:c.reverseTimingLaps,reverseStationLaps:c.reverseStationLaps,restPlacement:c.restPlacement,lapRestSeconds:c.lapRestSeconds,stationRestSeconds:c.stationRestSeconds};
 const result=nestedCircuitPlan({sessionId:"fixture-import-session",revision:1,circuit,circuitCount:c.circuitCount,lapBreakEvery:c.lapBreakEvery,circuitRestSeconds:c.circuitRestSeconds},base);
 if(result.status!=="REVIEW_REQUIRED")return result;
 return {...r,nested:result,decisions:result.compiled.complete?[]:["unknown-timing-remains"],choices:{...c},writeAuthorized:false};
 }catch{return hold("invalid nested source choices")}
}
function nestedCircuitTests(base,review,replay){
 const circuit={id:"fixture-circuit",kind:"circuit",label:"Circuit",stations:[{id:"fixture-a",label:"A",objectives:[]},{id:"fixture-b",label:"B",objectives:[]}],laps:4,setsPerStation:1,timing:[{work:30,rest:10}],reverseTimingLaps:[],reverseStationLaps:[],restPlacement:"after-each-set",lapRestSeconds:60,stationRestSeconds:0};
 const run=(extra={})=>nestedCircuitPlan({sessionId:"fixture-session",revision:1,circuit,circuitCount:1,lapBreakEvery:2,circuitRestSeconds:0,...extra},base);
 const mk=(lines)=>{let pos=1;const span=t=>{const text=t+"\n",r={start:pos,end:pos+text.length,text};pos=r.end+1;return r};return {fingerprint:"a".repeat(64),column:1,header:span("Day 1 - mixed"),timing:lines.map(span),stations:["1. Station A","2. Station B"].map(span)}};
 const periodic=mk(["1 set per station","4 laps around room","30 seconds of work","10 seconds of rest","1 minute rest between 2 laps"]);
 const multi=mk(["1 set per station","2 laps per circuit","30 seconds of work","10 seconds of rest","1 minute rest between circuits"]);
 const choices=(s,extra={})=>({snapshot:review({source:s,review:null},base).snapshot,confirmed:true,circuitCount:1,lapBreakEvery:2,lapRestSeconds:60,circuitRestSeconds:0,stationRestSeconds:0,restPlacement:"after-each-set",reverseTimingLaps:[],reverseStationLaps:[],...extra});
 const source=(s,c)=>reviewedNestedSource({source:s,choices:c},review,base);
 const tests=[
 ["periodic rest only after lap two",()=>run().annotatedSteps.filter(x=>x.boundary==="lap-rest").map(x=>x.lap).join(",")==="2"],
 ["known duration 380s",()=>run().compiled.knownPlannedSeconds===380],
 ["no terminal lap rest",()=>run().annotatedSteps.every(x=>x.boundary!=="lap-rest"||x.lap<4)],
 ["multiple circuits independent boundaries",()=>{const x=run({circuitCount:2,circuitRestSeconds:90});return x.annotatedSteps.filter(x=>x.boundary==="lap-rest").length===2&&x.annotatedSteps.filter(x=>x.boundary==="circuit-rest").length===1&&x.compiled.knownPlannedSeconds===850}],
 ["explicit unknown circuit rest incomplete",()=>!run({circuitCount:2,circuitRestSeconds:null}).compiled.complete],
 ["reversal reapplied per circuit",()=>{const x=run({circuit:{...circuit,reverseStationLaps:[2]},circuitCount:2});return x.annotatedSteps.filter(s=>s.circuit===2&&s.lap===2&&s.kind==="work")[0].stationId==="fixture-b"}],
 ["unique stable step IDs",()=>{const x=run({circuitCount:2});return new Set(x.compiled.steps.map(s=>s.stepId)).size===x.compiled.steps.length&&JSON.stringify(x)===JSON.stringify(run({circuitCount:2}))}],
 ["existing event replay accepts expanded plan",()=>{const x=run(),stepId=x.compiled.steps[0].stepId;const y=replay({plan:x.plan,events:[{seq:1,revision:1,stepId,atSeconds:0,action:"start",extensionSeconds:null},{seq:2,revision:1,stepId,atSeconds:30,action:"finish",extensionSeconds:null}]},base);return y.records[0].groupTimerActiveSeconds===30&&y.individualParticipationSeconds===null}],
 ["missing circuit count held at compiler",()=>run({circuitCount:null}).status==="HOLD"],
 ["invalid frequency held",()=>run({lapBreakEvery:5}).status==="HOLD"],
 ["unreviewed source no schedule",()=>source(periodic,null).nested===null],
 ["periodic source now schedules",()=>source(periodic,choices(periodic)).nested.compiled.knownPlannedSeconds===380],
 ["periodic source cannot become every lap",()=>source(periodic,choices(periodic,{lapBreakEvery:1})).status==="HOLD"],
 ["periodic source cannot omit rest",()=>source(periodic,choices(periodic,{lapRestSeconds:0})).status==="HOLD"],
 ["source missing circuit count remains unresolved",()=>source(multi,choices(multi,{circuitCount:null,lapBreakEvery:1,circuitRestSeconds:60,lapRestSeconds:null})).nested===null],
 ["explicit hypothetical circuit count schedules",()=>{const x=source(multi,choices(multi,{circuitCount:2,lapBreakEvery:1,circuitRestSeconds:60,lapRestSeconds:0}));return x.nested.compiled.knownPlannedSeconds===380}],
 ["inter-circuit rest not lap rest",()=>source(multi,choices(multi,{circuitCount:2,lapBreakEvery:1,circuitRestSeconds:60,lapRestSeconds:0})).nested.annotatedSteps.filter(x=>x.boundary==="circuit-rest").length===1],
 ["cannot overwrite explicit circuit rest",()=>source(multi,choices(multi,{circuitCount:2,lapBreakEvery:1,circuitRestSeconds:0})).status==="HOLD"],
 ["source exact snapshot retained",()=>source(periodic,choices(periodic,{snapshot:"stale"})).status==="HOLD"],
 ["ordinary source cannot invent circuits",()=>source(periodic,choices(periodic,{circuitCount:2})).status==="HOLD"],
 ["unsupported line remains unscheduled",()=>{const s=mk([...periodic.timing.map(x=>x.text.trim()),"Switch after whistle"]);return source(s,choices(s)).nested===null}],
 ["no inferred exposure or authority",()=>run().individualExposure===null&&!run().writeAuthorized]
 ];return tests.map(([name,f])=>{try{return{name,pass:!!f()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {nestedCircuitPlan,reviewedNestedSource,nestedCircuitTests};
