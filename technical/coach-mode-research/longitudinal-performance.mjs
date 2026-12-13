// Approved comparable performance series only. Never pool athletes, protocols or units.
// This is descriptive measurement history, not readiness or a prediction engine.
import {csvCell} from './practice-report-preview.mjs';
function longitudinalPerformance(athlete,sources){
 const series=new Map();let excluded=0;
 const add=(src,key,descriptor,value,lower)=>{
  if(!Number.isFinite(value)||value<0)throw Error('invalid measurement');
  const k=JSON.stringify(key);let g=series.get(k);
  if(!g){g={...descriptor,comparisonKey:k,lowerIsBetter:lower,days:new Map()};series.set(k,g);}
  const day=g.days.get(src.session)??{session:src.session,date:src.date,values:[]};day.values.push(value);g.days.set(src.session,day);
 };
 for(const src of sources){
  for(const r of src.records){
   if(r.recordType==='field'){
    if(r.state!=='valid'||!['distance','count','time'].includes(r.metric)||!Number.isFinite(r.value)||!r.protocol||!r.method||!r.source||r.method==='unknown'||r.source==='unknown'){excluded++;continue;}
    const key=['field',r.event,r.kind,r.drill,r.metric,r.unit,r.protocol,r.method,r.source,r.implement??null,r.approach??null,r.release??null];
    add(src,key,{type:'field',label:r.drill,unit:r.unit,event:r.event,metric:r.metric,protocol:r.protocol,method:r.method,source:r.source,implement:r.implement??null,approach:r.approach??null,release:r.release??null},r.value,r.metric==='time');
   }else if(r.recordType==='heat'){
    const def=src.streams.find(x=>x.id===r.stream)?.definition;
    if(r.state!=='finished'||!def||!Number.isFinite(r.finishMilliseconds)||r.finishMilliseconds<=0){excluded++;continue;}
    const geometry=def.checkpoints.map(c=>c.distance);
    // All prototype heat timestamps are manual, same-device monotonic captures.
    add(src,['heat',def.mode,def.unit,geometry],{type:'heat',label:geometry.at(-1)+' '+def.unit+' finish',unit:'ms',mode:def.mode,checkpoints:geometry,distanceUnit:def.unit,method:'manual local stopwatch'},r.finishMilliseconds,true);
    // Split results come only from attributed checkpoints of this same finished trial.
    // No subtraction across a missing checkpoint, across trials, or across clock geometries.
    if(!Array.isArray(r.splits)||r.splits.length!==geometry.length)continue;
    for(let i=0;i<geometry.length;i++){
     const split=r.splits[i],cp=def.checkpoints[i],from=i?geometry[i-1]:0;
     if(split.checkpoint!==cp.id||split.distance!==cp.distance||split.segmentDistance!==cp.distance-from)continue;
     const descriptor={unit:'ms',mode:def.mode,checkpoints:geometry,distanceUnit:def.unit,method:'manual local stopwatch'};
     if(i<geometry.length-1&&Number.isFinite(split.cumulativeMilliseconds)&&split.cumulativeMilliseconds>0)
      add(src,['split',def.mode,def.unit,geometry,cp.distance],{...descriptor,type:'split',label:cp.distance+' '+def.unit+' cumulative split',distance:cp.distance},split.cumulativeMilliseconds,true);
     // First segment duplicates the first cumulative split (or finish); omit it.
     const prior=i?r.splits[i-1]:null;
     if(i&&prior.checkpoint===def.checkpoints[i-1].id&&Number.isFinite(prior.cumulativeMilliseconds)&&Number.isFinite(split.cumulativeMilliseconds)&&Number.isFinite(split.segmentMilliseconds)&&split.segmentMilliseconds>0&&split.segmentMilliseconds===split.cumulativeMilliseconds-prior.cumulativeMilliseconds)
      add(src,['segment',def.mode,def.unit,geometry,from,cp.distance],{...descriptor,type:'segment',label:from+'–'+cp.distance+' '+def.unit+' segment',fromDistance:from,toDistance:cp.distance},split.segmentMilliseconds,true);
    }
   }else excluded++;
  }
 }
 const output=[...series.values()].map(({days,...g})=>{
  const points=[...days.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.session.localeCompare(b.session)).map(({values,...d})=>({ ...d,count:values.length,best:g.lowerIsBetter?Math.min(...values):Math.max(...values),mean:values.reduce((n,x)=>n+x,0)/values.length}));
  const first=points[0].best,last=points.at(-1).best;
  return {...g,points,measurements:points.reduce((n,p)=>n+p.count,0),best:g.lowerIsBetter?Math.min(...points.map(p=>p.best)):Math.max(...points.map(p=>p.best)),change:points.length>1?last-first:null};
 });
 return {athlete,sessionCount:sources.length,excludedRecords:excluded,series:output,historyPublished:false};
}
// Cohort statistics weight athletes equally, rather than weighting prolific recorders.
// Never imply that a different group membership represents paired improvement.
function groupPerformance(group,sources,team=false){
 const series=new Map(),coverage=[];let excludedRecords=0;
 for(const src of sources){
  coverage.push({session:src.session,date:src.date,athletes:src.athletes.length});
  for(const a of src.athletes){
   const r=longitudinalPerformance(a.athlete,[{...src,records:a.records}]);excludedRecords+=r.excludedRecords;
   for(const g of r.series){
    const {points,measurements,best,change,...descriptor}=g,key=g.comparisonKey;
    let s=series.get(key);if(!s){s={...descriptor,days:new Map()};series.set(key,s);}
    let d=s.days.get(src.session);if(!d){d={session:src.session,date:src.date,athletes:src.athletes.length,bests:[],measurements:0};s.days.set(src.session,d);}
    d.bests.push(best);d.measurements+=measurements;
   }
  }
 }
 const output=[...series.values()].map(({days,...g})=>{
  const points=coverage.map(c=>{const d=days.get(c.session);if(!d)return {...c,count:0,measurements:0,best:null,mean:null};return {...c,count:d.bests.length,measurements:d.measurements,best:g.lowerIsBetter?Math.min(...d.bests):Math.max(...d.bests),mean:d.bests.reduce((sum,v)=>sum+v,0)/d.bests.length};}).sort((a,b)=>a.date.localeCompare(b.date)||a.session.localeCompare(b.session));
  return {...g,points,measurements:points.reduce((sum,p)=>sum+p.measurements,0),best:null,change:null};
 });
 return {...(team?{team:true}:{group}),sessionCount:sources.length,excludedRecords,coverage,series:output,historyPublished:false};
}
function performanceCSV(report){
 const columns=['scope_type','scope','session','date','comparison_key','label','unit','lower_is_better','best','mean','sample_count','roster_count','measurement_count'];
 const group=Object.hasOwn(report,'group')||report.team===true,rows=[];
 for(const g of report.series)for(const p of g.points)rows.push([report.team?'team':group?'group':'athlete',report.team?'whole-team':group?report.group:report.athlete,p.session,p.date,g.comparisonKey,g.label,g.unit,g.lowerIsBetter,p.best,p.mean,p.count,group?p.athletes:null,group?p.measurements:p.count]);
 if(rows.length>30000)throw Error('report bound');
 const csv=[columns.join(','),...rows.map(r=>r.map(csvCell).join(','))].join('\r\n')+'\r\n';
 if(csv.length>8000000)throw Error('report bound');
 return csv;
}
export {longitudinalPerformance,groupPerformance,performanceCSV};
