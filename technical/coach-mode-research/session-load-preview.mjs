// Read-only fictional reporting prototype. Not a new workload engine or writer. Caller must supply reviewed deduplicated whole-session heads; real authority, protocol and overlap checks are deferred.
function sessionLoadPreview(input){
 const fail=reason=>({status:"HOLD",reason,authority:"none"});
 const exact=(x,ks)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const num=(x,min,max)=>typeof x==="number"&&Number.isFinite(x)&&x>=min&&x<=max;
 const kinds=["strength","sprint","plyometric","endurance","isometric","mobility","sport","mixed","other"];
 if(!exact(input,["scope","from","to","sessions"])||!id(input.scope)||!date(input.from)||!date(input.to)||input.from>input.to||!Array.isArray(input.sessions)||input.sessions.length>10000)return fail("invalid bounded input");
 const seen=new Set(),days=new Map(),activities=new Map(),issues=[];
 const summary=()=>({performedSessions:0,ratedSessions:0,knownDurationMinutes:0,missingDurationSessions:0,knownLoad:null});
 const all=summary();
 const add=(g,s,load)=>{g.performedSessions++;if(s.minutes===null)g.missingDurationSessions++;else g.knownDurationMinutes+=s.minutes;if(load!==null){g.ratedSessions++;g.knownLoad=(g.knownLoad??0)+load}};
 for(const s of input.sessions){
  if(!exact(s,["id","scope","date","kind","status","minutes","sessionRpe","protocol","source"])||!id(s.id)||seen.has(s.id)||s.scope!==input.scope||!date(s.date)||s.date<input.from||s.date>input.to||!kinds.includes(s.kind)||!["completed","partial","planned","skipped"].includes(s.status)||!(s.minutes===null||num(s.minutes,0.001,1440))||!(s.sessionRpe===null||num(s.sessionRpe,0,10))||!["fixture-cr10-whole-session-v1","unknown"].includes(s.protocol)||!["self-reported","import-reviewed","coach-measured"].includes(s.source))return fail("invalid or duplicate scoped session");
  seen.add(s.id);
  if(["planned","skipped"].includes(s.status)){if(s.minutes!==null||s.sessionRpe!==null)return fail("nonperformed session carries actuals");continue;}
  // Whole-session athlete rating, not set RPE, prescribed intensity or coach estimate.
  const eligible=s.minutes!==null&&s.sessionRpe!==null&&s.protocol==="fixture-cr10-whole-session-v1"&&s.source!=="coach-measured";
  const load=eligible?s.minutes*s.sessionRpe:null;
  if(!eligible)issues.push({session:s.id,reason:"missing or noncomparable actual session duration/rating"});
  if(!days.has(s.date))days.set(s.date,summary());
  if(!activities.has(s.kind))activities.set(s.kind,summary());
  for(const g of [all,days.get(s.date),activities.get(s.kind)])add(g,s,load);
 }
 const finish=g=>({...g,coverage:g.performedSessions===0?null:g.ratedSessions/g.performedSessions,knownLoad:g.knownLoad===null?null:Math.round(g.knownLoad*1000)/1000});
 return {status:"REVIEW_ONLY",authority:"none",method:"session-RPE x actual whole-session minutes; arbitrary units",total:finish(all),daily:[...days].sort((a,b)=>a[0].localeCompare(b[0])).map(([date,g])=>({date,...finish(g)})),byActivity:[...activities].sort((a,b)=>a[0].localeCompare(b[0])).map(([kind,g])=>({kind,...finish(g)})),issues,externalLoadCombined:false,readinessAuthorized:false,writeAuthorized:false};
}
function tests(){
 const s=(id,kind="strength",minutes=60,sessionRpe=7,extra={})=>({id:"fixture-"+id,scope:"fixture-athlete",date:"2027-01-04",kind,status:"completed",minutes,sessionRpe,protocol:"fixture-cr10-whole-session-v1",source:"self-reported",...extra});
 const run=(sessions)=>sessionLoadPreview({scope:"fixture-athlete",from:"2027-01-04",to:"2027-01-10",sessions});
 const cases=[
 ["three distinct sessions",()=>{const r=run([s("a","strength",60,7),s("b","sprint",40,8),s("c","mobility",20,2)]);return r.total.knownLoad===780&&r.total.knownDurationMinutes===120&&r.byActivity.length===3&&r.daily.length===1}],
 ["partial coverage not zero",()=>{const r=run([s("a"),s("b","endurance",30,null)]);return r.total.knownLoad===420&&r.total.coverage===.5&&r.issues.length===1}],
 ["unknown all ratings",()=>run([s("a","sprint",40,null)]).total.knownLoad===null],
 ["explicit zero",()=>run([s("a","mobility",20,0)]).total.knownLoad===0],
 ["missing duration",()=>run([s("a","strength",null,8)]).total.missingDurationSessions===1],
 ["unknown scale",()=>run([s("a","strength",40,7,{protocol:"unknown"})]).total.knownLoad===null],
 ["coach rating not athlete response",()=>run([s("a","strength",40,7,{source:"coach-measured"})]).total.knownLoad===null],
 ["planned excluded",()=>run([s("a","strength",null,null,{status:"planned"})]).total.performedSessions===0],
 ["skipped no fabricated actual",()=>run([s("a","strength",60,7,{status:"skipped"})]).status==="HOLD"],
 ["partial actual counted",()=>run([s("a","sprint",10,8,{status:"partial"})]).total.knownLoad===80],
 ["duplicate session rejected",()=>run([s("a"),s("a")]).status==="HOLD"],
 ["foreign scope rejected",()=>run([s("a","strength",60,7,{scope:"fixture-other"})]).status==="HOLD"],
 ["out of window held",()=>run([s("a","strength",60,7,{date:"2027-01-11"})]).status==="HOLD"],
 ["invalid RPE held",()=>run([s("a","strength",60,11)]).status==="HOLD"],
 ["no readiness or write authority",()=>{const r=run([s("a")]);return !r.readinessAuthorized&&!r.writeAuthorized&&!r.externalLoadCombined}],
 ["mixed session counted once",()=>run([s("a","mixed",50,6)]).total.knownLoad===300],
 ["empty interval not zero",()=>run([]).total.knownLoad===null&&run([]).total.coverage===null],
 ["same day independent IDs",()=>run([s("a"),s("b")]).total.performedSessions===2]
 ];return cases.map(([name,f])=>({name,pass:!!f()}));
}
export {sessionLoadPreview,tests};
