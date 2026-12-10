// Synthetic only. No actual consent enforcement, persistence, provider calls or assignment.
function build(){
 const defs={distance:{m:1,km:1000,mi:1609.344},duration:{s:1,min:60},heart_rate:{bpm:1},hrv_rmssd:{ms:1},sleep_duration:{s:1,min:60},velocity:{'m/s':1,'km/h':1/3.6},force:{N:1},contact_time:{s:1,ms:0.001},load:{kg:1,lb:0.45359237}};
 const canonical={distance:'m',duration:'s',heart_rate:'bpm',hrv_rmssd:'ms',sleep_duration:'s',velocity:'m/s',force:'N',contact_time:'s',load:'kg'};
 const categories={distance:'workout',duration:'workout',heart_rate:'heart',hrv_rmssd:'recovery',sleep_duration:'recovery',velocity:'workout',force:'testing',contact_time:'testing',load:'workout'};
 const id=x=>typeof x==='string'&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const stamp=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
 const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
 function normalize(row,scope){
  if(!exact(scope,['tenant','subject','connection','active','categories'])||![scope.tenant,scope.subject,scope.connection].every(id)||scope.active!==true||!Array.isArray(scope.categories))throw Error('no synthetic grant');
  if(!exact(row,['tenant','subject','connection','sourceId','revision','start','end','metric','value','unit','method','aggregation'])||!['tenant','subject','connection'].every(k=>row[k]===scope[k])||!id(row.sourceId)||!id(row.method)||!Number.isSafeInteger(row.revision)||row.revision<1||!stamp(row.start)||!stamp(row.end)||row.start>row.end||!Object.hasOwn(defs,row.metric)||!Object.hasOwn(defs[row.metric],row.unit)||!scope.categories.includes(categories[row.metric])||typeof row.value!=='number'||!Number.isFinite(row.value)||row.value<0||!['sample','mean','peak','total','interval'].includes(row.aggregation))throw Error('invalid or unauthorized observation');
  const normalized=row.value*defs[row.metric][row.unit];if(!Number.isFinite(normalized))throw Error('overflow');
  return {...row,normalized,canonicalUnit:canonical[row.metric],status:'unmatched',session:null};
 }
 function stage(rows,scope){
  if(!Array.isArray(rows)||rows.length>10000)throw Error('bounded fixture only');
  const map=new Map(),latest=new Map();
  for(const raw of rows){const r=normalize(raw,scope),key=JSON.stringify([r.connection,r.sourceId,r.metric,r.revision]),stable=JSON.stringify([r.connection,r.sourceId,r.metric]);const old=map.get(key);if(old){if(Object.keys(r).some(k=>old[k]!==r[k]))throw Error('conflicting revision');continue;}map.set(key,r);const prior=latest.get(stable);if(!prior||r.revision>prior.revision)latest.set(stable,r);}
  return {observations:[...latest.values()],history:[...map.values()],assignmentAuthorized:false,completionAuthorized:false};
 }
 return {normalize,stage};
}
export const {normalize,stage}=build();
function tests(c){
 const grant={tenant:'fixture-team',subject:'fixture-athlete',connection:'fixture-watch',active:true,categories:['workout','heart']};
 const r={tenant:grant.tenant,subject:grant.subject,connection:grant.connection,sourceId:'fixture-run',revision:1,start:'2026-12-10T10:00:00.000Z',end:'2026-12-10T10:30:00.000Z',metric:'distance',value:5,unit:'km',method:'fixture-gps',aggregation:'total'};
 let n=0;const ok=x=>{if(!x)throw Error('assertion '+n);n++};const reject=f=>{let e=false;try{f()}catch{e=true}ok(e)};
 ok(c.normalize(r,grant).normalized===5000);ok(c.normalize({...r,value:0},grant).normalized===0);ok(c.stage([r,r],grant).observations.length===1);ok(c.stage([r,{...r,revision:2,value:4}],grant).observations[0].normalized===4000);ok(c.stage([r,{...r,revision:2}],grant).history.length===2);ok(!c.stage([r],grant).completionAuthorized);ok(c.normalize(r,grant).session===null);reject(()=>c.stage([r,{...r,value:6}],grant));reject(()=>c.normalize({...r,subject:'fixture-other'},grant));reject(()=>c.normalize(r,{...grant,active:false}));reject(()=>c.normalize({...r,metric:'sleep_duration',unit:'min'},grant));reject(()=>c.normalize({...r,unit:'kg'},grant));reject(()=>c.normalize({...r,value:NaN},grant));reject(()=>c.normalize({...r,end:'2026-12-09T10:00:00.000Z'},grant));reject(()=>c.normalize({...r,value:-1},grant));reject(()=>c.normalize({...r,start:'2026-02-30T10:00:00.000Z'},grant));return n;
}
export const runSyntheticTests=()=>tests({normalize,stage});
