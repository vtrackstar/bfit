// Research-only bulk assignment equipment review. No bookings, substitutions, capacity
// guarantees, or permission to assign. Availability is a supplied snapshot, not live data.
function facilityAssignmentPreview(input,context,approval,deps){
 const hold=()=>({status:"HOLD",authority:"none",draft:null,writeAuthorized:false,assignmentAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
 const validIds=(a,max)=>Array.isArray(a)&&a.length<=max&&new Set(a).size===a.length&&a.every(id);
 try{
 if(!exact(input,["selection","rosterApproval","program","revision","locationChoices","alternatives"])||!id(input.program)||!int(input.revision,1,1e9)||!Array.isArray(input.locationChoices)||!Array.isArray(input.alternatives)||!exact(context,["roster","facilityRevision","program","revision","requirements","locations","protections"])||context.roster.action!=="assign"||context.program!==input.program||context.revision!==input.revision||!int(context.facilityRevision,1,1e9)||!Array.isArray(context.requirements)||context.requirements.length>100||!Array.isArray(context.locations)||context.locations.length>100||!Array.isArray(context.protections))return hold();
 const selected=deps.rosterConfirmation(input.selection,context.roster,input.rosterApproval);
 if(selected.status!=="REVIEWED_DRAFT_ONLY")return hold();
 const ids=selected.draft.athletes,set=new Set(ids),locations=new Map(),requirements=new Map(),choices=new Map(),alternatives=new Map(),protectedIds=new Map();
 if(ids.length>1000||input.locationChoices.length!==ids.length||input.alternatives.length>10000||context.protections.length>1000)return hold();
 for(const r of context.requirements){
  if(!exact(r,["id","capability","alternatives"])||!id(r.id)||!id(r.capability)||requirements.has(r.id)||!Array.isArray(r.alternatives)||r.alternatives.length>20)return hold();
  const alt=new Set();
  for(const a of r.alternatives){if(!exact(a,["id","capability"])||!id(a.id)||!id(a.capability)||alt.has(a.id))return hold();alt.add(a.id);}
  requirements.set(r.id,r);
 }
 for(const l of context.locations){
  if(!exact(l,["tenant","id","capabilities"])||l.tenant!==context.roster.tenant||!id(l.id)||locations.has(l.id)||!Array.isArray(l.capabilities)||l.capabilities.length>200)return hold();
  const caps=new Map();
  for(const c of l.capabilities){
   if(!exact(c,["id","state","capacity"])||!id(c.id)||caps.has(c.id)||!["available","unavailable","unknown"].includes(c.state)||!(c.capacity===null||int(c.capacity,0,100000))||c.state!=="available"&&c.capacity!==null)return hold();
   caps.set(c.id,c);
  }
  locations.set(l.id,caps);
 }
 // Choices are explicit; membership in one location is not a booking or physical presence.
 for(const c of input.locationChoices){
  if(!exact(c,["athlete","location"])||!set.has(c.athlete)||choices.has(c.athlete)||!(c.location===null||locations.has(c.location)))return hold();
  choices.set(c.athlete,c.location);
 }
 for(const a of input.alternatives){
  if(!exact(a,["athlete","requirement","alternative"])||!set.has(a.athlete)||!requirements.get(a.requirement)?.alternatives.some(x=>x.id===a.alternative))return hold();
  const k=JSON.stringify([a.athlete,a.requirement]);if(alternatives.has(k))return hold();alternatives.set(k,a.alternative);
 }
 for(const p of context.protections){
  if(!exact(p,["athlete","reason"])||!set.has(p.athlete)||protectedIds.has(p.athlete)||!["started","completed","pending-offline","individual-override"].includes(p.reason))return hold();
  protectedIds.set(p.athlete,p.reason);
 }
 const rows=[],demand=new Map();
 for(const athlete of ids){
  const location=choices.get(athlete),caps=locations.get(location),checks=[];
  if(protectedIds.has(athlete)){rows.push({athlete,location,status:"HELD_PROTECTED",reason:protectedIds.get(athlete),checks});continue;}
  for(const r of requirements.values()){
   const a=alternatives.get(JSON.stringify([athlete,r.id])),capability=a?r.alternatives.find(x=>x.id===a).capability:r.capability,c=caps?.get(capability),state=c?.state??"unknown";
   checks.push({requirement:r.id,capability,alternative:a??null,state});
   if(state==="available"){
    // Distinct athletes, not exercises, counted once per location/capability.
    const k=JSON.stringify([location,capability]),d=demand.get(k)??{location,capability,capacity:c.capacity,athletes:new Set()};
    d.athletes.add(athlete);demand.set(k,d);
   }
  }
  const status=checks.some(c=>c.state==="unavailable")?"HELD_EQUIPMENT":checks.some(c=>c.state==="unknown")?"HELD_UNKNOWN":"REVIEWABLE";
  rows.push({athlete,location,status,checks});
 }
 // This is a conservative simultaneous-demand warning only; no scheduling assumptions.
 const capacityWarnings=[...demand.values()].filter(d=>d.capacity!==null&&d.athletes.size>d.capacity).map(d=>({location:d.location,capability:d.capability,selectedDemand:d.athletes.size,capacity:d.capacity,athletes:[...d.athletes].sort()}));
 const challenge=JSON.stringify(["bfit-facility-review-v1",input.rosterApproval.challenge,input.program,input.revision,context.facilityRevision,rows,capacityWarnings,context.requirements,context.locations]);
 const common={status:"REVIEW_REQUIRED",authority:"none",challenge,rows,capacityWarnings,counts:{selected:ids.length,reviewable:rows.filter(r=>r.status==="REVIEWABLE").length,held:rows.filter(r=>r.status!=="REVIEWABLE").length},draft:null,writeAuthorized:false,assignmentAuthorized:false,bookingAuthorized:false};
 if(approval===null)return common;
 if(!exact(approval,["challenge","confirm","include","acknowledgeCapacityWarnings"])||approval.challenge!==challenge||approval.confirm!==true||!validIds(approval.include,1000)||!approval.include.length||approval.include.some(x=>!rows.some(r=>r.athlete===x&&r.status==="REVIEWABLE"))||typeof approval.acknowledgeCapacityWarnings!=="boolean"||capacityWarnings.some(w=>w.athletes.some(x=>approval.include.includes(x)))&&!approval.acknowledgeCapacityWarnings)return hold();
 return {...common,status:"REVIEWED_DRAFT_ONLY",draft:{program:input.program,revision:input.revision,selected:rows.filter(r=>approval.include.includes(r.athlete)),excluded:rows.filter(r=>!approval.include.includes(r.athlete)).map(r=>({athlete:r.athlete,reason:r.status==="REVIEWABLE"?"explicitly-excluded":r.status}))}};
 }catch{return hold();}
}
function facilityTests(deps){
 const tenant="fixture-org",actor="fixture-coach",from="2027-01-01",a=["fixture-a","fixture-b","fixture-c"];
 const f=()=>{
  const roster={tenant,actor,action:"assign",asOf:"2027-01-04",rosterRevision:1,permissionRevision:1,athletes:a.map((id,i)=>({tenant,id,name:"Athlete "+i,active:true,memberships:[]})),grants:a.map(athlete=>({tenant,actor,athlete,actions:["assign"],from,through:null}))};
  const selection={filters:[],search:"",selected:a.slice(),operation:{kind:"none",ids:[]},page:1,pageSize:100,selectedOnly:false};
  const rosterApproval={challenge:deps.rosterSelector(selection,roster).challenge,confirm:true};
  const context={roster,facilityRevision:1,program:"fixture-plan",revision:1,requirements:[{id:"fixture-test",capability:"fixture-forceplate",alternatives:[{id:"fixture-manual",capability:"fixture-jumpmat"}]}],locations:[{tenant,id:"fixture-east",capabilities:[{id:"fixture-forceplate",state:"available",capacity:1}]},{tenant,id:"fixture-west",capabilities:[{id:"fixture-forceplate",state:"unavailable",capacity:null},{id:"fixture-jumpmat",state:"available",capacity:null}]}],protections:[]};
  return {context,input:{selection,rosterApproval,program:context.program,revision:1,locationChoices:a.map((athlete,i)=>({athlete,location:i===2?"fixture-west":"fixture-east"})),alternatives:[]}};
 };
 const run=(x,p=null)=>facilityAssignmentPreview(x.input,x.context,p,deps);
 const confirm=(x,include=a.slice(0,2),ack=true)=>run(x,{challenge:run(x).challenge,confirm:true,include,acknowledgeCapacityWarnings:ack});
 const tests=[
 ["site equipment availability distinguished",()=>{const r=run(f());return r.counts.reviewable===2&&r.counts.held===1&&r.rows[2].status==="HELD_EQUIPMENT"}],
 ["capacity warning counts distinct athletes",()=>{const w=run(f()).capacityWarnings[0];return w.selectedDemand===2&&w.capacity===1}],
 ["capacity warning must be acknowledged",()=>confirm(f(),a.slice(0,2),false).status==="HOLD"],
 ["explicit alternative only",()=>{const x=f();x.input.alternatives=[{athlete:a[2],requirement:"fixture-test",alternative:"fixture-manual"}];return run(x).rows[2].status==="REVIEWABLE"&&run(x).rows[2].checks[0].alternative==="fixture-manual"}],
 ["no automatic alternative",()=>run(f()).rows[2].checks[0].alternative===null],
 ["unknown location held",()=>{const x=f();x.input.locationChoices[0].location=null;return run(x).rows[0].status==="HELD_UNKNOWN"}],
 ["missing capability unknown not unavailable",()=>{const x=f();x.context.locations[0].capabilities=[];return run(x).rows[0].status==="HELD_UNKNOWN"}],
 ["held athlete not confirmable",()=>confirm(f(),a).status==="HOLD"],
 ["explicit subset and exclusions",()=>{const r=confirm(f(),[a[0]]);return r.draft.selected.length===1&&r.draft.excluded.length===2}],
 ["protected athlete held despite equipment",()=>{const x=f();x.context.protections=[{athlete:a[0],reason:"pending-offline"}];return run(x).rows[0].status==="HELD_PROTECTED"}],
 ["changed inventory invalidates confirmation",()=>{const x=f(),r=run(x);x.context.facilityRevision++;return run(x,{challenge:r.challenge,confirm:true,include:[a[0]],acknowledgeCapacityWarnings:true}).status==="HOLD"}],
 ["changed permission invalidates roster approval",()=>{const x=f();x.context.roster.grants.shift();return run(x).status==="HOLD"}],
 ["changed program version held",()=>{const x=f();x.context.revision++;return run(x).status==="HOLD"}],
 ["unknown alternative held",()=>{const x=f();x.input.alternatives=[{athlete:a[2],requirement:"fixture-test",alternative:"fixture-random"}];return run(x).status==="HOLD"}],
 ["foreign site held",()=>{const x=f();x.context.locations[0].tenant="fixture-other";return run(x).status==="HOLD"}],
 ["no equipment requirement solo use",()=>{const x=f();x.context.requirements=[];x.context.locations=[];x.input.locationChoices.forEach(c=>c.location=null);return run(x).counts.reviewable===3}],
 ["no booking or assignment authority",()=>{const r=confirm(f());return !r.bookingAuthorized&&!r.assignmentAuthorized&&!r.writeAuthorized}],
 ["input unchanged",()=>{const x=f(),s=JSON.stringify(x);confirm(x);return JSON.stringify(x)===s}]
 ];return tests.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {facilityAssignmentPreview,facilityTests};
