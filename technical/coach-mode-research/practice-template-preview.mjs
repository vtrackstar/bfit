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
function previewTemplate(body,source,target,context,deps){
 const hold=()=>({status:'HOLD',draft:null,writeAuthorized:false});
 try{
  if(!exact(target,['definition','groupRosters'])||!exact(context,['capture','flow'])||!Array.isArray(target.groupRosters)||!target.definition||target.definition.id===source.id||target.definition.tenant!==source.tenant||target.definition.date<=source.date)return hold();
  const d=target.definition,rosters=target.groupRosters;
  if(rosters.length!==body.groups.length||new Set(rosters.map(r=>r.group)).size!==rosters.length||rosters.some(r=>!exact(r,['group','athletes'])||!body.groups.some(g=>g.id===r.group)||!Array.isArray(r.athletes)))return hold();
  const plan={tenant:d.tenant,session:d.id,date:d.date,mode:body.mode,resources:body.resources,groups:body.groups.map(g=>({...g,athletes:rosters.find(r=>r.group===g.id).athletes})),shared:body.shared};
  const originalAssignments=new Set(source.streams.flatMap(s=>(s.kind==='heat'?s.definition.trials:s.definition.slots).map(r=>r.assignment)));
  const originalSlots=new Set(source.streams.flatMap(s=>(s.kind==='heat'?s.definition.trials:s.definition.slots).map(r=>r.id)));
  if(d.streams.some(s=>(s.kind==='heat'?s.definition.trials:s.definition.slots).some(r=>originalAssignments.has(r.assignment)||originalSlots.has(r.id))))return hold();
  if(!same(plannedTemplate(plan,d,body.bindings),body))return hold();
  const v=deps.teamPracticeOverview({flow:{plan,revision:0,accepted:[],request:null},practice:{session:d,revision:0,accepted:[],request:null},bindings:body.bindings},{flow:context.flow,practice:context.capture},deps);
  if(v.status!=='REVIEWED_DRAFT_ONLY')return hold();
  const draft={plan,bindings:body.bindings,definition:d},challenge=digest(['practice-template-v1',body,draft,context]);
  return {status:'REVIEW_REQUIRED',challenge,draft,summary:{athletes:d.athletes.length,groups:plan.groups.length,stations:d.streams.length,attendance:v.view.attendance,practiceRevision:0,flowRevision:0},writeAuthorized:false};
 }catch{return hold();}
}
export {plannedTemplate,previewTemplate};
