// Research-only transaction proposal for one trusted logical occurrence.
// Caller must obtain all context/state from one authorized atomic storage snapshot.
// No actual persistence, authentication, timer scheduling or assignment authority.
function assignmentAdmission(input,state,deps){
 const hold=()=>({status:"HOLD",authority:"none",draft:null,writeAuthorized:false,assignmentAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 try{
 if(!exact(input,["request","baseRevision","reviewInput","approval"])||!id(input.request)||!int(input.baseRevision,0,1e9)||!exact(state,["tenant","actor","occurrence","program","revision","active","context","assignments","receipts"])||![state.tenant,state.actor,state.occurrence,state.program].every(id)||!int(state.revision,0,1e9)||state.active!==true||!Array.isArray(state.assignments)||state.assignments.length>1000||!Array.isArray(state.receipts)||state.receipts.length>1000)return hold();
 const c=state.context,rc=c?.recurring,r=rc?.roster;
 if(!r||r.tenant!==state.tenant||r.actor!==state.actor||r.action!=="assign"||rc.occurrence!==state.occurrence||rc.acceptedRule?.program!==state.program)return hold();
 // Verify current authorization before looking up any receipt. Never reveal a previous
 // receipt to a revoked actor or any inaccessible athlete, even for an identical retry.
 const eligible=deps.rosterSelector({filters:[],search:"",selected:[],operation:{kind:"select-filtered",ids:[]},page:1,pageSize:1,selectedOnly:false},r);
 if(eligible.status!=="REVIEW_REQUIRED")return hold();
 const allowed=new Set(eligible.selected),byAthlete=new Map(),assignmentIds=new Set();
 for(const a of state.assignments){
  if(!exact(a,["athlete","assignment","programRevision","state","location","checks"])||!allowed.has(a.athlete)||!id(a.assignment)||assignmentIds.has(a.assignment)||byAthlete.has(a.athlete)||!int(a.programRevision,1,1e9)||!["scheduled","started","completed","pending-offline","individual-override"].includes(a.state)||!(a.location===null||id(a.location))||!Array.isArray(a.checks)||a.checks.length>100)return hold();
  assignmentIds.add(a.assignment);byAthlete.set(a.athlete,a);
 }
 const actualExisting=state.assignments.map(({athlete,assignment,programRevision,state})=>({athlete,assignment,programRevision,state})).sort((a,b)=>a.athlete.localeCompare(b.athlete));
 if(!Array.isArray(rc.existing)||!eq(actualExisting,[...rc.existing].sort((a,b)=>a.athlete.localeCompare(b.athlete))))return hold();
 const payload=JSON.stringify(input);
 if(payload.length>4000000)return hold();
 const receiptIds=new Set();
 for(const receipt of state.receipts){
  if(!exact(receipt,["request","actor","payload","revision","result"])||!id(receipt.request)||!id(receipt.actor)||receiptIds.has(receipt.request)||typeof receipt.payload!=="string"||receipt.payload.length>4000000||!int(receipt.revision,1,state.revision)||!exact(receipt.result,["accepted","retained","excluded"])||!["accepted","retained","excluded"].every(k=>Array.isArray(receipt.result[k])&&receipt.result[k].length<=1000))return hold();
  receiptIds.add(receipt.request);
 }
 const old=state.receipts.find(x=>x.request===input.request);
 if(old){
  if(old.actor!==state.actor||old.payload!==payload||Object.values(old.result).flat().some(a=>!allowed.has(a.athlete)))return hold();
  return {status:"REVIEWED_RETRY_ONLY",authority:"none",receipt:old.result,revision:old.revision,draft:null,writeAuthorized:false,assignmentAuthorized:false};
 }
 if(input.baseRevision!==state.revision||state.revision===1e9)return hold();
 const p=deps.recurringFacilityPreview(input.reviewInput,c,input.approval,deps);
 if(p.status!=="REVIEWED_DRAFT_ONLY"||p.draft.tenant!==state.tenant||p.draft.occurrence!==state.occurrence||p.draft.program!==state.program)return hold();
 const additions=[];
 for(const a of p.draft.additions){
  if(byAthlete.has(a.athlete)||!allowed.has(a.athlete)||a.status!=="REVIEWABLE")return hold();
  // Identity derived from trusted fixture allocator, not chosen by coach/client.
  const assignment=deps.allocate({tenant:state.tenant,occurrence:state.occurrence,program:state.program,athlete:a.athlete});
  if(!id(assignment)||assignmentIds.has(assignment))return hold();
  assignmentIds.add(assignment);
  additions.push({athlete:a.athlete,assignment,programRevision:p.draft.revision,state:"scheduled",location:a.location,checks:a.checks});
 }
 if(!additions.length||state.assignments.length+additions.length>1000||state.receipts.length>=1000)return hold();
 const result={accepted:additions.map(a=>({athlete:a.athlete,assignment:a.assignment,programRevision:a.programRevision})),retained:p.draft.retained.map(a=>({athlete:a.athlete,assignment:a.assignment,programRevision:a.programRevision,state:a.state})),excluded:[...p.draft.excludedBeforeEquipment.map(athlete=>({athlete,reason:"not-selected-at-membership-review"})),...p.draft.excludedAtEquipment]};
 const nextRevision=state.revision+1,receipt={request:input.request,actor:state.actor,payload,revision:nextRevision,result};
 // Return only proposed append operations and compare fence. Caller cannot use this
 // as a database commit receipt; revalidate under a real transaction before writing.
 return {status:"REVIEWED_DRAFT_ONLY",authority:"none",receipt:result,revision:nextRevision,draft:{expectedRevision:state.revision,appendAssignments:additions,appendReceipt:receipt},writeAuthorized:false,assignmentAuthorized:false};
 }catch{return hold();}
}
function assignmentAdmissionTests(deps){
 const tenant="fixture-org",actor="fixture-coach",from="2027-01-01",a=["fixture-a","fixture-b","fixture-c"];
 const d={...deps,allocate:x=>"fixture-new-"+x.athlete.slice(8)};
 const f=()=>{
  const roster={tenant,actor,action:"assign",asOf:"2027-01-04",rosterRevision:1,permissionRevision:1,athletes:a.map((id,i)=>({tenant,id,name:"Athlete "+i,active:true,memberships:[{dimension:"group",id:"fixture-speed",label:"Speed",from,through:null}]})),grants:a.map(athlete=>({tenant,actor,athlete,actions:["assign"],from,through:null}))};
  const rule={tenant,id:"fixture-rule",version:1,program:"fixture-plan",mode:"dynamic",fixed:[],filters:[{dimension:"group",mode:"any",ids:["fixture-speed"]}],excluded:[],effectiveFrom:from,effectiveThrough:null,recurringOptIn:true};
  const occurrence="fixture-day",recurring={rule,occurrence,occurrenceDate:"2027-01-05"};
  const assignments=[{athlete:a[0],assignment:"fixture-old",programRevision:1,state:"pending-offline",location:null,checks:[]}];
  const rc={roster,acceptedRule:JSON.parse(JSON.stringify(rule)),occurrence,occurrenceDate:recurring.occurrenceDate,programRevision:2,existing:assignments.map(({athlete,assignment,programRevision,state})=>({athlete,assignment,programRevision,state}))};
  const q=d.recurringRosterPreview(recurring,rc,null,d);
  const reviewInput={recurring,recurringApproval:{challenge:q.challenge,confirm:true,include:[a[1],a[2]]},locationChoices:[{athlete:a[1],location:"fixture-east"},{athlete:a[2],location:"fixture-west"}],alternatives:[]};
  const facility={facilityRevision:1,program:"fixture-plan",revision:2,requirements:[{id:"fixture-test",capability:"fixture-gates",alternatives:[]}],locations:[{tenant,id:"fixture-east",capabilities:[{id:"fixture-gates",state:"available",capacity:null}]},{tenant,id:"fixture-west",capabilities:[{id:"fixture-gates",state:"unavailable",capacity:null}]}],protections:[]};
  const context={recurring:rc,facility},p=d.recurringFacilityPreview(reviewInput,context,null,d);
  return {input:{request:"fixture-request",baseRevision:0,reviewInput,approval:{challenge:p.challenge,confirm:true,include:[a[1]],acknowledgeCapacityWarnings:true}},state:{tenant,actor,occurrence,program:"fixture-plan",revision:0,active:true,context,assignments,receipts:[]}};
 };
 const run=x=>assignmentAdmission(x.input,x.state,d);
 // Simulate accepted atomic append for fixture replay only.
 function apply(x,p){
  x.state.revision=p.revision;x.state.assignments.push(...p.draft.appendAssignments);x.state.receipts.push(p.draft.appendReceipt);
  x.state.context.recurring.existing=x.state.assignments.map(({athlete,assignment,programRevision,state})=>({athlete,assignment,programRevision,state}));
 }
 const cases=[
 ["exact accepted retained and excluded counts",()=>{const r=run(f());return r.receipt.accepted.length===1&&r.receipt.retained.length===1&&r.receipt.excluded.length===1}],
 ["existing pending-offline identity unchanged",()=>{const r=run(f());return r.receipt.retained[0].assignment==="fixture-old"&&r.receipt.retained[0].programRevision===1&&r.receipt.retained[0].state==="pending-offline"}],
 ["append proposal binds current revision",()=>{const r=run(f());return r.draft.expectedRevision===0&&r.revision===1&&r.draft.appendAssignments[0].programRevision===2}],
 ["identical receipt retry produces no second append",()=>{const x=f(),p=run(x);apply(x,p);const r=run(x);return r.status==="REVIEWED_RETRY_ONLY"&&r.draft===null&&eqReceipt(r.receipt,p.receipt)}],
 ["same request changed approval held",()=>{const x=f(),p=run(x);apply(x,p);x.input.approval.acknowledgeCapacityWarnings=false;return run(x).status==="HOLD"}],
 ["new request with stale revision held",()=>{const x=f(),p=run(x);apply(x,p);x.input.request="fixture-other";return run(x).status==="HOLD"}],
 ["new request with refreshed revision but stale review held",()=>{const x=f(),p=run(x);apply(x,p);x.input.request="fixture-other";x.input.baseRevision=1;return run(x).status==="HOLD"}],
 ["revoked athlete denies old receipt",()=>{const x=f(),p=run(x);apply(x,p);x.state.context.recurring.roster.grants.pop();return run(x).status==="HOLD"}],
 ["revoked selected athlete denies new assignment",()=>{const x=f();x.state.context.recurring.roster.grants.splice(1,1);return run(x).status==="HOLD"}],
 ["changed protection holds stale approval",()=>{const x=f();x.state.context.facility.protections=[{athlete:a[1],reason:"started"}];return run(x).status==="HOLD"}],
 ["changed equipment holds stale approval",()=>{const x=f();x.state.context.facility.locations[0].capabilities[0].state="unavailable";return run(x).status==="HOLD"}],
 ["inconsistent stored occurrence records held",()=>{const x=f();x.state.context.recurring.existing=[];return run(x).status==="HOLD"}],
 ["foreign scope held",()=>{const x=f();x.state.tenant="fixture-other";return run(x).status==="HOLD"}],
 ["retired scope denies retry",()=>{const x=f(),p=run(x);apply(x,p);x.state.active=false;return run(x).status==="HOLD"}],
 ["allocator collision held",()=>{const x=f();return assignmentAdmission(x.input,x.state,{...d,allocate:()=>"fixture-old"}).status==="HOLD"}],
 ["no authority and no mutation",()=>{const x=f(),before=JSON.stringify(x),r=run(x);return JSON.stringify(x)===before&&!r.writeAuthorized&&!r.assignmentAuthorized}]
 ];
 function eqReceipt(a,b){return JSON.stringify(a)===JSON.stringify(b);}
 return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {assignmentAdmission,assignmentAdmissionTests};
