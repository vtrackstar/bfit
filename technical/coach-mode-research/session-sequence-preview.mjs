// Research-only daily session sequence merge. No clock times or authoritative locks.
// Atomic day ordering: never silently interleave concurrent edits, renumber protected days,
// or publish a schedule whose sessions differ from the merged prescription draft.
function sessionSequencePreview(input,approval,deps){
 const hold=reason=>({status:"HOLD",reason,authority:"none",draft:null,writeAuthorized:false,assignmentAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const sorted=m=>[...m].sort(([a],[b])=>a<b?-1:a>b?1:0);
 const scopeEq=(a,b)=>exact(a,["tenant","program","lineage"])&&Object.keys(b).every(k=>a[k]===b[k]);
 try{
 if(!exact(input,["scope","base","app","sheet","merged","editableFrom","locks"])||!exact(input.scope,["tenant","program","lineage"])||!Object.values(input.scope).every(id)||!date(input.editableFrom)||!Array.isArray(input.locks)||input.locks.length>5000)return hold("invalid sequence scope");
 const normalize=(v,withDays=true)=>{
  if(!exact(v,withDays?["plan","days"]:["plan"])||!scopeEq(v.plan?.scope,input.scope)||deps.typedPlanTable("export",v.plan).status!=="REVIEW_REQUIRED")throw Error("invalid plan");
  const memberships=new Map();
  for(const r of v.plan.rows)if(r.state==="active"){const p=r.prescription;if(!memberships.has(p.date))memberships.set(p.date,new Set());memberships.get(p.date).add(p.session);}
  if(!withDays)return {plan:v.plan,memberships};
  if(!Array.isArray(v.days)||v.days.length>5000)throw Error("invalid days");
  const days=new Map();
  for(const d of v.days){
   if(!exact(d,["date","sessions"])||!date(d.date)||days.has(d.date)||!Array.isArray(d.sessions)||!d.sessions.length||d.sessions.length>50||!d.sessions.every(id)||new Set(d.sessions).size!==d.sessions.length)throw Error("invalid daily sequence");
   const expected=memberships.get(d.date);
   if(!expected||expected.size!==d.sessions.length||d.sessions.some(s=>!expected.has(s)))throw Error("sequence membership mismatch");
   days.set(d.date,[...d.sessions]);
  }
  if(days.size!==memberships.size)throw Error("missing day");
  return {plan:v.plan,memberships,days};
 };
 const b=normalize(input.base),a=normalize(input.app),s=normalize(input.sheet),m=normalize(input.merged,false);
 if(b.plan.baseRevision!==b.plan.revision||[a,s,m].some(x=>x.plan.baseRevision!==b.plan.revision||x.plan.revision<b.plan.revision)||m.plan.revision!==a.plan.revision)return hold("revision mismatch");
 const rows=new Map(a.plan.rows.map(r=>[r.id,r])),protectedDays=new Set(),lockIds=new Set();
 for(const l of input.locks){
  if(!exact(l,["id","reason"])||!rows.has(l.id)||lockIds.has(l.id)||!["started","completed","pending-offline","individual-override"].includes(l.reason))return hold("invalid protection");
  lockIds.add(l.id);
  const p=rows.get(l.id).prescription;if(!p)return hold("protected session without active prescription");
  protectedDays.add(p.date);
  for(const v of [b,s,m]){const p2=v.plan.rows.find(r=>r.id===l.id)?.prescription;if(p2)protectedDays.add(p2.date);}
 }
 const dates=[...new Set([...b.days.keys(),...a.days.keys(),...s.days.keys(),...m.memberships.keys()])].sort();
 const decisions=new Map(),conflicts=[],used=new Set(),days=[];
 const challenge=JSON.stringify(["bfit-session-sequence-v1",input.scope,input.editableFrom,[...input.locks].sort((x,y)=>x.id.localeCompare(y.id)),...[b,a,s,m].map(x=>[x.plan.revision,x.plan.baseRevision,[...x.plan.rows].sort((x,y)=>x.id.localeCompare(y.id)),x.days?sorted(x.days):null])]);
 if(approval!==null){
  if(!exact(approval,["challenge","choices"])||approval.challenge!==challenge||!Array.isArray(approval.choices)||approval.choices.length>5000)return hold("stale or invalid sequence review");
  for(const c of approval.choices){
   if(!exact(c,["date","sessions"])||!date(c.date)||decisions.has(c.date)||!Array.isArray(c.sessions)||c.sessions.length>50||!c.sessions.every(id)||new Set(c.sessions).size!==c.sessions.length)return hold("invalid daily decision");
   decisions.set(c.date,c.sessions);
  }
 }
 for(const d of dates){
  const old=b.days.get(d)??[],app=a.days.get(d)??[],sheet=s.days.get(d)??[],expected=m.memberships.get(d)??new Set();
  const matches=x=>x.length===expected.size&&x.every(y=>expected.has(y));
  const protectedDay=d<input.editableFrom||protectedDays.has(d);
  let selected=app,reason=null;
  if(protectedDay){
   if(!matches(app))return hold("protected day membership cannot be changed");
   if(!eq(sheet,app)&&!eq(sheet,old))reason="protected-day";
  }else if(eq(app,sheet)||eq(sheet,old))selected=app;
  else if(eq(app,old))selected=sheet;
  else reason="concurrent-day-order";
  if(!matches(selected))reason=reason??"merged-membership-needs-order";
  if(reason){
   conflicts.push({date:d,reason,base:old,app,sheet,expected:[...expected].sort(),allowed:protectedDay?"app-only":"explicit-complete-order"});
   if(decisions.has(d)){
    const choice=decisions.get(d);
    if(!matches(choice)||protectedDay&&!eq(choice,app))return hold("invalid or protected sequence choice");
    selected=choice;used.add(d);
   }
  }
  if(selected.length)days.push({date:d,sessions:selected});
 }
 if(used.size!==decisions.size)return hold("choice does not match current conflict");
 const unresolved=conflicts.filter(c=>!used.has(c.date)).map(c=>c.date);
 return {status:"REVIEW_REQUIRED",authority:"none",challenge,conflicts,unresolved,draft:unresolved.length?null:{scope:{...input.scope},revision:m.plan.revision,baseRevision:m.plan.baseRevision,days},writeAuthorized:false,assignmentAuthorized:false,actualHistoryChanged:false};
 }catch{return hold("invalid sequence or prescription input");}
}
function sessionSequenceTests(deps){
 const scope={tenant:"fixture-org",program:"fixture-plan",lineage:"fixture-link"},day="2027-01-04",later="2027-01-05";
 const p=(session,date=day)=>({date,session,order:1,role:"main",exercise:"Squat",kind:"sets-reps",sets:[3,3],dose:[5,5],sideBasis:"total",load:null,notes:""});
 const row=(id,session,date)=>({id,state:"active",prescription:p(session,date)});
 const a=row("fixture-a","fixture-am"),b=row("fixture-b","fixture-pm"),c=row("fixture-c","fixture-noon"),d=row("fixture-d","fixture-later",later);
 const plan=(rows,revision=1)=>({scope,revision,baseRevision:1,rows});
 const days=(sessions,extra=[])=>[{date:day,sessions},...extra];
 const v=(rows,sessions,revision=1)=>({plan:plan(rows,revision),days:days(sessions)});
 const f=()=>({scope,base:v([a,b],[a.prescription.session,b.prescription.session]),app:v([a,b],[a.prescription.session,b.prescription.session],2),sheet:v([a,b],[b.prescription.session,a.prescription.session],2),merged:{plan:plan([a,b],2)},editableFrom:"2027-01-01",locks:[]});
 const run=(x,approval=null)=>sessionSequencePreview(x,approval,deps);
 const choose=(x,sessions)=>run(x,{challenge:run(x).challenge,choices:[{date:day,sessions}]});
 const cases=[
 ["future sheet-only reorder",()=>run(f()).draft.days[0].sessions[0]==="fixture-pm"],
 ["completed day cannot reorder",()=>{const x=f();x.locks=[{id:a.id,reason:"completed"}];return run(x).draft===null&&choose(x,["fixture-pm","fixture-am"]).status==="HOLD"}],
 ["explicit keep protected app order",()=>{const x=f();x.locks=[{id:a.id,reason:"pending-offline"}];return choose(x,["fixture-am","fixture-pm"]).draft.days[0].sessions[0]==="fixture-am"}],
 ["started individual override and past day protected",()=>["started","individual-override"].every(reason=>{const x=f();x.locks=[{id:a.id,reason}];return run(x).conflicts[0].reason==="protected-day"})&&run({...f(),editableFrom:later}).draft===null],
 ["concurrent additions require complete order",()=>{const x=f();x.app=v([a,b,c],["fixture-am","fixture-pm","fixture-noon"],2);x.merged={plan:plan([a,b,c],2)};return run(x).draft===null&&choose(x,["fixture-pm","fixture-am","fixture-noon"]).draft.days[0].sessions.length===3}],
 ["missing merged session not accepted",()=>{const x=f();x.merged={plan:plan([a,b,c],2)};return choose(x,["fixture-pm","fixture-am"]).status==="HOLD"}],
 ["new merged session explicit order",()=>{const x=f();x.merged={plan:plan([a,b,c],2)};return choose(x,["fixture-am","fixture-noon","fixture-pm"]).draft.days[0].sessions[1]==="fixture-noon"}],
 ["protected membership change held",()=>{const x=f();x.locks=[{id:a.id,reason:"started"}];x.merged={plan:plan([a,b,c],2)};return run(x).status==="HOLD"}],
 ["duplicate daily sessions held",()=>{const x=f();x.sheet.days[0].sessions=["fixture-am","fixture-am"];return run(x).status==="HOLD"}],
 ["missing source day held",()=>{const x=f();x.sheet.days=[];return run(x).status==="HOLD"}],
 ["app-only separate date kept",()=>{const x=f();x.app.plan.rows=[a,b,d];x.app.days.push({date:later,sessions:["fixture-later"]});x.merged={plan:plan([a,b,d],2)};return run(x).draft.days.length===2}],
 ["stale lock change invalidates approval",()=>{const x=f(),challenge=run(x).challenge;x.locks=[{id:a.id,reason:"completed"}];return run(x,{challenge,choices:[]}).status==="HOLD"}],
 ["unrelated choice held",()=>choose(f(),["fixture-am","fixture-pm"]).status==="HOLD"],
 ["foreign program held",()=>{const x=f();x.sheet.plan.scope={...scope,program:"fixture-other"};return run(x).status==="HOLD"}],
 ["no authority",()=>{const r=run(f());return r.authority==="none"&&!r.writeAuthorized&&!r.assignmentAuthorized&&!r.actualHistoryChanged}],
 ["immutable inputs",()=>{const x=f(),s=JSON.stringify(x);run(x);return JSON.stringify(x)===s}]
 ];return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {sessionSequencePreview,sessionSequenceTests};
