// Research-only synchronized rotation rounds and resource capacity preview. No authenticated roster, reservations, physical exposure or writes.
function rotationPreview(input){
 const hold=reason=>({status:"HOLD",reason,authority:"none",writeAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,70}$/.test(x);
 const int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
 try{
 if(!exact(input,["tenant","sessionId","revision","groups","stations","resources","rounds","transitionSeconds"])||![input.tenant,input.sessionId].every(id)||!int(input.revision,1,1e6)||!Array.isArray(input.groups)||!input.groups.length||input.groups.length>100||!Array.isArray(input.stations)||!input.stations.length||input.stations.length>100||!Array.isArray(input.resources)||input.resources.length>200||!Array.isArray(input.rounds)||!input.rounds.length||input.rounds.length>100||!(input.transitionSeconds===null||int(input.transitionSeconds,0,3600)))return hold("invalid bounded rotation scope");
 const groups=new Map(),stations=new Map(),resources=new Map(),members=new Set(),roundIds=new Set();
 for(const r of input.resources){
  if(!exact(r,["id","capacity"])||!id(r.id)||resources.has(r.id)||!int(r.capacity,1,1000))return hold("invalid resource capacity");
  resources.set(r.id,r.capacity);
 }
 for(const g of input.groups){
  if(!exact(g,["id","members"])||!id(g.id)||groups.has(g.id)||!Array.isArray(g.members)||!g.members.length||g.members.length>1000)return hold("invalid group");
  for(const m of g.members){if(!id(m)||members.has(m)||members.size>=5000)return hold("duplicate or invalid group member");members.add(m);}
  groups.set(g.id,g.members.length);
 }
 for(const s of input.stations){
  if(!exact(s,["id","stationVersion","capacity","resources"])||!id(s.id)||stations.has(s.id)||!int(s.stationVersion,1,1e6)||!int(s.capacity,1,1000)||!Array.isArray(s.resources)||s.resources.length>50)return hold("invalid station");
  const seen=new Set();for(const r of s.resources){if(!exact(r,["id","units","basis"])||!resources.has(r.id)||seen.has(r.id)||!int(r.units,1,1000)||!["per-group","per-person"].includes(r.basis))return hold("invalid resource demand");seen.add(r.id);}
  stations.set(s.id,s);
 }
 const results=[],groupTotals=new Map([...groups.keys()].map(g=>[g,{knownScheduledSeconds:0,unknownSlots:0,assignedSlots:0,breakSlots:0}]));let total=0,unknown=0,knownOffset=0,offsetKnown=true;
 for(const [i,r] of input.rounds.entries()){
  if(!exact(r,["id","durationSeconds","assignments"])||!id(r.id)||roundIds.has(r.id)||!(r.durationSeconds===null||int(r.durationSeconds,1,3600))||!Array.isArray(r.assignments)||r.assignments.length!==groups.size)return hold("every group needs one explicit assignment or break");
  roundIds.add(r.id);
  const seen=new Set(),occupancy=new Map(),demand=new Map(),slots=[];
  for(const a of r.assignments){
   if(!exact(a,["groupId","stationId"])||!groups.has(a.groupId)||seen.has(a.groupId)||!(a.stationId===null||stations.has(a.stationId)))return hold("invalid or duplicate assignment");
   seen.add(a.groupId);const size=groups.get(a.groupId),g=groupTotals.get(a.groupId);
   if(a.stationId===null)g.breakSlots++;
   else{
    g.assignedSlots++;if(r.durationSeconds===null)g.unknownSlots++;else g.knownScheduledSeconds+=r.durationSeconds;
    const s=stations.get(a.stationId);occupancy.set(s.id,(occupancy.get(s.id)??0)+size);
    for(const x of s.resources)demand.set(x.id,(demand.get(x.id)??0)+x.units*(x.basis==="per-person"?size:1));
   }
   slots.push({id:r.id+"/"+a.groupId,groupId:a.groupId,stationId:a.stationId,stationVersion:a.stationId===null?null:stations.get(a.stationId).stationVersion,groupSize:size,scheduledSeconds:r.durationSeconds,individualActualSeconds:null});
  }
  if([...occupancy].some(([s,n])=>n>stations.get(s).capacity))return hold("station capacity exceeded");
  if([...demand].some(([s,n])=>n>resources.get(s)))return hold("shared resource capacity exceeded");
  const start=offsetKnown?knownOffset:null;
  if(r.durationSeconds===null){unknown++;offsetKnown=false;}else{total+=r.durationSeconds;knownOffset+=r.durationSeconds;}
  const end=offsetKnown?knownOffset:null;
  results.push({roundId:r.id,startSeconds:start,endSeconds:end,durationSeconds:r.durationSeconds,slots,stationOccupancy:[...occupancy].map(([id,people])=>({id,people,capacity:stations.get(id).capacity})),resourceDemand:[...demand].map(([id,units])=>({id,units,capacity:resources.get(id)}))});
  if(i<input.rounds.length-1){if(input.transitionSeconds===null){unknown++;offsetKnown=false;}else{total+=input.transitionSeconds;knownOffset+=input.transitionSeconds;}}
 }
 if(total>86400)return hold("session duration limit");
 return {status:"REVIEW_REQUIRED",authority:"none",rounds:results,knownSessionSeconds:total,complete:unknown===0,unknownDurationCount:unknown,groupSchedules:[...groupTotals].map(([groupId,x])=>({groupId,...x,actualParticipationSeconds:null})),individualActualSeconds:null,resourceReservationsAuthorized:false,writeAuthorized:false};
 }catch{return hold("invalid rotation plan")}
}
function rotationTests(){
 const groups=[{id:"fixture-g1",members:["fixture-a","fixture-b"]},{id:"fixture-g2",members:["fixture-c","fixture-d"]}];
 const stations=[{id:"fixture-s1",stationVersion:1,capacity:2,resources:[{id:"fixture-bike",units:1,basis:"per-person"}]},{id:"fixture-s2",stationVersion:1,capacity:2,resources:[]}];
 const resources=[{id:"fixture-bike",capacity:2}];
 const rounds=[{id:"fixture-r1",durationSeconds:180,assignments:[{groupId:"fixture-g1",stationId:"fixture-s1"},{groupId:"fixture-g2",stationId:"fixture-s2"}]},{id:"fixture-r2",durationSeconds:120,assignments:[{groupId:"fixture-g1",stationId:"fixture-s2"},{groupId:"fixture-g2",stationId:"fixture-s1"}]}];
 const run=(extra={})=>rotationPreview({tenant:"fixture-team",sessionId:"fixture-session",revision:1,groups,stations,resources,rounds,transitionSeconds:30,...extra});
 const tests=[
 ["parallel durations counted once",()=>run().knownSessionSeconds===330],
 ["both groups have 300s scheduled",()=>run().groupSchedules.every(x=>x.knownScheduledSeconds===300)],
 ["transition separates rounds",()=>run().rounds[1].startSeconds===210&&run().rounds[1].endSeconds===330],
 ["resource usage per person",()=>run().rounds[0].resourceDemand[0].units===2],
 ["station version retained",()=>run().rounds[0].slots[0].stationVersion===1],
 ["same resource reused next round",()=>run().rounds[1].resourceDemand[0].units===2],
 ["shared resource clash held",()=>run({stations:[stations[0],{...stations[1],resources:stations[0].resources}]}).status==="HOLD"],
 ["station capacity clash held",()=>run({rounds:[{...rounds[0],assignments:rounds[0].assignments.map(x=>({...x,stationId:"fixture-s1"}))}]}).status==="HOLD"],
 ["station sharing allowed within capacity",()=>run({stations:[{...stations[0],capacity:4,resources:[]},stations[1]],rounds:[{...rounds[0],assignments:rounds[0].assignments.map(x=>({...x,stationId:"fixture-s1"}))}]}).rounds[0].stationOccupancy[0].people===4],
 ["per group resource demand distinct",()=>run({stations:[{...stations[0],resources:[{id:"fixture-bike",units:1,basis:"per-group"}]},stations[1]]}).rounds[0].resourceDemand[0].units===1],
 ["duplicate athlete across groups held",()=>run({groups:[groups[0],{...groups[1],members:["fixture-a"]}]}).status==="HOLD"],
 ["duplicate group assignment held",()=>run({rounds:[{...rounds[0],assignments:[rounds[0].assignments[0],rounds[0].assignments[0]]}]}).status==="HOLD"],
 ["missing group assignment held",()=>run({rounds:[{...rounds[0],assignments:[rounds[0].assignments[0]]}]}).status==="HOLD"],
 ["explicit break no assumed workload",()=>{const x=run({rounds:[{...rounds[0],assignments:[rounds[0].assignments[0],{groupId:"fixture-g2",stationId:null}]}]});return x.groupSchedules[1].breakSlots===1&&x.groupSchedules[1].knownScheduledSeconds===0&&x.groupSchedules[1].actualParticipationSeconds===null}],
 ["unknown round duration preserves missing offset",()=>{const x=run({rounds:[{...rounds[0],durationSeconds:null},rounds[1]]});return !x.complete&&x.rounds[1].startSeconds===null&&x.knownSessionSeconds===150}],
 ["unknown transition not zero",()=>{const x=run({transitionSeconds:null});return !x.complete&&x.rounds[1].startSeconds===null}],
 ["explicit zero transition valid",()=>run({transitionSeconds:0}).rounds[1].startSeconds===180],
 ["unknown resource denied",()=>run({resources:[]}).status==="HOLD"],
 ["duplicate resource demand denied",()=>run({stations:[{...stations[0],resources:[...stations[0].resources,...stations[0].resources]},stations[1]]}).status==="HOLD"],
 ["duplicate round identity denied",()=>run({rounds:[rounds[0],rounds[0]]}).status==="HOLD"],
 ["deterministic schedule",()=>JSON.stringify(run())===JSON.stringify(run())],
 ["no individual inference or authority",()=>run().individualActualSeconds===null&&!run().writeAuthorized&&!run().resourceReservationsAuthorized]
 ];return tests.map(([name,f])=>{try{return{name,pass:!!f()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {rotationPreview,rotationTests};
