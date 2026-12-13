// Research-only assembly of explicitly reviewed workbook regions into one program.
// Staging scopes are parser-only and cannot authorize membership, save or assignment.
function assembleWorkbookProgram(input,deps){
 const hold=reason=>({status:"HOLD",reason,authority:"none",candidates:[],assignmentAuthorized:false,persistenceAuthorized:false});
 const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const integer=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
 const point=x=>{const m=typeof x==="string"&&/^([A-Z]{1,3})([1-9][0-9]{0,6})$/.exec(x);if(!m)return null;let c=0;for(const ch of m[1])c=c*26+ch.charCodeAt(0)-64;return integer(c,1,16384)&&integer(+m[2],1,1048576)?[+m[2],c]:null;};
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 try{
 if(!exact(input,["source","request","scope","audience","placements","reviewed"])||!exact(input.scope,["tenant","program","lineage"])||!Object.values(input.scope).every(id)||!["individual-template","group-template","organization-template"].includes(input.audience)||input.reviewed!==true)return hold("explicit assembly scope required");
 const {scope,request}=input;
 if(!request||request.mode!=="review-mixed"||request.tenant!==scope.tenant||!Array.isArray(request.regions)||!request.regions.length||request.regions.length>64||request.regions.some(r=>r.audience!==input.audience))return hold("one reviewed audience and tenant required");
 // All selected regions belong to this one explicit assembly. Other source material needs exclusions.
 const review=deps.mixedWorkbookReview(input.source,request,deps);
 if(review.status!=="REVIEW_REQUIRED"||review.authority!=="none"||review.assignmentAuthorized!==false||review.persistenceAuthorized!==false)return {...hold("complete mixed workbook review required"),sourceReview:review};
 if(!Array.isArray(input.placements)||!input.placements.length||input.placements.length>5000)return hold("bounded session placement required");
 const placements=new Map(),used=new Set();
 for(const p of input.placements){
  if(!exact(p,["region","date","localSession","stableSession","daySequence","startOrder"])||typeof p.region!=="string"||!date(p.date)||!id(p.localSession)||!id(p.stableSession)||!integer(p.daySequence,1,50)||!integer(p.startOrder,1,10000))return hold("invalid session placement");
  const k=JSON.stringify([p.region,p.date,p.localSession]);
  if(placements.has(k))return hold("duplicate session placement");
  placements.set(k,p);
 }
 const candidates=[],slots=new Set(),locators=new Set(),daySlots=new Map(),sessionSlots=new Map(),bySession=new Map(),ids=new Set();
 for(const region of review.regions){
  if(region.status!=="REVIEW_REQUIRED"||region.scope?.tenant!==scope.tenant||region.audience!==input.audience||!["flat","week-grid"].includes(region.kind)||!integer(region.sheet,0,199)||!Array.isArray(region.candidates)||!region.candidates.length||region.exceptions?.length)return hold("invalid reviewed region");
  const groups=new Map();
  for(const c of region.candidates){
   const p=deps.typedDose(c.prescription);
   if(!p)return hold("unsupported prescription");
   const k=JSON.stringify([region.region,p.date,p.session]);
   if(!groups.has(k))groups.set(k,[]);groups.get(k).push({c,p});
  }
  for(const [k,rows] of groups){
   const placement=placements.get(k);if(!placement)return hold("unmapped region session");used.add(k);
   const sessionKey=JSON.stringify([placement.date,placement.stableSession]),dayKey=JSON.stringify([placement.date,placement.daySequence]);
   if(daySlots.has(dayKey)&&daySlots.get(dayKey)!==sessionKey||sessionSlots.has(sessionKey)&&sessionSlots.get(sessionKey)!==dayKey)return hold("conflicting daily session sequence");
   daySlots.set(dayKey,sessionKey);sessionSlots.set(sessionKey,dayKey);
   rows.sort((a,b)=>a.p.order-b.p.order);
   // Preserve gaps in local order; never compact them silently.
   if(new Set(rows.map(x=>x.p.order)).size!==rows.length)return hold("duplicate source exercise order");
   for(const {c,p} of rows){
    const order=placement.startOrder+p.order-1,normalized=deps.typedDose({...p,session:placement.stableSession,order});
    if(!normalized)return hold("canonical order out of range");
    const slot=JSON.stringify([p.date,normalized.session,order]);
    if(slots.has(slot))return hold("overlapping session exercise slots");slots.add(slot);
    let locator;
    if(region.kind==="flat"){
     if(!integer(c.sourceRow,1,1048576)||!Array.isArray(c.raw)||!c.raw.length||c.raw.some(x=>point(x.address)?.[0]!==c.sourceRow))return hold("invalid flat source references");
     locator=JSON.stringify([region.sheet,c.sourceRow,c.raw.map(x=>x.address)]);
    }else{
     const v=c.provenance;
     if(!v||![v.section,v.week,v.movement].every(point)||!Array.isArray(v.dose)||!v.dose.length||!v.dose.every(point))return hold("invalid merged source references");
     locator=JSON.stringify([region.sheet,v.section,v.week,v.movement,v.dose]);
    }
    if(locator.length>300||locators.has(locator))return hold("duplicate or oversized source locator");locators.add(locator);
    const local=region.kind==="flat"?c.candidate:c.id;
    if(typeof local!=="string"||!local.length)return hold("invalid source candidate");
    const candidate=JSON.stringify([region.region,local]);
    if(ids.has(candidate)||candidate.length>250)return hold("duplicate or oversized source candidate");ids.add(candidate);
    candidates.push({candidate,region:region.region,kind:region.kind,sheet:region.sheet,locator,daySequence:placement.daySequence,prescription:normalized});
    if(!bySession.has(sessionKey))bySession.set(sessionKey,{date:p.date,session:normalized.session,daySequence:placement.daySequence,count:0});
    bySession.get(sessionKey).count++;
    if(candidates.length>5000)return hold("assembled candidate limit");
   }
  }
 }
 if(used.size!==placements.size)return hold("unused session placement");
 if(!candidates.length)return hold("empty program");
 const sessions=[...bySession.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.daySequence-b.daySequence);
 candidates.sort((a,b)=>a.prescription.date.localeCompare(b.prescription.date)||a.daySequence-b.daySequence||a.prescription.order-b.prescription.order);
 return {status:"REVIEW_REQUIRED",authority:"none",scope:{...scope},audience:input.audience,sourceFingerprint:review.sourceFingerprint,candidates,sessions,sourceReview:review,assignmentAuthorized:false,persistenceAuthorized:false};
 }catch{return hold("invalid assembly or source");}
}
function assemblyTests(deps){
 const scope={tenant:"fixture-org",program:"fixture-combined",lineage:"fixture-combined-lineage"},coach="fixture-coach",fingerprint="a".repeat(64);
 const headers=["Date","Session","Movement","Sets","Reps"];
 const profile=deps.createProfile({tenant:scope.tenant,coach,profileId:"fixture-layout",revision:1,headers,mapping:{date:"Date",session:"Session",exercise:"Movement",sets:"Sets",reps:"Reps"},approved:true}).profile;
 const c=(address,value)=>({address,value,kind:"literal",type:"inlineStr",formula:null});
 const sheet=(rows)=>({state:"visible",visibility:{complete:true,rows:[],columns:[]},merges:[],cells:[headers,...rows].flatMap((row,i)=>row.map((v,j)=>c("ABCDE"[j]+(i+1),v)))});
 const day="2027-01-04";
 const region=(id,sheet,role)=>({kind:"flat",id,sheet,range:[1,1,2,5],program:"fixture-staging-"+id,lineage:"fixture-staging-lineage-"+id,audience:"group-template",reviewed:true,profile,fileContext:{role,sideBasis:"total",loadUnit:null,loadBasis:null,trainingOnlyReviewed:true}});
 const f=()=>({scope,audience:"group-template",reviewed:true,source:{sourceFingerprint:fingerprint,inventory:{kind:"xlsx",authority:"none",external_parts:0,sheets:[sheet([[day,"AM","Squat","3","5"]]),sheet([[day,"AM","Pogo","2","10"]]),sheet([[day,"PM","Mobility drill","2","5"]])]}},request:{mode:"review-mixed",tenant:scope.tenant,coach,sourceFingerprint:fingerprint,regions:[region("strength",0,"main"),region("jumps",1,"warmup"),region("mobility",2,"recovery")],excluded:[]},placements:[{region:"strength",date:day,localSession:"fixture-session-1",stableSession:"fixture-morning",daySequence:1,startOrder:2},{region:"jumps",date:day,localSession:"fixture-session-1",stableSession:"fixture-morning",daySequence:1,startOrder:1},{region:"mobility",date:day,localSession:"fixture-session-1",stableSession:"fixture-evening",daySequence:2,startOrder:1}]});
 const run=x=>assembleWorkbookProgram(x,deps);
 const cases=[
 ["three regions one program",()=>{const r=run(f());return r.status==="REVIEW_REQUIRED"&&r.candidates.length===3&&r.scope.program===scope.program}],
 ["same session across tabs explicitly ordered",()=>run(f()).candidates.map(c=>c.prescription.exercise).join()==="Pogo,Squat,Mobility drill"],
 ["two daily sessions separate",()=>{const r=run(f());return r.sessions.length===2&&r.sessions[0].count===2&&r.sessions[1].count===1}],
 ["source locations distinguish identical cell addresses",()=>new Set(run(f()).candidates.map(c=>c.locator)).size===3],
 ["role retained from region",()=>run(f()).candidates[0].prescription.role==="warmup"],
 ["unmapped region held",()=>{const x=f();x.placements.pop();return run(x).status==="HOLD"}],
 ["same order conflict held",()=>{const x=f();x.placements[0].startOrder=1;return run(x).status==="HOLD"}],
 ["different session same sequence held",()=>{const x=f();x.placements[2].daySequence=1;return run(x).status==="HOLD"}],
 ["same session different sequence held",()=>{const x=f();x.placements[0].daySequence=2;return run(x).status==="HOLD"}],
 ["duplicate placement held",()=>{const x=f();x.placements.push(x.placements[0]);return run(x).status==="HOLD"}],
 ["unused placement held",()=>{const x=f();x.placements.push({...x.placements[0],region:"unknown"});return run(x).status==="HOLD"}],
 ["unreviewed assembly held",()=>run({...f(),reviewed:false}).status==="HOLD"],
 ["different audience held",()=>{const x=f();x.request.regions[1].audience="individual-template";return run(x).status==="HOLD"}],
 ["cross tenant held",()=>{const x=f();x.request.tenant="fixture-other";return run(x).status==="HOLD"}],
 ["unaccounted adjacent field prevents assembly",()=>{const x=f();x.source.inventory.sheets[0].cells.push(c("F2","0"));return run(x).status==="HOLD"}],
 ["wrong fingerprint held",()=>{const x=f();x.request.sourceFingerprint="b".repeat(64);return run(x).status==="HOLD"}],
 ["ordering independent of region input order",()=>{const x=f(),a=run(x).candidates;x.request.regions.reverse();return JSON.stringify(a)===JSON.stringify(run(x).candidates)}],
 ["no authority",()=>{const r=run(f());return r.authority==="none"&&!r.assignmentAuthorized&&!r.persistenceAuthorized}],
 ["input unchanged",()=>{const x=f(),s=JSON.stringify(x);run(x);return JSON.stringify(x)===s}],
 ["invalid order bound held",()=>{const x=f();x.placements[0].startOrder=10001;return run(x).status==="HOLD"}]
 ];return cases.map(([name,test])=>{try{return {name,pass:!!test()}}catch(e){return {name,pass:false,error:String(e)}}});
}
export {assembleWorkbookProgram,assemblyTests};
