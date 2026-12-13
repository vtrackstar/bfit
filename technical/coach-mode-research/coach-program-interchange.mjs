// Research-only mixed canonical plan and atomic block merge. No athlete-specific benchmark data in portable shared plans.
function coachProgram(mode,value,deps){
 return deps.groupedPlan(mode,value,p=>deps.coachBlockDose(p)??deps.typedDose(p));
}
function coachProgramMerge(input,deps){
 const r=deps.groupedMerge(input,deps.roundtripMerge,p=>deps.coachBlockDose(p)??deps.typedDose(p));
 // A whole block is atomic, including station identities, order, alternatives and relative formulas.
 return r;
}
function coachProgramTests(deps){
 const scope={tenant:"fixture-team",program:"fixture-plan",lineage:"fixture-link"};
 const ctx={date:"2027-01-04",session:"fixture-am",order:1,role:"main"};
 const opt={id:"fixture-option",exercise:"fixture-squat",label:"Squat",kind:"reps",amount:5,sideBasis:"total",load:{kind:"percent",value:80,basis:"one-rep-max",rounding:{mode:"nearest",increment:2.5,unit:"kg"}},notes:""};
 const block={...ctx,kind:"coach-block",dose:{mode:"circuit",rounds:3,traversal:"round-major",stationRestSeconds:null,roundRestSeconds:60,stations:[{id:"fixture-station",options:[opt,{...opt,id:"fixture-alt",exercise:"fixture-box",label:"Box squat",load:null}]}]}};
 const lift={...ctx,order:2,exercise:"Press",kind:"sets-reps",sets:[3,3],dose:[5,5],sideBasis:"total",load:null,notes:""};
 const sprint={...ctx,order:3,kind:"acceleration-series",dose:{groups:[{count:4,metres:20}],betweenRepsSeconds:null,betweenGroupsSeconds:null,terrain:null,resistance:null}};
 const rows=[block,lift,sprint].map((prescription,i)=>({id:"fixture-row-"+i,state:"active",prescription}));
 const base={scope,revision:1,baseRevision:1,rows},app={...base,revision:2};
 const edit=(i,fn)=>rows.map((r,j)=>i===j?{...r,prescription:fn(r.prescription)}:r);
 const run=(extra={})=>coachProgramMerge({scope,base,app,sheet:base,editableFrom:"2027-01-01",locks:[],review:null,...extra},deps);
 const tests=[
 ["mixed shared program roundtrip",()=>{const a=coachProgram("export",base,deps),b=coachProgram("import",a.json,deps);return JSON.stringify(b.state)===JSON.stringify(base)}],
 ["independent changes to strength and circuit",()=>{const r=run({app:{...app,rows:edit(1,p=>({...p,dose:[6,6]}))},sheet:{...base,rows:edit(0,p=>({...p,dose:{...p.dose,rounds:4}}))}});return r.draft.rows[0].prescription.dose.rounds===4&&r.draft.rows[1].prescription.dose[0]===6}],
 ["competing changes to one block held atomically",()=>run({app:{...app,rows:edit(0,p=>({...p,dose:{...p.dose,rounds:4}}))},sheet:{...base,rows:edit(0,p=>({...p,dose:{...p.dose,roundRestSeconds:90}}))}}).draft===null],
 ["completed block cannot replace any station",()=>{const sheet={...base,rows:edit(0,p=>({...p,dose:{...p.dose,rounds:4}}))},locks=[{id:rows[0].id,reason:"completed"}],r=run({sheet,locks});return r.draft===null&&run({sheet,locks,review:{snapshot:r.snapshot,choices:[{id:rows[0].id,choice:"app"}]}}).draft.rows[0].prescription.dose.rounds===3}],
 ["portable plan rejects athlete benchmark insertion",()=>coachProgram("export",{...base,rows:edit(0,p=>({...p,dose:{...p.dose,stations:[{...p.dose.stations[0],options:[{...opt,benchmark:{id:"fixture-max",version:1}}]}]}}))},deps).status==="HOLD"],
 ["alternative identities retained",()=>run().draft.rows[0].prescription.dose.stations[0].options.length===2],
 ["duplicate slot across types held",()=>coachProgram("export",{...base,rows:edit(1,p=>({...p,order:1}))},deps).status==="HOLD"],
 ["missing row not deletion",()=>run({sheet:{...base,rows:rows.slice(1)}}).status==="HOLD"],
 ["protected pending offline block held",()=>run({sheet:{...base,rows:edit(0,p=>({...p,dose:{...p.dose,rounds:4}}))},locks:[{id:rows[0].id,reason:"pending-offline"}]}).draft===null],
 ["no actual or assignment authority",()=>{const r=run();return r.appNoop&&!r.actualHistoryChanged&&!r.assignmentAuthorized&&!r.writeAuthorized}]
 ];return tests.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {coachProgram,coachProgramMerge,coachProgramTests};
