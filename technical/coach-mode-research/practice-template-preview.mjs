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
  else if(s.kind==='field'){
   const protocolOf=({id,athlete,assignment,block,attempt,...protocol})=>protocol;
   const protocols=unique(d.slots.map(protocolOf)),bound=bindings.find(b=>b.stream===s.id)?.block;
   const members=plan.groups.find(g=>g.blocks.some(b=>b.id===bound))?.athletes??definition.athletes;
   const counts=protocols.map(protocol=>{
    const expected=JSON.stringify(protocol),attempts=members.map(athlete=>{
     const rows=d.slots.filter(r=>r.athlete===athlete&&JSON.stringify(protocolOf(r))===expected).sort((a,b)=>a.attempt-b.attempt);
     if(!rows.length||rows.some((r,i)=>r.attempt!==i+1||r.assignment!==rows[0].assignment||r.block!==rows[0].block))throw Error('individual protocol requires explicit review');
     return rows.length;
    });
    if(!attempts.length||attempts.some(n=>n!==attempts[0]))throw Error('nonuniform field attempts require review');
    return attempts[0];
   });
   const order=[...new Set(d.slots.map(r=>protocols.findIndex(p=>same(p,protocolOf(r)))))];
   if(order.length!==protocols.length||order.some(i=>i<0))throw Error('held');
   configuration={protocols,...(counts.some(n=>n!==1)?{attemptCounts:counts}:{}),...(order.some((v,i)=>v!==i)?{protocolOrder:order}:{})};
  }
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
 if(edits.some(e=>e?.sequence!==undefined&&edits.filter(x=>x?.stream===e.stream).length!==1))throw Error('held');
 for(const e of edits){
  if(!e||!id(e.stream))throw Error('held');
  if(e.kind==='add-field'){
   if(!exact(e,['kind','stream','queue','block','group','label','resource','position','preset','attempts','shortSteps','takeoffSteps','mass','unit','punchRelease','halfRelease'])||!id(e.queue)||e.queue===e.stream||!['jump-technique','throw-technique'].includes(e.preset)||adjusted.streams.some(s=>s.id===e.queue)||adjusted.streams.length>38||adjusted.bindings.length>38||seen.has(e.queue))throw Error('held');
   // Use the same explicit reviewed rotation and technique validators as existing stations.
   const phase={kind:'add-station',stream:e.stream,block:e.block,group:e.group,label:e.label,resource:e.resource,position:e.position,distances:null};
   const added=adjustStations(adjusted,[phase]);const next=added.adjusted;
   next.streams.push({id:e.stream,kind:'field',configuration:{protocols:[]}},{id:e.queue,kind:'queue',configuration:{fieldStreams:[e.stream]}});
   next.bindings.push({stream:e.stream,block:e.block},{stream:e.queue,block:e.block});
   const jump=e.preset==='jump-technique';
   if(jump?(e.mass!==null||e.unit!==null||e.punchRelease!==null||e.halfRelease!==null):(e.shortSteps!==null||e.takeoffSteps!==null))throw Error('held');
   const edit=jump?{stream:e.stream,sequence:e.preset,attempts:e.attempts,shortSteps:e.shortSteps,takeoffSteps:e.takeoffSteps}:{stream:e.stream,sequence:e.preset,attempts:e.attempts,mass:e.mass,unit:e.unit,punchRelease:e.punchRelease,halfRelease:e.halfRelease};
   const configured=adjustStations(next,[edit]);const block=[...configured.adjusted.groups.flatMap(g=>g.blocks),...configured.adjusted.shared].find(b=>b.id===e.block);block.label=e.label.trim();
   Object.assign(adjusted,configured.adjusted);seen.add(e.stream);seen.add(e.queue);
   changes.push({block:e.block,kind:'new field station',original:'Not in template',replacement:e.label.trim()+' · '+configured.changes[0].replacement});continue;
  }
  if(e.kind==='add-station'){
   if(!exact(e,['kind','stream','block','group','label','resource','position','distances'])||!id(e.block)||!(e.group==='shared'||id(e.group))||typeof e.label!=='string'||!e.label.trim()||e.label.length>120||/[\u0000-\u001f\u007f]/.test(e.label)||!(e.resource===null||adjusted.resources.some(r=>r.id===e.resource))||adjusted.streams.some(s=>s.id===e.stream)||[...adjusted.groups.flatMap(g=>g.blocks),...adjusted.shared].some(b=>b.id===e.block)||seen.has(e.stream))throw Error('held');
   const phases=e.group==='shared'?adjusted.shared:adjusted.groups.find(g=>g.id===e.group)?.blocks;
   if(!phases||!Number.isSafeInteger(e.position)||e.position<1||e.position>phases.length+1||phases.length>=40)throw Error('held');
   if(e.distances!==null&&(!Array.isArray(e.distances)||!e.distances.length||e.distances.length>30||e.distances.some((v,i)=>typeof v!=='number'||!Number.isFinite(v)||v<=0||v>100000||i>0&&v<=e.distances[i-1])))throw Error('held');
   if(e.distances!==null&&(adjusted.streams.length>=40||adjusted.bindings.length>=40))throw Error('held');
   seen.add(e.stream);phases.splice(e.position-1,0,{id:e.block,label:e.label.trim(),resource:e.resource});
   if(e.distances!==null){adjusted.streams.push({id:e.stream,kind:'heat',configuration:{mode:'shared',unit:'m',checkpoints:e.distances.map((distance,i)=>({id:'fixture-custom-cp-'+(i+1),distance}))}});adjusted.bindings.push({stream:e.stream,block:e.block});}
   changes.push({block:e.block,kind:'new '+(e.distances===null?'untracked activity':'timing station'),original:'Not in template',replacement:e.label.trim()+' · '+(e.group==='shared'?'Whole team':adjusted.groups.find(g=>g.id===e.group).label)+' · position '+e.position+(e.distances===null?'':' · '+e.distances.join(' / ')+' m')});continue;
  }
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
   if(exact(e,['stream','sequence','attempts','mass','unit','punchRelease','halfRelease'])){
    if(e.sequence!=='throw-technique'||!Array.isArray(e.attempts)||e.attempts.length!==3||e.attempts.some(n=>!Number.isSafeInteger(n)||n<1||n>100)||typeof e.mass!=='number'||!Number.isFinite(e.mass)||e.mass<=0||e.mass>100||!['lb','kg'].includes(e.unit)||typeof e.punchRelease!=='boolean'||typeof e.halfRelease!=='boolean')throw Error('held');
    // Explicit shot-put sequence only; other implements require a reviewed configuration.
    const old=station.configuration.protocols.map(p=>p.drill).join(' / ');
    const make=(drill,kind,release)=>({event:'fixture-shot',kind,metric:kind==='throw'?'distance':'completion',unit:kind==='throw'?'m':null,implement:{type:'fixture-shot',mass:e.mass,unit:e.unit},drill,protocol:kind==='throw'?'fixture-tape':'fixture-coach',release});
    const protocols=[make('Punch drill','drill',e.punchRelease),make('Half-turn drill','drill',e.halfRelease),make('Full throw','throw',true)];
    station.configuration={protocols,attemptCounts:e.attempts};
    const binding=body.bindings.find(b=>b.stream===station.id),block=[...adjusted.groups.flatMap(g=>g.blocks),...adjusted.shared].find(b=>b.id===binding?.block);
    if(!block)throw Error('held');block.label='Throw technique';
    changes.push({stream:e.stream,kind:'field drill sequence',original:old,replacement:protocols.map((p,i)=>e.attempts[i]+' × '+p.drill+' ('+(p.release?'release':'no release')+'; '+(p.metric==='completion'?'completion only':'measured distance')+')').join(' / ')+' · '+e.mass+' '+e.unit+' shot'});
    continue;
   }
   if(exact(e,['stream','sequence','attempts','shortSteps','takeoffSteps'])){
    if(e.sequence!=='jump-technique'||!Array.isArray(e.attempts)||e.attempts.length!==3||e.attempts.some(n=>!Number.isSafeInteger(n)||n<1||n>100)||![e.shortSteps,e.takeoffSteps].every(n=>Number.isSafeInteger(n)&&n>=1&&n<=100))throw Error('held');
    const old=station.configuration.protocols.map(p=>p.drill).join(' / '),make=(drill,kind,steps,landing)=>({event:'fixture-lj',kind,metric:landing?'distance':'completion',unit:landing?'m':null,implement:null,drill,protocol:landing?'fixture-tape':'fixture-coach',approach:{steps,landing}});
    const protocols=[make('Standing broad jump','jump',0,true),make(e.shortSteps+'-step long jump','jump',e.shortSteps,true),make(e.takeoffSteps+'-step takeoff only','drill',e.takeoffSteps,false)];
    station.configuration={protocols,attemptCounts:e.attempts};
    const binding=body.bindings.find(b=>b.stream===station.id),block=[...adjusted.groups.flatMap(g=>g.blocks),...adjusted.shared].find(b=>b.id===binding?.block);
    if(!block)throw Error('held');block.label='Jump technique';
    changes.push({stream:e.stream,kind:'field drill sequence',original:old,replacement:protocols.map((p,i)=>e.attempts[i]+' × '+p.drill).join(' / ')});
    continue;
   }
   if(exact(e,['stream','protocolIndex','attempts'])){
    const c=station.configuration,key=e.stream+'|attempts|'+e.protocolIndex;
    if(!Number.isSafeInteger(e.protocolIndex)||e.protocolIndex<0||!c.protocols[e.protocolIndex]||seen.has(key)||!Number.isSafeInteger(e.attempts)||e.attempts<1||e.attempts>100)throw Error('held');
    const counts=c.attemptCounts??c.protocols.map(()=>1),before=counts[e.protocolIndex];
    if(before===e.attempts)throw Error('held');seen.add(key);
    counts[e.protocolIndex]=e.attempts;c.attemptCounts=counts;
    changes.push({stream:e.stream,kind:c.protocols[e.protocolIndex].drill+' attempts per athlete',original:String(before),replacement:String(e.attempts)});
    continue;
   }
   if(!exact(e,['stream','protocolIndex','mass','unit'])||!Number.isSafeInteger(e.protocolIndex)||e.protocolIndex<0||typeof e.mass!=='number'||!Number.isFinite(e.mass)||e.mass<=0||e.mass>100||!['lb','kg'].includes(e.unit))throw Error('held');
   const key=e.stream+'|'+e.protocolIndex,protocol=station.configuration.protocols[e.protocolIndex];
   if(seen.has(key)||!protocol?.implement||!['throw','drill'].includes(protocol.kind)||protocol.implement.mass===e.mass&&protocol.implement.unit===e.unit)throw Error('held');
   seen.add(key);const before=protocol.implement;
   protocol.implement={...before,mass:e.mass,unit:e.unit};
   changes.push({stream:e.stream,kind:protocol.drill+' implement',original:before.mass+' '+before.unit,replacement:e.mass+' '+e.unit});
  }else throw Error('held');
 }
 for(const s of adjusted.streams.filter(s=>s.kind==='field')){
  const protocols=s.configuration.protocols;
  if(new Set(protocols.map(x=>JSON.stringify(x))).size!==protocols.length)throw Error('held');
  const originalOrder=s.configuration.protocolOrder??protocols.map((_,i)=>i);
  const pairs=protocols.map((protocol,i)=>({protocol,count:s.configuration.attemptCounts?.[i]??1,oldIndex:i})).sort((a,b)=>JSON.stringify(a.protocol).localeCompare(JSON.stringify(b.protocol)));
  const order=originalOrder.map(i=>pairs.findIndex(p=>p.oldIndex===i));
  s.configuration={protocols:pairs.map(x=>x.protocol),...(pairs.some(x=>x.count!==1)?{attemptCounts:pairs.map(x=>x.count)}:{}),...(order.some((v,i)=>v!==i)?{protocolOrder:order}:{})};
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
  if(!same(plannedTemplate(plan,d,adjusted.bindings),adjusted))return hold();
  const v=deps.teamPracticeOverview({flow:{plan,revision:0,accepted:[],request:null},practice:{session:d,revision:0,accepted:[],request:null},bindings:adjusted.bindings},{flow:context.flow,practice:context.capture},deps);
  if(v.status!=='REVIEWED_DRAFT_ONLY')return hold();
  const draft={plan,bindings:adjusted.bindings,definition:d},challenge=digest(['practice-template-v3',body,draft,context,changes,target.stationEdits??[]]);
  return {status:'REVIEW_REQUIRED',challenge,draft,changes,summary:{athletes:d.athletes.length,groups:plan.groups.length,stations:d.streams.length,attendance:v.view.attendance,practiceRevision:0,flowRevision:0},writeAuthorized:false};
 }catch{return hold();}
}
export {plannedTemplate,previewTemplate,adjustStations};
