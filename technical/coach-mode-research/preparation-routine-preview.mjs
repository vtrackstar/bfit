// Research-only versioned preparation phases. Framework labels are descriptive, not physiological guarantees or verified authorization.
function preparationPreview(input,compile,routine){
 const hold=reason=>({status:"HOLD",reason,authority:"none",writeAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,70}$/.test(x);
 const ver=x=>Number.isSafeInteger(x)&&x>=1&&x<=1000000;
 const text=x=>typeof x==="string"&&x.trim().length>0&&x.length<=500;
 try{
 if(!exact(input,["tenant","sessionId","revision","definitions","placements","stationVersions","routineVersions"])||![input.tenant,input.sessionId].every(id)||!ver(input.revision)||!Array.isArray(input.definitions)||input.definitions.length>500||!Array.isArray(input.placements)||!input.placements.length||input.placements.length>100)return hold("invalid preparation scope");
 const defs=new Map(),seen=new Set(),sections=[],blocks=[],meta=new Map();
 for(const d of input.definitions){
  if(!exact(d,["tenant","id","version","label","framework","phases"])||d.tenant!==input.tenant||!id(d.id)||!ver(d.version)||!text(d.label)||!["simple","ramp","pape-oriented","custom"].includes(d.framework)||!Array.isArray(d.phases)||!d.phases.length||d.phases.length>30)return hold("invalid preparation definition");
  const k=JSON.stringify([d.id,d.version]);if(defs.has(k))return hold("duplicate definition");
  const phaseIds=new Set();
  for(const ph of d.phases){
   if(!exact(ph,["id","label","tags","items"])||!id(ph.id)||phaseIds.has(ph.id)||!text(ph.label)||!Array.isArray(ph.tags)||ph.tags.length>12||!ph.tags.every(x=>["raise","activate","mobilize","potentiate","conditioning","recovery","specific-ramp-up","technical","game","custom"].includes(x))||new Set(ph.tags).size!==ph.tags.length||!Array.isArray(ph.items)||!ph.items.length||ph.items.length>100)return hold("invalid phase");
   phaseIds.add(ph.id);
   const items=new Set();
   for(const x of ph.items){
    if(!x||!id(x.id)||items.has(x.id))return hold("duplicate phase item");items.add(x.id);
    if(x.kind==="activity"){if(!exact(x,["id","kind","label","seconds","instructions","objectives"]))return hold("invalid activity");}
    else if(x.kind==="transition"){if(!exact(x,["id","kind","label","seconds"]))return hold("invalid transition");}
    else if(x.kind==="routine"){if(!exact(x,["id","kind","routineId","version"])||!id(x.routineId)||!ver(x.version))return hold("invalid routine reference");}
    else if(x.kind==="prescription"){if(!exact(x,["id","kind","label","instructions","modality"])||!text(x.label)||!text(x.instructions)||!["sprint","strength","jump","plyometric","isometric","endurance","agility","mobility","throw","skill"].includes(x.modality))return hold("invalid prescription");}
    else return hold("unsupported preparation item");
   }
  }
  defs.set(k,d);
 }
 for(const p of input.placements){
  if(!exact(p,["id","definitionId","version","role","expectedSnapshot"])||!id(p.id)||seen.has(p.id)||!id(p.definitionId)||!ver(p.version)||!["warmup","main","supplemental","cooldown","recovery"].includes(p.role))return hold("invalid placement");
  seen.add(p.id);const d=defs.get(JSON.stringify([p.definitionId,p.version]));if(!d)return hold("missing pinned preparation");
  const phaseViews=[],nestedSnapshots=[];
  for(const ph of d.phases){
   const items=[];
   for(const x of ph.items){
    if(blocks.length>=100)return hold("expanded block limit");
    const bid="fixture-prep-"+(blocks.length+1);
    let block,detail;
    if(x.kind==="routine"){
     const v=routine({tenant:input.tenant,sessionId:input.sessionId,revision:input.revision,stationVersions:input.stationVersions,routineVersions:input.routineVersions,placements:[{id:bid,routineId:x.routineId,version:x.version,expectedSnapshot:null}]},compile);
     if(v.status!=="REVIEW_REQUIRED")return hold("routine resolution failed");
     // Resolve validated definition to the same scheduler block, retaining its exact nested snapshot.
     const r=input.routineVersions.find(y=>y.id===x.routineId&&y.version===x.version);
     const stations=r.stationRefs.map(ref=>{const s=input.stationVersions.find(y=>y.id===ref.stationId&&y.version===ref.version);return {id:ref.occurrence,label:s.label,objectives:[...s.objectives]};});
     block={id:bid,kind:"circuit",label:r.label,stations,laps:r.laps,setsPerStation:r.setsPerStation,timing:r.timing,reverseTimingLaps:r.reverseTimingLaps,reverseStationLaps:r.reverseStationLaps,restPlacement:r.restPlacement,lapRestSeconds:r.lapRestSeconds,stationRestSeconds:r.stationRestSeconds};
     nestedSnapshots.push([ph.id,x.id,v.bindings[0].snapshot]);detail={kind:x.kind,instructionsByStation:v.bindings[0].stations};
    }else if(x.kind==="prescription"){
     // Untimed, manual prescription placeholder only; quantitative dose remains in the real domain record.
     block={id:bid,kind:"activity",label:x.label,seconds:null,instructions:x.instructions,objectives:[]};
     detail={kind:x.kind,modality:x.modality,requiresDomainMapping:true};
    }else{
     block={...x,id:bid};detail={kind:x.kind};
    }
    blocks.push(block);meta.set(bid,{placementId:p.id,role:p.role,phaseId:ph.id,phaseLabel:ph.label,tags:[...ph.tags],itemId:x.id,...detail});
    items.push({itemId:x.id,blockId:bid,kind:x.kind});
   }
   phaseViews.push({id:ph.id,label:ph.label,tags:[...ph.tags],items});
  }
  const snapshot=JSON.stringify([p.role,d,nestedSnapshots]);
  if(p.expectedSnapshot!==null&&p.expectedSnapshot!==snapshot)return hold("preparation snapshot changed");
  sections.push({placementId:p.id,definitionId:d.id,version:d.version,label:d.label,role:p.role,framework:d.framework,phases:phaseViews,snapshot,reviewRequired:p.expectedSnapshot===null});
 }
 const plan={sessionId:input.sessionId,revision:input.revision,blocks},schedule=compile(plan);
 if(schedule.status!=="REVIEW_REQUIRED")return hold("scheduler held");
 return {status:"REVIEW_REQUIRED",authority:"none",sections,plan,steps:schedule.steps.map(s=>({...s,preparation:meta.get(s.blockId)})),knownPlannedSeconds:schedule.knownPlannedSeconds,complete:schedule.complete,actualExposure:null,physiologicalEffect:null,assignmentAuthorized:false,writeAuthorized:false};
 }catch{return hold("invalid preparation structure")}
}
function preparationTests(compile,routine){
 const tenant="fixture-team",activity=(id,label,seconds=60)=>({id:"fixture-"+id,kind:"activity",label,seconds,instructions:"Coach-directed preparation.",objectives:[]});
 const phase=(id,tags,items)=>({id:"fixture-"+id,label:id,tags,items});
 const simple={tenant,id:"fixture-simple",version:1,label:"General prep",framework:"simple",phases:[phase("general",[],[activity("move","Movement")])]};
 const ramp={...simple,id:"fixture-ramp",framework:"ramp",phases:[phase("raise",["raise"],[activity("move","Easy movement")]),phase("am",["activate","mobilize"],[activity("mob","Mobility")]),phase("pot",["potentiate"],[{id:"fixture-sprint",kind:"prescription",label:"Acceleration",instructions:"Use reviewed sprint prescription.",modality:"sprint"}])]};
 const pape={...simple,id:"fixture-pape",framework:"pape-oriented",phases:[phase("conditioning",["conditioning"],[{id:"fixture-lift",kind:"prescription",label:"Conditioning lift",instructions:"Use reviewed strength prescription.",modality:"strength"}]),phase("recovery",["recovery"],[{id:"fixture-rest",kind:"transition",label:"Recovery",seconds:null}])]};
 const station={tenant,id:"fixture-station",version:1,label:"Mobility",objectives:[],instructions:"Controlled movement."},rt={tenant,id:"fixture-routine",version:1,label:"Mobility sequence",stationRefs:[{occurrence:"fixture-occurrence",stationId:station.id,version:1}],laps:1,setsPerStation:1,timing:[{work:30,rest:0}],reverseTimingLaps:[],reverseStationLaps:[],restPlacement:"none",lapRestSeconds:0,stationRestSeconds:0};
 const custom={...simple,id:"fixture-custom",framework:"custom",phases:[phase("game",["game"],[activity("game","Coach game",null)]),phase("mobility",["custom"],[{id:"fixture-ref",kind:"routine",routineId:rt.id,version:1}])]};
 const place=(d,id="first",role="warmup")=>({id:"fixture-"+id,definitionId:d.id,version:d.version,role,expectedSnapshot:null});
 const run=(placements=[place(simple)],extra={})=>preparationPreview({tenant,sessionId:"fixture-session",revision:1,definitions:[simple,ramp,pape,custom],placements,stationVersions:[station],routineVersions:[rt],...extra},compile,routine);
 const old=run().sections[0].snapshot,customOld=run([place(custom)]).sections[0].snapshot;
 const tests=[
 ["simple one phase valid",()=>run().knownPlannedSeconds===60],
 ["RAMP supports combined activation and mobilization",()=>run([place(ramp)]).sections[0].phases[1].tags.length===2],
 ["untimed sprint prescription remains unresolved",()=>!run([place(ramp)]).complete&&run([place(ramp)]).steps[2].preparation.requiresDomainMapping],
 ["PAPE conditioning and recovery separately retained",()=>run([place(pape)]).sections[0].phases.map(p=>p.tags[0]).join("|")==="conditioning|recovery"],
 ["no automatic physiological effect",()=>run([place(pape)]).physiologicalEffect===null],
 ["no inferred exercise exposure",()=>run([place(ramp)]).actualExposure===null],
 ["custom game and nested routine compile",()=>{const x=run([place(custom)]);return x.knownPlannedSeconds===30&&!x.complete&&x.steps.some(s=>s.preparation.instructionsByStation?.[0].instructions===station.instructions)}],
 ["same routine reused as cooldown",()=>run([place(simple),place(simple,"second","cooldown")]).steps.map(s=>s.preparation.role).join("|")==="warmup|cooldown"],
 ["same definition twice unique step identity",()=>{const x=run([place(simple),place(simple,"second")]);return new Set(x.steps.map(s=>s.stepId)).size===2}],
 ["old snapshot matches",()=>!run([{...place(simple),expectedSnapshot:old}]).sections[0].reviewRequired],
 ["changed definition held",()=>run([{...place(simple),expectedSnapshot:old}],{definitions:[{...simple,label:"New name"}]}).status==="HOLD"],
 ["changed nested instruction held",()=>run([{...place(custom),expectedSnapshot:customOld}],{stationVersions:[{...station,instructions:"Different"}]}).status==="HOLD"],
 ["role change invalidates review",()=>run([{...place(simple,"first","main"),expectedSnapshot:old}]).status==="HOLD"],
 ["foreign scope held",()=>run([place(simple)],{definitions:[{...simple,tenant:"fixture-other"}]}).status==="HOLD"],
 ["duplicate placement held",()=>run([place(simple),place(simple)]).status==="HOLD"],
 ["unknown framework held",()=>run([place(simple)],{definitions:[{...simple,framework:"unknown"}]}).status==="HOLD"],
 ["not forcing RAMP phase order",()=>run([place(ramp)],{definitions:[{...ramp,phases:[ramp.phases[1],ramp.phases[0]]}]}).status==="REVIEW_REQUIRED"],
 ["no authority",()=>!run().assignmentAuthorized&&!run().writeAuthorized]
 ];return tests.map(([name,f])=>{try{return{name,pass:!!f()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {preparationPreview,preparationTests};
