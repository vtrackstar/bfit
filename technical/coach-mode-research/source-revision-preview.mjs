// Research-only bridge from fresh mixed-workbook review to stable occurrence and typed merge proposals.
// Digest includes all normalized prescription fields, including order. No implicit deletion or ID allocation.
function sourceRevisionPreview(input,approval,deps){
 const hold=reason=>({status:"HOLD",reason,authority:"none",draft:null,assignmentAuthorized:false,writeAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const sort=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;
 const scopeMatch=(a,b)=>exact(a,["tenant","program","lineage"])&&Object.keys(b).every(k=>a[k]===b[k]);
 const point=s=>typeof s==="string"&&/^[A-Z]{1,3}[1-9][0-9]{0,6}$/.test(s);
 const digest=p=>{const h=deps.digest(JSON.stringify(["bfit-source-prescription-v1",p]));if(!hash(h))throw Error("digest");return h;};
 try{
 if(!exact(input,["scope","baseFingerprint","base","app","prior","review","region","sessions","editableFrom","locks"])||!exact(input.scope,["tenant","program","lineage"])||!Object.values(input.scope).every(id)||!hash(input.baseFingerprint)||!date(input.editableFrom)||!Array.isArray(input.locks)||input.locks.length>5000)return hold("invalid source revision scope");
 const scope=input.scope;
 for(const state of [input.base,input.app])if(deps.typedPlanTable("export",state).status!=="REVIEW_REQUIRED"||!scopeMatch(state.scope,scope))return hold("invalid or foreign canonical baseline");
 const base=input.base,app=input.app;
 if(base.baseRevision!==base.revision||app.baseRevision!==base.revision||app.revision<base.revision||base.rows.length>5000||app.rows.length>5000)return hold("last shared revision mismatch");
 const old=new Map(base.rows.map(r=>[r.id,r])),current=new Map(app.rows.map(r=>[r.id,r])),locks=new Map();
 for(const [k,b] of old)if(!current.has(k)||b.state==="deleted"&&current.get(k).state!=="deleted")return hold("canonical base identity missing or reused");
 for(const l of input.locks){
  if(!exact(l,["id","reason"])||!current.has(l.id)||locks.has(l.id)||!["started","completed","pending-offline","individual-override"].includes(l.reason))return hold("invalid protection");
  locks.set(l.id,l.reason);
 }
 const review=input.review;
 if(!review||review.status!=="REVIEW_REQUIRED"||review.authority!=="none"||review.assignmentAuthorized!==false||review.persistenceAuthorized!==false||!hash(review.sourceFingerprint)||!Array.isArray(review.regions)||review.regions.length>64)return hold("complete workbook review required");
 const regions=review.regions.filter(r=>r.region===input.region);
 if(regions.length!==1)return hold("exact reviewed region required");
 const r=regions[0];
 if(r.status!=="REVIEW_REQUIRED"||!scopeMatch(r.scope,scope)||!["flat","week-grid","assembled"].includes(r.kind)||(r.kind==="assembled"?r.sheet!==null:!Number.isSafeInteger(r.sheet)||r.sheet<0||r.sheet>199)||!Array.isArray(r.candidates)||!r.candidates.length||r.candidates.length>5000||!Array.isArray(r.exceptions)||r.exceptions.length)return hold("invalid regional review");
 // Session identifiers from a parser are local; explicit date + session mapping to a canonical ID is mandatory.
 if(!Array.isArray(input.sessions)||!input.sessions.length||input.sessions.length>5000)return hold("reviewed session mapping required");
 const sessions=new Map(),sessionTargets=new Set(),usedSessions=new Set();
 for(const s of input.sessions){
  if(!exact(s,["date","local","stable"])||!date(s.date)||!id(s.local)||!id(s.stable))return hold("invalid session mapping");
  const k=JSON.stringify([s.date,s.local]),target=JSON.stringify([s.date,s.stable]);
  if(sessions.has(k)||sessionTargets.has(target))return hold("duplicate session mapping");
  sessions.set(k,s.stable);sessionTargets.add(target);
 }
 const candidates=new Map(),slots=new Set(),locators=new Set(),next=[];
 for(const c of r.candidates){
  const p=deps.typedDose(c.prescription),local=r.kind==="week-grid"?c.id:c.candidate;
  if(!p||typeof local!=="string"||!local.length||local.length>250||candidates.has(local))return hold("invalid candidate");
  const key=JSON.stringify([p.date,p.session]),stable=sessions.get(key);
  if(!stable)return hold("unmapped local session");
  usedSessions.add(key);
  const normalized=deps.typedDose({...p,session:stable});
  const slot=JSON.stringify([normalized.date,normalized.session,normalized.order]);
  if(slots.has(slot))return hold("duplicate canonical session slot");slots.add(slot);
  let locator;
  if(r.kind==="flat"){
   if(!Number.isSafeInteger(c.sourceRow)||c.sourceRow<1||c.sourceRow>1048576||!Array.isArray(c.raw)||!c.raw.length||c.raw.some(x=>!point(x.address)||!x.address.endsWith(String(c.sourceRow))||Number(x.address.match(/\d+$/)[0])!==c.sourceRow))return hold("missing exact flat provenance");
   locator=JSON.stringify([r.sheet,c.sourceRow,c.raw.map(x=>x.address)]);
  }else if(r.kind==="assembled"){
   // Only the fresh assembly gate constructs these reviewed source locators. Validate their shape again.
   if(typeof c.locator!=="string"||!Number.isSafeInteger(c.daySequence)||c.daySequence<1||c.daySequence>50||typeof c.region!=="string"||!["flat","week-grid"].includes(c.kind)||!Number.isSafeInteger(c.sheet)||c.sheet<0||c.sheet>199)return hold("invalid assembled provenance");
   const v=JSON.parse(c.locator);
   if(!Array.isArray(v)||v[0]!==c.sheet||!(c.kind==="flat"?v.length===3&&Number.isSafeInteger(v[1])&&v[1]>=1&&v[1]<=1048576&&Array.isArray(v[2])&&v[2].length&&v[2].every(a=>point(a)&&Number(a.match(/\d+$/)[0])===v[1]):v.length===5&&v.slice(1,4).every(point)&&Array.isArray(v[4])&&v[4].length&&v[4].every(point)))return hold("invalid assembled source locator");
   locator=c.locator;
  }else{
   const v=c.provenance;
   if(!v||![v.section,v.week,v.movement].every(point)||!Array.isArray(v.dose)||!v.dose.length||!v.dose.every(point))return hold("missing exact merged provenance");
   locator=JSON.stringify([r.sheet,v.section,v.week,v.movement,v.dose]);
  }
  if(locator.length>300||locators.has(locator))return hold("duplicate or oversized source locator");locators.add(locator);
  const candidate="candidate-"+(next.length+1);
  next.push({candidate,locator,nativeKey:null,semanticDigest:digest(normalized)});
  candidates.set(local,{candidate,local,locator,prescription:normalized,...(r.kind==="assembled"?{region:c.region,daySequence:c.daySequence}:{})});
 }
 if(usedSessions.size!==sessions.size)return hold("unused session mapping");
 // Prior mapping is supplied from the last shared canonical baseline, not current row coordinates.
 if(!Array.isArray(input.prior)||input.prior.length>5000)return hold("prior source mapping required");
 const prior=[],priorIds=new Set();
 for(const v of input.prior){
  if(!exact(v,["occurrence","locator"])||!id(v.occurrence)||priorIds.has(v.occurrence)||typeof v.locator!=="string"||!v.locator.length||v.locator.length>300||old.get(v.occurrence)?.state!=="active")return hold("invalid prior binding");
  priorIds.add(v.occurrence);
  const p=deps.typedDose(old.get(v.occurrence).prescription),a=current.get(v.occurrence);
  prior.push({...v,nativeKey:null,semanticDigest:digest(p),protected:locks.has(v.occurrence)||p.date<input.editableFrom||a?.prescription?.date<input.editableFrom});
 }
 // Unbound base rows (e.g. app-created) stay untouched and cannot be linked by source inference.
 const occurrenceInput={...scope,baseRevision:String(base.revision),baseFingerprint:input.baseFingerprint,nextFingerprint:review.sourceFingerprint,prior,next};
 const preview=deps.batchOccurrenceReview(occurrenceInput,null,deps.occurrenceReview);
 if(preview.status!=="REVIEW_REQUIRED")return hold("occurrence review held");
 const candidateList=[...candidates.values()];
 const challenge=JSON.stringify(["bfit-source-revision-v1",preview.challenge,scope,input.region,r.kind,r.sheet,base.revision,app.revision,input.editableFrom,[...locks].sort(),[...base.rows].sort(sort),[...app.rows].sort(sort),candidateList,input.sessions]);
 const common={status:"REVIEW_REQUIRED",authority:"none",challenge,identity:preview,candidates:candidateList,draft:null,assignmentAuthorized:false,writeAuthorized:false};
 if(approval===null)return common;
 if(!exact(approval,["challenge","confirm","individual","keepMissing","newIds","mergeReview"])||approval.challenge!==challenge||!Array.isArray(approval.keepMissing)||!Array.isArray(approval.newIds))return hold("stale or incomplete source review");
 const linked=deps.batchOccurrenceReview(occurrenceInput,{challenge:preview.challenge,confirm:approval.confirm,individual:approval.individual},deps.occurrenceReview);
 if(linked.status!=="REVIEWED_DRAFT_ONLY")return hold("identity review held");
 const missing=linked.missing.map(x=>x.occurrence).sort();
 if(!eq([...approval.keepMissing].sort(),missing)||linked.bindings.some(x=>x.action==="defer"))return {...common,identity:linked,reason:"resolve all deferred or missing rows; absence cannot delete"};
 const allocations=new Map(),allocated=new Set();
 for(const v of approval.newIds){
  if(!exact(v,["candidate","id"])||!id(v.id)||old.has(v.id)||current.has(v.id)||allocated.has(v.id)||allocations.has(v.candidate))return hold("invalid or colliding fixture new ID");
  allocations.set(v.candidate,v.id);allocated.add(v.id);
 }
 const fresh=linked.bindings.filter(x=>x.action==="new");
 if(fresh.length!==allocations.size||fresh.some(x=>!allocations.has(x.candidate)))return hold("explicit fixture ID mapping required for new rows");
 const byCandidate=new Map(candidateList.map(x=>[x.candidate,x])),sheetRows=new Map(base.rows.map(x=>[x.id,x])),bindings=[];
 for(const b of linked.bindings){
  const p=byCandidate.get(b.candidate),k=b.action==="new"?allocations.get(b.candidate):b.occurrence;
  sheetRows.set(k,{id:k,state:"active",prescription:p.prescription});
  bindings.push({id:k,locator:p.locator,candidate:b.candidate,disposition:b.disposition});
 }
 const sheet={scope:{...scope},revision:base.revision+1,baseRevision:base.revision,rows:[...sheetRows.values()].sort(sort)};
 const merge=deps.typedPlanMerge({scope,base,app,sheet,editableFrom:input.editableFrom,locks:input.locks,review:approval.mergeReview},deps.roundtripMerge);
 // Reviewed source binding is not committed baseline: protected/conflicting records may retain app values.
 return {...common,status:merge.status==="REVIEW_REQUIRED"?"REVIEW_REQUIRED":"HOLD",identity:linked,bindings,sheet,merge,draft:merge.draft??null,actualHistoryChanged:false};
 }catch{return hold("invalid source revision or unsupported canonical proposal");}
}
function sourceRevisionTests(deps){
 const scope={tenant:"fixture-org",program:"fixture-plan",lineage:"fixture-lineage"};
 const p=(order,exercise="Squat",dose=5)=>({date:"2027-01-10",session:"fixture-am",order,role:"main",exercise,kind:"sets-reps",sets:[3,3],dose:[dose,dose],sideBasis:"total",load:null,notes:""});
 const a={id:"fixture-a",state:"active",prescription:p(1)},b={id:"fixture-b",state:"active",prescription:p(2,"Press")};
 const row=(n,p)=>({candidate:"row-"+n,sourceRow:n,raw:[{address:"A"+n},{address:"B"+n}],prescription:{...p,session:"fixture-session-1"}});
 const state=(rows,revision=1)=>({scope,revision,baseRevision:1,rows});
 const f=()=>({scope,baseFingerprint:"a".repeat(64),base:state([a,b]),app:state([a,b],2),prior:[{occurrence:a.id,locator:'[0,2,["A2","B2"]]'}, {occurrence:b.id,locator:'[0,3,["A3","B3"]]'}],region:"flat",review:{status:"REVIEW_REQUIRED",authority:"none",sourceFingerprint:"b".repeat(64),assignmentAuthorized:false,persistenceAuthorized:false,regions:[{region:"flat",kind:"flat",sheet:0,scope,status:"REVIEW_REQUIRED",exceptions:[],candidates:[row(7,a.prescription),row(8,p(2,"Press",6))]}]},sessions:[{date:"2027-01-10",local:"fixture-session-1",stable:"fixture-am"}],editableFrom:"2027-01-01",locks:[]});
 const run=(x,approval=null)=>sourceRevisionPreview(x,approval,deps);
 const choice=(candidate,action,occurrence=null)=>({candidate,action,occurrence});
 const confirm=(x,over={})=>run(x,{challenge:run(x).challenge,confirm:["candidate-1"],individual:[choice("candidate-2","link",b.id)],keepMissing:[],newIds:[],mergeReview:null,...over});
 const cases=[
 ["moved identical prescription bulk review",()=>run(f()).identity.eligible[0].occurrence===a.id&&run(f()).identity.eligible[0].moved],
 ["changed dose requires individual linkage",()=>run(f()).identity.exceptions[0].candidate==="candidate-2"],
 ["no new identity automatically allocated",()=>run(f()).draft===null],
 ["reviewed change retains prior ID",()=>confirm(f()).draft.rows.find(r=>r.id===b.id).prescription.dose[0]===6],
 ["canonical stable session retained",()=>confirm(f()).draft.rows.every(r=>r.prescription.session==="fixture-am")],
 ["source locator recorded separately",()=>confirm(f()).bindings.find(r=>r.id===a.id).locator.includes("A7")],
 ["stale source held",()=>{const x=f(),s=run(x).challenge;x.review.sourceFingerprint="c".repeat(64);return confirm(x,{challenge:s}).status==="HOLD"}],
 ["app edit invalidates review even same version",()=>{const x=f(),s=run(x).challenge;x.app.rows=[a,{...b,prescription:p(2,"Press",7)}];return confirm(x,{challenge:s}).status==="HOLD"}],
 ["concurrent app edit held by merge",()=>{const x=f();x.app.rows=[a,{...b,prescription:p(2,"Press",7)}];return confirm(x).merge.draft===null}],
 ["protected edit cannot silently replace history",()=>{const x=f();x.locks=[{id:b.id,reason:"completed"}];const r=confirm(x);return r.merge.conflicts[0].reason==="completed"&&r.draft===null}],
 ["protected conflict explicitly keep app",()=>{const x=f();x.locks=[{id:b.id,reason:"pending-offline"}];const m=confirm(x).merge;return confirm(x,{mergeReview:{snapshot:m.snapshot,choices:[{id:b.id,choice:"app"}]}}).draft.rows[1].prescription.dose[0]===5}],
 ["protected sheet replacement held",()=>{const x=f();x.locks=[{id:b.id,reason:"started"}];const m=confirm(x).merge;return confirm(x,{mergeReview:{snapshot:m.snapshot,choices:[{id:b.id,choice:"sheet"}]}}).draft===null}],
 ["missing row not deleted",()=>{const x=f();x.review.regions[0].candidates.pop();return confirm(x,{individual:[]}).draft===null&&confirm(x,{individual:[],keepMissing:[b.id]}).draft.rows.length===2}],
 ["new row requires explicit unique ID",()=>{const x=f();x.review.regions[0].candidates.push(row(9,p(3,"Row")));return confirm(x,{individual:[choice("candidate-2","link",b.id),choice("candidate-3","new")]}).status==="HOLD"}],
 ["new row and prior identity coexist",()=>{const x=f();x.review.regions[0].candidates.push(row(9,p(3,"Row")));return confirm(x,{individual:[choice("candidate-2","link",b.id),choice("candidate-3","new")],newIds:[{candidate:"candidate-3",id:"fixture-c"}]}).draft.rows.length===3}],
 ["new row ID collision held",()=>{const x=f();x.review.regions[0].candidates.push(row(9,p(3,"Row")));return confirm(x,{individual:[choice("candidate-2","link",b.id),choice("candidate-3","new")],newIds:[{candidate:"candidate-3",id:a.id}]}).status==="HOLD"}],
 ["order change not bulk eligible",()=>{const x=f();x.review.regions[0].candidates=[row(7,p(2)),row(8,p(1,"Press"))];return run(x).identity.eligible.length===0}],
 ["unbound app-only row preserved",()=>{const x=f();x.app.rows.push({id:"fixture-c",state:"active",prescription:p(3,"Row")});return confirm(x).draft.rows.length===3}],
 ["unmapped session rejected",()=>{const x=f();x.sessions=[];return run(x).status==="HOLD"}],
 ["foreign scope rejected",()=>{const x=f();x.review.regions[0].scope={...scope,program:"fixture-other"};return run(x).status==="HOLD"}],
 ["held workbook rejected",()=>{const x=f();x.review.status="HOLD";return run(x).status==="HOLD"}],
 ["duplicate source locator rejected",()=>{const x=f();x.review.regions[0].candidates[1]={...row(7,p(2,"Press",6)),candidate:"other"};return run(x).status==="HOLD"}],
 ["deferred candidate cannot produce draft",()=>confirm(f(),{individual:[choice("candidate-2","defer")]}).draft===null],
 ["no writes or history mutation",()=>{const x=confirm(f());return x.authority==="none"&&!x.assignmentAuthorized&&!x.writeAuthorized&&!x.actualHistoryChanged}],
 ["assembled locator and day sequence retained",()=>{const x=f(),r=x.review.regions[0];r.kind="assembled";r.sheet=null;r.candidates=r.candidates.map(c=>({candidate:c.candidate,kind:"flat",region:"strength",sheet:0,daySequence:1,locator:JSON.stringify([0,c.sourceRow,c.raw.map(x=>x.address)]),prescription:c.prescription}));return confirm(x).draft.rows.length===2&&run(x).candidates[0].daySequence===1}],
 ["assembled locator mismatch held",()=>{const x=f(),r=x.review.regions[0];r.kind="assembled";r.sheet=null;r.candidates=r.candidates.map(c=>({candidate:c.candidate,kind:"flat",region:"strength",sheet:1,daySequence:1,locator:JSON.stringify([0,c.sourceRow,c.raw.map(x=>x.address)]),prescription:c.prescription}));return run(x).status==="HOLD"}],
 ["input immutable",()=>{const x=f(),s=JSON.stringify(x);confirm(x);return JSON.stringify(x)===s}]
 ];return cases.map(([name,fn])=>{try{return {name,pass:!!fn()}}catch(e){return {name,pass:false,error:String(e)}}});
}
export {sourceRevisionPreview,sourceRevisionTests};
