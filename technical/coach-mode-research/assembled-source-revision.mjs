// Research-only fresh assembly-to-revision orchestration. Day sequence remains review metadata,
// not a canonical persisted field; do not treat this as a published schedule.
function assembledSourceRevision(input,approval,deps){
 const hold=reason=>({status:"HOLD",reason,authority:"none",draft:null,assignmentAuthorized:false,writeAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 try{
 if(!exact(input,["assembly","revision"])||!exact(input.revision,["baseFingerprint","base","app","prior","editableFrom","locks"]))return hold("explicit fresh assembly and canonical baseline required");
 const a=deps.assembleWorkbookProgram(input.assembly,deps);
 if(a.status!=="REVIEW_REQUIRED")return {...hold("fresh assembly held"),assembly:a};
 const sessions=a.sessions.map(s=>({date:s.date,local:s.session,stable:s.session}));
 const review={status:"REVIEW_REQUIRED",authority:"none",sourceFingerprint:a.sourceFingerprint,assignmentAuthorized:false,persistenceAuthorized:false,regions:[{region:"assembled",kind:"assembled",sheet:null,scope:a.scope,status:"REVIEW_REQUIRED",exceptions:[],candidates:a.candidates}]};
 const r=deps.sourceRevisionPreview({...input.revision,scope:a.scope,review,region:"assembled",sessions},approval,deps);
 // Distinguish proposed imported schedule from the merged plan. It can diverge when an app
 // edit/protection is retained; no merged session order or publication is asserted.
 return {...r,sourceSessionSchedule:a.sessions,sessionSequenceMerged:false,sessionSequencePersisted:false};
 }catch{return hold("invalid assembled revision");}
}
function assembledRevisionTests(deps){
 const scope={tenant:"fixture-org",program:"fixture-combined",lineage:"fixture-combined-lineage"},coach="fixture-coach",day="2027-01-04",nextDay="2027-01-11";
 const headers=["Date","Session","Movement","Sets","Reps"];
 const profile=deps.createProfile({tenant:scope.tenant,coach,profileId:"fixture-layout",revision:1,headers,mapping:{date:"Date",session:"Session",exercise:"Movement",sets:"Sets",reps:"Reps"},approved:true}).profile;
 const c=(address,value)=>({address,value,kind:"literal",type:"inlineStr",formula:null});
 const sheet=(cells,merges=[])=>({state:"visible",visibility:{complete:true,rows:[],columns:[]},cells,merges});
 const flat=(top,rows)=>sheet([headers,...rows].flatMap((row,i)=>row.map((v,j)=>c("ABCDE"[j]+(top+i),v))));
 const band=(id,anchor,week,date,session,setsColumn,repsColumn)=>({id,anchor,week,date,session,setsColumn,repsColumn,loadColumn:null,loadUnit:null,loadBasis:null,role:"main",sideBasis:"total"});
 const merged=edited=>sheet([c("A1","Strength"),c("B2","Week 1"),c("D2","Week 2"),...["Movement","Sets","Reps","Sets","Reps"].map((v,i)=>c("ABCDE"[i]+"3",v)),...["Squat","3","5","3",edited?"6":"5"].map((v,i)=>c("ABCDE"[i]+"4",v))],["A1:E1","B2:C2","D2:E2"]);
 const flatRegion=(id,sheet,top,length,role)=>({kind:"flat",id,sheet,range:[top,1,top+length,5],program:"fixture-stage-"+id,lineage:"fixture-stage-lineage-"+id,audience:"group-template",reviewed:true,profile,fileContext:{role,sideBasis:"total",loadUnit:null,loadBasis:null,trainingOnlyReviewed:true}});
 const weekRegion=sheet=>({kind:"week-grid",id:"strength",sheet,range:[1,1,4,5],program:"fixture-stage-strength",lineage:"fixture-stage-lineage-strength",audience:"group-template",reviewed:true,sectionAnchor:"A1",movementColumn:1,bands:[band("fixture-w1","B2",1,day,"fixture-week1",2,3),band("fixture-w2","D2",2,nextDay,"fixture-week2",4,5)]});
 const place=(region,date,localSession,stableSession,daySequence,startOrder)=>({region,date,localSession,stableSession,daySequence,startOrder});
 function fixture(edited=false){
  const fingerprint=(edited?"b":"a").repeat(64),top=edited?6:1;
  const warmup=flat(top,[[day,"AM","Pogo","2","10"]]);
  const recovery=flat(1,[[nextDay,"PM","Mobility drill","2","5"],...(edited?[[nextDay,"PM","Calf raise","2","8"]]:[])]);
  const sheets=edited?[merged(true),recovery,warmup]:[warmup,merged(false),recovery];
  const regions=edited?[weekRegion(0),flatRegion("recovery",1,1,2,"recovery"),flatRegion("jumps",2,top,1,"warmup")]:[flatRegion("jumps",0,top,1,"warmup"),weekRegion(1),flatRegion("recovery",2,1,1,"recovery")];
  return {scope,audience:"group-template",reviewed:true,source:{sourceFingerprint:fingerprint,inventory:{kind:"xlsx",authority:"none",external_parts:0,sheets}},request:{mode:"review-mixed",tenant:scope.tenant,coach,sourceFingerprint:fingerprint,regions,excluded:[]},placements:[place("jumps",day,"fixture-session-1","fixture-am1",1,1),place("strength",day,"fixture-week1","fixture-am1",1,2),place("strength",nextDay,"fixture-week2","fixture-am2",1,1),place("recovery",nextDay,"fixture-session-1","fixture-pm2",2,1)]};
 }
 const baseAssembly=deps.assembleWorkbookProgram(fixture(),deps);
 const baseRows=baseAssembly.candidates.map((c,i)=>({id:"fixture-old-"+(i+1),state:"active",prescription:c.prescription}));
 const base={scope,revision:1,baseRevision:1,rows:baseRows};
 const f=()=>({assembly:fixture(true),revision:{baseFingerprint:"a".repeat(64),base,app:{...base,revision:2},prior:baseAssembly.candidates.map((c,i)=>({occurrence:baseRows[i].id,locator:c.locator})),editableFrom:"2027-01-01",locks:[]}});
 const run=(x,a=null)=>assembledSourceRevision(x,a,deps);
 const confirm=(x,extra={})=>run(x,{challenge:run(x).challenge,confirm:["candidate-1","candidate-2","candidate-4"],individual:[{candidate:"candidate-3",action:"link",occurrence:"fixture-old-3"},{candidate:"candidate-5",action:"new",occurrence:null}],keepMissing:[],newIds:[{candidate:"candidate-5",id:"fixture-new"}],mergeReview:null,...extra});
 const cases=[
 ["mixed layouts assemble four original prescriptions",()=>baseAssembly.status==="REVIEW_REQUIRED"&&baseAssembly.candidates.length===4],
 ["three moved unchanged identities eligible",()=>{const r=run(f());return r.identity.eligible.length===3&&r.identity.eligible.every(x=>x.moved)}],
 ["five source candidates across three sessions",()=>{const r=run(f());return r.candidates.length===5&&r.sourceSessionSchedule.length===3}],
 ["modified week and new recovery row separately reviewed",()=>run(f()).identity.exceptions.length===2],
 ["canonical draft five IDs retains existing workout identities",()=>{const r=confirm(f());return r.draft.rows.length===5&&r.draft.rows.find(x=>x.id==="fixture-old-3").prescription.dose[0]===6}],
 ["combined morning session order remains warmup then main",()=>{const r=confirm(f()).draft.rows.filter(x=>x.prescription.date===day);return r[0].prescription.order===1&&r[1].prescription.order===2&&r.every(x=>x.prescription.session==="fixture-am1")}],
 ["completed changed group row protected",()=>{const x=f();x.revision.locks=[{id:"fixture-old-3",reason:"completed"}];return confirm(x).merge.conflicts[0].reason==="completed"}],
 ["source schedule is not claimed as merged or persisted",()=>{const r=confirm(f());return !r.sessionSequenceMerged&&!r.sessionSequencePersisted}],
 ["changed order invalidates old review",()=>{const x=f(),p=run(x);x.assembly.placements[1].startOrder=3;return confirm(x,{challenge:p.challenge}).status==="HOLD"}],
 ["omitted source data prevents revision",()=>{const x=f();x.assembly.source.inventory.sheets[2].cells.push(c("F7","0"));return run(x).status==="HOLD"&&!run(x).identity}],
 ["no authority",()=>{const r=confirm(f());return r.authority==="none"&&!r.writeAuthorized&&!r.assignmentAuthorized&&!r.actualHistoryChanged}]
 ];return cases.map(([name,fn])=>{try{return {name,pass:!!fn()}}catch(e){return {name,pass:false,error:String(e)}}});
}
export {assembledSourceRevision,assembledRevisionTests};
