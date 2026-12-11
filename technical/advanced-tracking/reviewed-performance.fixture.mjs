// Fictional benchmark view over authoritative workout heads; no official record certification.
import {createAuthor} from "./program-authoring.fixture.mjs";
import {createFixtureExecution} from "./reviewed-execution.fixture.mjs";
import {report as benchmarkReport} from "./benchmark-history.fixture.mjs";
function makePerformance(engine,scope,benchmarkReport){
 const reviews=new Map(),copy=x=>JSON.parse(JSON.stringify(x));
 const deny=reason=>({status:"review",reason,writeAuthorized:false});
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,90}$/.test(x);
 const metric=(a,k)=>a.metrics.find(m=>m.key===k)?.value??null;
 function snapshot(){
  const s=engine.performanceSnapshot();
  if(s.status!=="fixture-performance-snapshot"||s.scope.tenant!==scope.tenant||s.scope.subject!==scope.subject)return null;
  const strengthContexts=new Map();
  for(const x of [...s.contexts,...(s.historicalContexts??[])].sort((a,b)=>Number(a.protocol.split('-').at(-1))-Number(b.protocol.split('-').at(-1)))){
   const c=x.context;
   if(c.kind!=="strength"||c.setType!=="working"||!["total-external","per-implement"].includes(c.loadConvention))continue;
   const {loadKg,reps,...context}=c,key=JSON.stringify(Object.keys(context).sort().map(k=>[k,context[k]]));
   if(!strengthContexts.has(key))strengthContexts.set(key,x.protocol);
  }
  const index=new Map(s.contexts.map(x=>{
   const {loadKg,reps,...context}=x.context,key=JSON.stringify(Object.keys(context).sort().map(k=>[k,context[k]]));
   return [JSON.stringify([x.sessionId,x.lineId]),{...x,strengthProtocol:strengthContexts.get(key)??null}];
  }));
  return {...s,index};
 }
 function lookup(a,s){
  const x=s?.index.get(JSON.stringify([a.session,a.line]));
  return x?{session:{kind:x.kind},line:{context:x.context},date:x.date,strengthProtocol:x.strengthProtocol}:null;
 }
 function candidate(a,x){
  if(!x||a.tenant!==scope.tenant||a.subject!==scope.subject)return null;
  const c=x.line.context;
  if(a.kind==="jump")return {metric:"jump_mark",unit:"m",direction:"higher",value:metric(a,"jump_mark"),environment:c.environment??"unspecified"};
  if(a.kind==="strength"&&c.setType==="working"&&["total-external","per-implement"].includes(c.loadConvention)&&Number.isSafeInteger(metric(a,"reps"))&&metric(a,"reps")>0)return {metric:"load",unit:"kg",direction:"higher",value:metric(a,"load"),environment:"unspecified",reps:metric(a,"reps")};
  if(a.kind==="sprint"&&["gates","video","hand"].includes(c.timing)){
   const fly=c.timedZoneM!==undefined;
   const matches=fly?metric(a,"timed_zone")===c.timedZoneM&&metric(a,"run_in")===c.runInM:metric(a,"distance")===c.distanceM;
   return {metric:"elapsed",unit:"s",direction:"lower",value:metric(a,"elapsed"),environment:"unspecified",matches};
  }
  return null;
 }
 function review({attemptId,confirmed,conditions}={}){
  const s=snapshot(),a=s?.attemptHeads.find(x=>x.id===attemptId);
  if(!a||confirmed!==true||!["matched","changed"].includes(conditions))return deny("review the current result");
  const x=lookup(a,s),p=candidate(a,x);
  if(!p||a.status!=="completed"||p.value===null||p.value<=0)return deny("no completed measured benchmark");
  if(conditions==="matched"&&p.matches===false)return deny("measured sprint distance differs from assigned protocol");
  reviews.set(a.id,conditions);return {status:"fixture-reviewed",writeAuthorized:false};
 }
 function report(){
  const ledger=snapshot();if(!ledger||!id(scope.tenant)||!id(scope.subject))return deny("scope");
  const protocols=new Map(),records=[],details=[];
  for(const a of ledger.attemptHeads){
   if(a.tenant!==scope.tenant||a.subject!==scope.subject)return deny("scope mismatch");
   const x=lookup(a,ledger),p=candidate(a,x);if(!p||a.status==="skipped")continue;
   const wind=metric(a,"wind"),windClass=a.kind!=="jump"?"not-recorded":p.environment==="indoor"?"indoor":wind===null?"unknown-wind":wind>2?"wind-aided":"within-threshold";
   const category=x.session.kind==="competition"?"competition":"training";
   const baseProtocol=p.metric==="load"?x.strengthProtocol:a.protocol;
   if(!id(baseProtocol))return deny("missing comparison identity");
   const protocol=`${baseProtocol}-${category}-${p.metric.replaceAll("_","-")}-${windClass}${p.reps?`-reps-${p.reps}`:""}`;
   if(!id(protocol))return deny("protocol length");
   const validity=a.status==="invalid"?"invalid":a.status==="completed"&&reviews.get(a.id)==="matched"&&p.value>0&&p.matches!==false&&(a.kind!=="jump"||p.environment==="indoor"||wind!==null)?"valid":"pending";
   if(!protocols.has(protocol))protocols.set(protocol,{id:protocol,version:1,metric:p.metric,unit:p.unit,direction:p.direction,context:baseProtocol});
   records.push({id:a.id,...scope,occurrence:`${a.line}-b${a.bout}`,protocol,protocolVersion:1,date:x.date,value:p.value,unit:p.unit,validity,supersedes:null});
   details.push({attemptId:a.id,date:x.date,protocol,category,windClass,wind,validity,conditions:reviews.get(a.id)??null,context:copy(x.line.context),value:p.value,unit:p.unit});
  }
  const r=benchmarkReport({scope,protocols:[...protocols.values()],records});if(r.status!=="fixture-report")return r;
  return {...r,details,officialRecordCertified:false,projection:"current-observation-heads",persisted:false};
 }
 return {review,report};
}
export const createPerformance=(engine,scope)=>makePerformance(engine,scope,benchmarkReport);
function tests(makeAuthor,makeExecution,benchmarkReport){
 const author=makeAuthor(),grant={tenant:"fixture-team",subject:"fixture-person",actor:"fixture-person",scope:"fixture-self-log",active:true,epoch:1},scope={tenant:grant.tenant,subject:grant.subject};
 const dates=["2027-05-01","2027-05-02","2027-05-03"],m=makeExecution(author,grant),perf=makePerformance(m,scope,benchmarkReport);
 const row=(drill,steps,environment="outdoor")=>({exercise:"fixture-"+drill.replaceAll(" ","-"),quality:"jump-technique",setup:{drill,surface:"fixture-runway",approachSteps:steps,measurement:"tape",environment},basis:"total",role:"practice",confirmed:true});
 const sprint={exercise:"fixture-fly",quality:"max-velocity",setup:{surface:"fixture-track",runInM:20,timing:"gates",effort:"max-intent"},basis:"total",role:"develop",confirmed:true};
 const days=[
 {raw:"Session 1: Activation [pre-meet]\n2 x 1 standing triple jump attempts\n2 x 1 hop-hop-jump attempts from 8 steps\n2 x flying 10m",rows:[row("standing triple jump",0,"indoor"),row("hop-hop-jump",8),sprint]},
 {raw:"Session 1: Meet [competition]\n4 x 1 full triple jump attempts from 16 steps",rows:[row("full triple jump",16)]},
 {raw:"Session 1: Practice\n1 x 1 full triple jump attempts from 16 steps\nSession 2: Mobility [recovery]\n2 x 30s static mobility calf stretch total",rows:[row("full triple jump",16),{exercise:"fixture-calf",quality:"mobility",setup:{sourceExercise:"calf stretch",equipment:"fixture-none",protocol:"fixture-calf",loadKg:null,qualifiesAerobic:false},basis:"total",role:"maintain",confirmed:true}]}
 ];
 let n=0;const ok=x=>{if(!x)throw Error("performance "+n);n++;};
 ok(author.setup({id:"fixture-plan",label:"Sample",mode:"season",start:dates[0],end:dates[2],cycles:[]}).ok);
 for(const [i,d] of days.entries()){
  const date=dates[i];ok(author.save({localDate:date,raw:d.raw,expectedVersion:author.view().version}).ok);const p=author.preview(date);ok(p.candidate.status==="candidate");
  ok(author.review({localDate:date,expectedVersion:p.version,dayRevision:p.dayRevision,raw:d.raw,confirmed:true}).ok);
  const lines=p.candidate.sessions.flatMap(s=>s.blocks.flatMap(b=>b.lines)),reviewRows=d.rows.map((r,j)=>({...r,draftLineId:lines[j].id}));
  const x=m.prepare({date,reviewRows});ok(x.status==="fixture-executable-preview");ok(m.admit({date,token:x.token,confirmed:true}).status==="fixture-assigned");
 }
 const v=dates.map(date=>m.view(date));ok(v[0].sessions[0].purpose==="pre-meet"&&v[0].sessions[0].kind==="training");ok(v[1].sessions[0].kind==="competition");ok(v[2].sessions[1].kind==="recovery");
 ok(v[1].sessions[0].lines[0].protocol===v[2].sessions[0].lines[0].protocol);
 for(const day of v)for(const s of day.sessions)ok(m.command("start",{sessionId:s.id}).status==="fixture-applied");
 const log=(di,li,bout,values,status="completed",correctionId=null)=>{const s=v[di].sessions[0],l=s.lines[li];return m.record({date:dates[di],sessionId:s.id,lineId:l.id,bout,status,values,correctionId});};
 const head=(di,li,bout)=>m.view(dates[di]).sessions[0].lines[li].attempts.find(a=>a.bout===bout).id;
 const confirm=(di,li,bout,conditions="matched")=>perf.review({attemptId:head(di,li,bout),confirmed:true,conditions});
 ok(log(0,0,1,{jump_mark:8.1}).status==="fixture-applied");ok(confirm(0,0,1).status==="fixture-reviewed");
 ok(log(0,0,2,{jump_mark:8.3,wind:0}).status==="review");
 ok(log(0,1,1,{jump_mark:10.2,wind:0.1}).status==="fixture-applied");ok(confirm(0,1,1).status==="fixture-reviewed");
 ok(log(0,2,1,{timed_zone:10,run_in:19,elapsed:1.1}).status==="fixture-applied");ok(confirm(0,2,1).status==="review");ok(confirm(0,2,1,"changed").status==="fixture-reviewed");
 ok(log(0,2,2,{timed_zone:10,run_in:20,elapsed:1.2}).status==="fixture-applied");ok(confirm(0,2,2).status==="fixture-reviewed");
 ok(log(1,0,1,{jump_mark:12.2,wind:2}).status==="fixture-applied");ok(confirm(1,0,1).status==="fixture-reviewed");
 ok(log(1,0,2,{jump_mark:12.7,wind:2.1}).status==="fixture-applied");ok(confirm(1,0,2).status==="fixture-reviewed");
 ok(log(1,0,3,{},"invalid").status==="fixture-applied");
 ok(log(1,0,4,{jump_mark:13.1}).status==="fixture-applied");ok(confirm(1,0,4).status==="fixture-reviewed");
 ok(log(2,0,1,{jump_mark:13.3,wind:0}).status==="fixture-applied");ok(confirm(2,0,1).status==="fixture-reviewed");
 const report=()=>perf.report(),series=(category,wind)=>report().series.find(s=>s.protocol.endsWith("-"+category+"-jump-mark-"+wind));
 ok(report().status==="fixture-report");ok(series("competition","within-threshold").best===12.2);ok(series("competition","wind-aided").best===12.7);
 ok(series("competition","unknown-wind").best===null);ok(series("competition","unknown-wind").invalidCount===1);
 ok(report().series.filter(s=>s.metric==="elapsed")[0].best===1.2);ok(report().details.filter(d=>d.conditions==="changed")[0].validity==="pending");
 ok(report().series.some(s=>s.best===13.3&&s.protocol.includes("-training-")));
 const old=head(1,0,1);ok(log(1,0,1,{jump_mark:12.0,wind:1.9},"completed",old).status==="fixture-applied");
 ok(perf.review({attemptId:old,confirmed:true,conditions:"matched"}).status==="review");ok(series("competition","within-threshold").best===null);
 ok(confirm(1,0,1).status==="fixture-reviewed");ok(series("competition","within-threshold").best===12);
 ok(!report().officialRecordCertified&&!report().persisted);ok(makePerformance(m,{...scope,subject:"fixture-other"},benchmarkReport).report().status==="review");
 return n;
}
export const runSyntheticTests=()=>tests(createAuthor,createFixtureExecution,benchmarkReport);
