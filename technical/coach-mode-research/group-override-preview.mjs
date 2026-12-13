// Research only: shared group plan version + independent per-subject prescription snapshots.
// Caller-provided scope, protection, and choices are NOT authenticated. No actuals, assignment, or persistence.
function groupOverridePreview(input,typedDose){
 const hold=reason=>({status:"HOLD",reason,authority:"none",draft:null,assignmentAuthorized:false,writeAuthorized:false});
 const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,70}$/.test(x);
 const ver=x=>Number.isSafeInteger(x)&&x>=1&&x<=1000000;
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const order=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;
 const slots=rows=>{const keys=rows.filter(x=>x.prescription!==null).map(x=>JSON.stringify([x.prescription.date,x.prescription.session,x.prescription.order]));return new Set(keys).size===keys.length;};
 try{
 if(!exact(input,["tenant","group","subject","plan","base","next","current","editableFrom","review"])||![input.tenant,input.group,input.subject,input.plan].every(id)||!date(input.editableFrom))return hold("invalid fixture scope");
 function version(v){
  if(!exact(v,["tenant","group","plan","revision","rows"])||v.tenant!==input.tenant||v.group!==input.group||v.plan!==input.plan||!ver(v.revision)||!Array.isArray(v.rows)||v.rows.length>3000)throw Error("version");
  const rows=new Map();
  for(const r of v.rows){
   if(!exact(r,["id","state","prescription"])||!id(r.id)||rows.has(r.id)||!["active","deleted"].includes(r.state))throw Error("row");
   const p=r.state==="active"?typedDose(r.prescription):null;
   if(r.state==="active"?!p:r.prescription!==null)throw Error("prescription");
   rows.set(r.id,{id:r.id,state:r.state,prescription:p});
  }
  if(!slots([...rows.values()]))throw Error("duplicate slot");
  return rows;
 }
 const base=version(input.base),next=version(input.next);
 if(input.next.revision<input.base.revision)return hold("revision regression");
 if(input.next.revision===input.base.revision&&!eq([...base.values()].sort(order),[...next.values()].sort(order)))return hold("changed immutable group revision");
 for(const [k,b] of base){if(!next.has(k))return hold("missing group row is not deletion");if(b.state==="deleted"&&next.get(k).state!=="deleted")return hold("deleted group identity reused");}
 for(const [k,n] of next)if(!base.has(k)&&n.state==="deleted")return hold("unknown deletion");
 const c=input.current;
 if(!exact(c,["tenant","group","subject","plan","baseRevision","assignmentRevision","rows"])||c.tenant!==input.tenant||c.group!==input.group||c.subject!==input.subject||c.plan!==input.plan||c.baseRevision!==input.base.revision||!ver(c.assignmentRevision)||!Array.isArray(c.rows)||c.rows.length>3000)return hold("assignment scope or base revision mismatch");
 const current=new Map();
 for(const r of c.rows){
  if(!exact(r,["id","mode","prescription","protection"])||!id(r.id)||current.has(r.id)||!base.has(r.id)||!["inherit","override","omit","retained"].includes(r.mode)||![null,"started","completed","pending-offline"].includes(r.protection))return hold("invalid individual row");
  const b=base.get(r.id);
  const p=r.prescription===null?null:typedDose(r.prescription);
  if(r.prescription!==null&&!p)return hold("unsupported individual prescription");
  if(r.mode==="inherit"&&!eq(p,b.prescription)||r.mode==="override"&&!p||r.mode==="omit"&&p!==null||r.mode==="retained"&&(!p||!r.protection)||r.protection!==null&&!p)return hold("inconsistent individual snapshot");
  current.set(r.id,{id:r.id,mode:r.mode,prescription:p,protection:r.protection});
 }
 if([...base.keys()].some(k=>!current.has(k))||!slots([...current.values()]))return hold("incomplete or colliding current assignment");
 const snapshot=JSON.stringify([input.tenant,input.group,input.subject,input.plan,input.base.revision,input.next.revision,c.assignmentRevision,input.editableFrom,[...base.values()].sort(order),[...next.values()].sort(order),[...current.values()].sort(order)]);
 const choices=new Map();
 if(input.review!==null){
  if(!exact(input.review,["snapshot","choices"])||input.review.snapshot!==snapshot||!Array.isArray(input.review.choices)||input.review.choices.length>3000)return hold("stale review");
  for(const x of input.review.choices){
   if(!exact(x,["id","choice"])||!id(x.id)||choices.has(x.id)||!["keep-individual","use-group"].includes(x.choice))return hold("invalid review choice");
   choices.set(x.id,x.choice);
  }
 }
 const rows=[],changes=[],conflicts=[],used=new Set();
 for(const [k,n] of [...next].sort(([a],[b])=>a<b?-1:a>b?1:0)){
  const b=base.get(k),a=current.get(k);
  const past=[b?.prescription,a?.prescription,n.prescription].some(p=>p&&p.date<input.editableFrom);
  const changed=!b||!eq(b,n);
  let result=a??{id:k,mode:"inherit",prescription:n.prescription,protection:null},kind="unchanged";
  let allowed=null,reason=null;
  if(!a){
   if(past){allowed=["keep-individual"];reason="new-past-row";result={id:k,mode:"omit",prescription:null,protection:null};}
   else kind="new-inherited";
  }else if(changed){
   if(a.protection||past){
    if(!eq(a.prescription,n.prescription)){allowed=["keep-individual"];reason=a.protection??"past";kind="protected-retained";}
   }else if(a.mode==="override"||a.mode==="omit"||a.mode==="retained"){
    if(!eq(a.prescription,n.prescription)){allowed=["keep-individual","use-group"];reason="individual-change";kind="individual-conflict";}
   }else{result={id:k,mode:"inherit",prescription:n.prescription,protection:null};kind="group-update";}
  }
  if(allowed){
   conflicts.push({id:k,reason,allowed,previous:a??null,newGroup:n.prescription});
   if(choices.has(k)){
    const choice=choices.get(k);if(!allowed.includes(choice))return hold("protected or invalid choice");
    used.add(k);
    if(choice==="use-group")result={id:k,mode:"inherit",prescription:n.prescription,protection:null};
    else if(result.prescription!==null&&result.mode==="inherit"&&!eq(result.prescription,n.prescription)){
     // Past-only retention is marked distinctly even without activity status.
     result={...result,mode:result.protection?"retained":"override"};
    }
    kind=choice;
   }
  }
  rows.push(result);changes.push({id:k,kind,changesIndividual:!a||!eq(a,result)});
 }
 if(used.size!==choices.size)return hold("choice does not match current conflict");
 const unresolved=conflicts.filter(x=>!used.has(x.id)).map(x=>x.id);
 if(!unresolved.length&&!slots(rows))return hold("resolved prescriptions collide in a session slot");
 // Draft is still pinned to reviewed group revision. Never edits actual observation or original assignment.
 return {status:"REVIEW_REQUIRED",authority:"none",snapshot,changes,conflicts,unresolved,draft:unresolved.length?null:{tenant:input.tenant,group:input.group,subject:input.subject,plan:input.plan,baseRevision:input.next.revision,assignmentRevision:c.assignmentRevision,rows},actualHistoryChanged:false,assignmentAuthorized:false,writeAuthorized:false};
 }catch{return hold("invalid group version or individual prescription");}
}
function groupOverrideTests(typedDose){
 const scope={tenant:"fixture-org",group:"fixture-sprint",plan:"fixture-plan"};
 const p=(order,extra={})=>({date:"2027-01-10",session:"fixture-am",order,role:"main",exercise:"Squat",kind:"sets-reps",sets:[3,3],dose:[5,5],sideBasis:"total",load:{range:[100,100],unit:"lb",basis:"combined"},notes:"",...extra});
 const a={id:"fixture-a",state:"active",prescription:p(1)},b={id:"fixture-b",state:"active",prescription:p(2)};
 const patch=(row,extra)=>({...row,prescription:{...row.prescription,...extra}});
 const version=(rows,revision)=>({...scope,revision,rows});
 const individual=(row,mode="inherit",extra={},protection=null)=>({id:row.id,mode,prescription:row.prescription===null?null:{...row.prescription,...extra},protection});
 const f=()=>({...scope,subject:"fixture-person",base:version([a,b],1),next:version([patch(a,{dose:[6,6]}),patch(b,{sets:[4,4]})],2),current:{...scope,subject:"fixture-person",baseRevision:1,assignmentRevision:1,rows:[individual(a),individual(b,"override",{load:{range:[80,80],unit:"lb",basis:"combined"}})]},editableFrom:"2027-01-01",review:null});
 const run=x=>groupOverridePreview(x,typedDose);
 const resolve=(x,choices)=>run({...x,review:{snapshot:run(x).snapshot,choices}});
 const choose=(id,choice)=>({id,choice});
 const tests=[
 ["shared dose update proposed",()=>run(f()).changes[0].kind==="group-update"],
 ["individual override not hybridized",()=>run(f()).conflicts[0].reason==="individual-change"&&run(f()).draft===null],
 ["keep athlete load and original whole dose",()=>{const r=resolve(f(),[choose(b.id,"keep-individual")]);return r.draft.rows[1].prescription.load.range[0]===80&&r.draft.rows[1].prescription.sets[0]===3&&r.draft.rows[0].prescription.dose[0]===6}],
 ["explicit use group replaces whole override",()=>resolve(f(),[choose(b.id,"use-group")]).draft.rows[1].prescription.load.range[0]===100],
 ["completed group row cannot change",()=>{const x=f();x.current.rows[0].protection="completed";return resolve(x,[choose(a.id,"use-group"),choose(b.id,"keep-individual")]).status==="HOLD"}],
 ["completed snapshot retained",()=>{const x=f();x.current.rows[0].protection="completed";return resolve(x,[choose(a.id,"keep-individual"),choose(b.id,"keep-individual")]).draft.rows[0].prescription.dose[0]===5}],
 ["started and pending offline protected",()=>["started","pending-offline"].every(v=>{const x=f();x.current.rows[0].protection=v;return run(x).conflicts[0].allowed.length===1})],
 ["past date protected",()=>{const x=f();x.editableFrom="2027-01-11";return run(x).conflicts.every(c=>c.allowed.length===1)}],
 ["missing group row not deletion",()=>{const x=f();x.next.rows.pop();return run(x).status==="HOLD"}],
 ["explicit future group deletion",()=>{const x=f();x.next.rows[0]={id:a.id,state:"deleted",prescription:null};return resolve(x,[choose(b.id,"keep-individual")]).draft.rows[0].prescription===null}],
 ["deletion of protected row held",()=>{const x=f();x.next.rows[0]={id:a.id,state:"deleted",prescription:null};x.current.rows[0].protection="completed";return run(x).conflicts[0].allowed.join()==="keep-individual"}],
 ["new future row inherited",()=>{const x=f();x.next.rows.push({id:"fixture-c",state:"active",prescription:p(3)});return resolve(x,[choose(b.id,"keep-individual")]).draft.rows.length===3}],
 ["new past row not assigned",()=>{const x=f();x.next.rows.push({id:"fixture-c",state:"active",prescription:p(3,{date:"2026-12-01"})});return resolve(x,[choose(b.id,"keep-individual"),choose("fixture-c","keep-individual")]).draft.rows[2].mode==="omit"}],
 ["individual omitted row remains omitted",()=>{const x=f();x.current.rows[1]=individual(b,"omit");x.current.rows[1].prescription=null;return resolve(x,[choose(b.id,"keep-individual")]).draft.rows[1].prescription===null}],
 ["foreign athlete rejected",()=>{const x=f();x.current.subject="fixture-other";return run(x).status==="HOLD"}],
 ["foreign group rejected",()=>{const x=f();x.next.group="fixture-other";return run(x).status==="HOLD"}],
 ["foreign tenant rejected",()=>{const x=f();x.current.tenant="fixture-other";return run(x).status==="HOLD"}],
 ["stale base revision rejected",()=>{const x=f();x.current.baseRevision=2;return run(x).status==="HOLD"}],
 ["same version mutation rejected",()=>{const x=f();x.next.revision=1;return run(x).status==="HOLD"}],
 ["incomplete assignment rejected",()=>{const x=f();x.current.rows.pop();return run(x).status==="HOLD"}],
 ["stale choice after lock change",()=>{const x=f(),s=run(x).snapshot;x.current.rows[1].protection="completed";return run({...x,review:{snapshot:s,choices:[choose(b.id,"use-group")]}}).status==="HOLD"}],
 ["duplicate choice rejected",()=>resolve(f(),[choose(b.id,"keep-individual"),choose(b.id,"use-group")]).status==="HOLD"],
 ["unrelated choice rejected",()=>resolve(f(),[choose(a.id,"use-group"),choose(b.id,"keep-individual")]).status==="HOLD"],
 ["slot collision after mixed decisions held",()=>{const x=f();x.next.rows=[patch(a,{order:2}),patch(b,{order:1})];return resolve(x,[choose(b.id,"keep-individual")]).status==="HOLD"}],
 ["actual fields rejected",()=>{const x=f();x.current.rows[0].actual=5;return run(x).status==="HOLD"}],
 ["no authority after review",()=>{const x=resolve(f(),[choose(b.id,"keep-individual")]);return x.authority==="none"&&!x.assignmentAuthorized&&!x.writeAuthorized&&!x.actualHistoryChanged}],
 ["override survives explicit group deletion and next revision",()=>{const x=f();x.next.rows[1]={id:b.id,state:"deleted",prescription:null};const first=resolve(x,[choose(b.id,"keep-individual")]);const next={...x,base:x.next,next:{...x.next,revision:3},current:first.draft,review:null};return run(next).draft.rows[1].prescription.load.range[0]===80}],
 ["protected deletion survives next revision",()=>{const x=f();x.next.rows[0]={id:a.id,state:"deleted",prescription:null};x.current.rows[0].protection="completed";const first=resolve(x,[choose(a.id,"keep-individual"),choose(b.id,"keep-individual")]);return run({...x,base:x.next,next:{...x.next,revision:3},current:first.draft,review:null}).draft.rows[0].mode==="retained"}],
 ["past-only deletion retention survives next revision",()=>{const x=f();x.editableFrom="2027-01-11";x.next.rows[0]={id:a.id,state:"deleted",prescription:null};const first=resolve(x,[choose(a.id,"keep-individual"),choose(b.id,"keep-individual")]);return run({...x,base:x.next,next:{...x.next,revision:3},current:first.draft,review:null}).draft.rows[0].prescription.dose[0]===5}],
 ["input not mutated",()=>{const x=f(),s=JSON.stringify(x);resolve(x,[choose(b.id,"keep-individual")]);return JSON.stringify(x)===s}]
 ];return tests.map(([name,fn])=>{try{return {name,pass:!!fn()}}catch(e){return {name,pass:false,error:String(e)}}});
}
export {groupOverridePreview,groupOverrideTests};
