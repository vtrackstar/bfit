// Research-only synchronized group rotation clock using existing replay and pinned definitions. No real reservations, authenticated roster, actual participation or writes.
function rotationTimerPreview(input,rotate,compile,replay){
 const hold=reason=>({status:"HOLD",reason,authority:"none",writeAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,70}$/.test(x);
 const ver=x=>Number.isSafeInteger(x)&&x>=1&&x<=1000000;
 const txt=x=>typeof x==="string"&&x.trim().length>0&&x.length<=500;
 const key=(id,v)=>JSON.stringify([id,v]);
 try{
 if(!exact(input,["rotation","stationVersions","stationBindings","expectedSnapshot","events"])||!Array.isArray(input.stationVersions)||input.stationVersions.length>1000||!Array.isArray(input.stationBindings)||input.stationBindings.length>100||!Array.isArray(input.events)||input.events.length>20000)return hold("bounded review input required");
 const r=rotate(input.rotation);if(r.status!=="REVIEW_REQUIRED")return hold("rotation validation held");
 const defs=new Map(),bindings=new Map();
 for(const s of input.stationVersions){
  if(!exact(s,["tenant","id","version","label","objectives","instructions"])||s.tenant!==input.rotation.tenant||!id(s.id)||!ver(s.version)||!txt(s.label)||!txt(s.instructions)||!Array.isArray(s.objectives)||s.objectives.length>12||!s.objectives.every(id)||new Set(s.objectives).size!==s.objectives.length||defs.has(key(s.id,s.version)))return hold("invalid station definition");
  defs.set(key(s.id,s.version),s);
 }
 for(const b of input.stationBindings){
  if(!exact(b,["stationId","definitionId","version"])||!id(b.stationId)||!id(b.definitionId)||!ver(b.version)||bindings.has(b.stationId)||!defs.has(key(b.definitionId,b.version)))return hold("invalid pinned binding");
  const location=input.rotation.stations.find(s=>s.id===b.stationId);
  if(!location||location.stationVersion!==b.version)return hold("station version mismatch");
  bindings.set(b.stationId,{...b,definition:defs.get(key(b.definitionId,b.version))});
 }
 if(bindings.size!==input.rotation.stations.length)return hold("unbound physical station");
 const blocks=[],roundByBlock=new Map();
 for(const [i,round] of r.rounds.entries()){
  const bid="fixture-rotation-round-"+(i+1);
  const slots=round.slots.map(s=>s.stationId===null?{...s,definition:null}:{...s,definition:{...bindings.get(s.stationId).definition}});
  roundByBlock.set(bid,{roundId:round.roundId,slots});
  blocks.push({id:bid,kind:"activity",label:"Rotation "+(i+1),seconds:round.durationSeconds,objectives:[],instructions:"Coach directs assigned stations."});
  if(i<r.rounds.length-1)blocks.push({id:"fixture-rotation-transition-"+(i+1),kind:"transition",label:"Rotate stations",seconds:input.rotation.transitionSeconds});
 }
 const plan={sessionId:input.rotation.sessionId,revision:input.rotation.revision,blocks},schedule=compile(plan);
 if(schedule.status!=="REVIEW_REQUIRED")return hold("timer compiler rejected rotation");
 // Exact review receipt deliberately includes group membership, resource configuration, station instructions and schedule.
 // Not a cryptographic signature; keep private, never log/publish real member data.
 const snapshot=JSON.stringify([input.rotation,[...bindings].sort((a,b)=>a[0].localeCompare(b[0])).map(([id,x])=>[id,x.definitionId,x.version,x.definition.label,x.definition.objectives,x.definition.instructions]),plan]);
 const reviewed=input.expectedSnapshot===snapshot;
 if(input.expectedSnapshot!==null&&!reviewed)return hold("rotation or station definition changed");
 if(input.events.length&&!reviewed)return hold("timer replay needs matching reviewed snapshot");
 const timer=replay({plan,events:input.events},compile);
 if(timer.status!=="REVIEW_REQUIRED")return hold("timer replay rejected");
 const displaySteps=schedule.steps.map(s=>({...s,rotation:roundByBlock.get(s.blockId)??null}));
 const timerRecords=timer.records.map(x=>({...x,roundId:roundByBlock.get(schedule.steps.find(s=>s.stepId===x.stepId)?.blockId)?.roundId??null,individualActualSeconds:null}));
 return {status:"REVIEW_REQUIRED",authority:"none",snapshot,reviewed,displaySteps,rotation:r,timer:{...timer,records:timerRecords},plan,individualActualSeconds:null,writeAuthorized:false};
 }catch{return hold("invalid rotation timer review")}
}
function rotationTimerTests(rotate,compile,replay){
 const tenant="fixture-team",rotation={tenant,sessionId:"fixture-session",revision:2,groups:[{id:"fixture-g1",members:["fixture-a"]},{id:"fixture-g2",members:["fixture-b"]}],stations:[{id:"fixture-s1",stationVersion:1,capacity:1,resources:[]},{id:"fixture-s2",stationVersion:1,capacity:1,resources:[]}],resources:[],rounds:[{id:"fixture-r1",durationSeconds:60,assignments:[{groupId:"fixture-g1",stationId:"fixture-s1"},{groupId:"fixture-g2",stationId:"fixture-s2"}]},{id:"fixture-r2",durationSeconds:30,assignments:[{groupId:"fixture-g1",stationId:"fixture-s2"},{groupId:"fixture-g2",stationId:"fixture-s1"}]}],transitionSeconds:10};
 const a={tenant,id:"fixture-drill",version:1,label:"Balance",objectives:[],instructions:"Use the marked space."},b={...a,version:2,label:"New balance"};
 const bindings=rotation.stations.map(s=>({stationId:s.id,definitionId:a.id,version:1}));
 const run=(extra={})=>rotationTimerPreview({rotation,stationVersions:[a,b],stationBindings:bindings,expectedSnapshot:null,events:[],...extra},rotate,compile,replay);
 const snapshot=run().snapshot,stepId=run().displaySteps[0].stepId;
 const events=[{seq:1,revision:2,stepId,atSeconds:0,action:"start",extensionSeconds:null},{seq:2,revision:2,stepId,atSeconds:60,action:"finish",extensionSeconds:null}];
 const tests=[
 ["one timer step per parallel round",()=>run().displaySteps.length===3],
 ["group instructions visible concurrently",()=>run().displaySteps[0].rotation.slots.length===2&&run().displaySteps[0].rotation.slots.every(s=>s.definition.instructions===a.instructions)],
 ["same definition two physical stations",()=>run().displaySteps[0].rotation.slots.map(s=>s.stationId).join("|")==="fixture-s1|fixture-s2"],
 ["timer duration not multiplied by groups",()=>run().rotation.knownSessionSeconds===100],
 ["preview requires review",()=>!run().reviewed],
 ["unreviewed timer events held",()=>run({events}).status==="HOLD"],
 ["reviewed timer replay",()=>{const x=run({expectedSnapshot:snapshot,events});return x.timer.records[0].groupTimerActiveSeconds===60&&x.timer.records[0].roundId==="fixture-r1"}],
 ["no individual participation inferred",()=>run({expectedSnapshot:snapshot,events}).timer.records[0].individualActualSeconds===null],
 ["new library version doesn't replace pinned one",()=>run({stationVersions:[a,b,{...b,version:3}],expectedSnapshot:snapshot}).reviewed],
 ["same version altered instructions held",()=>run({stationVersions:[{...a,instructions:"Changed"},b],expectedSnapshot:snapshot}).status==="HOLD"],
 ["changed group roster invalidates receipt",()=>run({rotation:{...rotation,groups:[rotation.groups[0],{...rotation.groups[1],members:["fixture-c"]}]},expectedSnapshot:snapshot}).status==="HOLD"],
 ["missing station binding held",()=>run({stationBindings:[bindings[0]]}).status==="HOLD"],
 ["foreign definition held",()=>run({stationVersions:[{...a,tenant:"fixture-other"},b]}).status==="HOLD"],
 ["version mismatch held",()=>run({stationBindings:[{...bindings[0],version:2},bindings[1]]}).status==="HOLD"],
 ["unknown round duration remains flexible",()=>run({rotation:{...rotation,rounds:[{...rotation.rounds[0],durationSeconds:null},rotation.rounds[1]]}}).displaySteps[0].plannedSeconds===null],
 ["resource clash rejected before timer",()=>run({rotation:{...rotation,rounds:[{...rotation.rounds[0],assignments:rotation.rounds[0].assignments.map(x=>({...x,stationId:"fixture-s1"}))}]}}).status==="HOLD"],
 ["no write authority",()=>!run().writeAuthorized]
 ];return tests.map(([name,f])=>{try{return{name,pass:!!f()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {rotationTimerPreview,rotationTimerTests};
