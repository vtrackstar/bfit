// Research-only explicit phase-to-running-record linkage. Caller review is not authentication, no timer-derived physical exposure or writes.
function preparationLedger(input,prep,compile,routine,ledger,mixed,attempt,projection,adapters){
 const hold=reason=>({status:"HOLD",reason,authority:"none",writeAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const key=(...x)=>JSON.stringify(x);
 try{
 if(!exact(input,["preparation","ledger","links","expectedSnapshot"])||!Array.isArray(input.links)||input.links.length>8000)return hold("invalid preparation ledger scope");
 const p=prep(input.preparation,compile,routine),l=ledger(input.ledger,mixed,attempt,projection,adapters);
 if(p.status!=="REVIEW_REQUIRED"||l.status!=="REVIEW_REQUIRED")return hold("underlying preview held");
 const mi=input.ledger.mixedInput;
 if(input.preparation.tenant!==mi.scope.tenant||input.preparation.revision!==mi.revision||l.rows.some(r=>r.session!==input.preparation.sessionId))return hold("session or tenant mismatch");
 const items=new Map(),rows=new Map(l.rows.map(r=>[key(r.session,r.line,r.bout),r])),linked=new Set(),mappedItems=new Set(),details=[];
 for(const s of p.steps){
  const m=s.preparation,k=key(m.placementId,m.phaseId,m.itemId);
  if(m.kind==="prescription"){if(items.has(k))return hold("ambiguous prescription");items.set(k,{...m,stepId:s.stepId});}
 }
 for(const x of input.links){
  if(!exact(x,["session","line","bout","placementId","phaseId","itemId"]))return hold("invalid link");
  const k=key(x.session,x.line,x.bout),ik=key(x.placementId,x.phaseId,x.itemId),r=rows.get(k),item=items.get(ik);
  if(!r||!item||linked.has(k)||r.role!==item.role)return hold("duplicate, missing or conflicting phase mapping");
  const domain=mi.domains.find(d=>d.type==="physical"&&d.payload.bouts.some(b=>key(b.session,b.line,b.bout)===k))?"sprint":"endurance";
  if(item.modality!==domain)return hold("modality mismatch");
  linked.add(k);mappedItems.add(ik);details.push({...r,placementId:x.placementId,phaseId:x.phaseId,itemId:x.itemId,stepId:item.stepId});
 }
 if(linked.size!==rows.size)return hold("unmapped physical record");
 const unmapped=[...items].filter(([k,v])=>!mappedItems.has(k)).map(([k,v])=>({placementId:v.placementId,phaseId:v.phaseId,itemId:v.itemId,modality:v.modality}));
 const snapshot=JSON.stringify([p.sections.map(s=>s.snapshot),l.snapshot,input.links]);
 if(input.expectedSnapshot!==null&&input.expectedSnapshot!==snapshot)return hold("phase review stale");
 const reviewed=input.expectedSnapshot===snapshot&&p.sections.every(s=>!s.reviewRequired)&&l.reviewed;
 return {status:"REVIEW_REQUIRED",authority:"none",snapshot,reviewed,details,unmappedPrescriptions:unmapped,byRole:reviewed?l.byRole:null,byModeAndBasis:reviewed?l.byModeAndBasis:null,completeSession:false,actualExposureFromTimer:null,writeAuthorized:false};
 }catch{return hold("invalid preparation ledger")}
}
function prepLedgerTests(prep,compile,routine,ledger,mixed,attempt,projection,adapters){
 const tenant="fixture-team",scope={tenant,subject:"fixture-athlete"},sessionId="fixture-session",revision=1,date="2027-01-04";
 const d=(id,modality)=>({tenant,id:"fixture-"+id,version:1,label:id,framework:"custom",phases:[{id:"fixture-phase",label:"Preparation",tags:["technical"],items:[{id:"fixture-item",kind:"prescription",label:id,instructions:"Reviewed prescription",modality}]}]});
 const defs=[d("warm","endurance"),d("main","sprint")],placements=defs.map((d,i)=>({id:"fixture-placement-"+i,definitionId:d.id,version:1,role:i?"main":"warmup",expectedSnapshot:null}));
 const pi={tenant,sessionId,revision,definitions:defs,placements,stationVersions:[],routineVersions:[]};
 const sprint={session:sessionId,line:"fixture-sprint",bout:1,date,protocol:"fixture-sprint-proto",kind:"sprint",basis:"total",spec:{mode:"acceleration",runInM:null,timedZoneM:null,runOutM:null,totalM:30,scopeComplete:true,actualDistanceScope:"unknown"}};
 const end={line:"fixture-end",bout:1,protocol:"fixture-end-proto",mode:"run",distanceBasis:"route",role:"warmup",plannedDistanceM:800,plannedElapsedSeconds:240,plannedMovingSeconds:240,aerobicQualifies:false};
 const mi={scope,plan:"fixture-plan",revision,from:date,to:date,domains:[{type:"physical",payload:{bouts:[sprint],externalOverlapResolved:true}},{type:"endurance",payload:{sessions:[{id:sessionId,date,parent:{line:"fixture-parent",bout:1,protocol:"fixture-parent-proto"},plannedElapsedSeconds:null,plannedScopeComplete:false,segments:[end]}],actualContext:[],externalOverlapResolved:true}}],observations:[],crossDomainOverlapReviewed:true};
 const bindings=[sprint,end].map((b,i)=>({session:sessionId,line:b.line,bout:1,role:i?"warmup":"main",distanceBasis:"route",plannedSource:"fixture-source-"+i,actualSource:null,observationId:null,window:null}));
 const li={mixedInput:mi,bindings,expectedSnapshot:null};
 const links=bindings.map((b,i)=>({session:sessionId,line:b.line,bout:1,placementId:placements[1-i].id,phaseId:"fixture-phase",itemId:"fixture-item"}));
 const run=(extra={})=>preparationLedger({preparation:pi,ledger:li,links,expectedSnapshot:null,...extra},prep,compile,routine,ledger,mixed,attempt,projection,adapters);
 const pinned={...pi,placements:placements.map((p,i)=>({...p,expectedSnapshot:prep(pi,compile,routine).sections[i].snapshot}))};
 const pinnedLedger={...li,expectedSnapshot:ledger(li,mixed,attempt,projection,adapters).snapshot};
 const confirm=()=>{const x=run({preparation:pinned,ledger:pinnedLedger});return run({preparation:pinned,ledger:pinnedLedger,expectedSnapshot:x.snapshot});};
 const tests=[
 ["links actual prescription placeholders",()=>run().details.length===2],
 ["combined reviewed total 830m",()=>confirm().byModeAndBasis[0].plannedKnownM===830],
 ["phase role preserved",()=>confirm().byRole.find(r=>r.role==="warmup").plannedKnownM===800],
 ["unreviewed totals withheld",()=>run().byRole===null],
 ["missing link held",()=>run({links:[links[0]]}).status==="HOLD"],
 ["duplicate link held",()=>run({links:[...links,links[0]]}).status==="HOLD"],
 ["wrong role held",()=>run({links:[{...links[0],placementId:placements[0].id},links[1]]}).status==="HOLD"],
 ["wrong modality held",()=>run({preparation:{...pi,definitions:[defs[0],d("main","endurance")]}}).status==="HOLD"],
 ["different session held",()=>run({preparation:{...pi,sessionId:"fixture-other"}}).status==="HOLD"],
 ["stale combined snapshot held",()=>run({expectedSnapshot:"stale"}).status==="HOLD"],
 ["unmapped extra prescription retained",()=>{const x=run({preparation:{...pi,definitions:[{...defs[0],phases:[{...defs[0].phases[0],items:[...defs[0].phases[0].items,{...defs[0].phases[0].items[0],id:"fixture-extra"}]}]},defs[1]]}});return x.unmappedPrescriptions.length===1&&!x.completeSession}],
 ["timer cannot create exposure",()=>confirm().actualExposureFromTimer===null&&!confirm().writeAuthorized]
 ];return tests.map(([name,f])=>{try{return{name,pass:!!f()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {preparationLedger,prepLedgerTests};
