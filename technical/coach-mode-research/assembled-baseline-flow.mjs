// Research-only orchestration: fresh source review, identity, prescriptions, daily order, baseline proposal.
// Never publishes any part of the draft or advances an observed fingerprint automatically.
function assembledBaselineFlow(input,approval,deps){
 const hold=reason=>({status:"HOLD",reason,authority:"none",accepted:null,draft:null,writeAuthorized:false,assignmentAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 try{
 if(!exact(input,["sourceRevision","baseDays","appDays","nextRevision"])||!Array.isArray(input.baseDays)||!Array.isArray(input.appDays)||!Number.isSafeInteger(input.nextRevision))return hold("explicit schedule baseline required");
 if(approval!==null&&!exact(approval,["source","sequence","baseline"]))return hold("invalid flow review");
 const r=deps.assembledSourceRevision(input.sourceRevision,approval?.source??null,deps);
 if(r.status!=="REVIEW_REQUIRED"||!r.draft)return {...hold("source prescription review required"),source:r};
 const rev=input.sourceRevision.revision;
 const days=[...r.sourceSessionSchedule].sort((a,b)=>a.date.localeCompare(b.date)||a.daySequence-b.daySequence).reduce((out,s)=>{
  let d=out[out.length-1];if(!d||d.date!==s.date){d={date:s.date,sessions:[]};out.push(d);}d.sessions.push(s.session);return out;
 },[]);
 const scope=input.sourceRevision.assembly.scope;
 const sequence=deps.sessionSequencePreview({scope,base:{plan:rev.base,days:input.baseDays},app:{plan:rev.app,days:input.appDays},sheet:{plan:r.sheet,days},merged:{plan:r.draft},editableFrom:rev.editableFrom,locks:rev.locks},approval?.sequence??null,deps);
 if(sequence.status!=="REVIEW_REQUIRED"||!sequence.draft)return {...hold("sequence review required"),source:r,sequence};
 const baseline=deps.acceptedBaselinePreview({scope,previousFingerprint:rev.baseFingerprint,observedFingerprint:input.sourceRevision.assembly.source.sourceFingerprint,sourceRevision:r,sequence,nextRevision:input.nextRevision},approval?.baseline??null,deps);
 return {status:baseline.status,authority:"none",source:r,sequence,baseline,draft:{plan:r.draft,days:sequence.draft.days},accepted:baseline.accepted??null,portable:baseline.portable??null,writeAuthorized:false,assignmentAuthorized:false,actualHistoryChanged:false};
 }catch{return hold("invalid assembled baseline flow");}
}
function assembledBaselineTests(deps){
 const scope={tenant:"fixture-org",program:"fixture-program",lineage:"fixture-lineage"},coach="fixture-coach",day="2027-01-04";
 const headers=["Date","Session","Movement","Sets","Reps"];
 const profile=deps.createProfile({tenant:scope.tenant,coach,profileId:"fixture-layout",revision:1,headers,mapping:{date:"Date",session:"Session",exercise:"Movement",sets:"Sets",reps:"Reps"},approved:true}).profile;
 const cell=(address,value)=>({address,value,kind:"literal",type:"inlineStr",formula:null});
 const makeSheet=(movement,reps)=>({state:"visible",visibility:{complete:true,rows:[],columns:[]},merges:[],cells:[headers,[day,"AM",movement,"3",String(reps)]].flatMap((r,i)=>r.map((v,j)=>cell("ABCDE"[j]+(i+1),v)))});
 const region=(id,sheet)=>({kind:"flat",id,sheet,range:[1,1,2,5],program:"fixture-stage-"+id,lineage:"fixture-stage-link-"+id,audience:"group-template",reviewed:true,profile,fileContext:{role:"main",sideBasis:"total",loadUnit:null,loadBasis:null,trainingOnlyReviewed:true}});
 const assembly=(edited=false)=>{const fingerprint=(edited?"b":"a").repeat(64);return {scope,audience:"group-template",reviewed:true,source:{sourceFingerprint:fingerprint,inventory:{kind:"xlsx",authority:"none",external_parts:0,sheets:[makeSheet("Squat",edited?6:5),makeSheet("Press",5)]}},request:{mode:"review-mixed",tenant:scope.tenant,coach,sourceFingerprint:fingerprint,regions:[region("lift",0),region("press",1)],excluded:[]},placements:[{region:"lift",date:day,localSession:"fixture-session-1",stableSession:"fixture-am",daySequence:edited?2:1,startOrder:1},{region:"press",date:day,localSession:"fixture-session-1",stableSession:"fixture-pm",daySequence:edited?1:2,startOrder:1}]};};
 const initial=deps.assembleWorkbookProgram(assembly(),deps);
 const rows=initial.candidates.map((c,i)=>({id:"fixture-old-"+(i+1),state:"active",prescription:c.prescription}));
 const base={scope,revision:1,baseRevision:1,rows};
 const days=()=>[{date:day,sessions:["fixture-am","fixture-pm"]}];
 const f=()=>({sourceRevision:{assembly:assembly(true),revision:{baseFingerprint:"a".repeat(64),base,app:{...base,revision:2},prior:initial.candidates.map((c,i)=>({occurrence:rows[i].id,locator:c.locator})),editableFrom:"2027-01-01",locks:[]}},baseDays:days(),appDays:days(),nextRevision:3});
 const run=(x,a=null)=>assembledBaselineFlow(x,a,deps);
 const sourceApproval=x=>({challenge:run(x).source.challenge,confirm:["candidate-1"],individual:[{candidate:"candidate-2",action:"link",occurrence:"fixture-old-1"}],keepMissing:[],newIds:[],mergeReview:null});
 const review=x=>run(x,{source:sourceApproval(x),sequence:null,baseline:null});
 const confirm=x=>{const p=review(x);return run(x,{source:sourceApproval(x),sequence:null,baseline:{challenge:p.baseline.challenge,confirm:true}});};
 const cases=[
 ["fresh source requires identity review",()=>run(f()).source.identity.eligible.length===1&&run(f()).accepted===null],
 ["resolved source and daily order converge",()=>{const r=review(f());return r.status==="REVIEW_REQUIRED"&&r.draft.days[0].sessions.join()==="fixture-pm,fixture-am"&&r.accepted===null}],
 ["explicit accepted proposal contains source mapping and portable data",()=>{const r=confirm(f());return r.accepted.plan.rows.length===2&&r.accepted.bindings.length===2&&r.portable.days[0].sessions[0]==="fixture-pm"}],
 ["actual exported portable data reimports exact plan",()=>{const r=confirm(f()),accepted=r.accepted;const p=deps.portableRevisionPreview({accepted,app:{plan:accepted.plan,days:accepted.days},portable:r.portable,editableFrom:"2027-01-01",locks:[]},null,deps);return p.status==="REVIEW_REQUIRED"&&p.merge.appNoop&&p.originalSourceBaselineUnchanged}],
 ["protected sequence prevents accepted proposal",()=>{const x=f();x.sourceRevision.revision.locks=[{id:"fixture-old-2",reason:"pending-offline"}];const a=sourceApproval(x);a.confirm=[];a.individual.push({candidate:"candidate-1",action:"link",occurrence:"fixture-old-2"});const r=run(x,{source:a,sequence:null,baseline:null});return r.sequence.conflicts[0].reason==="protected-day"&&r.accepted===null}],
 ["stale baseline choice cannot advance",()=>{const x=f(),p=review(x);return run(x,{source:sourceApproval(x),sequence:null,baseline:{challenge:p.baseline.challenge+"x",confirm:true}}).accepted===null}],
 ["unaccounted source data blocks flow",()=>{const x=f();x.sourceRevision.assembly.source.inventory.sheets[0].cells.push(cell("F2","0"));return run(x).accepted===null&&run(x).source.status==="HOLD"}],
 ["no authority even after full proposal",()=>{const r=confirm(f());return !r.writeAuthorized&&!r.assignmentAuthorized&&!r.actualHistoryChanged}]
 ];return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {assembledBaselineFlow,assembledBaselineTests};
