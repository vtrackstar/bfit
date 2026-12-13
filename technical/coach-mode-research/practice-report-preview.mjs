// Research-only single-session report projection. Context and export grant MUST come from trusted storage.
// Not a production export endpoint; never accept a client-supplied grant.
const id=x=>typeof x==='string'&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const ids=(a,max)=>Array.isArray(a)&&a.length<=max&&a.every(id)&&new Set(a).size===a.length;
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const columns=['date','session','athlete','stream','record_type','slot','event','drill','attempt','state','value','unit','checkpoint','distance','distance_unit','cumulative_ms','segment_ms','protocol','method','source','implement','implement_mass','implement_unit','approach_steps','landing','release'];
function csvCell(v){
 if(v===null||v===undefined)return '';
 if(typeof v==='number'){if(!Number.isFinite(v))throw Error('invalid number');return String(v);}
 if(typeof v==='boolean')return String(v);
 if(typeof v!=='string')throw Error('invalid cell');
 // Formula neutralization, including leading whitespace/control characters.
 const s=/^[\s\u0000-\u001f\u007f\ufeff]*[=+\-@＝＋－＠]|^[\t\r\n]/u.test(v)?"'"+v:v;
 return '"'+s.replaceAll('"','""')+'"';
}
function practiceReport(input,context,grant,selection,deps){
 const hold=()=>({status:'HOLD',report:null,writeAuthorized:false});
 try{
 if(!input||input.request!==null||!exact(grant,['tenant','session','actor','active','from','through','athletes','streams','attendance'])||!exact(selection,['athletes','streams','attendance'])||!ids(grant.athletes,100)||!ids(grant.streams,40)||typeof grant.attendance!=='boolean'||typeof selection.attendance!=='boolean'||grant.active!==true||grant.actor!==context.actor||grant.tenant!==input.session.tenant||grant.session!==input.session.id||!day(grant.from)||!day(context.asOf)||context.asOf<grant.from||!(grant.through===null||day(grant.through)&&context.asOf<=grant.through&&grant.from<=grant.through))return hold();
 const r=deps.livePracticeSession(input,context,deps);if(r.status!=='REVIEWED_DRAFT_ONLY')return hold();
 const roster=new Set(r.draft.roster.map(x=>x.athlete)),visible=new Set(r.draft.streams.filter(s=>s.kind!=='queue').map(s=>s.id));
 const permittedAthletes=grant.athletes.filter(a=>roster.has(a)),permittedStreams=grant.streams.filter(s=>visible.has(s));
 const choose=(v,allowed,max)=>{if(v===null)return allowed;if(!ids(v,max)||v.some(x=>!allowed.includes(x)))throw Error('scope');return v;};
 const a=choose(selection.athletes,permittedAthletes,100),s=choose(selection.streams,permittedStreams,40);
 if(selection.attendance&&(!grant.attendance||Object.hasOwn(context,'stationStreams')))return hold();
 const rows=[],comparable=[],counts={fieldPlanned:0,fieldRecorded:0,fieldValid:0,fieldFoul:0,fieldUnmeasured:0,fieldCompleted:0,fieldPass:0,fieldUnfinished:0,fieldUnrecorded:0,timedTrials:0,timedFinished:0,timedDNS:0,timedDNF:0,timedOther:0,attendance:{present:0,absent:0,partial:0,unknown:0}};
 const base={date:input.session.date,session:input.session.id};
 for(const st of r.draft.streams){
  if(!s.includes(st.id))continue;
  const def=input.session.streams.find(x=>x.id===st.id).definition;
  for(const x of st.view.rows){
   if(!a.includes(x.athlete))continue;
   const b={...base,athlete:x.athlete,stream:st.id,slot:x.id,state:x.state};
   if(st.kind==='field'){
    counts.fieldPlanned++;if(x.state===null)counts.fieldUnrecorded++;else{counts.fieldRecorded++;const key='field'+x.state[0].toUpperCase()+x.state.slice(1);counts[key]++;}
    rows.push({...b,record_type:'field',event:x.event,drill:x.drill,attempt:x.attempt,state:x.state??'unrecorded',value:x.value,unit:x.unit,protocol:x.protocol,method:x.method,source:x.source,implement:x.implement?.type,implement_mass:x.implement?.mass,implement_unit:x.implement?.unit,approach_steps:x.approach?.steps,landing:x.approach?.landing,release:x.release});
   }else if(st.kind==='heat'){
    counts.timedTrials++;const k=x.state==='finished'?'timedFinished':x.state==='dns'?'timedDNS':x.state==='dnf'?'timedDNF':'timedOther';counts[k]++;
    rows.push({...b,record_type:'timed_trial',attempt:x.repetition,value:x.finishMilliseconds,unit:'ms',distance:def.checkpoints.at(-1).distance,distance_unit:def.unit});
    for(const p of x.splits)rows.push({...b,record_type:'split',attempt:x.repetition,checkpoint:p.checkpoint,distance:p.distance,distance_unit:def.unit,cumulative_ms:p.cumulativeMilliseconds,segment_ms:p.segmentMilliseconds});
   }
   if(rows.length>25000)return hold();
  }
  if(st.kind==='field')for(const x of st.view.summaries)if(a.includes(x.athlete))comparable.push({stream:st.id,...x});
 }
 if(selection.attendance)for(const x of r.draft.roster)if(a.includes(x.athlete)){counts.attendance[x.attendance??'unknown']++;rows.push({...base,athlete:x.athlete,record_type:'attendance',state:x.attendance??'unknown'});}
 if(!selection.attendance)counts.attendance=null;
 const csv=[columns.join(','),...rows.map(row=>columns.map(c=>csvCell(row[c])).join(','))].join('\r\n')+'\r\n';
 if(csv.length>8000000)return hold();
 return {status:'REVIEWED_DRAFT_ONLY',report:{session:input.session.id,date:input.session.date,scope:{athletes:a,streams:s,attendance:selection.attendance},counts,comparable,rows,csv,historyPublished:false},writeAuthorized:false};
 }catch{return hold();}
}
// Preserve legacy CSV schema when replacement export was not explicitly requested.
function appendReplacementReport(report,athletes,blocks){
 const replacementColumns=['replacement_activity','planned_target'];
 const rows=[...report.rows],counts={planned:0,recorded:0,notPerformed:0,unrecorded:0};
 for(const a of athletes){
  if(!report.scope.athletes.includes(a.athlete))continue;
  for(const r of a.replacements??[]){
   if(!blocks.includes(r.block))continue;
   counts.planned++;
   const key=r.state==='recorded'?'recorded':r.state==='not-performed'?'notPerformed':'unrecorded';counts[key]++;
   rows.push({date:report.date,session:report.session,athlete:a.athlete,record_type:'replacement',slot:r.block,drill:r.work.exercise,state:r.state??'unrecorded',value:r.value,unit:r.work.metric,replacement_activity:r.replacement,planned_target:r.work.target});
   if(rows.length>25000)throw Error('report too large');
  }
 }
 const cols=[...columns,...replacementColumns],csv=[cols.join(','),...rows.map(row=>cols.map(c=>csvCell(row[c])).join(','))].join('\r\n')+'\r\n';
 if(csv.length>8000000)throw Error('report too large');
 return {...report,rows,csv,counts:{...report.counts,replacements:counts},scope:{...report.scope,replacementBlocks:[...blocks]}};
}
export {practiceReport,csvCell,appendReplacementReport};
