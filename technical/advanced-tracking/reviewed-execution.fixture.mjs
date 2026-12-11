// Narrow isolated execution rehearsal. Not a real identity allocator, clinical clearance or production writer.
import {createAuthor} from "./program-authoring.fixture.mjs";
import {compile} from "./multisession-day.fixture.mjs";
import * as ledger from "./workout-ledger.fixture.mjs";
import * as projection from "./workload-projection.fixture.mjs";
function createExecution(author,ledger,projection,grant,compiler=compile){
 const copy=x=>JSON.parse(JSON.stringify(x));
 const exact=(o,ks)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,62}$/.test(x);
 const deny=reason=>({status:"review",reason,writeAuthorized:false,trainingAuthorized:false});
 const scope={tenant:grant.tenant,subject:grant.subject};
 const allowed=grant.active===true&&grant.actor===grant.subject&&grant.scope==="fixture-self-log"&&[grant.tenant,grant.subject].every(id)&&grant.epoch===1;
 let state=ledger.init(grant),seq=0;
 const admitted=new Map(),pending=new Map(),contexts=new Map(),adjustments=new Map(),revisionHistory=new Map();
 // Stable context token assigned by service to canonical typed fields; no caller-supplied protocol.
 function contextKey(c){return JSON.stringify(c);}
 function validateLine(l,r){
  const p=l.interpretation;
  if(!exact(r,["draftLineId","exercise","role","quality","setup","basis","confirmed"])||r.draftLineId!==l.id||!id(r.exercise)||!["develop","maintain","practice"].includes(r.role)||r.confirmed!==true||!["total","per-side"].includes(r.basis)||p.status!=="candidate"||p.segments?.length!==1)return null;
  const seg=p.segments[0];if(!Number.isSafeInteger(seg.count)||seg.count<1||seg.count>1000)return null;
  const num=(v,min,max)=>typeof v==="number"&&Number.isFinite(v)&&v>=min&&v<=max;
  const field=(key,unit,required=false)=>({key,unit,required});
  const exposure=(measure,unit,metric,amount)=>({measure,unit,metric,amount});
  const common={exercise:r.exercise,quality:r.quality,basis:r.basis};
  if(p.kind==="bodyweight-repetitions"&&["strength","hypertrophy"].includes(r.quality)&&p.context.basis===(r.basis==="per-side"?"per side":"total")&&exact(r.setup,["sourceExercise","equipment","target","setType"])&&r.setup.sourceExercise===p.context.exercise&&id(r.setup.equipment)&&id(r.setup.target)&&["working","warmup"].includes(r.setup.setType)&&num(seg.reps,1,1000)){
   const kind="strength",working=r.setup.setType==="working",metric=r.quality==="strength"?"strength_direct_set":"hypertrophy_direct_set",measure=r.quality==="strength"?"strength_direct_sets":"hypertrophy_direct_sets";
   return {ctx:{...common,kind,sourceExercise:r.setup.sourceExercise,equipment:r.setup.equipment,target:r.setup.target,setType:r.setup.setType,reps:seg.reps,loadMode:"bodyweight"},kind,basis:r.basis,role:r.role,bouts:seg.count,loggingFields:[field("reps","repetitions",true),field("rpe","0-10"),...(working?[field(metric,"sets")]:[])],exposures:working?[exposure(measure,"sets",metric,1)]:[]};
  }
  if(r.basis!=="total"&&p.kind!=="loaded-repetitions"&&p.kind!=="isometric"&&p.kind!=="plyometric")return null;
  if(["mobility-active","mobility-static","throw","carry","endurance-easy"].includes(p.kind)){
   const kind=p.kind.startsWith("mobility")?"mobility":p.kind==="throw"?"throw":p.kind==="carry"?"other":"endurance";
   const source=p.context.exercise??p.context.activity;
   if(!exact(r.setup,["sourceExercise","equipment","protocol","loadKg","qualifiesAerobic"])||r.setup.sourceExercise!==source||!id(r.setup.equipment)||!id(r.setup.protocol)||!(r.setup.loadKg===null||num(r.setup.loadKg,0,1000))||typeof r.setup.qualifiesAerobic!=="boolean")return null;
   if(r.setup.qualifiesAerobic&&kind!=="endurance")return null;
   if(r.quality!==(kind==="mobility"?"mobility":kind==="throw"?"throw":kind==="other"?"carry":"endurance"))return null;
   const duration=seg.dose?.kind==="duration",distance=seg.dose?.kind==="distance";
   const key=p.kind==="mobility-static"?"hold":p.kind==="mobility-active"||kind==="throw"?"reps":distance?"distance":"elapsed";
   const u=key==="reps"?"repetitions":key==="distance"?"m":"s";
   const m=p.kind==="mobility-static"?"mobility_static":p.kind==="mobility-active"?"mobility_active":kind==="throw"?"throw_repetitions":kind==="other"?(distance?"carry_distance":"carry_duration"):"aerobic_qualifying_time";
   const amount=seg.reps??seg.dose?.normalized;
   if(!num(amount,.001,1000000)||kind==="other"&&!duration&&!distance||kind==="other"&&r.setup.loadKg===null)return null;
   return {ctx:{...common,kind,sourceExercise:source,equipment:r.setup.equipment,protocol:r.setup.protocol,loadKg:r.setup.loadKg,qualifiesAerobic:r.setup.qualifiesAerobic,dose:amount,unit:u},kind,basis:r.basis,role:r.role,bouts:seg.count,loggingFields:[field(key,u,true),field("rpe","0-10"),...(kind==="other"?[field("load","kg")]:[]),...(kind==="endurance"?[field("distance","m")]:[])],exposures:kind==="endurance"&&!r.setup.qualifiesAerobic?[]:[exposure(m,u==="m"?"meters":u==="s"?"seconds":u,key,amount)]};
  }
  if(p.kind==="loaded-repetitions"&&["strength","hypertrophy"].includes(r.quality)&&p.context.basis===(r.basis==="per-side"?"per side":"total")&&(exact(r.setup,["sourceExercise","equipment","target","setType"])||exact(r.setup,["sourceExercise","equipment","target","setType","loadConvention"])&&["total-external","per-implement"].includes(r.setup.loadConvention))&&r.setup.sourceExercise===p.context.exercise&&id(r.setup.equipment)&&id(r.setup.target)&&["working","warmup"].includes(r.setup.setType)&&num(seg.reps,1,1000)){
   const kind="strength",working=r.setup.setType==="working",measure=r.quality==="strength"?"strength_direct_sets":"hypertrophy_direct_sets",metric=r.quality==="strength"?"strength_direct_set":"hypertrophy_direct_set";
   const ctx={...common,kind,sourceExercise:r.setup.sourceExercise,equipment:r.setup.equipment,target:r.setup.target,setType:r.setup.setType,reps:seg.reps,loadConvention:r.setup.loadConvention??null,loadKg:p.context.load.value*(p.context.load.unit==="lb"?.45359237:1)};
   return {ctx,kind,basis:r.basis,role:r.role,bouts:seg.count,loggingFields:[field("reps","repetitions",true),field("load","kg"),field("rpe","0-10"),...(working?[field(metric,"sets")]:[])],exposures:working?[exposure(measure,"sets",metric,1)]:[]};
  }
  if(p.kind==="specialized-jump"&&r.quality==="jump-technique"&&r.basis==="total"&&exact(r.setup,["drill","surface","approachSteps","measurement","environment"])&&r.setup.drill===p.context.drill&&id(r.setup.surface)&&r.setup.approachSteps===p.context.approachSteps&&["tape","laser"].includes(r.setup.measurement)&&["indoor","outdoor"].includes(r.setup.environment)&&num(seg.reps,1,1000)){
   const kind="jump",ctx={...common,kind,drill:r.setup.drill,surface:r.setup.surface,approachSteps:r.setup.approachSteps,measurement:r.setup.measurement,environment:r.setup.environment};
   return {ctx,kind,basis:r.basis,role:r.role,bouts:seg.count*seg.reps,loggingFields:[field("jump_mark","m",true),...(r.setup.environment==="outdoor"?[field("wind","m/s")]:[])],exposures:[]};
  }
  if(p.kind==="jump-attempt"&&r.quality==="jump-technique"&&exact(r.setup,["event","surface","approachSteps","measurement"])&&["long-jump","triple-jump"].includes(r.setup.event)&&id(r.setup.surface)&&r.setup.approachSteps===p.context.approachSteps&&["tape","laser"].includes(r.setup.measurement)&&num(seg.reps,1,1000)){
   const kind="jump",ctx={...common,kind,event:r.setup.event,surface:r.setup.surface,approachSteps:r.setup.approachSteps,measurement:r.setup.measurement};
   return {ctx,kind,basis:r.basis,role:r.role,bouts:seg.count*seg.reps,loggingFields:[field("jump_mark","m",true),field("wind","m/s")],exposures:[]};
  }
  if(p.kind==="plyometric"&&r.quality==="plyometric"&&p.context.basis===(r.basis==="per-side"?"per side":"total")&&exact(r.setup,["sourceExercise","surface","contactsPerRep","contactConvention"])&&r.setup.sourceExercise===p.context.exercise&&id(r.setup.surface)&&r.setup.contactsPerRep===p.context.contactsPerRep&&["landings","ground-contacts"].includes(r.setup.contactConvention)&&num(seg.reps,1,1000)){
   const kind="plyometric",ctx={...common,kind,sourceExercise:r.setup.sourceExercise,surface:r.setup.surface,contactsPerRep:r.setup.contactsPerRep,contactConvention:r.setup.contactConvention,reps:seg.reps};
   return {ctx,kind,basis:r.basis,role:r.role,bouts:seg.count,loggingFields:[field("contacts","contacts",true),field("reps","repetitions")],exposures:[exposure("plyometric_contacts","contacts","contacts",seg.reps*r.setup.contactsPerRep)]};
  }
  if(p.kind==="running-interval"&&r.quality==="conditioning"&&exact(r.setup,["surface","effortReference","recovery","finalRecovery"])&&id(r.setup.surface)&&r.setup.effortReference==="perceived-effort"&&r.setup.recovery==="walk"&&typeof p.context.finalRecovery==="boolean"&&r.setup.finalRecovery===p.context.finalRecovery&&seg.steps?.length===2){
   const kind="endurance",work=seg.steps[0].dose.normalized,rest=seg.steps[1].dose.normalized;
   const ctx={...common,kind,surface:r.setup.surface,effortReference:r.setup.effortReference,recovery:r.setup.recovery,finalRecovery:r.setup.finalRecovery,workSeconds:work,restSeconds:rest};
   return {ctx,kind,basis:r.basis,role:r.role,bouts:seg.count,loggingFields:[field("elapsed","s",true),field("rest","s"),field("distance","m"),field("rpe","0-10")],exposures:[exposure("conditioning_work","seconds","elapsed",work),{...exposure("conditioning_rest","seconds","rest",rest),omitLast:!r.setup.finalRecovery}]};
  }
  if(p.kind==="agility"&&exact(r.setup,["task","surface","direction","stimulus","approachM"])&&id(r.setup.task)&&id(r.setup.surface)&&["left","right","mixed","straight"].includes(r.setup.direction)&&num(r.setup.approachM,0.1,100)&&((p.context.task==="braking trials"&&r.quality==="braking"&&r.setup.stimulus==="none")||(p.context.task==="planned cuts"&&r.quality==="planned-cod"&&r.setup.stimulus==="none")||(p.context.task==="reactive agility trials"&&r.quality==="reactive-agility"&&["visual","auditory","opponent"].includes(r.setup.stimulus)))){
   const kind="agility",measure=r.quality==="braking"?"braking_trials":r.quality==="planned-cod"?"planned_cuts":"reactive_agility",metric=r.quality==="braking"?"braking_trial":r.quality==="planned-cod"?"planned_cut_count":"reactive_trial",unit=r.quality==="planned-cod"?"cuts":"trials";
   const ctx={...common,kind,task:r.setup.task,surface:r.setup.surface,direction:r.setup.direction,stimulus:r.setup.stimulus,approachM:r.setup.approachM,cutsPerTrial:p.context.cutsPerTrial};
   return {ctx,kind,basis:r.basis,role:r.role,bouts:seg.count,loggingFields:[field(metric,unit,true)],exposures:[exposure(measure,unit,metric,p.context.cutsPerTrial??1)]};
  }
  if(!Number.isFinite(seg.dose?.normalized)||seg.dose.normalized<=0)return null;
  if(p.kind==="flying-sprint"&&r.quality==="max-velocity"&&[null,"flat"].includes(p.context.method)&&p.context.intensity===null&&exact(r.setup,["surface","runInM","timing","effort"])&&id(r.setup.surface)&&num(r.setup.runInM,0.1,200)&&["gates","video","hand","none"].includes(r.setup.timing)&&r.setup.effort==="max-intent"){
   const kind="sprint",ctx={...common,kind,modality:"flat",surface:r.setup.surface,runInM:r.setup.runInM,timedZoneM:seg.dose.normalized,timing:r.setup.timing,effort:r.setup.effort};
   return {ctx,kind,basis:r.basis,role:r.role,bouts:seg.count,loggingFields:[field("timed_zone","m",true),field("run_in","m"),...(r.setup.timing==="none"?[]:[field("elapsed","s")])],exposures:[exposure("max_velocity_fast_zone","meters","timed_zone",seg.dose.normalized),exposure("sprint_run_in","meters","run_in",r.setup.runInM)]};
  }
  if(p.kind==="sprint"&&r.quality==="acceleration"&&exact(r.setup,["modality","gradePercent","sledKg","start","timing","effort"])&&["hill","sled","flat"].includes(r.setup.modality)&&r.setup.modality===p.context.method&&p.context.intensity===null&&["standing","three-point","blocks"].includes(r.setup.start)&&["none","hand","gates","video"].includes(r.setup.timing)&&["max-intent","submax-intent"].includes(r.setup.effort)){
   const {modality,gradePercent,sledKg,start,timing,effort}=r.setup;
   if(!(modality==="hill"?num(gradePercent,.01,45)&&sledKg===null:modality==="sled"?gradePercent===0&&num(sledKg,.01,500):gradePercent===0&&sledKg===null))return null;
   const ctx={exercise:r.exercise,kind:"sprint",quality:r.quality,basis:r.basis,modality,gradePercent,sledKg,start,timing,effort,distanceM:seg.dose.normalized};
   return {ctx,bouts:seg.count,kind:"sprint",basis:r.basis,role:r.role,metric:"distance",unit:"meters",measure:"acceleration_distance",amount:seg.dose.normalized};
  }
  if(p.kind==="isometric"&&r.quality==="strength"&&p.context.basis===(r.basis==="per-side"?"per side":"total")&&p.context.intensity?.reference==="mvc"&&exact(r.setup,["mode","jointAngleDeg","intensityReference","targetPercent","position"])&&["yielding","overcoming"].includes(r.setup.mode)&&num(r.setup.jointAngleDeg,0,180)&&r.setup.intensityReference==="mvc"&&r.setup.targetPercent===p.context.intensity.percent&&id(r.setup.position)){
   const ctx={exercise:r.exercise,kind:"isometric",quality:r.quality,basis:r.basis,mode:r.setup.mode,jointAngleDeg:r.setup.jointAngleDeg,intensityReference:"mvc",targetPercent:r.setup.targetPercent,position:r.setup.position,holdSeconds:seg.dose.normalized};
   return {ctx,bouts:seg.count,kind:"isometric",basis:r.basis,role:r.role,metric:"hold",unit:"seconds",measure:"isometric_hold",amount:seg.dose.normalized};
  }
  return null;
 }
 function expand(l,r){
  const p=l.interpretation;
  if(p.kind==="sprint-ladder"){
   if(r?.quality!=="acceleration"||!r.setup||p.context.rest!==null||p.context.grade==="uphill"&&r.setup.modality!=="hill"||p.context.grade==="flat"&&r.setup.modality!=="flat"||p.context.resistance==="sled"&&r.setup.modality!=="sled"||p.context.resistance===null&&p.context.grade===null&&r.setup.modality!=="flat")return null;
   return p.segments.map((seg,i)=>{
    const synthetic={...l,interpretation:{...p,kind:"sprint",context:{method:r.setup.modality,intensity:null},segments:[seg]}};
    const m=validateLine(synthetic,r);return m?{...m,segment:i+1,segmentRole:"ladder"}:null;
   });
  }
  if(["fartlek","tempo","run-walk"].includes(p.kind)){
   const keys=["draftLineId","exercise","role","quality","setup","basis","confirmed"];
   if(!exact(r,keys)||r.draftLineId!==l.id||!id(r.exercise)||!["develop","maintain","practice"].includes(r.role)||r.quality!=="endurance"||r.basis!=="total"||r.confirmed!==true||p.status!=="candidate"||!exact(r.setup,["surface","effortReference"])||!id(r.setup.surface)||r.setup.effortReference!=="perceived-effort"||p.segments.some(s=>!s.dose||s.count!==1))return null;
   return p.segments.map((s,i)=>{
    const distance=s.dose.kind==="distance",key=distance?"distance":"elapsed",unit=distance?"m":"s",ctx={exercise:r.exercise,quality:r.quality,basis:"total",kind:"endurance",surface:r.setup.surface,effortReference:r.setup.effortReference,segmentRole:s.role,dose:s.dose.normalized,unit};
    return {ctx,kind:"endurance",basis:"total",role:r.role,bouts:1,loggingFields:[{key,unit,required:true},{key:distance?"elapsed":"distance",unit:distance?"s":"m",required:false},{key:"rpe",unit:"0-10",required:false}],exposures:p.kind==="tempo"&&s.role==="work"?[{measure:"conditioning_work",unit:"seconds",metric:"elapsed",amount:s.dose.normalized}]:[],segment:i+1,segmentRole:s.role};
   });
  }
  if(p.kind==="running-interval"&&p.segments?.length===3){
   if(p.segments[0].role!=="warmup"||p.segments[1].role!=="repeat-group"||p.segments[2].role!=="cooldown")return null;
   const main=validateLine({...l,interpretation:{...p,segments:[p.segments[1]]}},r);if(!main)return null;
   const easy=(seg,i)=>({ctx:{exercise:r.exercise,quality:r.quality,basis:"total",kind:"endurance",surface:r.setup.surface,effortReference:"perceived-effort",segmentRole:seg.role,seconds:seg.dose.normalized},kind:"endurance",basis:"total",role:r.role,bouts:1,loggingFields:[{key:"elapsed",unit:"s",required:true},{key:"distance",unit:"m",required:false},{key:"rpe",unit:"0-10",required:false}],exposures:[],segment:i,segmentRole:seg.role});
   return [easy(p.segments[0],1),{...main,segment:2,segmentRole:"intervals"},easy(p.segments[2],3)];
  }
  const m=validateLine(l,r);return m?[m]:null;
 }
 function prepare({date,reviewRows,replaceRevision=null}={}){
  if(!allowed)return deny("scope");
  const p=author.preview(date),plan=author.view().plan?.id;
  if(!p.ok||!p.saved||!p.review||p.review.dayRevision!==p.dayRevision||p.review.raw!==p.raw||p.review.candidate?.status!=="candidate"||p.review.candidate?.dayType!=="training-candidate"||!id(plan)||!Array.isArray(reviewRows))return deny("current reviewed training draft required");
  const candidate=p.review.candidate;
  const old=admitted.get(p.dayId);
  const revising=replaceRevision!==null;
  if(revising?(!old||old.revision!==replaceRevision||p.dayRevision!==old.revision+1||candidate.sessions.length!==old.sessions.length||old.sessions.some((s,i)=>state.sessions.find(x=>x.id===s.id)?.lifecycle!=="scheduled"||state.attempts.some(a=>a.session===s.id)||state.extraLines.some(e=>e.sessionId===s.id)||candidate.sessions[i].title!==old.sessionMeta[i].title||candidate.sessions[i].purpose!==old.sessionMeta[i].purpose)):!!old)return deny("existing occurrence needs explicit revision reconciliation");
  const lines=candidate.sessions.flatMap(s=>s.blocks.flatMap(b=>b.lines));
  if(!lines.length||lines.length!==reviewRows.length||new Set(reviewRows.map(r=>r?.draftLineId)).size!==lines.length||candidate.sessions.some(s=>s.blocks.some(b=>b.type!=="ordinary"&&(!b.lines.length||b.lines.some(l=>!["bodyweight-repetitions","loaded-repetitions","plyometric","isometric","mobility-active","mobility-static","throw","carry"].includes(l.interpretation.kind)||l.interpretation.segments?.[0]?.count!==b.rounds)))))return deny("every line requires explicit reviewed context and supported per-round station");
  const resolved=lines.map(l=>({line:l,review:reviewRows.find(r=>r?.draftLineId===l.id)})).map(x=>({...x,mappings:expand(x.line,x.review)}));
  if(resolved.some(x=>!x.mappings||x.mappings.some(m=>!m))||resolved.reduce((n,x)=>n+x.mappings.reduce((s,m)=>s+m.bouts*(m.basis==="per-side"?2:1),0),0)>1000)return deny("unsupported or incomplete typed mapping");
  const previous=pending.get(p.dayId);
  const evidence={replaceRevision,dayRevision:p.dayRevision,raw:p.raw,resolutions:copy(p.review.resolutions),reviewRows:copy(reviewRows)};
  if(previous&&JSON.stringify(previous.evidence)===JSON.stringify(evidence))return copy(previous.preview);
  const localContexts=new Map(contexts);let next=seq;
  const allocate=prefix=>`fixture-${prefix}-${++next}`;
  const sessionDefs=[],rows=[],catalog=[],sessionMeta=[];
  for(const [i,s] of candidate.sessions.entries()){
   const sid=revising?old.sessions[i].id:allocate("occ"),ls=[];
   sessionMeta.push({id:sid,title:s.title,purpose:s.purpose});
   for(const b of s.blocks)for(const l of b.lines){
    for(const original of resolved.find(x=>x.line.id===l.id).mappings){
    for(const basis of (original.basis==="per-side"?["left","right"]:[original.basis])){
    const x={...original,basis,ctx:{...original.ctx,basis}},k=contextKey(x.ctx);
    let protocol=localContexts.get(k);if(!protocol){protocol=allocate("protocol");localContexts.set(k,protocol);}
    const lid=allocate("line");ls.push({id:lid,order:ls.length+1,kind:x.kind,basis:x.basis,protocol,bouts:x.bouts});
    catalog.push({lineId:lid,draftLineId:l.id,segment:x.segment??null,segmentRole:x.segmentRole??null,group:b.type==="ordinary"?null:{id:b.id,type:b.type,rounds:b.rounds},raw:p.raw.split(/\r?\n/)[l.sourceLine-1],interpretedRaw:l.raw,context:copy(x.ctx),protocol,role:x.role,loggingFields:x.loggingFields??(x.kind==="sprint"?[{key:"distance",unit:"m",required:true},...(x.ctx.timing==="none"?[]:[{key:"elapsed",unit:"s",required:false}])]:[{key:"hold",unit:"s",required:true},{key:"rpe",unit:"0-10",required:false}])});
    for(let bout=1;bout<=x.bouts;bout++)for(const m of (x.exposures??[{measure:x.measure,unit:x.unit,metric:x.metric,amount:x.amount}])){if(m.omitLast&&bout===x.bouts)continue;rows.push({id:allocate("exposure"),...scope,plan,revision:p.dayRevision,session:sid,line:lid,bout,date,measure:m.measure,unit:m.unit,amount:m.amount,role:x.role,context:protocol,source:"planned",kind:x.kind,basis:x.basis,protocol,mapping:"fixture-reviewed-v1",actualMetric:m.metric});}
   }}}
   sessionDefs.push({id:sid,plan,revision:p.dayRevision,date,order:i+1,kind:s.purpose==="competition"?"competition":s.purpose==="recovery"?"recovery":"training",lines:ls});
  }
  // Presentation order only. A group header never creates an attempt or a workload row.
  const sequences=sessionDefs.map(s=>{
   const steps=[],seen=new Set();
   for(const l of s.lines){
    const c=catalog.find(x=>x.lineId===l.id);
    if(c.group){
     if(seen.has(c.group.id))continue;seen.add(c.group.id);
     const members=s.lines.filter(m=>catalog.find(x=>x.lineId===m.id).group?.id===c.group.id);
     for(let round=1;round<=c.group.rounds;round++)for(const member of members)steps.push({lineId:member.id,bout:round,groupId:c.group.id,round});
    }else for(let bout=1;bout<=l.bouts;bout++)steps.push({lineId:l.id,bout,groupId:null,round:null});
   }
   return {sessionId:s.id,steps};
  });
  const token=allocate("review");
  const preview={status:"fixture-executable-preview",token,dayId:p.dayId,date,revision:p.dayRevision,raw:p.raw,sessions:sessionDefs,sessionMeta,rows,catalog,sequences,writeAuthorized:false,trainingAuthorized:false};
  seq=next;for(const [k,v] of localContexts)contexts.set(k,v);
  pending.set(p.dayId,{evidence,preview:copy(preview),ledgerVersion:state.version});return copy(preview);
 }
 function admit({date,token,confirmed}={}){
  if(!allowed||confirmed!==true)return deny("explicit confirmation required");
  const p=author.preview(date),entry=pending.get(p.dayId);
  if(!p.ok||!p.review||!entry||entry.preview.token!==token||p.dayRevision!==entry.evidence.dayRevision||p.raw!==entry.evidence.raw||JSON.stringify(p.review.resolutions)!==JSON.stringify(entry.evidence.resolutions)||admitted.has(p.dayId))return deny("stale or already admitted draft");
  let next=state,serial=seq;
  for(const session of entry.preview.sessions){
   const result=ledger.execute(next,grant,{id:`fixture-command-${++serial}`,epoch:grant.epoch,expectedVersion:next.version,type:"assign",session});
   if(result.status!=="fixture-applied")return deny("assignment conflict");
   next=result.state;
  }
  state=next;seq=serial;admitted.set(p.dayId,copy(entry.preview));pending.delete(p.dayId);
  return {status:"fixture-assigned",sessions:copy(entry.preview.sessions),writeAuthorized:false,trainingAuthorized:false};
 }
 function admitRevision({date,token,confirmed}={}){
  if(!allowed||confirmed!==true)return deny("explicit revision confirmation required");
  const p=author.preview(date),entry=pending.get(p.dayId),old=admitted.get(p.dayId);
  if(!p.ok||!p.review||!old||!entry||entry.evidence.replaceRevision!==old.revision||entry.ledgerVersion!==state.version||entry.preview.token!==token||p.dayRevision!==old.revision+1||p.dayRevision!==entry.evidence.dayRevision||p.raw!==entry.evidence.raw||JSON.stringify(p.review.resolutions)!==JSON.stringify(entry.evidence.resolutions))return deny("stale revision");
  let next=state,serial=seq;
  for(const session of entry.preview.sessions){
   const result=ledger.execute(next,grant,{id:"fixture-command-"+(++serial),epoch:grant.epoch,expectedVersion:next.version,type:"revise",session});
   if(result.status!=="fixture-applied")return deny("revision conflict");
   next=result.state;
  }
  const history=revisionHistory.get(p.dayId)??[];
  revisionHistory.set(p.dayId,[...history,copy(old)]);
  state=next;seq=serial;admitted.set(p.dayId,copy(entry.preview));pending.delete(p.dayId);
  return {status:"fixture-revised",sessions:copy(entry.preview.sessions),writeAuthorized:false,trainingAuthorized:false};
 }
 function revisions(date){
  const p=author.preview(date);return copy((revisionHistory.get(p.dayId)??[]).map(v=>({revision:v.revision,raw:v.raw,sessions:v.sessions,catalog:v.catalog,rows:v.rows,sequences:v.sequences,sessionMeta:v.sessionMeta})));
 }
 function inspectAdjustment(date,raw){
  if(!allowed||typeof raw!=="string"||raw.length>1000||/[\r\n]/.test(raw))return deny("Enter one explicit exercise prescription.");
  const c=compiler({dayId:"fixture-adjustment",localDate:date,raw:"Session 1\n"+raw});
  const b=c.sessions?.[0]?.blocks;
  if(c.status!=="candidate"||c.sessions.length!==1||b?.length!==1||b[0].type!=="ordinary"||b[0].lines.length!==1)return deny("Review one supported exercise prescription.");
  return {status:"fixture-adjustment-draft",line:copy(b[0].lines[0])};
 }
 function prepareAdjustment({date,sessionId,lineId,bout,reason,raw,reviewRow}={}){
  if(!allowed)return deny("scope");
  const v=[...admitted.values()].find(x=>x.date===date),s=state.sessions.find(s=>s.id===sessionId&&s.date===date),original=s?.lines.find(l=>l.id===lineId),c=v?.catalog.find(l=>l.lineId===lineId);
  adjustments.delete(sessionId);
  if(!v||!s||s.lifecycle!=="started"||!original||!c||!Number.isSafeInteger(bout)||bout<1||bout>original.bouts||!["extra-set","extra-exercise","substitution"].includes(reason))return deny("Choose an active prescribed bout.");
  if(state.extraLines.filter(e=>e.sessionId===sessionId).length>=100||v.rows.length>=9500)return deny("Sample extra-work limit reached.");
  if(reason==="substitution"){
   const old=ledger.report(state,grant).attemptHeads.find(a=>a.session===sessionId&&a.line===lineId&&a.bout===bout);
   if(old&&old.status!=="skipped"||state.extraLines.some(e=>e.sessionId===sessionId&&e.replacesLineId===lineId&&e.replacesBout===bout))return deny("This planned bout already has work or a replacement.");
  }
  let context,kind,basis,protocol,role,loggingFields,exposures,source;
  if(reason==="extra-set"){
   if(raw!==undefined||reviewRow!==undefined||c.context.kind==="endurance"&&typeof c.context.finalRecovery==="boolean")return deny("Add a separately reviewed exercise for interval changes.");
   context=copy(c.context);kind=original.kind;basis=original.basis;protocol=original.protocol;role=c.role;loggingFields=copy(c.loggingFields);source=c.raw;
   exposures=v.rows.filter(r=>r.line===lineId&&r.bout===bout).map(r=>({measure:r.measure,unit:r.unit,metric:r.actualMetric}));
  }else{
   const draft=inspectAdjustment(date,raw);if(draft.status!=="fixture-adjustment-draft")return draft;
   const mappings=expand(draft.line,reviewRow),m=mappings?.[0];
   if(mappings?.length!==1||!m||m.bouts!==1||m.basis!=="total"||m.ctx.kind==="endurance"&&typeof m.ctx.finalRecovery==="boolean")return deny("Use one reviewed total-basis bout; interval and multi-side substitutions need separate handling.");
   if(reason==="substitution"&&original.basis!=="total")return deny("Side-specific substitution requires a dedicated side review.");
   context=copy(m.ctx);kind=m.kind;basis=m.basis;role=m.role;source=raw;
   protocol=contexts.get(contextKey(context))??null;
   loggingFields=copy(m.loggingFields??(m.kind==="sprint"?[{key:"distance",unit:"m",required:true},...(m.ctx.timing==="none"?[]:[{key:"elapsed",unit:"s",required:false}])]:[{key:"hold",unit:"s",required:true},{key:"rpe",unit:"0-10",required:false}]));
   exposures=copy(m.exposures??[{measure:m.measure,unit:m.unit,metric:m.metric}]);
  }
  const token="fixture-adjust-"+(++seq),preview={status:"fixture-adjustment-preview",token,version:state.version,date,sessionId,lineId,bout,reason,context,kind,basis,protocol,role,loggingFields,exposures,raw:source,writeAuthorized:false,trainingAuthorized:false};
  adjustments.set(sessionId,copy(preview));return copy(preview);
 }
 function discardAdjustment(sessionId){adjustments.delete(sessionId);return {status:"fixture-updated"};}
 function admitAdjustment({sessionId,token,confirmed}={}){
  const p=adjustments.get(sessionId);if(!allowed||!p||p.token!==token||p.version!==state.version||confirmed!==true)return deny("Review the current adjustment again.");
  const v=[...admitted.values()].find(x=>x.date===p.date),s=state.sessions.find(s=>s.id===sessionId);
  if(!v||!s||s.lifecycle!=="started")return deny("Workout is not active.");
  let serial=seq,next=state;
  const alloc=prefix=>"fixture-"+prefix+"-"+(++serial),protocol=p.protocol??contexts.get(contextKey(p.context))??alloc("protocol"),lid=alloc("extra-line");
  const line={id:lid,order:s.lines.length+state.extraLines.filter(e=>e.sessionId===s.id).length+1,kind:p.kind,basis:p.basis,protocol,bouts:1};
  const send=(type,extra)=>{const result=ledger.execute(next,grant,{id:alloc("command"),epoch:grant.epoch,expectedVersion:next.version,type,...extra});if(result.status!=="fixture-applied")return false;next=result.state;return true;};
  const replacement=p.reason==="substitution";
  if(!send("add-extra",{sessionId:s.id,line,reason:p.reason,replacesLineId:replacement?p.lineId:null,replacesBout:replacement?p.bout:null}))return deny("Adjustment conflict.");
  if(replacement){
   const old=ledger.report(next,grant).attemptHeads.find(a=>a.session===s.id&&a.line===p.lineId&&a.bout===p.bout),original=s.lines.find(l=>l.id===p.lineId);
   if(!old&&!send("log",{attempt:{id:alloc("attempt"),...scope,plan:s.plan,revision:s.revision,session:s.id,line:original.id,bout:p.bout,kind:original.kind,status:"skipped",basis:original.basis,protocol:original.protocol,metrics:[],supersedes:null}}))return deny("Original bout could not be marked skipped.");
  }
  const catalog={lineId:lid,draftLineId:null,segment:null,segmentRole:null,group:null,raw:p.raw,interpretedRaw:p.raw,context:copy(p.context),protocol,role:p.role,loggingFields:copy(p.loggingFields),extraReason:p.reason,replacesLineId:replacement?p.lineId:null,replacesBout:replacement?p.bout:null};
  const rows=p.exposures.filter(m=>m.metric!==null).map(m=>({id:alloc("exposure"),...scope,plan:s.plan,revision:s.revision,session:s.id,line:lid,bout:1,date:p.date,measure:m.measure,unit:m.unit,amount:null,role:p.role,context:protocol,source:"actual-only",kind:p.kind,basis:p.basis,protocol,mapping:"fixture-reviewed-v1",actualMetric:m.metric}));
  const check=projection.project({scope,plan:s.plan,revision:s.revision,from:p.date,to:p.date,rows:[...v.rows,...rows],observations:next.attempts.filter(a=>v.sessions.some(s=>s.id===a.session)),extraLines:next.extraLines.filter(e=>v.sessions.some(s=>s.id===e.sessionId)),complete:true});
  if(check.status!=="fixture-projection")return deny("Adjustment mapping needs review.");
  state=next;seq=serial;contexts.set(contextKey(p.context),protocol);v.catalog.push(catalog);v.rows.push(...rows);adjustments.delete(sessionId);
  return {status:"fixture-applied",lineId:lid,writeAuthorized:false,trainingAuthorized:false};
 }
 function command(type,extra){
  if(!allowed||!["start","log","correct","close"].includes(type))return deny("unsupported fixture command");
  if(type==="log"||type==="correct"){
   const a=extra?.attempt,v=[...admitted.values()].find(x=>x.sessions.some(s=>s.id===a?.session)),l=v?.catalog.find(l=>l.lineId===a?.line);
   if(!l||!Array.isArray(a.metrics)||a.metrics.some(m=>!l.loggingFields.some(f=>f.key===m.key&&f.unit===m.unit)))return deny("measurement not reviewed for this exercise");
   if(l.context.kind==="endurance"&&!l.context.finalRecovery&&a.bout===(v.sessions.flatMap(s=>s.lines).find(x=>x.id===a.line)??state.extraLines.find(e=>e.line.id===a.line)?.line)?.bouts&&a.metrics.some(m=>m.key==="rest"))return deny("final recovery not prescribed; record separately");
   if(a.status==="completed"&&l.loggingFields.some(f=>f.required&&!a.metrics.some(m=>m.key===f.key&&typeof m.value==="number"&&m.value>0)))return deny("completed result requires measured work");
   if(a.status==="partial"&&!a.metrics.some(m=>l.loggingFields.some(f=>f.required&&f.key===m.key)&&m.value>0))return deny("partial result requires measured work");
  }
  const r=ledger.execute(state,grant,{...extra,id:`fixture-command-${++seq}`,epoch:grant.epoch,expectedVersion:state.version,type});
  if(r.status!=="fixture-applied")return deny(r.reason);state=r.state;return {status:"fixture-applied",writeAuthorized:false,trainingAuthorized:false};
 }
 function workload(date){
  if(!allowed)return deny("scope");
  const v=[...admitted.values()].find(x=>x.date===date);if(!v)return deny("no admitted day");
  const sessionIds=new Set(v.sessions.map(s=>s.id));
  return projection.project({scope,plan:v.sessions[0].plan,revision:v.revision,from:date,to:date,rows:copy(v.rows),observations:state.attempts.filter(a=>sessionIds.has(a.session)),extraLines:state.extraLines.filter(e=>sessionIds.has(e.sessionId)),complete:true});
 }
 function view(date){
  if(!allowed)return deny("scope");
  const v=[...admitted.values()].find(x=>x.date===date);if(!v)return deny("no admitted day");
  const report=ledger.report(state,grant);
  return copy({status:"fixture-execution-view",date,sessions:v.sessions.map(s=>({...s,...v.sessionMeta.find(x=>x.id===s.id),status:report.sessions.find(x=>x.id===s.id),sequence:[...v.sequences.find(x=>x.sessionId===s.id).steps,...state.extraLines.filter(e=>e.sessionId===s.id).flatMap(e=>Array.from({length:e.line.bouts},(_,i)=>({lineId:e.line.id,bout:i+1,groupId:null,round:null})))],lines:[...s.lines,...state.extraLines.filter(e=>e.sessionId===s.id).map(e=>e.line)].map(l=>({...l,...v.catalog.find(c=>c.lineId===l.id),attempts:report.attemptHeads.filter(a=>a.session===s.id&&a.line===l.id).sort((a,b)=>a.bout-b.bout)}))})),writeAuthorized:false,trainingAuthorized:false});
 }
 function record({date,sessionId,lineId,bout,status,values,correctionId=null}={}){
  const v=view(date),session=v.sessions?.find(s=>s.id===sessionId),line=session?.lines.find(l=>l.id===lineId);
  if(!line||!Number.isSafeInteger(bout)||bout<1||bout>line.bouts||!["completed","partial","skipped","invalid"].includes(status)||!values||typeof values!=="object"||Array.isArray(values))return deny("review result");
  const prior=line.attempts.find(a=>a.bout===bout);
  if((prior?.id??null)!==correctionId)return deny("result changed; review latest measurement");
  const fields=line.loggingFields.filter(f=>!(line.context.kind==="endurance"&&!line.context.finalRecovery&&bout===line.bouts&&f.key==="rest"));
  if(Object.keys(values).some(k=>!fields.some(f=>f.key===k))||Object.values(values).some(v=>typeof v!=="number"||!Number.isFinite(v)))return deny("review measurement fields");
  const metrics=fields.filter(f=>Object.hasOwn(values,f.key)).map(f=>({key:f.key,unit:f.unit,value:values[f.key]}));
  return command(prior?"correct":"log",{attempt:{id:"fixture-generated-attempt-"+(++seq),...scope,plan:session.plan,revision:session.revision,session:session.id,line:line.id,bout,kind:line.kind,basis:line.basis,protocol:line.protocol,status,metrics,supersedes:correctionId}});
 }
 function performanceSnapshot(){
  if(!allowed)return deny("scope");
  const report=ledger.report(state,grant);
  if(report.status!=="fixture-report")return report;
  const contexts=[];
  for(const v of admitted.values()){
   const catalog=new Map(v.catalog.map(c=>[c.lineId,c]));
   for(const s of v.sessions)for(const l of [...s.lines,...state.extraLines.filter(e=>e.sessionId===s.id).map(e=>e.line)])contexts.push({sessionId:s.id,lineId:l.id,date:s.date,kind:s.kind,protocol:l.protocol,context:catalog.get(l.id).context});
  }
  // Retired, unperformed prescriptions supply comparison anchors only, never attempts.
  const historicalContexts=[...revisionHistory.values()].flatMap(versions=>versions.flatMap(v=>v.catalog.map(c=>({protocol:c.protocol,context:c.context}))));
  return copy({status:"fixture-performance-snapshot",scope,version:state.version,attemptHeads:report.attemptHeads,contexts,historicalContexts});
 }
 return {prepare,admit,admitRevision,revisions,command,record,workload,view,performanceSnapshot,inspectAdjustment,prepareAdjustment,admitAdjustment,discardAdjustment,report:()=>allowed?ledger.report(state,grant):deny("scope")};
}
export const createFixtureExecution=(author,grant)=>createExecution(author,ledger,projection,grant);
function tests(create,makeAuthor,ledger,projection){
 const author=makeAuthor(),grant={tenant:"fixture-team",subject:"fixture-person",actor:"fixture-person",scope:"fixture-self-log",active:true,epoch:1},date="2027-01-04";
 const raw="Session 1: Track\n2 x 10m hill sprint\n2 x 10m sled sprint\nSession 2: Strength\n3x30s ISO total @70% MVC";
 author.setup({id:"fixture-plan",label:"Sample",mode:"cycle",start:date,end:"2027-01-10",cycles:[]});
 author.save({localDate:date,raw,expectedVersion:1});
 const p=author.preview(date),lines=p.candidate.sessions.flatMap(s=>s.blocks.flatMap(b=>b.lines));
 const base={role:"develop",basis:"total",confirmed:true};
 const rows=[{...base,draftLineId:lines[0].id,exercise:"fixture-hill",quality:"acceleration",setup:{modality:"hill",gradePercent:5,sledKg:null,start:"standing",timing:"gates",effort:"max-intent"}},{...base,draftLineId:lines[1].id,exercise:"fixture-sled",quality:"acceleration",setup:{modality:"sled",gradePercent:0,sledKg:15,start:"standing",timing:"gates",effort:"max-intent"}},{...base,draftLineId:lines[2].id,exercise:"fixture-iso",quality:"strength",setup:{mode:"yielding",jointAngleDeg:90,intensityReference:"mvc",targetPercent:70,position:"fixture-position"}}];
 const m=create(author,ledger,projection,grant);let n=0;const ok=x=>{if(!x)throw Error("execution "+n);n++;};
 const prep=(reviewRows=rows)=>m.prepare({date,reviewRows});
 ok(prep().status==="review");author.review({localDate:date,expectedVersion:p.version,dayRevision:p.dayRevision,raw,confirmed:true});
 ok(prep(rows.slice(0,2)).status==="review");
 ok(prep([{...rows[0],setup:{...rows[0].setup,gradePercent:0}},...rows.slice(1)]).status==="review");
 ok(prep([rows[0],{...rows[1],setup:{...rows[1].setup,sledKg:null}},rows[2]]).status==="review");
 ok(prep([...rows.slice(0,2),{...rows[2],setup:{...rows[2].setup,targetPercent:95}}]).status==="review");
 ok(prep([{...rows[0],quality:"max-velocity"},...rows.slice(1)]).status==="review");
 const ready=prep();ok(ready.status==="fixture-executable-preview"&&ready.sessions.length===2&&ready.rows.length===7);
 ok(ready.rows[0].protocol!==ready.rows[2].protocol);ok(prep().token===ready.token);ok(m.report().sessions.length===0);ok(m.admit({date,token:ready.token,confirmed:false}).status==="review");
 const changed=prep([{...rows[0],setup:{...rows[0].setup,gradePercent:6}},...rows.slice(1)]);ok(changed.token!==ready.token);
 ok(m.admit({date,token:ready.token,confirmed:true}).status==="review");
 ok(m.admit({date,token:changed.token,confirmed:true}).status==="fixture-assigned");ok(m.report().sessions.length===2);ok(m.admit({date,token:changed.token,confirmed:true}).status==="review");
 const w=m.workload(date);ok(w.metrics.length===3&&w.metrics[0].planned===20&&w.metrics[1].planned===20&&w.metrics[2].planned===90);
 ok(w.metrics.every(x=>x.actualKnownSubtotal===null));
 const s=changed.sessions[0],l=s.lines[0];ok(m.command("start",{sessionId:s.id}).status==="fixture-applied");
 const a={id:"fixture-result",tenant:grant.tenant,subject:grant.subject,plan:s.plan,revision:s.revision,session:s.id,line:l.id,bout:1,kind:l.kind,basis:l.basis,protocol:l.protocol,status:"completed",metrics:[{key:"distance",value:9.5,unit:"m"}],supersedes:null};
 ok(changed.catalog[0].loggingFields.some(f=>f.key==="elapsed"));ok(changed.catalog[2].loggingFields.every(f=>f.key!=="elapsed"));ok(m.command("log",{attempt:{...a,metrics:[]}}).status==="review");ok(m.command("log",{attempt:{...a,metrics:[{key:"hold",value:20,unit:"s"}]}}).status==="review");ok(m.command("log",{attempt:{...a,metrics:[{key:"distance",value:0,unit:"m"}]}}).status==="review");ok(m.command("log",{attempt:{...a,protocol:changed.sessions[0].lines[1].protocol}}).status==="review");ok(m.command("log",{attempt:a}).status==="fixture-applied");
 ok(m.workload(date).metrics[0].actualKnownSubtotal===9.5&&m.workload(date).metrics[0].actualCompleteTotal===null);
 ok(m.command("correct",{attempt:{...a,id:"fixture-fix",supersedes:a.id,metrics:[{key:"distance",value:10,unit:"m"}]}}).status==="fixture-applied");
 ok(m.workload(date).metrics[0].actualKnownSubtotal===10);
 ok(prep().status==="review");author.save({localDate:date,raw:raw+"\n2 x 10m flat sprint",expectedVersion:author.view().version});ok(prep().status==="review");ok(m.workload(date).metrics[0].planned===20);
 ok(!m.workload(date).legacyAdmissionAuthorized);
 ok(create(author,ledger,projection,{...grant,active:false}).prepare({date,reviewRows:rows}).status==="review");
 return n;
}
export const runSyntheticTests=()=>tests(createExecution,createAuthor,ledger,projection);
