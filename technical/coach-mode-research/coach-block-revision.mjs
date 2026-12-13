// Research-only atomic athlete block revision. Authoritative current state and locks must be fetched
// independently by a future service. No history, benchmark registry, or assignment writes.
function coachBlockRevision(input,approval,deps){
 const hold=reason=>({status:"HOLD",reason,authority:"none",draft:null,writeAuthorized:false,assignmentAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 try{
 if(!exact(input,["tenant","subject","program","block","editableFrom","benchmarks","acceptedBenchmarks","prior","next","lock"])||![input.tenant,input.subject,input.program,input.block].every(id)||!date(input.editableFrom)||!Array.isArray(input.benchmarks)||!Array.isArray(input.acceptedBenchmarks)||![null,"started","completed","pending-offline","individual-override"].includes(input.lock))return hold("invalid revision scope");
 const version=x=>Number.isSafeInteger(x)&&x>=1&&x<=1e9;
 for(const v of [input.prior,input.next])if(!exact(v,["revision","prescription","selections"])||!version(v.revision)||!Array.isArray(v.selections)||!deps.coachBlockDose(v.prescription))return hold("invalid block state");
 if(input.next.revision<input.prior.revision)return hold("stale block revision");
 const commonInput={tenant:input.tenant,subject:input.subject,program:input.program,block:input.block,acceptedBenchmarks:input.acceptedBenchmarks};
 const project=(v,benchmarks)=>deps.coachBlockProjection({...commonInput,prescription:v.prescription,selections:v.selections,benchmarks,editableFrom:v.prescription.date<input.editableFrom?v.prescription.date:input.editableFrom},deps.relativeLoadPreview);
 const prior=project(input.prior,input.acceptedBenchmarks),next=project(input.next,input.benchmarks);
 // Even if the block is protected, reject a corrupted registry rather than silently relying on it.
 if(prior.status!=="REVIEW_REQUIRED"||prior.unresolved.length||next.status!=="REVIEW_REQUIRED")return hold("invalid accepted block or candidate registry");
 const state=(v,r)=>({revision:v.revision,prescription:r.prescription,selections:r.selected.map(s=>({station:s.station,option:s.option.id,benchmark:s.benchmark}))});
 const old=state(input.prior,prior),fresh=state(input.next,next);
 const sameContent=JSON.stringify([old.prescription,old.selections])===JSON.stringify([fresh.prescription,fresh.selections]);
 if(!sameContent&&fresh.revision<=old.revision)return hold("changed content requires a new revision");
 const reason=input.lock??(old.prescription.date<input.editableFrom||fresh.prescription.date<input.editableFrom?"past":null);
 const protectedChange=!!reason&&!sameContent;
 const challenge=JSON.stringify(["bfit-coach-block-revision-v1",input,old,fresh,prior.selected,next.selected]);
 const base={status:"REVIEW_REQUIRED",authority:"none",challenge,conflicts:protectedChange?[{reason,allowed:["keep-prior"]}]:[],unresolved:protectedChange?[]:next.unresolved,draft:null,writeAuthorized:false,assignmentAuthorized:false,actualHistoryChanged:false};
 if(approval===null)return base;
 if(!exact(approval,["challenge","choice"])||approval.challenge!==challenge||approval.choice!==(protectedChange?"keep-prior":"confirm-next"))return hold("stale or protected choice");
 if(base.unresolved.length)return base;
 return {...base,status:"REVIEWED_DRAFT_ONLY",draft:{state:protectedChange?old:fresh,projection:protectedChange?prior:next},retainedPrior:protectedChange};
 }catch{return hold("invalid athlete block revision");}
}
function coachBlockRevisionTests(deps){
 const tenant="fixture-org",subject="fixture-athlete",exercise="fixture-squat";
 const bench=(version,value)=>({tenant,subject,id:"fixture-max",version,exercise,kind:"one-rep-max",value,unit:"kg",basis:"combined",recordedOn:"2027-01-01",effectiveFrom:"2027-01-01",validThrough:null});
 const opt={id:"fixture-option",exercise,label:"Squat",kind:"reps",amount:5,sideBasis:"total",load:{kind:"percent",value:80,basis:"one-rep-max",rounding:{mode:"none",increment:null,unit:"kg"}},notes:""};
 const p={date:"2027-01-04",session:"fixture-am",order:1,role:"main",kind:"coach-block",dose:{mode:"circuit",rounds:3,traversal:"round-major",stationRestSeconds:null,roundRestSeconds:60,stations:[{id:"fixture-station",options:[opt,{...opt,id:"fixture-alt",exercise:"fixture-box",label:"Box squat",load:null}]}]}};
 const v=(revision,version)=>({revision,prescription:JSON.parse(JSON.stringify(p)),selections:[{station:"fixture-station",option:"fixture-option",benchmark:{id:"fixture-max",version}}]});
 const f=()=>({tenant,subject,program:"fixture-plan",block:"fixture-block",editableFrom:"2027-01-01",benchmarks:[bench(1,100),bench(2,120)],acceptedBenchmarks:[bench(1,100)],prior:v(1,1),next:v(2,2),lock:null});
 const run=(x,a=null)=>coachBlockRevision(x,a,deps);
 const confirm=(x,choice="confirm-next")=>run(x,{challenge:run(x).challenge,choice});
 const tests=[
 ["future benchmark revision projected",()=>confirm(f()).draft.projection.visits[0].projection.projected===96],
 ["completed benchmark revision retained",()=>{const x=f();x.lock="completed";return confirm(x,"keep-prior").draft.projection.visits[0].projection.projected===80}],
 ["pending offline alternative change retained",()=>{const x=f();x.lock="pending-offline";x.next.selections[0]={station:"fixture-station",option:"fixture-alt",benchmark:null};return confirm(x,"keep-prior").draft.state.selections[0].option==="fixture-option"}],
 ["future alternative choice allowed",()=>{const x=f();x.next.selections[0]={station:"fixture-station",option:"fixture-alt",benchmark:null};return confirm(x).draft.state.selections[0].option==="fixture-alt"}],
 ["protected future selection cannot replace",()=>{const x=f();x.lock="started";return confirm(x).status==="HOLD"}],
 ["past block retained even after editable cutoff",()=>{const x=f();x.editableFrom="2027-01-05";return confirm(x,"keep-prior").retainedPrior}],
 ["same revision mutation rejected",()=>{const x=f();x.next.revision=1;return run(x).status==="HOLD"}],
 ["accepted benchmark mutation rejected",()=>{const x=f();x.benchmarks[0].value=110;return run(x).status==="HOLD"}],
 ["unaccepted prior benchmark rejected",()=>{const x=f();x.prior.selections[0].benchmark.version=2;return run(x).status==="HOLD"}],
 ["stale choice after lock change rejected",()=>{const x=f(),c=run(x).challenge;x.lock="completed";return run(x,{challenge:c,choice:"keep-prior"}).status==="HOLD"}],
 ["block content change atomically protected",()=>{const x=f();x.lock="individual-override";x.next.prescription.dose.rounds=4;return confirm(x,"keep-prior").draft.state.prescription.dose.rounds===3}],
 ["no history or assignment write",()=>{const r=confirm(f());return !r.writeAuthorized&&!r.assignmentAuthorized&&!r.actualHistoryChanged}],
 ["input immutable",()=>{const x=f(),s=JSON.stringify(x);confirm(x);return JSON.stringify(x)===s}]
 ];return tests.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {coachBlockRevision,coachBlockRevisionTests};
