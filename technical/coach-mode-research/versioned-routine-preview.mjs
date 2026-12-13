// Research-only pinned routine/station versions. Caller tenant and snapshots are not authenticated, no persistence or assignment authority.
function routinePreview(input,compile){
 const hold=reason=>({status:"HOLD",reason,authority:"none",writeAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,70}$/.test(x);
 const ver=x=>Number.isSafeInteger(x)&&x>=1&&x<=1000000;
 const text=x=>typeof x==="string"&&x.trim().length>0&&x.length<=500;
 const key=(id,v)=>JSON.stringify([id,v]);
 try{
 if(!exact(input,["tenant","sessionId","revision","stationVersions","routineVersions","placements"])||![input.tenant,input.sessionId].every(id)||!ver(input.revision)||!Array.isArray(input.stationVersions)||input.stationVersions.length>1000||!Array.isArray(input.routineVersions)||input.routineVersions.length>500||!Array.isArray(input.placements)||!input.placements.length||input.placements.length>100)return hold("bounded fixture scope required");
 const stations=new Map(),routines=new Map(),placed=new Set();
 for(const s of input.stationVersions){
  if(!exact(s,["tenant","id","version","label","objectives","instructions"])||s.tenant!==input.tenant||!id(s.id)||!ver(s.version)||!text(s.label)||!text(s.instructions)||!Array.isArray(s.objectives)||s.objectives.length>12||!s.objectives.every(id)||new Set(s.objectives).size!==s.objectives.length||stations.has(key(s.id,s.version)))return hold("invalid or duplicate station version");
  stations.set(key(s.id,s.version),s);
 }
 for(const r of input.routineVersions){
  if(!exact(r,["tenant","id","version","label","stationRefs","laps","setsPerStation","timing","reverseTimingLaps","reverseStationLaps","restPlacement","lapRestSeconds","stationRestSeconds"])||r.tenant!==input.tenant||!id(r.id)||!ver(r.version)||!text(r.label)||!Array.isArray(r.stationRefs)||!r.stationRefs.length||r.stationRefs.length>100||routines.has(key(r.id,r.version)))return hold("invalid routine version");
  const seen=new Set();
  for(const x of r.stationRefs){
   if(!exact(x,["occurrence","stationId","version"])||!id(x.occurrence)||!id(x.stationId)||!ver(x.version)||seen.has(x.occurrence)||!stations.has(key(x.stationId,x.version)))return hold("invalid pinned station reference");
   seen.add(x.occurrence);
  }
  routines.set(key(r.id,r.version),r);
 }
 const blocks=[],bindings=[];
 for(const x of input.placements){
  if(!exact(x,["id","routineId","version","expectedSnapshot"])||!id(x.id)||!id(x.routineId)||!ver(x.version)||placed.has(x.id))return hold("invalid placement");
  placed.add(x.id);
  const r=routines.get(key(x.routineId,x.version));
  if(!r)return hold("pinned routine missing");
  const resolved=r.stationRefs.map(v=>({occurrence:v.occurrence,definition:stations.get(key(v.stationId,v.version))}));
  // Canonical explicit-field snapshot includes instructions that the timer label alone does not carry.
  const snapshot=JSON.stringify([r.tenant,r.id,r.version,r.label,r.laps,r.setsPerStation,r.timing.map(t=>[t.work,t.rest]),r.reverseTimingLaps,r.reverseStationLaps,r.restPlacement,r.lapRestSeconds,r.stationRestSeconds,resolved.map(x=>[x.occurrence,x.definition.id,x.definition.version,x.definition.label,x.definition.objectives,x.definition.instructions])]);
  if(x.expectedSnapshot!==null&&x.expectedSnapshot!==snapshot)return hold("pinned definition changed");
  blocks.push({id:x.id,kind:"circuit",label:r.label,stations:resolved.map(x=>({id:x.occurrence,label:x.definition.label,objectives:[...x.definition.objectives]})),laps:r.laps,setsPerStation:r.setsPerStation,timing:r.timing,reverseTimingLaps:r.reverseTimingLaps,reverseStationLaps:r.reverseStationLaps,restPlacement:r.restPlacement,lapRestSeconds:r.lapRestSeconds,stationRestSeconds:r.stationRestSeconds});
  bindings.push({placementId:x.id,routineId:r.id,version:r.version,snapshot,reviewRequired:x.expectedSnapshot===null,stations:resolved.map(x=>({occurrence:x.occurrence,stationId:x.definition.id,version:x.definition.version,instructions:x.definition.instructions}))});
 }
 const schedule=compile({sessionId:input.sessionId,revision:input.revision,blocks});
 if(schedule.status!=="REVIEW_REQUIRED")return hold("scheduler rejected routine");
 const instructions=new Map(bindings.flatMap(b=>b.stations.map(s=>[JSON.stringify([b.placementId,s.occurrence]),s.instructions])));
 return {status:"REVIEW_REQUIRED",authority:"none",bindings,steps:schedule.steps.map(s=>({...s,...(s.kind==="work"?{instructions:instructions.get(JSON.stringify([s.blockId,s.stationId]))}:{})})),schedule,allSnapshotsMatched:bindings.every(b=>!b.reviewRequired),assignmentAuthorized:false,writeAuthorized:false};
 }catch{return hold("invalid versioned routine")}
}
function routineVersionTests(compile){
 const tenant="fixture-team",a={tenant,id:"fixture-bike",version:1,label:"Bike",objectives:["fixture-aerobic"],instructions:"Use controlled cadence."},a2={...a,version:2,label:"Bike updated",instructions:"Use a steady cadence."};
 const r={tenant,id:"fixture-routine",version:1,label:"Circuit",stationRefs:[{occurrence:"fixture-first",stationId:a.id,version:1},{occurrence:"fixture-second",stationId:a.id,version:1}],laps:1,setsPerStation:1,timing:[{work:30,rest:10}],reverseTimingLaps:[],reverseStationLaps:[],restPlacement:"after-each-set",lapRestSeconds:0,stationRestSeconds:0};
 const placement={id:"fixture-placement",routineId:r.id,version:1,expectedSnapshot:null};
 const run=(extra={})=>routinePreview({tenant,sessionId:"fixture-session",revision:1,stationVersions:[a,a2],routineVersions:[r],placements:[placement],...extra},compile);
 const snapshot=run().bindings[0].snapshot;
 const pinned={...placement,expectedSnapshot:snapshot};
 const tests=[
 ["same station definition two separate occurrences",()=>run().steps.filter(x=>x.kind==="work").map(x=>x.stationId).join("|")==="fixture-first|fixture-second"],
 ["new version never silently adopted",()=>run().steps.filter(x=>x.kind==="work").every(x=>x.label==="Bike")],
 ["instructions retained per occurrence",()=>run().steps.filter(x=>x.kind==="work").every(x=>x.instructions===a.instructions)],
 ["explicit old snapshot matches",()=>run({placements:[pinned]}).allSnapshotsMatched],
 ["new placement needs review",()=>!run().allSnapshotsMatched],
 ["changed same-version instruction held",()=>run({stationVersions:[{...a,instructions:"Changed"},a2],placements:[pinned]}).status==="HOLD"],
 ["changed same-version timing held",()=>run({routineVersions:[{...r,timing:[{work:40,rest:10}]}],placements:[pinned]}).status==="HOLD"],
 ["missing old version held",()=>run({stationVersions:[a2]}).status==="HOLD"],
 ["foreign station held",()=>run({stationVersions:[{...a,tenant:"fixture-other"},a2]}).status==="HOLD"],
 ["foreign routine held",()=>run({routineVersions:[{...r,tenant:"fixture-other"}]}).status==="HOLD"],
 ["duplicate definition version held",()=>run({stationVersions:[a,a]}).status==="HOLD"],
 ["duplicate routine version held",()=>run({routineVersions:[r,r]}).status==="HOLD"],
 ["duplicate station occurrence held",()=>run({routineVersions:[{...r,stationRefs:[r.stationRefs[0],r.stationRefs[0]]}]}).status==="HOLD"],
 ["same routine placed twice distinct step IDs",()=>{const x=run({placements:[placement,{...placement,id:"fixture-second-placement"}]});return x.schedule.knownPlannedSeconds===160&&new Set(x.steps.map(s=>s.stepId)).size===x.steps.length}],
 ["duplicate placement held",()=>run({placements:[placement,placement]}).status==="HOLD"],
 ["explicit new routine version uses new station",()=>{const r2={...r,version:2,stationRefs:r.stationRefs.map(x=>({...x,version:2}))};return run({routineVersions:[r,r2],placements:[{...placement,version:2}]}).steps.filter(s=>s.kind==="work").every(s=>s.label===a2.label)}],
 ["invalid timing still rejected by existing compiler",()=>run({routineVersions:[{...r,timing:[]}]}).status==="HOLD"],
 ["snapshot stable on unrelated version addition",()=>run({stationVersions:[a,a2,{...a,version:3}],placements:[pinned]}).allSnapshotsMatched],
 ["deterministic read only",()=>JSON.stringify(run())===JSON.stringify(run())&&!run().writeAuthorized&&!run().assignmentAuthorized]
 ];return tests.map(([name,f])=>{try{return{name,pass:!!f()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {routinePreview,routineVersionTests};
