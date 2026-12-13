// Approved comparable performance series only. Never pool athletes, protocols or units.
// This is descriptive measurement history, not readiness or a prediction engine.
function longitudinalPerformance(athlete,sources){
 const series=new Map();let excluded=0;
 const add=(src,key,descriptor,value,lower)=>{
  if(!Number.isFinite(value)||value<0)throw Error('invalid measurement');
  const k=JSON.stringify(key);let g=series.get(k);
  if(!g){g={...descriptor,lowerIsBetter:lower,days:new Map()};series.set(k,g);}
  const day=g.days.get(src.session)??{session:src.session,date:src.date,values:[]};day.values.push(value);g.days.set(src.session,day);
 };
 for(const src of sources){
  for(const r of src.records){
   if(r.recordType==='field'){
    if(r.state!=='valid'||!['distance','count','time'].includes(r.metric)||!Number.isFinite(r.value)||!r.protocol||!r.method||!r.source){excluded++;continue;}
    const key=['field',r.event,r.kind,r.drill,r.metric,r.unit,r.protocol,r.method,r.source,r.implement??null,r.approach??null,r.release??null];
    add(src,key,{type:'field',label:r.drill,unit:r.unit,event:r.event,metric:r.metric,protocol:r.protocol,method:r.method,source:r.source,implement:r.implement??null,approach:r.approach??null,release:r.release??null},r.value,r.metric==='time');
   }else if(r.recordType==='heat'){
    const def=src.streams.find(x=>x.id===r.stream)?.definition;
    if(r.state!=='finished'||!def||!Number.isFinite(r.finishMilliseconds)||r.finishMilliseconds<=0){excluded++;continue;}
    const geometry=def.checkpoints.map(c=>c.distance);
    // All prototype heat timestamps are manual, same-device monotonic captures.
    add(src,['heat',def.mode,def.unit,geometry],{type:'heat',label:geometry.at(-1)+' '+def.unit+' finish',unit:'ms',mode:def.mode,checkpoints:geometry,distanceUnit:def.unit,method:'manual local stopwatch'},r.finishMilliseconds,true);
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
export {longitudinalPerformance};
