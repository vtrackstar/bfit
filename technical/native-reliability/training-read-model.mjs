// Derived display model only: no storage, writes, timers, training decisions,
// network, identity, or imported records. Native validators remain authoritative.
const entries=[
 ["first-push-up","bfit-first-pushup-v1","Your First Push-Up","milestones/first-push-up/index.html#setup","milestone"],
 ["first-pull-up","bfit-first-pullup-v1","Your First Pull-Up","milestones/first-pull-up/index.html#setup","milestone"],
 ["first-pistol-squat","bfit-first-pistol-squat-v1","Your First Pistol Squat","milestones/first-pistol-squat/index.html#workout","milestone"],
 ["first-5k","bfit-first-5k-dev-v1","Your First 5K","milestones/first-5k/index.html","milestone"],
 ["build-glutes","bfit-glutes-v1","Build Your Glutes","guides/build-your-glutes/index.html","routine"],
 ["build-mobility","bfit-mobility-draft-v1","Build Your Mobility","guides/build-your-mobility/index.html","routine"],
 ["build-conditioning","bfit.conditioning.public.v1","Build Your Conditioning","guides/build-your-conditioning/index.html","routine"],
 ["keep-moving","bfit-50plus-v1","Keep Moving 50+","guides/50-plus/activities/index.html","routine"],
 ["weekend-warrior","bfit-weekend-warrior-v1","Weekend Warrior","guides/weekend-warrior/index.html","routine"]
];
export const registry=Object.freeze(entries.map(([id,key,title,path,kind])=>Object.freeze({id,key,title,path,kind})));
const count=x=>Array.isArray(x)?x.length:0;
const values=x=>x&&typeof x==="object"&&!Array.isArray(x)?Object.values(x):[];
const metric=(unit,value)=>Number.isSafeInteger(value)&&value>0?{unit,value}:null;
const metrics=(...m)=>m.filter(Boolean);
function describe(f,v,n){
 switch(f.id){
 case "first-push-up":case "first-pull-up":
  return {started:!!(v.profile||v.checkProgress||v.pending||count(v.history)),metrics:metrics(metric("saved-training-entries",count(v.history))),review:!!(n.interrupted||v.draft||v.pauseRecord)};
 case "first-pistol-squat":
  // Journal structure is private to its decoder; use native-reviewed count only.
  return {started:n.started===true||n.historyCount>0?true:null,metrics:metrics(metric("saved-training-entries",n.historyCount)),review:!!n.interrupted};
 case "first-5k":
  return {started:!!(v.active||v.pending||v.state?.profile||count(v.state?.history)),metrics:metrics(metric("saved-training-entries",count(v.state?.history))),review:!!(n.interrupted||v.active||v.pending)};
 case "build-glutes":{
  const records=values(v.records),reviews=values(v.reviews);
  return {started:records.some(q=>q.done||q.note?.trim()||q.interrupted||q.skipped||values(q.moves).some(m=>m.weight!==""||m.reps?.some(x=>x!=="")))||reviews.some(q=>typeof q==="string"&&q.trim()),metrics:metrics(metric("completed-routine-visits",records.filter(q=>q.done===true&&!q.shortened&&!q.skipped&&!q.interrupted).length),metric("shortened-visits",records.filter(q=>q.done===true&&q.shortened===true&&!q.skipped&&!q.interrupted).length),metric("saved-check-ins",reviews.filter(q=>typeof q==="string"&&q.trim()).length)),review:!!n.recoveryRequired};}
 case "build-mobility":{
  const plan=Array.isArray(v)?v:v.plan,archive=Array.isArray(v)?v:v.archive;
  // Archive includes current movements; do not count both copies.
  const feedback=archive.reduce((sum,x)=>sum+count(x.history),0);
  return {started:plan.length>0||feedback>0,metrics:metrics(metric("movement-feedback-entries",feedback)),review:!!n.recoveryRequired};}
 case "build-conditioning":{
  const a=v.app;
  return {started:!!(a.cycles?.length||a.active||count(a.history.logs)||count(a.history.external))?true:null,metrics:metrics(metric("scheduled-session-entries",a.history.logs.filter(l=>l.source!=="prior").length),metric("prior-reported-entries",a.history.logs.filter(l=>l.source==="prior").length),metric("outside-activity-entries",count(a.history.external))),review:!!n.recoveryRequired};}
 case "keep-moving":{
  const reviews=values(v.reviews);
  return {started:reviews.length>0?true:null,metrics:metrics(metric("weekly-reviews",reviews.length)),review:!!n.recoveryRequired};}
 case "weekend-warrior":{
  const logs=values(v.logs);
  return {started:!!(v.timerAttempt||logs.some(q=>q.done||q.note?.trim()||q.interrupted))?true:null,metrics:metrics(metric("completed-routine-visits",logs.filter(q=>q.done===true).length)),review:!!n.recoveryRequired};}
 default:throw Error("Unknown family");
 }
}
const record=(f,status,metrics=[],started=null)=>({...f,status,metrics,started});
export function deriveTrainingView({status,projection,native,routines,safety}={}){
 const closed=()=>({status:status==="missing"?"missing":"review-required",items:registry.map(f=>record(f,status==="missing"?"not-saved":"review-records")),priority:status==="missing"?"get-started":"review-records",aggregate:null,trainingAuthorized:false});
 if(status!=="ready"||!projection||projection.quarantined!==false||!Number.isSafeInteger(projection.revision)||projection.revision<0||!Array.isArray(projection.rows))return closed();
 const rows=new Map();let bytes=0;
 for(const pair of projection.rows){if(!Array.isArray(pair)||pair.length!==2||typeof pair[0]!=="string"||typeof pair[1]!=="string"||rows.has(pair[0]))return closed();bytes+=pair[0].length+pair[1].length;if(bytes>8_000_000)return closed();rows.set(...pair);}
 if(!native||!routines||typeof safety!=="function")return closed();
 const items=registry.map(f=>{
  let q;try{q=safety(f.id);}catch{return record(f,"review-safety");}
  if(!q||q.ok!==true)return record(f,"review-safety");
  if(q.blocked!==false)return record(f,"safety-paused");
  if(!rows.has(f.key))return record(f,"not-saved",[],false);
  const proof=f.kind==="milestone"?native.guides?.filter(x=>x.guide===f.id):routines.records?.filter(x=>x.key===f.key);
  if(!proof||proof.length!==1)return record(f,"review-records");
  const n=proof[0];
  if(f.kind==="milestone"?n.status!=="native-valid":n.semanticStatus!=="semantic-checks-passed")return record(f,"review-records");
  if(f.kind==="milestone"&&n.safety!=="no-recorded-hold")return record(f,"review-safety");
  try{const result=describe(f,JSON.parse(rows.get(f.key)),n);
   return record(f,result.review?"review-next-step":result.started===true?"saved-training":result.started===false?"starting-point":"open-guide",result.metrics,result.started);
  }catch{return record(f,"review-records");}
 });
 const any=(...s)=>items.some(x=>s.includes(x.status));
 const priority=any("review-safety","safety-paused")?"review-safety":any("review-records")?"review-records":any("review-next-step")?"review-next-step":any("saved-training")?"continue-training":any("open-guide")?"choose-or-review-guide":"get-started";
 // Units intentionally differ across families. No sum or workout count here.
 return {status:"ready",revision:projection.revision,items,priority,aggregate:null,trainingAuthorized:false};
}
