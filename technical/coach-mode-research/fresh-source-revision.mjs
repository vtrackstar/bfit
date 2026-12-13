// Research-only source re-extraction gate. Recompute mixed workbook review from source/request,
// rather than accepting a client-submitted REVIEW_REQUIRED result. Native byte trust remains external.
function freshSourceRevision(input,approval,deps){
 const hold=reason=>({status:"HOLD",reason,authority:"none",draft:null,assignmentAuthorized:false,writeAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 if(!exact(input,["source","request","revision"])||!exact(input.revision,["scope","baseFingerprint","base","app","prior","region","sessions","editableFrom","locks"]))return hold("explicit source and baseline required");
 const review=deps.mixedWorkbookReview(input.source,input.request,deps);
 if(review.status!=="REVIEW_REQUIRED")return {...hold("fresh source review held"),sourceReview:review};
 return deps.sourceRevisionPreview({...input.revision,review},approval,deps);
}
function freshSourceTests(deps){
 const scope={tenant:"fixture-org",program:"fixture-plan",lineage:"fixture-lineage"},coach="fixture-coach";
 const headers=["Date","Session","Movement","Sets","Reps"];
 const profile=deps.createProfile({tenant:scope.tenant,coach,profileId:"fixture-layout",revision:1,headers,mapping:{date:"Date",session:"Session",exercise:"Movement",sets:"Sets",reps:"Reps"},approved:true}).profile;
 const cell=(address,value)=>({address,value,kind:"literal",type:"inlineStr",formula:null});
 function sourceAt(top,rows,fingerprint){
  const values=[headers,...rows];
  return {source:{sourceFingerprint:fingerprint,inventory:{kind:"xlsx",authority:"none",external_parts:0,sheets:[{state:"visible",visibility:{complete:true,rows:[],columns:[]},merges:[],cells:values.flatMap((row,i)=>row.map((value,j)=>cell("ABCDE"[j]+(i+top),value)))}]}},request:{mode:"review-mixed",tenant:scope.tenant,coach,sourceFingerprint:fingerprint,regions:[{kind:"flat",id:"plan",sheet:0,range:[top,1,top+rows.length,5],program:scope.program,lineage:scope.lineage,audience:"group-template",reviewed:true,profile,fileContext:{role:"main",sideBasis:"total",loadUnit:null,loadBasis:null,trainingOnlyReviewed:true}}],excluded:[]}};
 }
 const a=["2027-01-04","AM","Squat","3","5"],b=["2027-01-11","PM","Press","3","5"],newRow=["2027-01-11","PM","Row","2","8"];
 const old=sourceAt(1,[a,b],"a".repeat(64));
 const initial=deps.mixedWorkbookReview(old.source,old.request,deps);
 const [x,y]=initial.regions[0].candidates;
 const rows=[{id:"fixture-a",state:"active",prescription:{...x.prescription,session:"fixture-am"}},{id:"fixture-b",state:"active",prescription:{...y.prescription,session:"fixture-pm"}}];
 const baseline={scope,revision:1,baseRevision:1,rows};
 const locator=c=>JSON.stringify([0,c.sourceRow,c.raw.map(x=>x.address)]);
 const f=()=>({...sourceAt(5,[[...b.slice(0,4),"6"],a,newRow],"b".repeat(64)),revision:{scope,baseFingerprint:old.source.sourceFingerprint,base:baseline,app:{...baseline,revision:2},prior:[{occurrence:"fixture-a",locator:locator(x)},{occurrence:"fixture-b",locator:locator(y)}],region:"plan",sessions:[{date:a[0],local:"fixture-session-2",stable:"fixture-am"},{date:b[0],local:"fixture-session-1",stable:"fixture-pm"}],editableFrom:"2027-01-01",locks:[]}});
 const run=(x,approval=null)=>freshSourceRevision(x,approval,deps);
 const confirm=(x,extra={})=>run(x,{challenge:run(x).challenge,confirm:["candidate-2"],individual:[{candidate:"candidate-1",action:"link",occurrence:"fixture-b"},{candidate:"candidate-3",action:"new",occurrence:null}],keepMissing:[],newIds:[{candidate:"candidate-3",id:"fixture-c"}],mergeReview:null,...extra});
 const cases=[
 ["initial two source candidates",()=>initial.status==="REVIEW_REQUIRED"&&initial.counts.reviewable===2],
 ["moved and reordered unchanged workout recognized after local session renumber",()=>{const p=run(f());return p.identity.eligible.length===1&&p.identity.eligible[0].occurrence==="fixture-a"&&p.identity.eligible[0].moved}],
 ["edited and newly inserted row individually reviewed",()=>run(f()).identity.exceptions.length===2],
 ["all three stable IDs after explicit decisions",()=>{const r=confirm(f());return r.draft.rows.map(x=>x.id).join()==="fixture-a,fixture-b,fixture-c"&&r.draft.rows[1].prescription.dose[0]===6}],
 ["new row order and stable session preserved",()=>{const r=confirm(f()).draft.rows[2].prescription;return r.order===2&&r.session==="fixture-pm"}],
 ["existing completed dose protected on actual import chain",()=>{const x=f();x.revision.locks=[{id:"fixture-b",reason:"completed"}];const r=confirm(x);return r.draft===null&&r.merge.conflicts[0].reason==="completed"}],
 ["missing adjacent performance cell blocks identity stage",()=>{const x=f();x.source.inventory.sheets[0].cells.push(cell("F6","0"));const r=run(x);return r.status==="HOLD"&&!r.identity&&r.sourceReview.coverage.counts.unaccounted===1}],
 ["review source digest mismatch held",()=>{const x=f();x.request.sourceFingerprint="c".repeat(64);return run(x).status==="HOLD"}],
 ["client supplied review result not accepted",()=>{const x=f();x.revision.review=initial;return run(x).status==="HOLD"}],
 ["no assignment or write after successful chain",()=>{const r=confirm(f());return r.authority==="none"&&!r.assignmentAuthorized&&!r.writeAuthorized&&!r.actualHistoryChanged}]
 ];return cases.map(([name,fn])=>{try{return {name,pass:!!fn()}}catch(e){return {name,pass:false,error:String(e)}}});
}
export {freshSourceRevision,freshSourceTests};
