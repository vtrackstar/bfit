// Fictional qualification joining version-pinned routine expansion and attempt replay.
// The caller supplies lock evidence here; production must derive it from authoritative state.
function routineAttemptTests(deps){
 const tenant="fixture-org",library="fixture-library",program="fixture-plan",subject="fixture-athlete";
 const routine=(version,amount)=>({tenant,library,id:"fixture-routine",version,name:"Preparation",role:"warmup",dose:{mode:"sequence",rounds:1,traversal:"round-major",stationRestSeconds:null,roundRestSeconds:null,stations:[{id:"fixture-station",options:[{id:"fixture-option",exercise:"fixture-exercise",label:"Preparation drill",kind:"reps",amount,sideBasis:"total",load:null,notes:""}]}]}});
 const occurrence=(i,version)=>({id:"fixture-occ-"+i,date:i===1?"2027-01-04":"2027-01-05",session:"fixture-am",order:1,routine:{id:"fixture-routine",version}});
 const f=()=>({tenant,library,program,editableFrom:"2027-01-01",accepted:[routine(1,8)],registry:[routine(1,8),routine(2,10)],prior:[occurrence(1,1),occurrence(2,1)],next:[occurrence(1,2),occurrence(2,2)],locks:[]});
 const manifest=(r,revision=1,attempt="fixture-attempt")=>({assignment:"fixture-assignment",revision,attempt,routine:{library,...r.reference.routine},restPolicy:"outer-inner-boundaries",projectionInput:{tenant,subject,program,block:r.reference.id,editableFrom:"2027-01-01",benchmarks:[],acceptedBenchmarks:[],prescription:r.prescription,selections:[{station:"fixture-station",option:"fixture-option",benchmark:null}]}});
 const oldInput=f();oldInput.next=oldInput.prior;
 const old=deps.routineLibraryPreview(oldInput,null,deps).rows[0];
 const mi=manifest(old),m=deps.visitManifest(mi,deps);
 const start={id:"fixture-event-1",step:m.steps[0].key,action:"start",result:null};
 const finish={id:"fixture-event-2",step:m.steps[0].key,action:"complete",result:{kind:"reps",amount:7,sideBasis:"total",load:null}};
 const ledger=(input,approval=null)=>deps.workoutLedgerPreview(input,approval,deps);
 const replay=(x)=>ledger(x,{challenge:ledger(x).challenge,confirm:true});
 const log={manifestInput:mi,acceptedManifest:m,accepted:[start],baseCount:1,incoming:[finish]};
 const x=f();x.locks=[{id:old.reference.id,reason:"pending-offline"}];
 const review=deps.routineLibraryPreview(x,null,deps);
 const revised=deps.routineLibraryPreview(x,{challenge:review.challenge,confirm:true,keepPrior:[old.reference.id]},deps);
 const tests=[
 ["routine update retains started occurrence and changes future occurrence",()=>revised.draft.map(r=>r.reference.routine.version).join()==="1,2"],
 ["retained occurrence expands to original manifest",()=>JSON.stringify(deps.visitManifest(manifest(revised.draft[0]),deps))===JSON.stringify(m)],
 ["offline completion recovers old attempt and original prescription",()=>{const r=replay(log);return r.draft.cursor.state==="finished"&&r.draft.actuals[0].result.amount===7&&m.steps[0].dose.amount===8}],
 ["future routine expands updated dose",()=>deps.visitManifest(manifest(revised.draft[1],2),deps).steps[0].dose.amount===10],
 ["new occurrence has distinct identity",()=>deps.visitManifest(manifest(revised.draft[1],2),deps).steps[0].key!==m.steps[0].key],
 ["revised routine cannot impersonate prior pinned attempt",()=>{const replacement=deps.routineLibraryPreview(f(),null,deps).rows[0];return ledger({...log,manifestInput:manifest(replacement)}).status==="HOLD"}],
 ["completed replay idempotent",()=>{const accepted=[start,finish],r=replay({...log,accepted,baseCount:0,incoming:accepted});return r.idempotent&&r.draft.actuals.length===1}],
 ["different athlete cannot replay prior attempt",()=>{const foreign=JSON.parse(JSON.stringify(mi));foreign.projectionInput.subject="fixture-other";return ledger({...log,manifestInput:foreign}).status==="HOLD"}],
 ["no actual or assignment writes",()=>{const r=replay(log);return !r.actualHistoryChanged&&!r.writeAuthorized&&!r.assignmentAuthorized&&!revised.writeAuthorized}]
 ];return tests.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {routineAttemptTests};
