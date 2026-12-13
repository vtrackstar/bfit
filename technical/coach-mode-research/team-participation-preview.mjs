// Research-only individual team-event participation preview. Fixture roster metadata is not authorization; no youth, clinical, multi-athlete or write authority.
function teamParticipation(input,attempt){
 const hold=reason=>({status:"HOLD",reason,authority:"none",writeAuthorized:false});
 const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,70}$/.test(x);
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const validWindow=x=>exact(x,["start","end"])&&Number.isSafeInteger(x.start)&&Number.isSafeInteger(x.end)&&x.start>=0&&x.end>x.start&&x.end<=86400;
 const overlap=(a,b)=>a.start<b.end&&b.start<a.end;
 const key=x=>JSON.stringify([x.session,x.line,x.bout]);
 const known=xs=>{const v=xs.filter(x=>x!==null);return v.length?v.reduce((n,x)=>n+x,0):null};
 try{
 if(!exact(input,["scope","plan","revision","event","rosterSelected","assignments","observations","contexts"])||!exact(input.scope,["tenant","subject"])||!Object.values(input.scope).every(id)||!id(input.plan)||!Number.isSafeInteger(input.revision)||input.revision<1||input.rosterSelected!==true||!exact(input.event,["id","date","setting","window"])||!id(input.event.id)||!date(input.event.date)||!["practice","competition"].includes(input.event.setting)||!validWindow(input.event.window)||!Array.isArray(input.assignments)||input.assignments.length>300||!Array.isArray(input.observations)||!Array.isArray(input.contexts)||input.contexts.length>300)return hold("invalid single-athlete event scope");
 const event=input.event,heads=attempt.observationHeads(input.observations,input.scope);
 if(heads.some(o=>o.plan!==input.plan||o.revision!==input.revision||o.session!==event.id||o.kind!=="skill"||o.basis!=="total"))return hold("observation scope mismatch");
 const byKey=new Map(heads.map(o=>[key(o),o])),headIds=new Set(heads.map(o=>o.id)),contexts=new Map(),seen=new Set(),used=new Set(),plannedWindows=[],actualWindows=[],details=[];
 for(const c of input.contexts){
  if(!exact(c,["observationId","window"])||!headIds.has(c.observationId)||contexts.has(c.observationId)||!validWindow(c.window)||c.window.start<event.window.start||c.window.end>event.window.end)return hold("invalid or stale participation context");
  contexts.set(c.observationId,c.window);
 }
 for(const a of input.assignments){
  if(!exact(a,["line","bout","protocol","activity","plannedWindow"])||!id(a.line)||!Number.isSafeInteger(a.bout)||a.bout<1||!id(a.protocol)||!["technical","tactical","conditioning","game-play","warmup","recovery"].includes(a.activity)||a.plannedWindow!==null&&(!validWindow(a.plannedWindow)||a.plannedWindow.start<event.window.start||a.plannedWindow.end>event.window.end))return hold("invalid assigned participation");
  const k=key({session:event.id,line:a.line,bout:a.bout});if(seen.has(k))return hold("duplicate participation identity");seen.add(k);
  if(a.plannedWindow)plannedWindows.push(a.plannedWindow);
  const o=byKey.get(k),w=o?contexts.get(o.id):null;
  if(o&&(o.protocol!==a.protocol||o.metrics.some(m=>m.key!=="elapsed")))return hold("incompatible observation");
  const active=Boolean(o&&["completed","partial"].includes(o.status));
  const elapsed=active?attempt.metricValue(o,"elapsed"):null;
  if(w){if(!active||elapsed===null||elapsed!==w.end-w.start)return hold("window and observed elapsed conflict");used.add(o.id);actualWindows.push(w);}
  else if(elapsed!==null)return hold("recorded participation requires explicit window");
  details.push({line:a.line,bout:a.bout,activity:a.activity,plannedSeconds:a.plannedWindow?a.plannedWindow.end-a.plannedWindow.start:null,actualSeconds:elapsed,status:o?.status??"unlogged"});
 }
 if(heads.some(o=>!seen.has(key(o)))||used.size!==contexts.size)return hold("unmatched participation record");
 for(const windows of [plannedWindows,actualWindows]){
  windows.sort((a,b)=>a.start-b.start||a.end-b.end);
  for(let i=1;i<windows.length;i++)if(overlap(windows[i-1],windows[i]))return hold("overlapping participation intervals");
 }
 const byActivity=new Map();for(const d of details){if(!byActivity.has(d.activity))byActivity.set(d.activity,[]);byActivity.get(d.activity).push(d);}
 return {status:"REVIEW_REQUIRED",authority:"none",subject:input.scope.subject,event:{...event},teamEventSeconds:event.window.end-event.window.start,plannedIndividualKnownSeconds:known(details.map(d=>d.plannedSeconds)),actualIndividualKnownSeconds:known(details.map(d=>d.actualSeconds)),actualRecordedIntervals:details.filter(d=>d.actualSeconds!==null).length,assignedIntervals:details.length,fullEventParticipationInferred:false,unallocatedTimeClassification:null,details,byActivity:[...byActivity].map(([activity,v])=>({activity,plannedKnownSeconds:known(v.map(d=>d.plannedSeconds)),actualKnownSeconds:known(v.map(d=>d.actualSeconds)),recordedIntervals:v.filter(d=>d.actualSeconds!==null).length,assignedIntervals:v.length})),writeAuthorized:false};
 }catch{return hold("invalid participation history")}
}
function participationTests(attempt){
 const scope={tenant:"fixture-team",subject:"fixture-person"},plan="fixture-plan",revision=1,event={id:"fixture-event",date:"2027-01-04",setting:"practice",window:{start:0,end:5400}};
 const a=(n=1,extra={})=>({line:"fixture-drill",bout:n,protocol:"fixture-protocol",activity:"technical",plannedWindow:{start:(n-1)*1800,end:n*1800},...extra});
 const o=(x,seconds,extra={})=>({id:"fixture-obs-"+x.bout,...scope,plan,revision,session:event.id,line:x.line,bout:x.bout,kind:"skill",status:"completed",basis:"total",protocol:x.protocol,metrics:seconds===null?[]:[{key:"elapsed",value:seconds,unit:"s"}],supersedes:null,...extra});
 const c=(x,start,end)=>({observationId:x.id,window:{start,end}});
 const run=(assignments,observations=[],contexts=[],extra={})=>teamParticipation({scope,plan,revision,event,rosterSelected:true,assignments,observations,contexts,...extra},attempt);
 const d=a(),q=a(2,{activity:"game-play"}),x=o(d,1200),y=o(q,900);
 const tests=[
 ["team duration not individual participation",()=>{const r=run([d,q],[x,y],[c(x,0,1200),c(y,1800,2700)]);return r.teamEventSeconds===5400&&r.actualIndividualKnownSeconds===2100}],
 ["no roster-derived actual",()=>run([d,q]).actualIndividualKnownSeconds===null],
 ["no assignments no inferred absence",()=>run([]).actualIndividualKnownSeconds===null],
 ["planned participation independent",()=>run([d,q]).plannedIndividualKnownSeconds===3600],
 ["missing planned window unknown",()=>run([a(1,{plannedWindow:null})]).plannedIndividualKnownSeconds===null],
 ["activity totals separate",()=>run([d,q],[x,y],[c(x,0,1200),c(y,1800,2700)]).byActivity[1].actualKnownSeconds===900],
 ["partial coverage explicit",()=>run([d,q],[x],[c(x,0,1200)]).actualRecordedIntervals===1],
 ["actual overlap held",()=>run([d,q],[x,y],[c(x,0,1200),c(y,1000,1900)]).status==="HOLD"],
 ["planned overlap held",()=>run([d,a(2,{plannedWindow:{start:1000,end:2800}})]).status==="HOLD"],
 ["adjacent windows accepted",()=>run([d,q],[x,y],[c(x,0,1200),c(y,1200,2100)]).status==="REVIEW_REQUIRED"],
 ["out of event held",()=>run([d],[x],[c(x,5000,6200)]).status==="HOLD"],
 ["duration conflict held",()=>run([d],[x],[c(x,0,1100)]).status==="HOLD"],
 ["missing interval held",()=>run([d],[x]).status==="HOLD"],
 ["skipped not measured zero",()=>run([d],[o(d,null,{status:"skipped"})]).actualIndividualKnownSeconds===null],
 ["foreign athlete held",()=>run([d],[{...x,subject:"fixture-other"}],[c(x,0,1200)]).status==="HOLD"],
 ["roster scope unresolved held",()=>run([d],[],[],{rosterSelected:false}).status==="HOLD"],
 ["duplicate identity held",()=>run([d,d]).status==="HOLD"],
 ["unmatched record held",()=>run([d],[y],[c(y,1800,2700)]).status==="HOLD"],
 ["correction needs new context",()=>{const z={...x,id:"fixture-corrected",supersedes:x.id};return run([d],[x,z],[c(x,0,1200)]).status==="HOLD"}],
 ["corrected time replaces old",()=>{const z={...x,id:"fixture-corrected",supersedes:x.id,metrics:[{key:"elapsed",value:1000,unit:"s"}]};return run([d],[x,z],[c(z,0,1000)]).actualIndividualKnownSeconds===1000}],
 ["unallocated time not classified",()=>run([d],[x],[c(x,0,1200)]).unallocatedTimeClassification===null],
 ["no authority",()=>!run([d]).writeAuthorized&&!run([d]).fullEventParticipationInferred]
 ];return tests.map(([name,f])=>{try{return{name,pass:!!f()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {teamParticipation,participationTests};
