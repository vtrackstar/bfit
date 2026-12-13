// Research-only portable plan reimport. Trusted base must be retrieved independently in production.
// Original source mapping stays separate: a portable edit never advances the original workbook baseline.
function portableRevisionPreview(input,approval,deps){
 const hold=reason=>({status:"HOLD",reason,authority:"none",draft:null,writeAuthorized:false,assignmentAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 try{
 if(!exact(input,["accepted","app","portable","editableFrom","locks"])||!exact(input.accepted,["schema","scope","sourceFingerprint","previousFingerprint","plan","days","bindings"])||input.accepted.schema!=="bfit-source-baseline-v1"||!exact(input.app,["plan","days"])||!exact(input.portable,["schema","csv","days"])||input.portable.schema!=="bfit-portable-plan-v1")return hold("explicit portable revision and accepted baseline required");
 const b=input.accepted,scope=b.scope;
 if(![b.sourceFingerprint,b.previousFingerprint].every(x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x))||!Array.isArray(b.bindings)||b.bindings.length>5000||!Array.isArray(b.plan?.rows)||!Array.isArray(input.locks))return hold("invalid source baseline");
 const bound=new Set(),locators=new Set(),active=new Set(b.plan.rows.filter(r=>r.state==="active").map(r=>r.id));
 for(const v of b.bindings){
  if(!exact(v,["occurrence","locator"])||!active.has(v.occurrence)||bound.has(v.occurrence)||typeof v.locator!=="string"||!v.locator.length||v.locator.length>300||locators.has(v.locator))return hold("invalid baseline binding");
  bound.add(v.occurrence);locators.add(v.locator);
 }
 if(bound.size!==active.size)return hold("incomplete accepted mapping");
 const parsed=deps.typedPlanTable("import",input.portable.csv);
 if(parsed.status!=="REVIEW_REQUIRED")return hold("portable file held");
 const sheet=parsed.state;
 if(!eq(sheet.scope,scope)||sheet.baseRevision!==b.plan.revision||sheet.revision<b.plan.revision||b.plan.baseRevision!==b.plan.revision)return hold("foreign or stale portable revision");
 if(approval!==null&&!exact(approval,["prescriptions","sequence"]))return hold("invalid review choices");
 const merge=deps.typedPlanMerge({scope,base:b.plan,app:input.app.plan,sheet,editableFrom:input.editableFrom,locks:input.locks,review:approval?.prescriptions??null},deps.roundtripMerge);
 if(merge.status!=="REVIEW_REQUIRED"||!merge.draft)return {...hold("prescription merge unresolved"),merge};
 const sequence=deps.sessionSequencePreview({scope,base:{plan:b.plan,days:b.days},app:input.app,sheet:{plan:sheet,days:input.portable.days},merged:{plan:merge.draft},editableFrom:input.editableFrom,locks:input.locks},approval?.sequence??null,deps);
 if(sequence.status!=="REVIEW_REQUIRED"||!sequence.draft)return {...hold("session sequence unresolved"),merge,sequence};
 return {status:"REVIEW_REQUIRED",authority:"none",draft:{plan:merge.draft,days:sequence.draft.days},merge,sequence,originalSourceBaselineUnchanged:true,actualHistoryChanged:false,writeAuthorized:false,assignmentAuthorized:false};
 }catch{return hold("invalid portable reimport");}
}
function portableRevisionTests(deps){
 const scope={tenant:"fixture-org",program:"fixture-plan",lineage:"fixture-link"},day="2027-01-04";
 const row=(id,session,dose=5)=>({id,state:"active",prescription:{date:day,session,order:1,role:"main",exercise:"Squat",kind:"sets-reps",sets:[3,3],dose:[dose,dose],sideBasis:"total",load:null,notes:""}});
 const a=row("fixture-a","fixture-am"),b=row("fixture-b","fixture-pm"),c=row("fixture-c","fixture-noon");
 const plan=(rows,revision=3)=>({scope,revision,baseRevision:3,rows});
 const days=sessions=>[{date:day,sessions}];
 const portable=(rows,sessions,revision=3)=>({schema:"bfit-portable-plan-v1",csv:deps.typedPlanTable("export",plan(rows,revision)).csv,days:days(sessions)});
 const f=()=>({accepted:{schema:"bfit-source-baseline-v1",scope,sourceFingerprint:"b".repeat(64),previousFingerprint:"a".repeat(64),plan:plan([a,b]),days:days(["fixture-am","fixture-pm"]),bindings:[{occurrence:a.id,locator:"A2"},{occurrence:b.id,locator:"A3"}]},app:{plan:plan([a,b],4),days:days(["fixture-am","fixture-pm"])},portable:portable([a,b],["fixture-am","fixture-pm"]),editableFrom:"2027-01-01",locks:[]});
 const run=(x,approval=null)=>portableRevisionPreview(x,approval,deps);
 const cases=[
 ["exact portable reimport no-op",()=>{const r=run(f());return r.status==="REVIEW_REQUIRED"&&r.merge.appNoop&&r.draft.days[0].sessions[0]==="fixture-am"}],
 ["future dose and session reorder independently retained",()=>{const x=f();x.portable=portable([a,row(b.id,"fixture-pm",6)],["fixture-pm","fixture-am"]);const r=run(x);return r.draft.plan.rows[1].prescription.dose[0]===6&&r.draft.days[0].sessions[0]==="fixture-pm"}],
 ["new session membership and order retained",()=>{const x=f();x.portable=portable([a,b,c],["fixture-am","fixture-noon","fixture-pm"],4);return run(x).draft.days[0].sessions.length===3}],
 ["missing row not deletion",()=>{const x=f();x.portable=portable([a],["fixture-am"]);return run(x).draft===null}],
 ["protected dose held",()=>{const x=f();x.locks=[{id:b.id,reason:"completed"}];x.portable=portable([a,row(b.id,"fixture-pm",6)],["fixture-am","fixture-pm"]);return run(x).merge.conflicts[0].reason==="completed"}],
 ["protected sequence separately held",()=>{const x=f();x.locks=[{id:b.id,reason:"pending-offline"}];x.portable=portable([a,b],["fixture-pm","fixture-am"]);return run(x).sequence.conflicts[0].reason==="protected-day"}],
 ["concurrent prescriptions require review",()=>{const x=f();x.app.plan=plan([a,row(b.id,"fixture-pm",7)],4);x.portable=portable([a,row(b.id,"fixture-pm",6)],["fixture-am","fixture-pm"]);return run(x).merge.draft===null}],
 ["sidecar cannot omit session",()=>{const x=f();x.portable.days=days(["fixture-am"]);return run(x).draft===null}],
 ["foreign portable program held",()=>{const x=f();x.portable.csv=x.portable.csv.replaceAll("fixture-plan","fixture-other");return run(x).status==="HOLD"}],
 ["stale base held",()=>{const x=f();x.portable.csv=deps.typedPlanTable("export",{...plan([a,b]),baseRevision:2}).csv;return run(x).status==="HOLD"}],
 ["incomplete accepted source map held",()=>{const x=f();x.accepted.bindings.pop();return run(x).status==="HOLD"}],
 ["source baseline not advanced",()=>{const r=run(f());return r.originalSourceBaselineUnchanged&&!r.writeAuthorized&&!r.assignmentAuthorized&&!r.actualHistoryChanged}],
 ["input immutable",()=>{const x=f(),s=JSON.stringify(x);run(x);return JSON.stringify(x)===s}]
 ];return cases.map(([name,test])=>{try{return{name,pass:!!test()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {portableRevisionPreview,portableRevisionTests};
