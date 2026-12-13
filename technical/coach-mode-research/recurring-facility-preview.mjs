// Research-only composition: future group additions must pass independent facility review.
// Existing assignments are carried through unchanged, never submitted to equipment reassignment.
function recurringFacilityPreview(input,context,approval,deps){
 const hold=()=>({status:"HOLD",authority:"none",draft:null,writeAuthorized:false,assignmentAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 try{
 if(!exact(input,["recurring","recurringApproval","locationChoices","alternatives"])||!exact(context,["recurring","facility"]))return hold();
 const q=deps.recurringRosterPreview(input.recurring,context.recurring,input.recurringApproval,deps);
 if(q.status!=="REVIEWED_DRAFT_ONLY"||!q.draft.additions.length)return hold();
 const f=context.facility,roster=context.recurring.roster;
 if(!exact(f,["facilityRevision","program","revision","requirements","locations","protections"])||f.program!==q.draft.program||f.revision!==context.recurring.programRevision)return hold();
 const selection={filters:[],search:"",selected:q.draft.additions.map(a=>a.athlete),operation:{kind:"none",ids:[]},page:1,pageSize:1,selectedOnly:false};
 const s=deps.rosterSelector(selection,roster);
 if(s.status!=="REVIEW_REQUIRED")return hold();
 const request={selection,rosterApproval:{challenge:s.challenge,confirm:true},program:f.program,revision:f.revision,locationChoices:input.locationChoices,alternatives:input.alternatives};
 const fc={roster,...f},preview=deps.facilityAssignmentPreview(request,fc,null,deps);
 if(preview.status!=="REVIEW_REQUIRED")return hold();
 const challenge=JSON.stringify(["bfit-recurring-facility-v1",q.challenge,input.recurringApproval.include,preview.challenge]);
 const common={status:"REVIEW_REQUIRED",authority:"none",challenge,retained:q.retained,excludedNew:q.draft.excludedNew,rows:preview.rows,capacityWarnings:preview.capacityWarnings,counts:{retained:q.retained.length,excludedBeforeEquipment:q.draft.excludedNew.length,...preview.counts},draft:null,writeAuthorized:false,assignmentAuthorized:false,bookingAuthorized:false};
 if(approval===null)return common;
 if(!exact(approval,["challenge","confirm","include","acknowledgeCapacityWarnings"])||approval.challenge!==challenge||approval.confirm!==true)return hold();
 const final=deps.facilityAssignmentPreview(request,fc,{...approval,challenge:preview.challenge},deps);
 if(final.status!=="REVIEWED_DRAFT_ONLY")return hold();
 return {...common,status:"REVIEWED_DRAFT_ONLY",draft:{tenant:q.draft.tenant,rule:q.draft.rule,ruleVersion:q.draft.ruleVersion,occurrence:q.draft.occurrence,occurrenceDate:q.draft.occurrenceDate,program:q.draft.program,revision:f.revision,retained:q.retained,additions:final.draft.selected,excludedBeforeEquipment:q.draft.excludedNew,excludedAtEquipment:final.draft.excluded}};
 }catch{return hold();}
}
function recurringFacilityTests(deps){
 const tenant="fixture-org",actor="fixture-coach",from="2027-01-01",a=["fixture-a","fixture-b","fixture-c","fixture-d"];
 const f=()=>{
  const roster={tenant,actor,action:"assign",asOf:"2027-01-04",rosterRevision:1,permissionRevision:1,athletes:a.map((id,i)=>({tenant,id,name:"Athlete "+i,active:true,memberships:[{dimension:"group",id:"fixture-speed",label:"Speed",from,through:null}]})),grants:a.map(athlete=>({tenant,actor,athlete,actions:["assign"],from,through:null}))};
  const rule={tenant,id:"fixture-rule",version:1,program:"fixture-plan",mode:"dynamic",fixed:[],filters:[{dimension:"group",mode:"any",ids:["fixture-speed"]}],excluded:[],effectiveFrom:from,effectiveThrough:null,recurringOptIn:true};
  const recurring={rule,occurrence:"fixture-day",occurrenceDate:"2027-01-05"};
  const rc={roster,acceptedRule:JSON.parse(JSON.stringify(rule)),occurrence:recurring.occurrence,occurrenceDate:recurring.occurrenceDate,programRevision:2,existing:[{athlete:a[0],assignment:"fixture-old",programRevision:1,state:"pending-offline"}]};
  const q=deps.recurringRosterPreview(recurring,rc,null,deps);
  const input={recurring,recurringApproval:{challenge:q.challenge,confirm:true,include:[a[1],a[2]]},locationChoices:[{athlete:a[1],location:"fixture-east"},{athlete:a[2],location:"fixture-west"}],alternatives:[]};
  const facility={facilityRevision:1,program:"fixture-plan",revision:2,requirements:[{id:"fixture-test",capability:"fixture-gates",alternatives:[{id:"fixture-manual",capability:"fixture-stopwatch"}]}],locations:[{tenant,id:"fixture-east",capabilities:[{id:"fixture-gates",state:"available",capacity:null}]},{tenant,id:"fixture-west",capabilities:[{id:"fixture-gates",state:"unavailable",capacity:null},{id:"fixture-stopwatch",state:"available",capacity:null}]}],protections:[]};
  return {input,context:{recurring:rc,facility}};
 };
 const run=(x,p=null)=>recurringFacilityPreview(x.input,x.context,p,deps);
 const confirm=(x,include=[a[1]])=>run(x,{challenge:run(x).challenge,confirm:true,include,acknowledgeCapacityWarnings:true});
 const cases=[
 ["new candidates only enter equipment review",()=>{const r=run(f());return r.rows.length===2&&r.retained.length===1&&r.excludedNew[0]===a[3]&&r.counts.held===1}],
 ["existing pending-offline record unchanged",()=>{const r=confirm(f());return r.draft.retained[0].assignment==="fixture-old"&&r.draft.retained[0].programRevision===1&&r.draft.retained[0].state==="pending-offline"}],
 ["equipment-held entrant cannot be confirmed",()=>confirm(f(),[a[1],a[2]]).status==="HOLD"],
 ["explicit alternative permits new entrant",()=>{const x=f();x.input.alternatives=[{athlete:a[2],requirement:"fixture-test",alternative:"fixture-manual"}];return confirm(x,[a[1],a[2]]).draft.additions.length===2}],
 ["newly protected entrant held at facility review",()=>{const x=f();x.context.facility.protections=[{athlete:a[1],reason:"started"}];return run(x).rows[0].status==="HELD_PROTECTED"}],
 ["no assignment of excluded candidate",()=>confirm(f(),[a[3]]).status==="HOLD"],
 ["inventory change invalidates approval",()=>{const x=f(),r=run(x);x.context.facility.facilityRevision++;return run(x,{challenge:r.challenge,confirm:true,include:[a[1]],acknowledgeCapacityWarnings:true}).status==="HOLD"}],
 ["membership change invalidates first review",()=>{const x=f();x.context.recurring.roster.athletes[1].memberships=[];return run(x).status==="HOLD"}],
 ["exact exclusions at each review stage",()=>{const r=confirm(f());return r.draft.excludedBeforeEquipment.join()===a[3]&&r.draft.excludedAtEquipment[0].athlete===a[2]}],
 ["no assignment or booking authority",()=>{const r=confirm(f());return !r.assignmentAuthorized&&!r.bookingAuthorized&&!r.writeAuthorized}]
 ];return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {recurringFacilityPreview,recurringFacilityTests};
