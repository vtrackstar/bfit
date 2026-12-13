// Research-only portable canonical plan + daily ordering + separate accepted source baseline proposal.
// Deliberately conservative: divergent source/app versions do not advance the shared source baseline.
// No actuals, authority, signature, persisted receipt or filesystem access.
function acceptedBaselinePreview(input,approval,deps){
 const hold=reason=>({status:"HOLD",reason,authority:"none",accepted:null,writeAuthorized:false,assignmentAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const sort=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;
 const scopeEq=(a,b)=>exact(a,["tenant","program","lineage"])&&Object.keys(b).every(k=>a[k]===b[k]);
 const normalize=p=>({...p,scope:{tenant:p.scope.tenant,program:p.scope.program,lineage:p.scope.lineage},rows:p.rows.map(r=>({id:r.id,state:r.state,prescription:r.state==="active"?deps.typedDose(r.prescription):null})).sort(sort)});
 try{
 if(!exact(input,["scope","previousFingerprint","observedFingerprint","sourceRevision","sequence","nextRevision"])||!exact(input.scope,["tenant","program","lineage"])||!Object.values(input.scope).every(id)||!hash(input.previousFingerprint)||!hash(input.observedFingerprint)||!Number.isSafeInteger(input.nextRevision)||input.nextRevision<1||input.nextRevision>1e9)return hold("invalid explicit baseline scope");
 const r=input.sourceRevision,q=input.sequence;
 if(!r||r.status!=="REVIEW_REQUIRED"||r.authority!=="none"||r.writeAuthorized!==false||r.assignmentAuthorized!==false||!r.draft||!r.sheet||r.identity?.status!=="REVIEWED_DRAFT_ONLY"||!Array.isArray(r.bindings)||!Array.isArray(r.identity.missing)||r.merge?.draft===null||!q||q.status!=="REVIEW_REQUIRED"||q.authority!=="none"||q.writeAuthorized!==false||!q.draft||q.assignmentAuthorized!==false)return hold("resolved prescription and sequence proposals required");
 for(const p of [r.sheet,r.draft])if(!scopeEq(p.scope,input.scope)||deps.typedPlanTable("export",p).status!=="REVIEW_REQUIRED")return hold("foreign or invalid plan");
 if(!scopeEq(q.draft.scope,input.scope)||q.draft.revision!==r.draft.revision||q.draft.baseRevision!==r.draft.baseRevision||input.nextRevision<=Math.max(r.sheet.revision,r.draft.revision))return hold("revision or scope mismatch");
 // Bind the sequence proposal to exact same merged plan by recomputation in orchestration.
 // Independently validate its membership here, but do not treat caller objects as trusted.
 const sheet=normalize(r.sheet),merged=normalize(r.draft),membership=new Map();
 for(const v of merged.rows)if(v.state==="active"){const p=v.prescription;if(!membership.has(p.date))membership.set(p.date,new Set());membership.get(p.date).add(p.session);}
 const days=q.draft.days;
 if(!Array.isArray(days)||days.length!==membership.size)return hold("sequence membership mismatch");
 const seen=new Set();
 for(const d of days){const set=membership.get(d.date);if(!exact(d,["date","sessions"])||seen.has(d.date)||!set||!Array.isArray(d.sessions)||d.sessions.length!==set.size||new Set(d.sessions).size!==set.size||d.sessions.some(s=>!set.has(s)))return hold("invalid sequence membership");seen.add(d.date);}
 const canonicalDays=[...days].sort((a,b)=>a.date.localeCompare(b.date));
 const sourceDays=r.sourceSessionSchedule;
 if(!Array.isArray(sourceDays))return hold("explicit observed source schedule required");
 const sourceOrder=new Map(),sourceSlots=new Set();
 for(const d of sourceDays){
  if(!exact(d,["date","session","daySequence","count"])||!id(d.session)||!Number.isSafeInteger(d.daySequence)||d.daySequence<1||d.daySequence>50||!Number.isSafeInteger(d.count)||d.count<1)return hold("invalid observed source schedule");
  const k=JSON.stringify([d.date,d.session]),slot=JSON.stringify([d.date,d.daySequence]);if(sourceSlots.has(slot)||sourceOrder.has(k))return hold("duplicate observed session");sourceSlots.add(slot);sourceOrder.set(k,d);
 }
 const active=new Map(merged.rows.filter(x=>x.state==="active").map(x=>[x.id,x])),bindings=[],bound=new Set(),locators=new Set();
 for(const b of r.bindings){
  if(!exact(b,["id","locator","candidate","disposition"])||!id(b.id)||bound.has(b.id)||typeof b.locator!=="string"||!b.locator.length||b.locator.length>300||locators.has(b.locator)||!active.has(b.id))return hold("invalid reviewed binding");
  bound.add(b.id);locators.add(b.locator);bindings.push({occurrence:b.id,locator:b.locator});
 }
 bindings.sort((a,b)=>a.occurrence.localeCompare(b.occurrence));
 const sourceCounts=new Map();
 for(const x of bindings){const p=active.get(x.occurrence).prescription,k=JSON.stringify([p.date,p.session]);sourceCounts.set(k,(sourceCounts.get(k)||0)+1);}
 const observedDays=[...sourceOrder.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.daySequence-b.daySequence).reduce((a,d)=>{let day=a[a.length-1];if(!day||day.date!==d.date){day={date:d.date,sessions:[]};a.push(day);}day.sessions.push(d.session);return a;},[]);
 const reasons=[];
 if(!eq(sheet.rows,merged.rows))reasons.push("SOURCE_AND_APP_PRESCRIPTIONS_DIVERGE");
 if(!eq(observedDays,canonicalDays))reasons.push("SOURCE_AND_APP_SESSION_ORDER_DIVERGE");
 if(r.identity.missing.length)reasons.push("SOURCE_OCCURRENCES_MISSING");
 if(bound.size!==active.size)reasons.push("UNBOUND_ACTIVE_PRESCRIPTIONS");
 if(sourceOrder.size!==sourceCounts.size||[...sourceOrder].some(([k,v])=>sourceCounts.get(k)!==v.count))reasons.push("OBSERVED_SESSION_COUNTS_DIVERGE");
 const challenge=JSON.stringify(["bfit-accepted-baseline-v1",input.scope,input.previousFingerprint,input.observedFingerprint,input.nextRevision,sheet,merged,canonicalDays,sourceDays,bindings,r.identity.missing]);
 const common={status:reasons.length?"HOLD_BASELINE":"REVIEW_REQUIRED",authority:"none",reasons,challenge,accepted:null,observedFingerprint:input.observedFingerprint,previousFingerprint:input.previousFingerprint,writeAuthorized:false,assignmentAuthorized:false};
 if(reasons.length||approval===null)return common;
 if(!exact(approval,["challenge","confirm"])||approval.challenge!==challenge||approval.confirm!==true)return hold("stale or missing baseline confirmation");
 const plan={...merged,revision:input.nextRevision,baseRevision:input.nextRevision};
 const csv=deps.typedPlanTable("export",plan);
 if(csv.status!=="REVIEW_REQUIRED")return hold("portable canonical plan held");
 return {...common,status:"REVIEWED_BASELINE_PROPOSAL",accepted:{schema:"bfit-source-baseline-v1",scope:{...input.scope},sourceFingerprint:input.observedFingerprint,previousFingerprint:input.previousFingerprint,plan,days:canonicalDays,bindings},portable:{schema:"bfit-portable-plan-v1",csv:csv.csv,days:canonicalDays},actualHistoryChanged:false};
 }catch{return hold("invalid baseline or sequence proposal");}
}
function baselineTests(deps){
 const scope={tenant:"fixture-org",program:"fixture-plan",lineage:"fixture-link"},day="2027-01-04";
 const p=(session,dose=5)=>({date:day,session,order:1,role:"main",exercise:"Squat",kind:"sets-reps",sets:[3,3],dose:[dose,dose],sideBasis:"total",load:null,notes:""});
 const a={id:"fixture-a",state:"active",prescription:p("fixture-am")},b={id:"fixture-b",state:"active",prescription:p("fixture-pm")};
 const plan=(rows)=>({scope,revision:2,baseRevision:1,rows});
 const f=()=>({scope,previousFingerprint:"a".repeat(64),observedFingerprint:"b".repeat(64),nextRevision:3,sourceRevision:{status:"REVIEW_REQUIRED",authority:"none",writeAuthorized:false,assignmentAuthorized:false,draft:plan([a,b]),sheet:plan([a,b]),identity:{status:"REVIEWED_DRAFT_ONLY",missing:[]},bindings:[{id:a.id,locator:"A2",candidate:"candidate-1",disposition:"UNCHANGED_CONTENT"},{id:b.id,locator:"A3",candidate:"candidate-2",disposition:"UNCHANGED_CONTENT"}],merge:{draft:plan([a,b])},sourceSessionSchedule:[{date:day,session:"fixture-am",daySequence:1,count:1},{date:day,session:"fixture-pm",daySequence:2,count:1}]},sequence:{status:"REVIEW_REQUIRED",authority:"none",writeAuthorized:false,assignmentAuthorized:false,draft:{scope,revision:2,baseRevision:1,days:[{date:day,sessions:["fixture-am","fixture-pm"]}]}}});
 const run=(x,a=null)=>acceptedBaselinePreview(x,a,deps);
 const confirm=x=>run(x,{challenge:run(x).challenge,confirm:true});
 const cases=[
 ["converged source requires confirmation",()=>run(f()).status==="REVIEW_REQUIRED"&&run(f()).accepted===null],
 ["confirmed source baseline proposed not saved",()=>{const r=confirm(f());return r.status==="REVIEWED_BASELINE_PROPOSAL"&&r.accepted.plan.baseRevision===3&&r.accepted.plan.revision===3&&!r.writeAuthorized}],
 ["portable CSV exact typed reimport",()=>{const r=confirm(f());return eqTest(deps.typedPlanTable("import",r.portable.csv).state,r.accepted.plan)}],
 ["source fingerprint and stable IDs preserved",()=>{const r=confirm(f());return r.accepted.sourceFingerprint==="b".repeat(64)&&r.accepted.bindings[1].occurrence===b.id}],
 ["protected/app retained dose blocks baseline",()=>{const x=f();x.sourceRevision.sheet.rows=[a,{...b,prescription:p("fixture-pm",6)}];return confirm(x).reasons.includes("SOURCE_AND_APP_PRESCRIPTIONS_DIVERGE")&&confirm(x).accepted===null}],
 ["session divergence blocks baseline",()=>{const x=f();x.sequence.draft.days[0].sessions.reverse();return confirm(x).reasons.includes("SOURCE_AND_APP_SESSION_ORDER_DIVERGE")}],
 ["missing source row blocks baseline",()=>{const x=f();x.sourceRevision.identity.missing=[{occurrence:b.id}];return confirm(x).reasons.includes("SOURCE_OCCURRENCES_MISSING")}],
 ["unbound app-only row blocks baseline",()=>{const x=f();x.sourceRevision.bindings.pop();return confirm(x).reasons.includes("UNBOUND_ACTIVE_PRESCRIPTIONS")}],
 ["observed count mismatch blocks baseline",()=>{const x=f();x.sourceRevision.sourceSessionSchedule[0].count=2;return confirm(x).reasons.includes("OBSERVED_SESSION_COUNTS_DIVERGE")}],
 ["duplicate binding rejected",()=>{const x=f();x.sourceRevision.bindings.push(x.sourceRevision.bindings[0]);return run(x).status==="HOLD"}],
 ["stale confirmation rejected",()=>{const x=f(),challenge=run(x).challenge;x.observedFingerprint="c".repeat(64);return run(x,{challenge,confirm:true}).status==="HOLD"}],
 ["unresolved merge cannot advance",()=>{const x=f();x.sourceRevision.draft=null;return run(x).status==="HOLD"}],
 ["wrong sequence membership rejected",()=>{const x=f();x.sequence.draft.days[0].sessions=["fixture-am","fixture-noon"];return run(x).status==="HOLD"}],
 ["foreign scope rejected",()=>{const x=f();x.sequence.draft.scope={...scope,program:"fixture-other"};return run(x).status==="HOLD"}],
 ["no actual history mutation",()=>{const r=confirm(f());return !r.actualHistoryChanged&&!r.assignmentAuthorized&&!r.writeAuthorized}],
 ["input immutable",()=>{const x=f(),s=JSON.stringify(x);confirm(x);return JSON.stringify(x)===s}]
 ];function eqTest(a,b){return JSON.stringify(a)===JSON.stringify(b);}
 return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {acceptedBaselinePreview,baselineTests};
