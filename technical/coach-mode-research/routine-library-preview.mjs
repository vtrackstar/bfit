// Research-only shared routine registry and pinned occurrences. Routine versions are immutable
// relative to an independently supplied accepted registry; no production authorization or persistence.
function routineLibraryPreview(input,approval,deps){
 const hold=reason=>({status:"HOLD",reason,authority:"none",draft:null,writeAuthorized:false,assignmentAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const version=x=>Number.isSafeInteger(x)&&x>=1&&x<=1e9;
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const sorted=m=>[...m.values()].sort((a,b)=>a.id.localeCompare(b.id)||(a.version??0)-(b.version??0));
 try{
 if(!exact(input,["tenant","library","program","editableFrom","accepted","registry","prior","next","locks"])||![input.tenant,input.library,input.program].every(id)||!date(input.editableFrom)||!["accepted","registry","prior","next","locks"].every(k=>Array.isArray(input[k])&&input[k].length<=5000))return hold("invalid scope");
 function normalizeRegistry(list){
  const m=new Map();
  for(const r of list){
   if(!exact(r,["tenant","library","id","version","name","role","dose"])||r.tenant!==input.tenant||r.library!==input.library||!id(r.id)||!version(r.version)||typeof r.name!=="string"||!r.name.trim()||r.name.length>300||/[\u0000-\u001f\u007f]/.test(r.name))throw Error("invalid routine");
   const p=deps.coachBlockDose({date:"2000-01-01",session:"fixture-validation",order:1,role:r.role,kind:"coach-block",dose:r.dose});
   if(!p)throw Error("unsupported routine");
   const k=JSON.stringify([r.id,r.version]);if(m.has(k))throw Error("duplicate version");
   m.set(k,{tenant:r.tenant,library:r.library,id:r.id,version:r.version,name:r.name,role:r.role,dose:p.dose});
  }
  return m;
 }
 const accepted=normalizeRegistry(input.accepted),registry=normalizeRegistry(input.registry),max=new Map();
 for(const [k,r] of accepted){
  if(!eq(registry.get(k),r))return hold("accepted routine version changed or missing");
  max.set(r.id,Math.max(max.get(r.id)??0,r.version));
 }
 for(const [k,r] of registry)if(!accepted.has(k)&&r.version<=(max.get(r.id)??0))return hold("routine version backfill");
 function occurrences(list,reg){
  const rows=new Map(),slots=new Set();
  for(const r of list){
   if(!exact(r,["id","date","session","order","routine"])||!id(r.id)||rows.has(r.id)||!date(r.date)||!id(r.session)||!Number.isSafeInteger(r.order)||r.order<1||r.order>10000||!exact(r.routine,["id","version"])||!id(r.routine.id)||!version(r.routine.version))throw Error("invalid reference");
   const k=JSON.stringify([r.routine.id,r.routine.version]),v=reg.get(k),slot=JSON.stringify([r.date,r.session,r.order]);
   if(!v||slots.has(slot))throw Error("missing reference or duplicate slot");
   slots.add(slot);rows.set(r.id,{id:r.id,date:r.date,session:r.session,order:r.order,routine:{id:v.id,version:v.version}});
  }
  return rows;
 }
 const prior=occurrences(input.prior,accepted),next=occurrences(input.next,registry),locks=new Map();
 for(const l of input.locks){
  if(!exact(l,["id","reason"])||!prior.has(l.id)||locks.has(l.id)||!["started","completed","pending-offline","individual-override"].includes(l.reason))return hold("invalid lock");
  locks.set(l.id,l.reason);
 }
 for(const k of prior.keys())if(!next.has(k))return hold("absence cannot delete a routine occurrence");
 const rows=[],conflicts=[],slots=new Set();
 for(const n of sorted(next)){
  const p=prior.get(n.id),reason=locks.get(n.id)??(n.date<input.editableFrom||p&&p.date<input.editableFrom?"past":null);
  if(!p&&reason)return hold("new past occurrence");
  const retained=!!(p&&reason&&!eq(p,n)),r=retained?p:n;
  if(retained)conflicts.push({id:n.id,reason,allowed:["keep-prior"]});
  const v=registry.get(JSON.stringify([r.routine.id,r.routine.version])),slot=JSON.stringify([r.date,r.session,r.order]);
  if(slots.has(slot))return hold("retained occurrence causes slot collision");
  slots.add(slot);
  const prescription=deps.coachBlockDose({date:r.date,session:r.session,order:r.order,role:v.role,kind:"coach-block",dose:v.dose});
  if(!prescription)return hold("routine expansion held");
  rows.push({reference:r,prescription,retained});
 }
 const challenge=JSON.stringify(["bfit-routine-library-v1",input.tenant,input.library,input.program,input.editableFrom,sorted(accepted),sorted(registry),sorted(prior),sorted(next),[...locks].sort()]);
 const common={status:"REVIEW_REQUIRED",authority:"none",challenge,rows,conflicts,draft:null,writeAuthorized:false,assignmentAuthorized:false,actualHistoryChanged:false};
 if(approval===null)return common;
 if(!exact(approval,["challenge","confirm","keepPrior"])||approval.challenge!==challenge||approval.confirm!==true||!Array.isArray(approval.keepPrior)||!eq([...approval.keepPrior].sort(),conflicts.map(c=>c.id).sort()))return hold("stale or incomplete confirmation");
 return {...common,status:"REVIEWED_DRAFT_ONLY",draft:rows};
 }catch{return hold("invalid routine review");}
}
function routineLibraryTests(deps){
 const tenant="fixture-org",library="fixture-library",program="fixture-plan";
 const opt={id:"fixture-opt",exercise:"fixture-row",label:"Row",kind:"reps",amount:8,sideBasis:"total",load:null,notes:""};
 const routine=(version,amount)=>({tenant,library,id:"fixture-routine",version,name:"Preparation",role:"warmup",dose:{mode:"sequence",rounds:1,traversal:"round-major",stationRestSeconds:null,roundRestSeconds:null,stations:[{id:"fixture-station",options:[{...opt,amount}]}]}});
 const occurrence=(n,version=1)=>({id:"fixture-occ-"+n,date:"2027-01-"+String(n+3).padStart(2,"0"),session:"fixture-am",order:1,routine:{id:"fixture-routine",version}});
 const f=()=>({tenant,library,program,editableFrom:"2027-01-01",accepted:[routine(1,8)],registry:[routine(1,8),routine(2,10)],prior:[occurrence(1),occurrence(2)],next:[occurrence(1),occurrence(2,2)],locks:[]});
 const run=(x,a=null)=>routineLibraryPreview(x,a,deps);
 const confirm=(x,keepPrior=[])=>run(x,{challenge:run(x).challenge,confirm:true,keepPrior});
 const amount=r=>r.prescription.dose.stations[0].options[0].amount;
 const cases=[
 ["routine references explicitly pinned",()=>confirm(f()).draft.map(amount).join()==="8,10"],
 ["new version never automatically upgrades older occurrence",()=>{const x=f();x.next=x.prior;return confirm(x).draft.map(amount).join()==="8,8"}],
 ["completed occurrence remains prior version",()=>{const x=f();x.locks=[{id:"fixture-occ-2",reason:"completed"}];return confirm(x,["fixture-occ-2"]).draft.map(amount).join()==="8,8"}],
 ["pending offline revision protected",()=>{const x=f();x.locks=[{id:"fixture-occ-2",reason:"pending-offline"}];return run(x).conflicts[0].reason==="pending-offline"}],
 ["past occurrence retained",()=>{const x=f();x.editableFrom="2027-01-06";return confirm(x,["fixture-occ-2"]).draft[1].retained}],
 ["missing prior not deletion",()=>{const x=f();x.next.pop();return run(x).status==="HOLD"}],
 ["accepted version cannot be mutated",()=>{const x=f();x.registry[0].dose.stations[0].options[0].amount=9;return run(x).status==="HOLD"}],
 ["accepted version cannot disappear",()=>{const x=f();x.registry.shift();return run(x).status==="HOLD"}],
 ["foreign library held",()=>{const x=f();x.registry[1].library="fixture-other";return run(x).status==="HOLD"}],
 ["foreign tenant held",()=>{const x=f();x.registry[1].tenant="fixture-other";return run(x).status==="HOLD"}],
 ["unaccepted prior version held",()=>{const x=f();x.prior[0].routine.version=2;return run(x).status==="HOLD"}],
 ["reference to missing version held",()=>{const x=f();x.next[1].routine.version=3;return run(x).status==="HOLD"}],
 ["backfill version held",()=>{const x=f();x.accepted=[routine(2,10)];x.prior=[occurrence(1,2),occurrence(2,2)];return run(x).status==="HOLD"}],
 ["duplicate slot held",()=>{const x=f();x.next[1].date=x.next[0].date;return run(x).status==="HOLD"}],
 ["protected slot collision held after retention",()=>{const x=f();x.locks=[{id:"fixture-occ-1",reason:"started"}];x.next[0].date="2027-01-06";x.next[1].date="2027-01-04";return run(x).status==="HOLD"}],
 ["stale approval after version change held",()=>{const x=f(),p=run(x);x.registry[1].dose.stations[0].options[0].amount=11;return run(x,{challenge:p.challenge,confirm:true,keepPrior:[]}).status==="HOLD"}],
 ["new occurrence explicitly versioned",()=>{const x=f();x.next.push(occurrence(3,2));return confirm(x).draft.length===3}],
 ["shared version does not share occurrence identity",()=>{const x=f();x.next=x.prior;return new Set(confirm(x).draft.map(r=>r.reference.id)).size===2}],
 ["no authority",()=>{const r=confirm(f());return !r.assignmentAuthorized&&!r.writeAuthorized&&!r.actualHistoryChanged}],
 ["immutable inputs",()=>{const x=f(),s=JSON.stringify(x);confirm(x);return JSON.stringify(x)===s}]
 ];return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {routineLibraryPreview,routineLibraryTests};
