// Loopback-only fictional roster provisioning. No actual account or assignment authority.
import {adjustStations} from './practice-template-preview.mjs';
import {createHash} from 'node:crypto';
const id=x=>typeof x==='string'&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const roster=[{id:'fixture-a',name:'Alex',group:'fixture-throws'},{id:'fixture-e',name:'Taylor',group:'fixture-throws'},{id:'fixture-b',name:'Jordan',group:'fixture-runs'},{id:'fixture-c',name:'Sam',group:'fixture-runs'},{id:'fixture-d',name:'Casey',group:'fixture-runs'}];
const customTimerActor=(station,role)=>'fixture-timer-'+createHash('sha256').update(JSON.stringify([station,role])).digest('hex').slice(0,40);
function templateDemoRoutes(store,tenant,session,actor){
 const get=()=>({templates:store.listPracticeTemplates(tenant,actor),practices:store.listTemplatePractices(tenant,actor),roster,savedGroups:store.practiceSavedGroups(tenant,session,actor)});
 function provision(x){
  if(!(exact(x,['template','version','date','athletes','adjustments','assistants'])||exact(x,['template','version','date','athletes','adjustments','assistants','stationEdits'])||exact(x,['template','version','date','athletes','adjustments','assistants','stationEdits','groupAssignments']))||typeof x.assistants!=='boolean'||!id(x.template)||!Number.isSafeInteger(x.version)||typeof x.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x.date)||!Array.isArray(x.athletes)||new Set(x.athletes).size!==x.athletes.length||x.athletes.some(a=>!roster.some(r=>r.id===a))||!Array.isArray(x.adjustments))throw Error('held');
  const saved=store.getPracticeTemplate(tenant,actor,x.template,x.version),{adjusted:body}=adjustStations(saved.body,x.stationEdits??[]),next='fixture-practice-'+x.date;
  const groupAssignments=x.groupAssignments??x.athletes.map(athlete=>({athlete,group:roster.find(r=>r.id===athlete).group}));
  if(!Array.isArray(groupAssignments)||groupAssignments.length!==x.athletes.length||new Set(groupAssignments.map(v=>v?.athlete)).size!==x.athletes.length||groupAssignments.some(v=>!exact(v,['athlete','group'])||!x.athletes.includes(v.athlete)||!body.groups.some(g=>g.id===v.group)))throw Error('held');
  const groupRosters=body.groups.map(g=>({group:g.id,athletes:roster.filter(r=>groupAssignments.some(v=>v.athlete===r.id&&v.group===g.id)).map(r=>r.id)}));
  if(groupRosters.some(g=>!g.athletes.length)||groupRosters.flatMap(g=>g.athletes).length!==x.athletes.length)throw Error('held');
  const fresh=(...parts)=>'fixture-'+createHash('sha256').update(JSON.stringify([tenant,next,...parts])).digest('hex').slice(0,40);
  const members=s=>{const block=body.bindings.find(b=>b.stream===s.id)?.block,g=body.groups.find(g=>g.blocks.some(b=>b.id===block));return g?groupRosters.find(r=>r.group===g.id).athletes:groupRosters.flatMap(g=>g.athletes);};
  const byField=new Map();
  for(const s of body.streams.filter(s=>s.kind==='field')){
   const athletes=members(s),counts=s.configuration.attemptCounts??s.configuration.protocols.map(()=>1);
   if(athletes.length*counts.reduce((n,v)=>n+v,0)>1000)throw Error('held');
   const order=s.configuration.protocolOrder??s.configuration.protocols.map((_,i)=>i);
   const slots=order.flatMap(i=>{const protocol=s.configuration.protocols[i];return Array.from({length:counts[i]},(_,round)=>athletes.map(athlete=>({id:fresh(s.id,athlete,i,round+1,'slot'),athlete,assignment:fresh(s.id,athlete,i,'assignment'),block:fresh(s.id,i,'block'),attempt:round+1,...protocol}))).flat();});
   byField.set(s.id,slots);
  }
  const streams=body.streams.map(s=>{
   const base={tenant,session:next};
   if(s.kind==='field')return {id:s.id,kind:s.kind,definition:{...base,id:s.id,slots:byField.get(s.id)}};
   if(s.kind==='queue')return {id:s.id,kind:s.kind,definition:{...base,station:s.id,slots:s.configuration.fieldStreams.flatMap(f=>byField.get(f).map(({id,athlete,assignment,block,attempt})=>({id,athlete,assignment,block,attempt})))}};
   if(s.kind==='heat')return {id:s.id,kind:s.kind,definition:{...base,id:s.id,...s.configuration,trials:members(s).map(athlete=>({id:fresh(s.id,athlete,'trial'),athlete,assignment:fresh(s.id,athlete,'assignment'),block:fresh(s.id,'block'),repetition:1}))}};
   throw Error('held');
  });
  const definition={tenant,id:next,date:x.date,athletes:groupRosters.flatMap(g=>g.athletes),streams},capture=[{tenant,actor,asOf:x.date,active:true,grants:definition.athletes.map(athlete=>({athlete,actions:['practice-record','practice-review','attendance'],from:x.date,through:null}))}],flow=[{tenant,session:next,actor,role:'head',groups:[],active:true,asOf:x.date,from:x.date,through:null}];
  const stationSetup=[];
  if(x.assistants){
   const extra=body.streams.filter(s=>s.kind==='heat'&&s.id!=='fixture-heat').map(s=>[s.id,customTimerActor(s.id,'primary'),customTimerActor(s.id,'backup'),[s.id]]);
   const extraFields=body.streams.filter(s=>s.kind==='field'&&s.id!=='fixture-field').map(s=>{const queues=body.streams.filter(q=>q.kind==='queue'&&q.configuration.fieldStreams.length===1&&q.configuration.fieldStreams[0]===s.id);if(queues.length!==1)throw Error('held');return [s.id,customTimerActor(s.id,'primary'),customTimerActor(s.id,'backup'),[s.id,queues[0].id]];});
   for(const [station,owner,backup,ids] of [['fixture-field','fixture-assistant','fixture-backup-assistant',['fixture-field','fixture-queue']],['fixture-heat','fixture-runner-timer','fixture-backup-timer',['fixture-heat']],...extra,...extraFields]){
    const st=body.streams.find(s=>s.id===station);if(!st||ids.some(id=>!body.streams.some(s=>s.id===id)))throw Error('held');
    const athletes=members(st);
    for(const actor of [owner,backup])capture.push({tenant,actor,asOf:x.date,active:true,stationStreams:ids,grants:athletes.map(athlete=>({athlete,actions:['practice-record','practice-review'],from:x.date,through:null}))});
    stationSetup.push({station,owner,streams:ids});
   }
  }
  const exportGrant={tenant,session:next,actor,active:true,from:x.date,through:null,athletes:definition.athletes,streams:streams.filter(s=>s.kind!=='queue').map(s=>s.id),attendance:true,replacementBlocks:[...body.groups.flatMap(g=>g.blocks.map(b=>b.id)),...body.shared.map(b=>b.id)]};
  return {target:{definition,groupRosters,adjustments:x.adjustments,stationEdits:x.stationEdits??[]},contexts:{capture,flow,stationSetup,exportGrant}};
 }
 function preview(x){const {target,contexts}=provision(x),r=store.previewPracticeFromTemplate(tenant,actor,x.template,x.version,target,contexts);return {challenge:r.challenge,summary:r.summary,changes:r.changes,date:x.date,assistants:x.assistants,groups:r.draft.plan.groups.map(g=>({label:g.label,athletes:g.athletes.map(a=>roster.find(r=>r.id===a).name),activities:g.blocks.map(b=>b.label)})),shared:r.draft.plan.shared.map(b=>b.label)};}
 function create(x){if(!exact(x,['selection','approval']))throw Error('held');const v=x.selection,{target,contexts}=provision(v);return store.createPracticeFromTemplate(tenant,actor,v.template,v.version,target,contexts,x.approval);}
 return {get,saveGroup:x=>store.savePracticeGroup(tenant,session,actor,x),save:x=>store.savePracticeTemplate(tenant,session,actor,x),template:(id,version)=>store.getPracticeTemplate(tenant,actor,id,version),preview,create};
}
export {templateDemoRoutes,customTimerActor};
