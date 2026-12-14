// Personal authoring compatibility preview, not a second ledger or real grant.
// All IDs are fixture-only; no production writes, coach assignment, or enrollment.
import {createHash} from 'node:crypto';
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(v=>Object.hasOwn(o,v));
const id=v=>typeof v==='string'&&/^fixture-[a-z0-9-]{1,80}$/.test(v);
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const label=v=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=120&&!/[\u0000-\u001f\u007f]/.test(v);
const count=(v,max)=>Number.isSafeInteger(v)&&v>=1&&v<=max;
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const token=(type,...x)=>'fixture-personal-'+type+'-'+hash(x).slice(0,40);
const held=()=>({status:'held',writeAuthorized:false,trainingAuthorized:false});
const types={
 reps:{kind:'strength',metrics:['reps']},
 'loaded-reps':{kind:'strength',metrics:['reps','load']},
 hold:{kind:'isometric',metrics:['hold']},
 distance:{kind:'other',metrics:['distance']},
 'timed-distance':{kind:'endurance',metrics:['distance','elapsed']}
};
const units={reps:'repetitions',load:'kg',hold:'s',distance:'m',elapsed:'s'};
const cap={reps:86400,load:20000,hold:86400,distance:1000000,elapsed:86400};
function validMovement(m){
 return exact(m,['id','name','tracking','basis','slots','loadUnit'])&&id(m.id)&&label(m.name)&&Object.hasOwn(types,m.tracking)&&count(m.slots,100)&&
 (m.basis==='total'||['reps','loaded-reps','hold'].includes(m.tracking)&&['left','right'].includes(m.basis))&&
 (m.tracking==='loaded-reps'?['kg','lb'].includes(m.loadUnit):m.loadUnit===null);
}
export function personalTemplatePreview(template){
 if(!exact(template,['id','version','name','movements'])||!id(template.id)||!count(template.version,100000)||!label(template.name)||!Array.isArray(template.movements)||template.movements.length<1||template.movements.length>50||!template.movements.every(validMovement)||new Set(template.movements.map(m=>m.id)).size!==template.movements.length)return held();
 // A template is a definition only: no day, actuals, athlete assignment or history.
 return {status:'personal-template-preview-only',definition:structuredClone(template),digest:hash(template),writeAuthorized:false,trainingAuthorized:false};
}
export function personalSessionPreview(input,scope){
 if(!exact(scope,['tenant','subject'])||![scope.tenant,scope.subject].every(id)||!exact(input,['instance','date','order','kind','template','templateDigest','confirmed'])||!id(input.instance)||!date(input.date)||!count(input.order,100)||!['training','recovery','competition'].includes(input.kind)||input.confirmed!==true)return held();
 const t=personalTemplatePreview(input.template);
 if(t.status==='held'||input.templateDigest!==t.digest)return held();
 // Identity depends on instance, not day/order or display name. The ledger
 // requires a plan ID; this is an internal personal-template namespace, not
 // a prescribed plan or coach assignment. Slots are tracking positions only.
 const sessionId=token('session',scope,input.instance),plan=token('template',scope,t.definition.id);
 const lines=t.definition.movements.map((m,i)=>({id:token('line',scope,input.instance,m.id),order:i+1,kind:types[m.tracking].kind,basis:m.basis,protocol:token('protocol',scope,t.definition.id,m.id,m.tracking,m.basis,m.loadUnit),bouts:m.slots}));
 const session={id:sessionId,plan,revision:t.definition.version,date:input.date,order:input.order,kind:input.kind,lines};
 const context={source:'personal-self-authored',scope:structuredClone(scope),instance:input.instance,templateDigest:t.digest,session,entries:t.definition.movements.map((m,i)=>({line:lines[i].id,movement:structuredClone(m),prescription:null,metricKeys:[...types[m.tracking].metrics]}))};
 return {status:'personal-session-preview-only',context,digest:hash(context),writeAuthorized:false,trainingAuthorized:false};
}
export function personalActualPreview(input,review,scope,checkAttempt){
 try{
  if(!review||review.status!=='personal-session-preview-only'||hash(review.context)!==review.digest||review.context.source!=='personal-self-authored'||JSON.stringify(review.context.scope)!==JSON.stringify(scope)||!exact(input,['sessionDigest','id','line','bout','status','values','supersedes'])||input.sessionDigest!==review.digest||!id(input.id)||!id(input.line)||!['completed','partial','skipped'].includes(input.status)||input.supersedes!==null&&!id(input.supersedes))return held();
  const {session,entries}=review.context,line=session.lines.find(l=>l.id===input.line),entry=entries.find(e=>e.line===input.line);
  if(!line||!entry||!count(input.bout,line.bouts))return held();
  const keys=input.status==='skipped'?[]:entry.metricKeys;
  if(!exact(input.values,keys))return held();
  const metrics=keys.map(key=>{
   const value=input.values[key];if(typeof value!=='number'||!Number.isFinite(value)||value<0||value>cap[key]||key==='reps'&&!Number.isSafeInteger(value)||key!=='reps'&&Math.abs(value*1000-Math.round(value*1000))>1e-7)throw Error('invalid measurement');
   return {key,value:key==='load'&&entry.movement.loadUnit==='lb'?value*.45359237:value,unit:units[key]};
  });
  const record={id:input.id,tenant:scope.tenant,subject:scope.subject,plan:session.plan,revision:session.revision,session:session.id,line:line.id,bout:input.bout,kind:line.kind,status:input.status,basis:line.basis,protocol:line.protocol,metrics,supersedes:input.supersedes};
  checkAttempt(record,scope);
  return {status:'personal-actual-preview-only',record,provenance:{source:'personal-self-authored',sessionDigest:review.digest,originalValues:structuredClone(input.values),loadUnit:entry.movement.loadUnit,prescription:null},writeAuthorized:false,trainingAuthorized:false};
 }catch{return held();}
}
