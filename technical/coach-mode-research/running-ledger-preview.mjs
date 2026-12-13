// Research-only reviewed running ledger. Source tokens and intervals are caller metadata, not authenticated provenance or real device reconciliation.
function runningLedger(input,mixed,attempt,projection,adapters){
 const hold=reason=>({status:"HOLD",reason,authority:"none",writeAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,70}$/.test(x);
 const key=(s,l,b)=>JSON.stringify([s,l,b]);
 const window=x=>exact(x,["start","end"])&&Number.isSafeInteger(x.start)&&Number.isSafeInteger(x.end)&&x.start>=0&&x.start<x.end&&x.end<=86400;
 const known=xs=>{const v=xs.filter(x=>x!==null);return v.length?v.reduce((n,x)=>n+x,0):null};
 try{
 if(!exact(input,["mixedInput","bindings","expectedSnapshot"])||!Array.isArray(input.bindings)||input.bindings.length>8000)return hold("bounded ledger required");
 const i=input.mixedInput;
 if(!Array.isArray(i?.domains)||i.domains.some(d=>!["physical","endurance"].includes(d.type))||i.domains.some(d=>d.type==="physical"&&d.payload.bouts.some(b=>b.kind!=="sprint")))return hold("running ledger accepts only sprint and endurance domains");
 const result=mixed(i,attempt,projection,adapters);if(result.status!=="REVIEW_REQUIRED")return hold("mixed domain validation held");
 const heads=attempt.observationHeads(i.observations,i.scope),byHead=new Map(heads.map(o=>[key(o.session,o.line,o.bout),o]));
 const entries=new Map(),enduranceContexts=new Map();
 for(const d of i.domains)if(d.type==="endurance")for(const c of d.payload.actualContext)enduranceContexts.set(c.observationId,c.window);
 for(const d of result.domains){
  if(d.type==="physical")for(const x of d.result.running.bouts)entries.set(key(x.session,x.line,x.bout),{session:x.session,line:x.line,bout:x.bout,date:x.date,mode:"run",basis:null,role:null,plannedM:x.plannedKnownM,plannedComplete:x.plannedComplete,actualM:x.actualKnownM,actualComplete:x.actualComplete});
  else for(const x of d.result.segments)entries.set(key(x.session,x.line,x.bout),{session:x.session,line:x.line,bout:x.bout,date:x.date,mode:x.mode,basis:x.distanceBasis,role:({warmup:"warmup",work:"main",recovery:"recovery",cooldown:"cooldown"})[x.role],plannedM:x.plannedDistanceM,plannedComplete:x.plannedDistanceM!==null,actualM:x.actualDistanceM,actualComplete:x.actualDistanceM!==null&&x.actualStatus==="completed"});
 }
 const seen=new Set(),plannedRefs=new Set(),actualRefs=new Set(),rows=[],intervals=[];
 for(const b of input.bindings){
  if(!exact(b,["session","line","bout","role","distanceBasis","plannedSource","actualSource","observationId","window"])||!["warmup","main","supplemental","recovery","cooldown"].includes(b.role)||!["route","indoor-device","pool-length"].includes(b.distanceBasis)||!id(b.plannedSource))return hold("invalid ledger binding");
  const k=key(b.session,b.line,b.bout),e=entries.get(k),o=byHead.get(k);
  if(!e||seen.has(k)||plannedRefs.has(b.plannedSource))return hold("duplicate or unknown physical source");
  seen.add(k);plannedRefs.add(b.plannedSource);
  if(e.role!==null&&e.role!==b.role||e.basis!==null&&e.basis!==b.distanceBasis||e.mode!=="swim"&&b.distanceBasis==="pool-length")return hold("role or distance basis conflicts with domain");
  if(b.observationId!==(o?.id??null))return hold("stale observation binding");
  if(o){
   if(!id(b.actualSource)||actualRefs.has(b.actualSource))return hold("duplicate or missing actual source");
   actualRefs.add(b.actualSource);
   if(b.window!==null&&!window(b.window))return hold("invalid interval");
   const expected=enduranceContexts.get(o.id);
   if(expected&&(b.window===null||b.window.start!==expected.start||b.window.end!==expected.end))return hold("endurance interval mismatch");
   if(!["completed","partial"].includes(o.status)&&b.window!==null)return hold("inactive observation interval");
   if(b.window!==null)intervals.push({date:e.date,...b.window});
  }else if(b.actualSource!==null||b.window!==null)return hold("unlogged actual cannot have source");
  rows.push({...e,role:b.role,basis:b.distanceBasis,plannedSource:b.plannedSource,actualSource:b.actualSource,observationId:b.observationId,window:b.window});
 }
 if(seen.size!==entries.size)return hold("ledger coverage incomplete");
 intervals.sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start||a.end-b.end);
 for(let j=1;j<intervals.length;j++)if(intervals[j].date===intervals[j-1].date&&intervals[j].start<intervals[j-1].end)return hold("cross-domain physical interval overlap");
 const snapshot=JSON.stringify([i, input.bindings]);
 if(input.expectedSnapshot!==null&&input.expectedSnapshot!==snapshot)return hold("ledger review stale");
 const reviewed=input.expectedSnapshot===snapshot;
 function summarize(v){
  const measured=v.filter(x=>x.actualM!==null),intervalCoverage=measured.filter(x=>x.window!==null).length;
  const reconciled=reviewed&&intervalCoverage===measured.length;
  return {records:v.length,plannedKnownM:known(v.map(x=>x.plannedM)),plannedComplete:v.every(x=>x.plannedComplete),actualDistanceRecords:measured.length,actualIntervalCoverage:intervalCoverage,actualKnownM:reconciled?known(v.map(x=>x.actualM)):null,actualComplete:reconciled&&v.every(x=>x.actualComplete),actualUnreconciledRecords:measured.length-intervalCoverage};
 }
 const bins=new Map(),roles=new Map();
 for(const x of rows){
  const k=JSON.stringify([x.mode,x.basis]),r=JSON.stringify([x.mode,x.basis,x.role]);
  if(!bins.has(k))bins.set(k,[]);bins.get(k).push(x);
  if(!roles.has(r))roles.set(r,[]);roles.get(r).push(x);
 }
 return {status:"REVIEW_REQUIRED",authority:"none",snapshot,reviewed,rows,byModeAndBasis:[...bins].map(([k,v])=>{const [mode,basis]=JSON.parse(k);return {mode,basis,...summarize(v)};}),byRole:[...roles].map(([k,v])=>{const [mode,basis,role]=JSON.parse(k);return {mode,basis,role,...summarize(v)};}),externalSourceCoverageVerified:false,measuredHighSpeedM:null,combinedElapsedSeconds:null,writeAuthorized:false};
 }catch{return hold("invalid source ledger")}
}
function ledgerTests(mixed,attempt,projection,adapters){
 const scope={tenant:"fixture-team",subject:"fixture-person"},plan="fixture-plan",revision=1,date="2027-01-04";
 const sprint={session:"fixture-day",line:"fixture-sprint",bout:1,date,protocol:"fixture-sprint-proto",kind:"sprint",basis:"total",spec:{mode:"fly",runInM:25,timedZoneM:15,runOutM:null,totalM:null,scopeComplete:false,actualDistanceScope:"total-reviewed"}};
 const e={line:"fixture-end",bout:1,protocol:"fixture-end-proto",mode:"run",distanceBasis:"route",role:"warmup",plannedDistanceM:1000,plannedElapsedSeconds:300,plannedMovingSeconds:300,aerobicQualifies:false};
 const session={id:"fixture-day",date,parent:{line:"fixture-parent",bout:1,protocol:"fixture-parent-proto"},plannedElapsedSeconds:null,plannedScopeComplete:false,segments:[e]};
 const obs=(id,b,kind,metrics)=>({id,...scope,plan,revision,session:session.id,line:b.line,bout:b.bout,kind,status:"completed",basis:"total",protocol:b.protocol,metrics,supersedes:null});
 const o=obs("fixture-o1",sprint,"sprint",[{key:"distance",value:45,unit:"m"},{key:"run_in",value:25,unit:"m"},{key:"timed_zone",value:15,unit:"m"}]),q=obs("fixture-o2",e,"endurance",[{key:"distance",value:950,unit:"m"},{key:"elapsed",value:300,unit:"s"}]);
 const domains=[{type:"physical",payload:{bouts:[sprint],externalOverlapResolved:true}},{type:"endurance",payload:{sessions:[session],actualContext:[{observationId:q.id,window:{start:0,end:300},movingSeconds:300,pairScopeReviewed:true}],externalOverlapResolved:true}}];
 const mi={scope,plan,revision,from:date,to:"2027-01-10",domains,observations:[o,q],crossDomainOverlapReviewed:true};
 const bind=(b,role,n,observationId,window)=>({session:session.id,line:b.line,bout:b.bout,role,distanceBasis:"route",plannedSource:"fixture-plan-src-"+n,actualSource:observationId?"fixture-actual-src-"+n:null,observationId,window});
 const bindings=[bind(sprint,"main",1,o.id,{start:300,end:310}),bind(e,"warmup",2,q.id,{start:0,end:300})];
 const run=(extra={})=>runningLedger({mixedInput:mi,bindings,expectedSnapshot:null,...extra},mixed,attempt,projection,adapters);
 const confirmed=(extra={})=>{const r=run(extra);return r.status==="REVIEW_REQUIRED"?run({...extra,expectedSnapshot:r.snapshot}):r};
 const tests=[
 ["planned sprint and warmup distance combined once",()=>run().byModeAndBasis[0].plannedKnownM===1040],
 ["unknown runout preserves incomplete planned distance",()=>!run().byModeAndBasis[0].plannedComplete],
 ["warmup and main views separate",()=>run().byRole.map(x=>x.plannedKnownM).join("|")==="40|1000"],
 ["unreviewed actual combined subtotal withheld",()=>run().byModeAndBasis[0].actualKnownM===null],
 ["confirmed actual combined distance",()=>confirmed().byModeAndBasis[0].actualKnownM===995],
 ["actual total not added to components",()=>confirmed().byRole[0].actualKnownM===45],
 ["touching intervals accepted",()=>confirmed().status==="REVIEW_REQUIRED"],
 ["overlapping cross-domain intervals held",()=>run({bindings:[{...bindings[0],window:{start:299,end:309}},bindings[1]]}).status==="HOLD"],
 ["missing sprint window holds unified actual distance",()=>{const x=confirmed({bindings:[{...bindings[0],window:null},bindings[1]]});return x.byModeAndBasis[0].actualKnownM===null&&x.byModeAndBasis[0].actualUnreconciledRecords===1}],
 ["duplicate planned source held",()=>run({bindings:[bindings[0],{...bindings[1],plannedSource:bindings[0].plannedSource}]}).status==="HOLD"],
 ["duplicate actual source held",()=>run({bindings:[bindings[0],{...bindings[1],actualSource:bindings[0].actualSource}]}).status==="HOLD"],
 ["missing ledger binding held",()=>run({bindings:[bindings[0]]}).status==="HOLD"],
 ["duplicate binding held",()=>run({bindings:[...bindings,bindings[0]]}).status==="HOLD"],
 ["endurance role cannot silently change",()=>run({bindings:[bindings[0],{...bindings[1],role:"main"}]}).status==="HOLD"],
 ["endurance interval cannot silently change",()=>run({bindings:[bindings[0],{...bindings[1],window:{start:1,end:301}}]}).status==="HOLD"],
 ["indoor and route totals separate",()=>confirmed({bindings:[{...bindings[0],distanceBasis:"indoor-device"},bindings[1]]}).byModeAndBasis.length===2],
 ["stale snapshot held",()=>run({bindings:[{...bindings[0],role:"warmup"},bindings[1]],expectedSnapshot:run().snapshot}).status==="HOLD"],
 ["correction invalidates observation binding",()=>{const c={...o,id:"fixture-correction",supersedes:o.id};return run({mixedInput:{...mi,observations:[o,c,q]}}).status==="HOLD"}],
 ["correction with new binding uses current head",()=>{const c={...o,id:"fixture-correction",supersedes:o.id,metrics:[{key:"distance",value:50,unit:"m"}]};return confirmed({mixedInput:{...mi,observations:[o,c,q]},bindings:[{...bindings[0],observationId:c.id},bindings[1]]}).byModeAndBasis[0].actualKnownM===1000}],
 ["unlogged sprint no inferred actual",()=>{const x=confirmed({mixedInput:{...mi,observations:[q]},bindings:[bind(sprint,"main",1,null,null),bindings[1]]});return x.byModeAndBasis[0].actualKnownM===950&&!x.byModeAndBasis[0].actualComplete}],
 ["no threshold estimate or external verification",()=>confirmed().measuredHighSpeedM===null&&!confirmed().externalSourceCoverageVerified&&!confirmed().writeAuthorized]
 ];return tests.map(([name,f])=>{try{return{name,pass:!!f()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {runningLedger,ledgerTests};
