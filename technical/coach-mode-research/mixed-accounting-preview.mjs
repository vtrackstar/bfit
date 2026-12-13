// Research-only coordinator for existing isolated fixture accounting adapters. Identity reconciliation is not temporal/source deduplication, no persistence or authorization.
function mixedPreview(input,attempt,projection,adapters){
 const hold=reason=>({status:"HOLD",reason,authority:"none",writeAuthorized:false});
 const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,70}$/.test(x);
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const key=(session,line,bout)=>JSON.stringify([session,line,bout]);
 try{
 if(!exact(input,["scope","plan","revision","from","to","domains","observations","crossDomainOverlapReviewed"])||!exact(input.scope,["tenant","subject"])||!Object.values(input.scope).every(id)||!id(input.plan)||!Number.isSafeInteger(input.revision)||input.revision<1||!date(input.from)||!date(input.to)||input.from>input.to||input.crossDomainOverlapReviewed!==true||!Array.isArray(input.domains)||!input.domains.length||input.domains.length>6||!Array.isArray(input.observations))return hold("bounded reconciled mixed scope required");
 const heads=attempt.observationHeads(input.observations,input.scope);
 if(heads.some(o=>o.plan!==input.plan||o.revision!==input.revision))return hold("observation revision mismatch");
 const owners=new Map(),sessions=new Map(),types=new Set(),out=[];
 const register=(type,session,day,r)=>{
  if(!id(session)||!date(day)||day<input.from||day>input.to||!id(r?.line)||!Number.isSafeInteger(r?.bout)||r.bout<1)throw Error("invalid identity");
  if(sessions.has(session)&&sessions.get(session)!==day)throw Error("session date conflict");
  sessions.set(session,day);
  const k=key(session,r.line,r.bout);
  if(owners.has(k)||owners.size>=10000)throw Error("duplicate physical identity or scope limit");
  owners.set(k,type);
 };
 for(const d of input.domains){
  if(!exact(d,["type","payload"])||types.has(d.type)||!["physical","resistance","endurance","jump-hold","movement","team"].includes(d.type))return hold("invalid or duplicate domain");
  types.add(d.type);const p=d.payload;
  if(d.type==="physical"||d.type==="movement"){
   const fields=d.type==="physical"?["bouts","externalOverlapResolved"]:["bouts"];
   if(!exact(p,fields)||!Array.isArray(p.bouts))return hold("invalid bout payload");
   for(const b of p.bouts)register(d.type,b.session,b.date,b);
  }else if(d.type==="resistance"){
   if(!exact(p,["creditVersion","groups"])||!Array.isArray(p.groups))return hold("invalid group payload");
   for(const g of p.groups){register(d.type,g.session,g.date,g.parent);for(const s of g.segments)register(d.type,g.session,g.date,s);}
  }else if(d.type==="endurance"){
   if(!exact(p,["sessions","actualContext","externalOverlapResolved"])||!Array.isArray(p.sessions))return hold("invalid endurance payload");
   for(const s of p.sessions){register(d.type,s.id,s.date,s.parent);for(const b of s.segments)register(d.type,s.id,s.date,b);}
  }else if(d.type==="jump-hold"){
   if(!exact(p,["jumps","holdGroups"])||!Array.isArray(p.jumps)||!Array.isArray(p.holdGroups))return hold("invalid jump/hold payload");
   for(const j of p.jumps)register(d.type,j.session,j.date,j);
   for(const g of p.holdGroups){register(d.type,g.session,g.date,g.parent);for(const h of g.holds)register(d.type,g.session,g.date,h);}
  }else{
   if(!exact(p,["event","rosterSelected","assignments","contexts"])||!Array.isArray(p.assignments)||!date(p.event?.date)||p.event.date<input.from||p.event.date>input.to)return hold("invalid team payload");
   for(const a of p.assignments)register(d.type,p.event.id,p.event.date,a);
  }
 }
 if(heads.some(o=>!owners.has(key(o.session,o.line,o.bout))))return hold("unmatched physical observation");
 const common={scope:input.scope,plan:input.plan,revision:input.revision,from:input.from,to:input.to};
 for(const d of input.domains){
  const observations=input.observations.filter(o=>owners.get(key(o.session,o.line,o.bout))===d.type);
  const name={physical:"physicalAccounting",resistance:"resistanceGroupPreview",endurance:"endurancePreview","jump-hold":"jumpHoldPreview",movement:"movementPreview",team:"teamParticipation"}[d.type];
  const base=d.type==="team"?{scope:input.scope,plan:input.plan,revision:input.revision}:common;
  const result=adapters[name]({...base,...d.payload,observations},attempt,projection);
  if(result.status!=="REVIEW_REQUIRED"||result.writeAuthorized!==false)return hold("domain validation held: "+d.type);
  out.push({type:d.type,result,observationHeads:heads.filter(o=>owners.get(key(o.session,o.line,o.bout))===d.type).length});
 }
 return {status:"REVIEW_REQUIRED",authority:"none",physicalIdentities:owners.size,sessionCount:sessions.size,observationHeads:heads.length,domains:out,combinedMileageM:null,combinedElapsedSeconds:null,compositeLoad:null,crossDomainOverlapVerified:false,writeAuthorized:false};
 }catch{return hold("invalid or duplicate mixed physical scope")}
}
function mixedTests(attempt,projection,adapters){
 const scope={tenant:"fixture-team",subject:"fixture-person"},plan="fixture-plan",revision=1,date="2027-01-04";
 const b={session:"fixture-day",line:"fixture-run",bout:1,date,protocol:"fixture-sprint",kind:"sprint",basis:"total",spec:{mode:"fly",runInM:25,timedZoneM:15,runOutM:null,totalM:null,scopeComplete:false,actualDistanceScope:"unknown"}};
 const move={session:"fixture-day",line:"fixture-move",bout:1,date,protocol:"fixture-cut",kind:"agility",side:"total",purpose:"develop",spec:{task:"planned-cut",plannedCount:3,cutAngleDegrees:90,cue:"none",entrySpeedMps:null}};
 const physical={type:"physical",payload:{bouts:[b],externalOverlapResolved:true}},movement={type:"movement",payload:{bouts:[move]}};
 const resistance={type:"resistance",payload:{creditVersion:"fixture-credit",groups:[{session:"fixture-day",date,parent:{line:"fixture-parent-lift",bout:1,protocol:"fixture-parent"},structure:"straight",setClass:"work",segments:[{line:"fixture-lift",bout:1,protocol:"fixture-lift",side:"total",reps:10,loadKg:20,implements:2,loadBasis:"per-implement",assistanceKg:null,mode:"external-load"}],credits:[]}]}};
 const endurance={type:"endurance",payload:{sessions:[{id:"fixture-day",date,parent:{line:"fixture-parent-end",bout:1,protocol:"fixture-parent-end"},plannedElapsedSeconds:null,plannedScopeComplete:false,segments:[{line:"fixture-end",bout:1,protocol:"fixture-end",mode:"run",distanceBasis:"route",role:"work",plannedDistanceM:1000,plannedElapsedSeconds:300,plannedMovingSeconds:300,aerobicQualifies:true}]}],actualContext:[],externalOverlapResolved:true}};
 const jump={type:"jump-hold",payload:{jumps:[{session:"fixture-day",line:"fixture-jump",bout:1,date,protocol:"fixture-jump",kind:"jump",side:"total",contactConvention:"landing-events",plannedReps:1,plannedContacts:1,plannedApproachSteps:8,markProtocol:"fixture-mark",direction:"horizontal"}],holdGroups:[]}};
 const team={type:"team",payload:{event:{id:"fixture-day",date,setting:"practice",window:{start:0,end:5400}},rosterSelected:true,assignments:[{line:"fixture-team-drill",bout:1,protocol:"fixture-drill",activity:"technical",plannedWindow:{start:0,end:1800}}],contexts:[]}};
 const o={id:"fixture-obs-cut",...scope,plan,revision,session:move.session,line:move.line,bout:1,kind:"agility",status:"completed",basis:"total",protocol:move.protocol,metrics:[{key:"planned_cut_count",value:2,unit:"cuts"}],supersedes:null};
 const run=(domains=[physical,movement],observations=[],extra={})=>mixedPreview({scope,plan,revision,from:date,to:"2027-01-10",domains,observations,crossDomainOverlapReviewed:true,...extra},attempt,projection,adapters);
 const tests=[
 ["all six actual adapter functions compose",()=>{const x=run([physical,resistance,endurance,jump,movement,team]);return x.status==="REVIEW_REQUIRED"&&x.domains.length===6&&x.physicalIdentities===8}],
 ["same session multiple domains",()=>run().sessionCount===1],
 ["duplicate cross-domain physical key rejected",()=>run([physical,{type:"movement",payload:{bouts:[{...move,line:b.line}]}}]).status==="HOLD"],
 ["parent identity collision rejected",()=>run([resistance,{type:"movement",payload:{bouts:[{...move,line:"fixture-parent-lift"}]}}]).status==="HOLD"],
 ["team identity collision rejected",()=>run([team,{type:"movement",payload:{bouts:[{...move,line:"fixture-team-drill"}]}}]).status==="HOLD"],
 ["same session conflicting dates rejected",()=>run([physical,{type:"movement",payload:{bouts:[{...move,date:"2027-01-05"}]}}]).status==="HOLD"],
 ["domain payload cannot override scope",()=>run([{...physical,payload:{...physical.payload,scope}}]).status==="HOLD"],
 ["duplicate domain denied",()=>run([physical,physical]).status==="HOLD"],
 ["unknown overlap not accepted",()=>run([physical],[],{crossDomainOverlapReviewed:false}).status==="HOLD"],
 ["cross-domain overlap declaration not verification",()=>run().crossDomainOverlapVerified===false],
 ["observation sent to correct adapter only",()=>{const x=run([physical,movement],[o]);return x.domains[0].observationHeads===0&&x.domains[1].observationHeads===1&&x.domains[1].result.views[0].actualKnown===2}],
 ["complete correction chain routed",()=>{const q={...o,id:"fixture-obs-corrected",supersedes:o.id,metrics:[{key:"planned_cut_count",value:3,unit:"cuts"}]};return run([physical,movement],[o,q]).domains[1].result.views[0].actualKnown===3}],
 ["unmatched record held",()=>run([physical],[o]).status==="HOLD"],
 ["foreign scope denied",()=>run([movement],[{...o,subject:"fixture-other"}]).status==="HOLD"],
 ["wrong revision denied",()=>run([movement],[{...o,revision:2}]).status==="HOLD"],
 ["domain rejection fails whole preview",()=>run([physical,{type:"movement",payload:{bouts:[{...move,spec:{...move.spec,plannedCount:-1}}]}}]).status==="HOLD"],
 ["no unverified combined mileage time or score",()=>{const x=run([physical,endurance,team]);return x.combinedMileageM===null&&x.combinedElapsedSeconds===null&&x.compositeLoad===null}],
 ["no authority",()=>!run().writeAuthorized&&run().authority==="none"]
 ];return tests.map(([name,f])=>{try{return{name,pass:!!f()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {mixedPreview,mixedTests};
