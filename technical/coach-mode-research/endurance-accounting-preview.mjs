// Research-only endurance preview. Explicit fixture intervals and correction-head context, no wearable admission, live authority or writes.
function endurancePreview(input,attempt,projection){
 const hold=reason=>({status:"HOLD",reason,authority:"none",writeAuthorized:false});
 const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,70}$/.test(x);
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const qty=x=>x===null||typeof x==="number"&&Number.isFinite(x)&&x>=0&&x<=1e7;
 const key=(session,line,bout)=>JSON.stringify([session,line,bout]);
 const known=xs=>{const v=xs.filter(x=>x!==null);return v.length?v.reduce((n,x)=>n+x,0):null};
 const overlap=(a,b)=>a.start<b.end&&b.start<a.end;
 const window=x=>exact(x,["start","end"])&&Number.isSafeInteger(x.start)&&Number.isSafeInteger(x.end)&&0<=x.start&&x.start<x.end&&x.end<=86400;
 try{
 if(!exact(input,["scope","plan","revision","from","to","sessions","observations","actualContext","externalOverlapResolved"])||!exact(input.scope,["tenant","subject"])||!Object.values(input.scope).every(id)||!id(input.plan)||!Number.isSafeInteger(input.revision)||input.revision<1||!date(input.from)||!date(input.to)||input.from>input.to||input.externalOverlapResolved!==true||!Array.isArray(input.sessions)||!input.sessions.length||input.sessions.length>500||!Array.isArray(input.observations)||!Array.isArray(input.actualContext)||input.actualContext.length>5500)return hold("bounded reconciled fixture scope required");
 const heads=attempt.observationHeads(input.observations,input.scope);
 if(heads.some(x=>x.plan!==input.plan||x.revision!==input.revision))return hold("plan or revision mismatch");
 const actuals=new Map(heads.map(x=>[key(x.session,x.line,x.bout),x])),headIds=new Set(heads.map(x=>x.id)),contexts=new Map(),seen=new Set(),usedContexts=new Set(),sessionIds=new Set(),rows=[],details=[],sessionResults=[],intervals=[];
 for(const c of input.actualContext){
  if(!exact(c,["observationId","window","movingSeconds","pairScopeReviewed"])||!headIds.has(c.observationId)||contexts.has(c.observationId)||!window(c.window)||!qty(c.movingSeconds)||typeof c.pairScopeReviewed!=="boolean")return hold("invalid or stale actual context");
  if(c.movingSeconds!==null&&c.movingSeconds>c.window.end-c.window.start)return hold("moving time exceeds observed window");
  contexts.set(c.observationId,c);
 }
 const lookup=(s,b,allowed)=>{
  if(!id(b.line)||!id(b.protocol)||!Number.isSafeInteger(b.bout)||b.bout<1)throw Error("invalid identity");
  const k=key(s.id,b.line,b.bout);if(seen.has(k))throw Error("duplicate identity");seen.add(k);
  const o=actuals.get(k);
  if(o&&(o.kind!=="endurance"||o.basis!=="total"||o.protocol!==b.protocol||o.metrics.some(m=>!allowed.includes(m.key))))throw Error("incompatible observation");
  const active=Boolean(o&&["completed","partial"].includes(o.status));
  const metric=n=>active?attempt.metricValue(o,n):null;
  const c=o?contexts.get(o.id):null;
  if(active&&(o.metrics.length||c)){
   if(!c)throw Error("observed quantities need reviewed interval");
   usedContexts.add(o.id);
   const t=metric("elapsed");
   if(t!==null&&t!==c.window.end-c.window.start)throw Error("elapsed and interval conflict");
  }else if(c)throw Error("context for inactive observation");
  return {o,metric,c};
 };
 for(const s of input.sessions){
  if(!exact(s,["id","date","parent","plannedElapsedSeconds","plannedScopeComplete","segments"])||!id(s.id)||sessionIds.has(s.id)||!date(s.date)||s.date<input.from||s.date>input.to||!exact(s.parent,["line","bout","protocol"])||!qty(s.plannedElapsedSeconds)||typeof s.plannedScopeComplete!=="boolean"||!Array.isArray(s.segments)||!s.segments.length||s.segments.length>300)return hold("invalid session");
  sessionIds.add(s.id);
  const p=lookup(s,s.parent,["elapsed"]);
  if(p.c&&p.c.movingSeconds!==null)return hold("parent moving time needs separate modality mapping");
  const local=[];
  for(const b of s.segments){
   if(details.length>=5000)return hold("segment limit");
   if(!exact(b,["line","bout","protocol","mode","distanceBasis","role","plannedDistanceM","plannedElapsedSeconds","plannedMovingSeconds","aerobicQualifies"])||!["run","walk","cycle","row","swim"].includes(b.mode)||!["route","indoor-device","pool-length"].includes(b.distanceBasis)||b.distanceBasis==="pool-length"&&b.mode!=="swim"||!["warmup","work","recovery","cooldown"].includes(b.role)||![b.plannedDistanceM,b.plannedElapsedSeconds,b.plannedMovingSeconds].every(qty)||typeof b.aerobicQualifies!=="boolean"||b.plannedMovingSeconds!==null&&b.plannedElapsedSeconds!==null&&b.plannedMovingSeconds>b.plannedElapsedSeconds||b.plannedDistanceM>0&&(b.plannedElapsedSeconds===0||b.plannedMovingSeconds===0))return hold("invalid planned segment");
   const x=lookup(s,b,["distance","elapsed","heart_rate","rpe"]),d=x.metric("distance"),t=x.metric("elapsed"),m=x.c?.movingSeconds??null;
   if(!qty(d)||!qty(t)||d>0&&(t===0||m===0)||m!==null&&t!==null&&m>t)return hold("invalid actual quantities");
   if(p.o?.status==="skipped"&&x.o&&["completed","partial"].includes(x.o.status))return hold("parent-child status conflict");
   if(x.c){
    if(p.c&&(x.c.window.start<p.c.window.start||x.c.window.end>p.c.window.end))return hold("segment outside session interval");
    intervals.push({date:s.date,session:s.id,...x.c.window});
   }
   const item={session:s.id,date:s.date,line:b.line,bout:b.bout,mode:b.mode,distanceBasis:b.distanceBasis,role:b.role,plannedDistanceM:b.plannedDistanceM,plannedElapsedSeconds:b.plannedElapsedSeconds,plannedMovingSeconds:b.plannedMovingSeconds,actualDistanceM:d,actualElapsedSeconds:t,actualMovingSeconds:m,actualPairReviewed:x.c?.pairScopeReviewed===true,actualStatus:x.o?.status??"unlogged"};
   details.push(item);local.push(item);
   const emit=measure=>rows.push({id:"fixture-end-exp-"+(rows.length+1),...input.scope,plan:input.plan,revision:input.revision,session:s.id,line:b.line,bout:b.bout,date:s.date,measure,unit:"seconds",amount:b.plannedElapsedSeconds,role:"develop",context:"fixture-"+b.mode+"-"+b.distanceBasis,source:"planned",kind:"endurance",basis:"total",protocol:b.protocol,mapping:"fixture-end-map-v1",actualMetric:"elapsed"});
   if(b.plannedElapsedSeconds>0&&b.aerobicQualifies)emit("aerobic_qualifying_time");
   if(b.plannedElapsedSeconds>0&&b.role==="work")emit("conditioning_work");
  }
  const pc=known(local.map(b=>b.plannedElapsedSeconds)),ac=known(local.map(b=>b.actualElapsedSeconds)),parentActual=p.metric("elapsed");
  if(!qty(parentActual)||s.plannedElapsedSeconds!==null&&pc!==null&&pc>s.plannedElapsedSeconds||parentActual!==null&&ac!==null&&ac>parentActual)return hold("parent time conflict");
  if(s.plannedScopeComplete&&(pc===null||local.some(b=>b.plannedElapsedSeconds===null)))return hold("complete planned scope lacks segment time");
  sessionResults.push({session:s.id,date:s.date,plannedElapsedKnown:s.plannedElapsedSeconds??pc,plannedElapsedComplete:s.plannedElapsedSeconds!==null||s.plannedScopeComplete,actualElapsedKnown:parentActual??ac,actualElapsedComplete:parentActual!==null&&p.o?.status==="completed",actualChildElapsedKnown:ac,actualUnallocatedElapsed:parentActual!==null&&ac!==null?parentActual-ac:null,parentWindow:p.c?.window??null});
 }
 if(heads.some(x=>!seen.has(key(x.session,x.line,x.bout)))||usedContexts.size!==contexts.size)return hold("unmatched observation or context");
 // Compare physical segments across sessions; compare parent windows independently and against other sessions' segments.
 intervals.sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start||a.end-b.end);
 for(let i=1;i<intervals.length;i++)if(intervals[i].date===intervals[i-1].date&&overlap(intervals[i],intervals[i-1]))return hold("overlapping physical segments");
 const parents=sessionResults.filter(s=>s.parentWindow).map(s=>({date:s.date,session:s.session,...s.parentWindow}));
 for(let i=0;i<parents.length;i++){
  for(let j=i+1;j<parents.length;j++)if(parents[i].date===parents[j].date&&overlap(parents[i],parents[j]))return hold("overlapping parent sessions");
  if(intervals.some(x=>x.date===parents[i].date&&x.session!==parents[i].session&&overlap(x,parents[i])))return hold("parent overlaps another session");
 }
 const bins=new Map();
 for(const b of details){const k=JSON.stringify([b.mode,b.distanceBasis]);if(!bins.has(k))bins.set(k,[]);bins.get(k).push(b);}
 function summarize(list){
  const total=k=>known(list.map(x=>x[k]));
  const pace=(prefix,timeKind)=>{
   const dk=prefix+"DistanceM",tk=prefix+timeKind+"Seconds";
   const matched=list.filter(x=>x[dk]!==null&&x[tk]!==null&&(prefix==="planned"||x.actualPairReviewed));
   const d=known(matched.map(x=>x[dk])),t=known(matched.map(x=>x[tk]));
   return {secondsPerKm:d>0&&t>0?t*1000/d:null,matchedSegments:matched.length,totalSegments:list.length,distanceM:d,timeSeconds:t};
  };
  return {segments:list.length,plannedDistanceM:total("plannedDistanceM"),actualKnownDistanceM:total("actualDistanceM"),actualDistanceCoverage:list.filter(x=>x.actualDistanceM!==null).length,plannedElapsedSeconds:total("plannedElapsedSeconds"),plannedMovingSeconds:total("plannedMovingSeconds"),actualKnownElapsedSeconds:total("actualElapsedSeconds"),actualKnownMovingSeconds:total("actualMovingSeconds"),actualMovingCoverage:list.filter(x=>x.actualMovingSeconds!==null).length,plannedElapsedPace:pace("planned","Elapsed"),plannedMovingPace:pace("planned","Moving"),actualElapsedPace:pace("actual","Elapsed"),actualMovingPace:pace("actual","Moving")};
 }
 // Only matching child correction chains are passed to existing qualitative projection. Parent and unprojected children remain accounted in physical view.
 const mapped=new Set(rows.map(x=>key(x.session,x.line,x.bout)));
 const projected=projection.project({scope:input.scope,plan:input.plan,revision:input.revision,from:input.from,to:input.to,rows,observations:input.observations.filter(x=>mapped.has(key(x.session,x.line,x.bout))),complete:true});
 if(projected.status!=="fixture-projection")return hold("existing workload mapping rejected");
 return {status:"REVIEW_REQUIRED",authority:"none",sessions:sessionResults,segments:details,byModeAndBasis:[...bins].map(([k,v])=>{const [mode,distanceBasis]=JSON.parse(k);return {mode,distanceBasis,...summarize(v)};}),sessionElapsedKnownSubtotal:known(sessionResults.map(s=>s.actualElapsedKnown)),sessionElapsedComplete:sessionResults.every(s=>s.actualElapsedComplete),measuredHighSpeedM:null,projection:projected,writeAuthorized:false};
 }catch{return hold("invalid or conflicting endurance history")}
}
function enduranceTests(attempt,projection){
 const scope={tenant:"fixture-team",subject:"fixture-person"},plan="fixture-plan",revision=1,date="2027-01-04";
 const seg=(n,extra={})=>({line:"fixture-segment",bout:n,protocol:"fixture-run",mode:"run",distanceBasis:"route",role:"work",plannedDistanceM:1000,plannedElapsedSeconds:300,plannedMovingSeconds:300,aerobicQualifies:true,...extra});
 const sess=(segments,extra={})=>({id:"fixture-session",date,parent:{line:"fixture-parent",bout:1,protocol:"fixture-parent-protocol"},plannedElapsedSeconds:null,plannedScopeComplete:false,segments,...extra});
 const obs=(s,b,metrics,extra={})=>({id:"fixture-obs-"+b.line.slice(8)+"-"+b.bout,...scope,plan,revision,session:s.id,line:b.line,bout:b.bout,kind:"endurance",status:"completed",basis:"total",protocol:b.protocol,metrics:metrics.map(([key,value,unit])=>({key,value,unit})),supersedes:null,...extra});
 const ctx=(o,start,end,movingSeconds=null,pairScopeReviewed=true)=>({observationId:o.id,window:{start,end},movingSeconds,pairScopeReviewed});
 const run=(sessions,observations=[],actualContext=[],extra={})=>endurancePreview({scope,plan,revision,from:date,to:"2027-01-10",sessions,observations,actualContext,externalOverlapResolved:true,...extra},attempt,projection);
 const s=sess([seg(1),seg(2,{plannedDistanceM:2000,plannedElapsedSeconds:900,plannedMovingSeconds:900})]);
 const o1=obs(s,s.segments[0],[["distance",1000,"m"],["elapsed",300,"s"]]),o2=obs(s,s.segments[1],[["distance",2000,"m"],["elapsed",900,"s"]]),p=obs(s,s.parent,[["elapsed",1500,"s"]]);
 const c1=ctx(o1,0,300,280),c2=ctx(o2,400,1300,800),cp=ctx(p,0,1500);
 const bin=x=>x.byModeAndBasis[0];
 const cases=[
 ["weighted planned pace not arithmetic mean",()=>bin(run([s])).plannedElapsedPace.secondsPerKm===400],
 ["actual distance and weighted elapsed pace",()=>{const x=bin(run([s],[o1,o2],[c1,c2]));return x.actualKnownDistanceM===3000&&x.actualElapsedPace.secondsPerKm===400}],
 ["moving pace separate",()=>bin(run([s],[o1,o2],[c1,c2])).actualMovingPace.secondsPerKm===360],
 ["parent replaces child subtotal not added",()=>run([s],[p,o1,o2],[cp,c1,c2]).sessionElapsedKnownSubtotal===1500],
 ["unallocated elapsed not inferred as recovery",()=>run([s],[p,o1,o2],[cp,c1,c2]).sessions[0].actualUnallocatedElapsed===300],
 ["unlogged actual unknown",()=>bin(run([s])).actualKnownDistanceM===null],
 ["missing actual time never uses plan",()=>{const o=obs(s,s.segments[0],[["distance",1000,"m"]]);const x=bin(run([s],[o],[ctx(o,0,300)]));return x.actualKnownElapsedSeconds===null&&x.actualElapsedPace.secondsPerKm===null}],
 ["unreviewed pairing excludes pace",()=>bin(run([s],[o1],[{...c1,pairScopeReviewed:false}])).actualElapsedPace.matchedSegments===0],
 ["partial pace coverage visible",()=>{const x=bin(run([s],[o1],[c1]));return x.actualElapsedPace.matchedSegments===1&&x.actualElapsedPace.totalSegments===2}],
 ["walking recovery separate",()=>{const x=run([sess([seg(1),seg(2,{mode:"walk",role:"recovery"})])]);return x.byModeAndBasis.length===2&&x.byModeAndBasis[0].plannedDistanceM===1000}],
 ["cycle row swim not summed with running",()=>run([sess([seg(1),seg(2,{mode:"cycle"}),seg(3,{mode:"row",distanceBasis:"indoor-device"}),seg(4,{mode:"swim",distanceBasis:"pool-length"})])]).byModeAndBasis.length===4],
 ["indoor distance separate",()=>run([sess([seg(1),seg(2,{distanceBasis:"indoor-device"})])]).byModeAndBasis.length===2],
 ["actual overlap held",()=>run([s],[o1,o2],[c1,ctx(o2,200,1100)]).status==="HOLD"],
 ["touching intervals accepted",()=>run([s],[o1,o2],[c1,ctx(o2,300,1200)]).status==="REVIEW_REQUIRED"],
 ["parent interval conflict",()=>run([s],[p,o1,o2],[ctx(p,100,1600),c1,c2]).status==="HOLD"],
 ["parent time not automatically complete from children",()=>!run([s],[o1,o2],[c1,c2]).sessionElapsedComplete],
 ["parent elapsed explicitly recorded",()=>run([s],[p],[cp]).sessionElapsedComplete],
 ["moving time greater than elapsed denied",()=>run([s],[o1],[ctx(o1,0,300,301)]).status==="HOLD"],
 ["elapsed interval mismatch held",()=>run([s],[o1],[ctx(o1,0,301)]).status==="HOLD"],
 ["external overlap unresolved held",()=>run([s],[],[],{externalOverlapResolved:false}).status==="HOLD"],
 ["duplicate physical identity held",()=>run([sess([seg(1),seg(1)])]).status==="HOLD"],
 ["explicit zero distance not missing",()=>{const o=obs(s,s.segments[0],[["distance",0,"m"],["elapsed",300,"s"]]);const b=bin(run([s],[o],[ctx(o,0,300)]));return b.actualKnownDistanceM===0&&b.actualElapsedPace.secondsPerKm===null}],
 ["stale moving metadata rejected after correction",()=>{const o={...o1,id:"fixture-corrected",supersedes:o1.id};return run([s],[o1,o],[c1]).status==="HOLD"}],
 ["corrected observation uses matching new context",()=>{const o={...o1,id:"fixture-corrected",supersedes:o1.id,metrics:[{key:"distance",value:900,unit:"m"},{key:"elapsed",value:300,unit:"s"}]};return bin(run([s],[o1,o],[ctx(o,0,300)])).actualKnownDistanceM===900}],
 ["unmatched observations held",()=>run([s],[obs(s,seg(3),[])],[]).status==="HOLD"],
 ["protocol mismatch held",()=>run([s],[{...o1,protocol:"fixture-wrong"}],[c1]).status==="HOLD"],
 ["missing interval held",()=>run([s],[o1],[]).status==="HOLD"],
 ["no inferred speed threshold",()=>run([s]).measuredHighSpeedM===null],
 ["existing projection time views separate",()=>{const x=run([s],[o1,o2],[c1,c2]);return x.projection.metrics.find(m=>m.measure==="aerobic_qualifying_time").actualKnownSubtotal===1200&&x.projection.metrics.find(m=>m.measure==="conditioning_work").actualKnownSubtotal===1200&&!x.writeAuthorized}],
 ["parent skipped and child performed held",()=>run([s],[{...p,status:"skipped",metrics:[]},o1],[c1]).status==="HOLD"],
 ["planned parent conflict held",()=>run([{...s,plannedElapsedSeconds:1000}]).status==="HOLD"],
 ["planned moving pace independent",()=>{const x=bin(run([sess([seg(1,{plannedMovingSeconds:240})])]));return x.plannedMovingPace.secondsPerKm===240&&x.plannedElapsedPace.secondsPerKm===300}],
 ["actual segment overlap across sessions held",()=>{const s2=sess([seg(3)],{id:"fixture-other-session"});const o=obs(s2,s2.segments[0],[["distance",1000,"m"],["elapsed",300,"s"]]);return run([s,s2],[o1,o],[c1,ctx(o,100,400)]).status==="HOLD"}],
 ["parent window overlap across sessions held",()=>{const s2=sess([seg(3)],{id:"fixture-other-session",parent:{line:"fixture-parent-two",bout:1,protocol:"fixture-parent-protocol"}});const o=obs(s2,s2.parent,[["elapsed",300,"s"]]);return run([s,s2],[p,o],[cp,ctx(o,1400,1700)]).status==="HOLD"}],
 ["parent overlaps different session segment held",()=>{const s2=sess([seg(3)],{id:"fixture-other-session"});const o=obs(s2,s2.segments[0],[["distance",1000,"m"],["elapsed",300,"s"]]);return run([s,s2],[p,o],[cp,ctx(o,1000,1300)]).status==="HOLD"}],
 ["partial parent elapsed not complete",()=>run([s],[{...p,status:"partial"}],[cp]).sessionElapsedComplete===false],
 ["separate dates may reuse clock window",()=>{const s2=sess([seg(3)],{id:"fixture-other-session",date:"2027-01-05"});const o=obs(s2,s2.segments[0],[["distance",1000,"m"],["elapsed",300,"s"]]);return run([s,s2],[o1,o],[c1,ctx(o,0,300)]).status==="REVIEW_REQUIRED"}],
 ["complete plan missing time held",()=>run([sess([seg(1,{plannedElapsedSeconds:null})],{plannedScopeComplete:true})]).status==="HOLD"]
 ];return cases.map(([name,f])=>{try{return{name,pass:!!f()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {endurancePreview,enduranceTests};
