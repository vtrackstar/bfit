// Research-only explicit manifest dispatch; both paths share the same pinned event replay.
// No storage, clock, device synchronization or assignment permission.
function multimodalManifest(input,deps){
 const hold=()=>({status:"HOLD",reason:"unsupported explicit manifest mode",authority:"none",steps:[],writeAuthorized:false,assignmentAuthorized:false});
 if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).length!==2||!Object.hasOwn(input,"mode")||!Object.hasOwn(input,"input"))return hold();
 if(input.mode==="coach-block")return deps.visitManifest(input.input,deps);
 if(input.mode==="typed-or-sprint")return deps.modalityManifest(input.input,deps);
 return hold();
}
function multimodalLedgerPreview(input,approval,deps){
 return deps.workoutLedgerPreview(input,approval,{...deps,visitManifest:(i)=>multimodalManifest(i,deps)});
}
function multimodalLedgerTests(deps){
 const scope={tenant:"fixture-org",subject:"fixture-athlete",program:"fixture-plan",assignment:"fixture-assignment",block:"fixture-block",revision:1,attempt:"fixture-attempt"};
 const ctx={date:"2027-01-04",session:"fixture-am",order:1,role:"main"};
 const lift={...ctx,exercise:"Squat",kind:"sets-reps",sets:[2,3],dose:[5,8],sideBasis:"total",load:{range:[50,60],unit:"kg",basis:"combined"},notes:""};
 const fly={...ctx,kind:"nested-fly",dose:{outer:2,inner:2,timedMetres:20,statedAccelerationMetres:30,runInBasis:"per-repetition",runOutMetres:10,betweenRepsSeconds:120,betweenGroupsSeconds:240}};
 const acceleration={...ctx,kind:"acceleration-series",dose:{groups:[{count:1,metres:20}],betweenRepsSeconds:null,betweenGroupsSeconds:null,terrain:null,resistance:null}};
 const mi=(p=lift)=>({mode:"typed-or-sprint",input:{scope:{...scope},prescription:JSON.parse(JSON.stringify(p)),setCount:p===lift?2:null,betweenSetsSeconds:p===lift?90:null}});
 const f=(p=lift)=>{const m=mi(p);return {manifestInput:m,acceptedManifest:multimodalManifest(m,deps),accepted:[],baseCount:0,incoming:[]}};
 const e=(x,id,index,action,result=null)=>({id:"fixture-event-"+id,step:x.acceptedManifest.steps[index].key,action,result});
 const reps={kind:"reps",amount:6,sideBasis:"total",load:{value:55,unit:"kg",basis:"combined"}};
 const sprint={kind:"sprint",segmentMetres:20,elapsedMilliseconds:2150,measurementScope:"timed-zone-only",runInMetres:null,runOutMetres:null};
 const run=(x,a=null)=>multimodalLedgerPreview(x,a,deps);
 const confirm=x=>run(x,{challenge:run(x).challenge,confirm:true});
 const complete=(x,result)=>[e(x,1,0,"start"),e(x,2,0,"complete",result)];
 const tests=[
 ["actual strength result separate from range",()=>{const x=f();x.incoming=complete(x,reps);const r=confirm(x);return r.draft.actuals[0].result.amount===6&&x.acceptedManifest.steps[0].dose.range.join()==="5,8"}],
 ["fly time recorded only for timed zone",()=>{const x=f(fly);x.incoming=complete(x,sprint);const r=confirm(x);return r.draft.actuals[0].result.elapsedMilliseconds===2150&&r.draft.actuals[0].result.runInMetres===null&&x.acceptedManifest.steps[0].dose.runInMetres===30}],
 ["explicit measured run-in and run-out retained",()=>{const x=f(fly);x.incoming=complete(x,{...sprint,runInMetres:28,runOutMetres:12});return confirm(x).draft.actuals[0].result.runInMetres===28}],
 ["missing measured time stays unknown",()=>{const x=f(fly);x.incoming=complete(x,{...sprint,elapsedMilliseconds:null});return confirm(x).draft.actuals[0].result.elapsedMilliseconds===null}],
 ["wrong measurement scope rejected",()=>{const x=f(fly);x.incoming=complete(x,{...sprint,measurementScope:"prescribed-segment"});return run(x).status==="HOLD"}],
 ["acceleration segment result separately scoped",()=>{const x=f(acceleration);x.incoming=complete(x,{...sprint,measurementScope:"prescribed-segment",elapsedMilliseconds:3400});return confirm(x).draft.cursor.state==="finished"}],
 ["acceleration run-in measurement rejected",()=>{const x=f(acceleration);x.incoming=complete(x,{...sprint,measurementScope:"prescribed-segment",runInMetres:10});return run(x).status==="HOLD"}],
 ["zero time not accepted",()=>{const x=f(fly);x.incoming=complete(x,{...sprint,elapsedMilliseconds:0});return run(x).status==="HOLD"}],
 ["zero distance cannot have positive split",()=>{const x=f(fly);x.incoming=complete(x,{...sprint,segmentMetres:0});return run(x).status==="HOLD"}],
 ["reps result cannot stand in for sprint",()=>{const x=f(fly);x.incoming=complete(x,reps);return run(x).status==="HOLD"}],
 ["offline sprint retry idempotent",()=>{const x=f(fly);x.accepted=complete(x,sprint);x.incoming=x.accepted;const r=confirm(x);return r.idempotent&&r.draft.actuals.length===1}],
 ["changed sprint geometry cannot impersonate pinned attempt",()=>{const x=f(fly);x.manifestInput.input.prescription.dose.timedMetres=25;return run(x).status==="HOLD"}],
 ["changed set count cannot impersonate pinned attempt",()=>{const x=f();x.manifestInput.input.setCount=3;return run(x).status==="HOLD"}],
 ["unknown dispatch held",()=>multimodalManifest({mode:"unknown",input:{}},deps).status==="HOLD"],
 ["no actual or assignment writes",()=>{const x=f(fly);x.incoming=complete(x,sprint);const r=confirm(x);return !r.actualHistoryChanged&&!r.writeAuthorized&&!r.assignmentAuthorized}],
 ["inputs unchanged",()=>{const x=f(fly);x.incoming=complete(x,sprint);const before=JSON.stringify(x);confirm(x);return JSON.stringify(x)===before}]
 ];return tests.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {multimodalManifest,multimodalLedgerPreview,multimodalLedgerTests};
