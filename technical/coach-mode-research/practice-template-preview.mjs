// Reusable planned practice structure only. No roster, actuals, assignments or grants.
import {createHash} from 'node:crypto';
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const id=x=>typeof x==='string'&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
function plannedTemplate(plan,definition,bindings){
 const unique=rows=>[...new Map(rows.map(x=>[JSON.stringify(x),x])).values()].sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
 const streams=definition.streams.map(s=>{
  const d=s.definition;
  let configuration;
  if(s.kind==='heat')configuration={mode:d.mode,unit:d.unit,checkpoints:d.checkpoints};
  else if(s.kind==='field')configuration={protocols:unique(d.slots.map(({id,athlete,assignment,block,attempt,...protocol})=>protocol))};
  else if(s.kind==='queue')configuration={fieldStreams:[...new Set(d.slots.map(slot=>definition.streams.find(f=>f.kind==='field'&&f.definition.slots.some(x=>x.id===slot.id))?.id))].sort()};
  else throw Error('unknown station');
  return {id:s.id,kind:s.kind,configuration};
 });
 return JSON.parse(JSON.stringify({mode:plan.mode,resources:plan.resources,groups:plan.groups.map(({athletes,...g})=>g),shared:plan.shared,streams,bindings}));
}
// Narrow reviewed station changes. All geometry remains in a new occurrence only.
function adjustStations(body,edits=[]){
 if(!Array.isArray(edits)||edits.length>30)throw Error('held');
 const adjusted=structuredClone(body),changes=[],seen=new Set();
 for(const e of edits){
  if(!e||!id(e.stream))throw Error('held');
  const station=adjusted.streams.find(s=>s.id===e.stream);
  if(!station)throw Error('held');
  if(station.kind==='heat'){
   if(!exact(e,['stream','distances'])||seen.has(e.stream)||!Array.isArray(e.distances)||!e.distances.length||e.distances.length>30||e.distances.some((v,i)=>typeof v!=='number'||!Number.isFinite(v)||v<=0||v>100000||i&&v<=e.distances[i-1]))throw Error('held');
   const c=station.configuration,old=c.checkpoints.map(x=>x.distance);
   if(same(old,e.distances))throw Error('held');
   seen.add(e.stream);
   c.checkpoints=e.distances.map((distance,i)=>({id:'fixture-adjusted-cp-'+(i+1),distance}));
   changes.push({stream:e.stream,kind:'timing checkpoints',original:old.join(' / ')+' '+c.unit,replacement:e.distances.join(' / ')+' '+c.unit});
  }else if(station.kind==='field'){
   if(!exact(e,['stream','protocolIndex','mass','unit'])||!Number.isSafeInteger(e.protocolIndex)||e.protocolIndex<0||typeof e.mass!=='number'||!Number.isFinite(e.mass)||e.mass<=0||e.mass>100||!['lb','kg'].includes(e.unit))throw Error('held');
   const key=e.stream+'|'+e.protocolIndex,protocol=station.configuration.protocols[e.protocolIndex];
   if(seen.has(key)||!protocol?.implement||protocol.kind!=='throw'||protocol.implement.mass===e.mass&&protocol.implement.unit===e.unit)throw Error('held');
   seen.add(key);const before=protocol.implement;
   protocol.implement={...before,mass:e.mass,unit:e.unit};
   changes.push({stream:e.stream,kind:protocol.drill+' implement',original:before.mass+' '+before.unit,replacement:e.mass+' '+e.unit});
  }else throw Error('held');
 }
 for(const s of adjusted.streams.filter(s=>s.kind==='field')){
  const protocols=s.configuration.protocols;
  if(new Set(protocols.map(x=>JSON.stringify(x))).size!==protocols.length)throw Error('held');
  protocols.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
 }
 return {adjusted,changes};
}
function previewTemplate(body,source,target,context,deps){
 const hold=()=>({status:'HOLD',draft:null,writeAuthorized:false});
 try{
  if(!(exact(target,['definition','groupRosters'])||exact(target,['definition','groupRosters','adjustments'])||exact(target,['definition','groupRosters','adjustments','stationEdits']))||!exact(context,['capture','flow'])||!Array.isArray(target.groupRosters)||!target.definition||target.definition.id===source.id||target.definition.tenant!==source.tenant||target.definition.date<=source.date)return hold();
  const d=target.definition,rosters=target.groupRosters;
  if(rosters.length!==body.groups.length||new Set(rosters.map(r=>r.group)).size!==rosters.length||rosters.some(r=>!exact(r,['group','athletes'])||!body.groups.some(g=>g.id===r.group)||!Array.isArray(r.athletes)))return hold();
  const adjustments=target.adjustments??[],stationReview=adjustStations(body,target.stationEdits??[]),adjusted=stationReview.adjusted;
  if(!Array.isArray(adjustments)||adjustments.length>40||new Set(adjustments.map(x=>x?.block)).size!==adjustments.length)return hold();
  const changes=[...stationReview.changes];
  for(const a of adjustments){
   if(!exact(a,['block','label'])||!id(a.block)||typeof a.label!=='string'||!a.label.trim()||a.label.length>120||/[\u0000-\u001f\u007f]/.test(a.label)||body.bindings.some(b=>b.block===a.block))return hold();
   const block=[...adjusted.groups.flatMap(g=>g.blocks),...adjusted.shared].find(b=>b.id===a.block);
   if(!block||block.label===a.label)return hold();
   changes.push({block:a.block,original:block.label,replacement:a.label});block.label=a.label;
  }
  const plan={tenant:d.tenant,session:d.id,date:d.date,mode:adjusted.mode,resources:adjusted.resources,groups:adjusted.groups.map(g=>({...g,athletes:rosters.find(r=>r.group===g.id).athletes})),shared:adjusted.shared};
  const originalAssignments=new Set(source.streams.flatMap(s=>(s.kind==='heat'?s.definition.trials:s.definition.slots).map(r=>r.assignment)));
  const originalSlots=new Set(source.streams.flatMap(s=>(s.kind==='heat'?s.definition.trials:s.definition.slots).map(r=>r.id)));
  if(d.streams.some(s=>(s.kind==='heat'?s.definition.trials:s.definition.slots).some(r=>originalAssignments.has(r.assignment)||originalSlots.has(r.id))))return hold();
  if(!same(plannedTemplate(plan,d,body.bindings),adjusted))return hold();
  const v=deps.teamPracticeOverview({flow:{plan,revision:0,accepted:[],request:null},practice:{session:d,revision:0,accepted:[],request:null},bindings:body.bindings},{flow:context.flow,practice:context.capture},deps);
  if(v.status!=='REVIEWED_DRAFT_ONLY')return hold();
  const draft={plan,bindings:body.bindings,definition:d},challenge=digest(['practice-template-v3',body,draft,context,changes,target.stationEdits??[]]);
  return {status:'REVIEW_REQUIRED',challenge,draft,changes,summary:{athletes:d.athletes.length,groups:plan.groups.length,stations:d.streams.length,attendance:v.view.attendance,practiceRevision:0,flowRevision:0},writeAuthorized:false};
 }catch{return hold();}
}
export {plannedTemplate,previewTemplate,adjustStations};
