// Server-side synthetic practice orchestration. Progress is NOT attendance or performance.
// Full accepted journal and current role context must come from trusted storage.
function practiceFlow(input,context){
 const hold=()=>({status:"HOLD",authority:"none",writeAuthorized:false,view:null,internal:null});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const label=x=>typeof x==="string"&&x.trim().length>0&&x.length<=120&&!/[\u0000-\u001f\u007f]/.test(x);
 const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
 const ids=(a,max)=>Array.isArray(a)&&a.length<=max&&new Set(a).size===a.length&&a.every(id);
 const day=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 try{
 if(!exact(input,["plan","revision","accepted","request"])||!int(input.revision,0,2000)||!Array.isArray(input.accepted)||input.accepted.length!==input.revision)return hold();
 const p=input.plan;
 if(!exact(p,["tenant","session","date","mode","resources","groups","shared"])||![p.tenant,p.session].every(id)||!day(p.date)||!["practice","testing","quick"].includes(p.mode)||!Array.isArray(p.resources)||p.resources.length>40||!Array.isArray(p.groups)||!p.groups.length||p.groups.length>40||!Array.isArray(p.shared)||p.shared.length>40)return hold();
 const resources=new Map(),groups=new Map(),athletes=new Set(),phaseIds=new Set();
 for(const r of p.resources){
  if(!exact(r,["id","label","capacity"])||!id(r.id)||!label(r.label)||!int(r.capacity,1,40)||resources.has(r.id))return hold();resources.set(r.id,r);
 }
 function phases(list){
  if(!Array.isArray(list)||list.length>40)throw Error();
  for(const b of list){
   if(!exact(b,["id","label","resource"])||!id(b.id)||phaseIds.has(b.id)||!label(b.label)||!(b.resource===null||resources.has(b.resource)))throw Error();phaseIds.add(b.id);
  }
 }
 for(const g of p.groups){
  if(!exact(g,["id","label","athletes","blocks"])||!id(g.id)||groups.has(g.id)||!label(g.label)||!ids(g.athletes,100)||!g.athletes.length||!Array.isArray(g.blocks)||!g.blocks.length)return hold();
  for(const a of g.athletes){if(athletes.has(a))return hold();athletes.add(a);}
  if(athletes.size>100)return hold();
  phases(g.blocks);groups.set(g.id,{g,index:0,active:false});
 }
 phases(p.shared);
 if(phaseIds.size>200)return hold();
 if(!exact(context,["tenant","session","actor","role","groups","active","asOf","from","through"])||context.tenant!==p.tenant||context.session!==p.session||!id(context.actor)||!["head","group"].includes(context.role)||!ids(context.groups,40)||context.groups.some(g=>!groups.has(g))||context.active!==true||!day(context.asOf)||context.asOf<p.date||!day(context.from)||context.asOf<context.from||!(context.through===null||day(context.through)&&context.through>=context.asOf&&context.through>=context.from))return hold();
 if(context.role==="head"?context.groups.length!==0:!context.groups.length)return hold();
 const head=context.role==="head",can=g=>head||context.groups.includes(g);
 const shared={index:0,active:false},history=[],receipts=new Map(),occupancy=new Map(),substitutions=new Map(),replacementResults=new Map();
 const validReplacement=s=>exact(s,['label','resource','reason'])||exact(s,['label','resource','reason','work'])&&exact(s.work,['exercise','metric','target'])&&label(s.work.exercise)&&['reps','seconds'].includes(s.work.metric)&&int(s.work.target,1,86400);
 const resultKey=(block,athlete)=>block+'|'+athlete;
 const hasResults=block=>[...replacementResults.values()].some(r=>r.block===block);
 const effective=b=>{const s=substitutions.get(b.id);return s?{id:b.id,label:s.label,resource:s.resource}:b;};
 const ready=()=>[...groups.values()].every(v=>v.index===v.g.blocks.length&&!v.active);
 function apply(r,actor,check){
  if(r?.action==='replacement-record'){
   if(!exact(r,['id','base','action','group','block','athlete','previous','state','value'])||!id(r.id)||receipts.has(r.id)||r.base!==history.length||check&&!head||!id(r.athlete)||!(r.group==='shared'||groups.has(r.group)))throw Error();
   const state=r.group==='shared'?shared:groups.get(r.group),list=r.group==='shared'?p.shared:state.g.blocks,s=substitutions.get(r.block),members=r.group==='shared'?[...athletes]:state.g.athletes;
   if(!state.active||list[state.index]?.id!==r.block||!s?.work||!members.includes(r.athlete)||!['recorded','not-performed'].includes(r.state)||!(r.state==='recorded'?int(r.value,0,86400):r.value===null))throw Error();
   const key=resultKey(r.block,r.athlete),old=replacementResults.get(key);if(r.previous!==(old?.head??null))throw Error();
   replacementResults.set(key,{block:r.block,athlete:r.athlete,head:r.id,state:r.state,value:r.value,actor,work:s.work,replacement:s.label});
   const item={actor,request:r};history.push(item);receipts.set(r.id,item);return;
  }
  if(r?.action==='replace-batch'){
   if(!exact(r,['id','base','action','changes','confirmDrained'])||!id(r.id)||receipts.has(r.id)||r.base!==history.length||r.confirmDrained!==true||!Array.isArray(r.changes)||!r.changes.length||r.changes.length>40||check&&!head)throw Error();
   const seen=new Set();
   for(const c of r.changes){
    if(!exact(c,['group','block','interrupt','replacement'])||!(c.group==='shared'||groups.has(c.group))||!id(c.block)||typeof c.interrupt!=='boolean'||seen.has(c.block))throw Error();seen.add(c.block);
    const state=c.group==='shared'?shared:groups.get(c.group),list=c.group==='shared'?p.shared:state.g.blocks,idx=list.findIndex(b=>b.id===c.block),s=c.replacement;
    if(idx<state.index||!validReplacement(s)||hasResults(c.block)||!label(s.label)||!label(s.reason)||!(s.resource===null||resources.has(s.resource)))throw Error();
    const active=idx===state.index&&state.active;
    if(c.interrupt!==active)throw Error();
    if(active){const old=effective(list[idx]);if(old.resource!==null){const n=occupancy.get(old.resource)??0;if(n<=0)throw Error();occupancy.set(old.resource,n-1);}state.active=false;}
    substitutions.set(c.block,{block:c.block,originalLabel:list[idx].label,label:s.label,resource:s.resource,reason:s.reason,interrupted:active||substitutions.get(c.block)?.interrupted===true,...(s.work?{work:s.work}:{})});
   }
   const item={actor,request:r};history.push(item);receipts.set(r.id,item);return;
  }
  if(!exact(r,r?.action==="substitute"?["id","base","group","block","action","replacement"]:["id","base","group","block","action"])||!id(r.id)||receipts.has(r.id)||r.base!==history.length||!(r.group==="shared"||groups.has(r.group))||!id(r.block)||!["start","finish","substitute"].includes(r.action))throw Error();
  if(check&&(r.group==="shared"?!head:!can(r.group)))throw Error();
  const state=r.group==="shared"?shared:groups.get(r.group),list=r.group==="shared"?p.shared:state.g.blocks;
  if(r.action==="substitute"){
   const idx=list.findIndex(b=>b.id===r.block),s=r.replacement;
   if(check&&!head||idx<state.index||idx===state.index&&state.active||!validReplacement(s)||hasResults(r.block)||!label(s.label)||!label(s.reason)||!(s.resource===null||resources.has(s.resource)))throw Error();
   substitutions.set(r.block,{block:r.block,originalLabel:list[idx].label,label:s.label,resource:s.resource,reason:s.reason,...(s.work?{work:s.work}:{})});
   const item={actor,request:r};history.push(item);receipts.set(r.id,item);return;
  }
  if(r.group==="shared"&&!ready())throw Error();
  const b=list[state.index]&&effective(list[state.index]);
  if(!b||b.id!==r.block)throw Error();
  if(r.action==="start"){
   if(state.active)throw Error();
   if(b.resource!==null){
    const n=occupancy.get(b.resource)??0;
    if(n>=resources.get(b.resource).capacity)throw Error();
    occupancy.set(b.resource,n+1);
   }
   state.active=true;
  }else{
   if(!state.active)throw Error();
   if(b.resource!==null){const n=occupancy.get(b.resource)??0;if(n<=0)throw Error();occupancy.set(b.resource,n-1);}
   state.active=false;state.index++;
  }
  const item={actor,request:r};history.push(item);receipts.set(r.id,item);
 }
 for(const e of input.accepted){if(!exact(e,["actor","request"])||!id(e.actor))return hold();apply(e.request,e.actor,false);}
 let retry=false;
 if(input.request!==null){
  const r=input.request,old=receipts.get(r?.id);
  if(old){
   if(old.actor!==context.actor||!eq(old.request,r)||(["substitute","replace-batch","replacement-record"].includes(r.action)?!head:r.group==="shared"?!head:!can(r.group)))return hold();retry=true;
  }else{if(history.length>=2000)return hold();apply(r,context.actor,true);}
 }
 const present=(list,state)=>({state:state.index===list.length?"ready":state.active?"active":"waiting",current:list[state.index]?effective(list[state.index]):null,next:list[state.index+1]?effective(list[state.index+1]):null,finishedBlocks:state.index,totalBlocks:list.length});
 const groupViews=[...groups.values()].filter(v=>can(v.g.id)).map(v=>({id:v.g.id,label:v.g.label,athletes:v.g.athletes, ...present(v.g.blocks,v)}));
 // No unrelated roster, raw journal, global resource occupancy or shared state in a group view.
 const visibleBlocks=new Set([...groups.values()].filter(v=>can(v.g.id)).flatMap(v=>v.g.blocks.map(b=>b.id)).concat(head?p.shared.map(b=>b.id):[]));
 const plannedReplacements=[...substitutions.values()].filter(s=>s.work&&visibleBlocks.has(s.block)).flatMap(s=>{const g=[...groups.values()].find(v=>v.g.blocks.some(b=>b.id===s.block));return (g?g.g.athletes:[...athletes]).map(athlete=>replacementResults.get(resultKey(s.block,athlete))??{block:s.block,athlete,head:null,state:null,value:null,actor:null,work:s.work,replacement:s.label});});
 const view={mode:p.mode,replacementResults:plannedReplacements,substitutions:[...substitutions.values()].filter(s=>visibleBlocks.has(s.block)),groups:groupViews,shared:head?{...present(p.shared,shared),groupsReady:ready(),canStart:ready()&&!shared.active&&shared.index<p.shared.length}:null,ended:head?ready()&&shared.index===p.shared.length&&!shared.active:null,attendanceChanged:false,performanceChanged:false};
 // internal is for persistence only; server route must never serialize it to clients.
 return {status:"REVIEWED_DRAFT_ONLY",authority:"none",revision:history.length,retry,view,internal:{plan:p,accepted:history},writeAuthorized:false};
 }catch{return hold();}
}
function practiceFlowTests(){
 const tenant="fixture-org",session="fixture-practice",date="2027-02-01",throws="fixture-throws",runs="fixture-runs",room="fixture-room";
 const block=(name,resource=null)=>({id:"fixture-"+name,label:name,resource});
 const f=()=>({input:{plan:{tenant,session,date,mode:"practice",resources:[{id:room,label:"Weight room",capacity:1}],groups:[{id:throws,label:"Throws",athletes:["fixture-a"],blocks:[block("throws-weights",room),block("throws-skill")]},{id:runs,label:"Runners",athletes:["fixture-b"],blocks:[block("run-skill"),block("run-weights",room)]}],shared:[block("core"),block("mobility")]},revision:0,accepted:[],request:null},context:{tenant,session,actor:"fixture-head",role:"head",groups:[],active:true,asOf:date,from:date,through:null}});
 const run=x=>practiceFlow(x.input,x.context);
 const req=(i,base,group,b,action)=>({id:"fixture-request-"+i,base,group,block:"fixture-"+b,action});
 const apply=(x,group,b,action)=>{x.input.request=req(x.input.revision+1,x.input.revision,group,b,action);const r=run(x);if(r.status!=="REVIEWED_DRAFT_ONLY")throw Error("held");x.input.accepted=r.internal.accepted;x.input.revision=r.revision;x.input.request=null;return r;};
 const startBoth=x=>{apply(x,throws,"throws-weights","start");apply(x,runs,"run-skill","start");};
 const finishGroups=x=>{startBoth(x);apply(x,throws,"throws-weights","finish");apply(x,throws,"throws-skill","start");apply(x,runs,"run-skill","finish");apply(x,runs,"run-weights","start");apply(x,throws,"throws-skill","finish");return apply(x,runs,"run-weights","finish");};
 const cases=[
 ["initial schedule waits for explicit start",()=>run(f()).view.groups.every(g=>g.state==="waiting")],
 ["opposite group activities start independently",()=>{const x=f();startBoth(x);return run(x).view.groups.every(g=>g.state==="active")}],
 ["early runner finish cannot overbook weight room",()=>{const x=f();startBoth(x);apply(x,runs,"run-skill","finish");x.input.request=req(4,3,runs,"run-weights","start");return run(x).status==="HOLD"}],
 ["weight room released on explicit finish",()=>{const x=f();startBoth(x);apply(x,runs,"run-skill","finish");apply(x,throws,"throws-weights","finish");return apply(x,runs,"run-weights","start").view.groups[1].state==="active"}],
 ["configured capacity allows concurrent use",()=>{const x=f();x.input.plan.resources[0].capacity=2;startBoth(x);apply(x,runs,"run-skill","finish");return apply(x,runs,"run-weights","start").view.groups[1].state==="active"}],
 ["core waits for all groups",()=>{const x=f();startBoth(x);x.input.request=req(3,2,"shared","core","start");return run(x).status==="HOLD"}],
 ["both groups ready unlock core",()=>{const x=f();return finishGroups(x).view.shared.canStart}],
 ["core then mobility then ended",()=>{const x=f();finishGroups(x);apply(x,"shared","core","start");apply(x,"shared","core","finish");apply(x,"shared","mobility","start");const r=apply(x,"shared","mobility","finish");return r.view.ended&&!r.view.performanceChanged&&!r.view.attendanceChanged}],
 ["cannot skip directly to mobility",()=>{const x=f();finishGroups(x);x.input.request=req(9,8,"shared","mobility","start");return run(x).status==="HOLD"}],
 ["cannot finish unstarted phase",()=>{const x=f();x.input.request=req(1,0,throws,"throws-weights","finish");return run(x).status==="HOLD"}],
 ["group staff sees assigned group only",()=>{const x=f();x.context.role="group";x.context.groups=[throws];const r=run(x);return r.view.groups.length===1&&r.view.groups[0].id===throws&&r.view.shared===null&&!JSON.stringify(r.view).includes("fixture-b")}],
 ["group staff starts own phase",()=>{const x=f();x.context.role="group";x.context.groups=[throws];return apply(x,throws,"throws-weights","start").view.groups[0].state==="active"}],
 ["group staff cannot change another group",()=>{const x=f();x.context.role="group";x.context.groups=[throws];x.input.request=req(1,0,runs,"run-skill","start");return run(x).status==="HOLD"}],
 ["group staff cannot start shared core",()=>{const x=f();finishGroups(x);x.context.role="group";x.context.groups=[throws];x.input.request=req(9,8,"shared","core","start");return run(x).status==="HOLD"}],
 ["revoked context blocks even reads",()=>{const x=f();x.context.active=false;return run(x).status==="HOLD"}],
 ["expired grant blocks view",()=>{const x=f();x.context.asOf="2027-02-02";x.context.through=date;return run(x).status==="HOLD"}],
 ["exact retry no repeated transition",()=>{const x=f();apply(x,throws,"throws-weights","start");x.input.request=req(1,0,throws,"throws-weights","start");const r=run(x);return r.retry&&r.revision===1}],
 ["stale command held",()=>{const x=f();apply(x,throws,"throws-weights","start");x.input.request=req(2,0,runs,"run-skill","start");return run(x).status==="HOLD"}],
 ["retry by different actor held",()=>{const x=f();apply(x,throws,"throws-weights","start");x.context.actor="fixture-other";x.input.request=req(1,0,throws,"throws-weights","start");return run(x).status==="HOLD"}],
 ["overlapping athletes held in initial pilot",()=>{const x=f();x.input.plan.groups[1].athletes.push("fixture-a");return run(x).status==="HOLD"}],
 ["duplicate phase identity held",()=>{const x=f();x.input.plan.shared[0].id=x.input.plan.groups[0].blocks[0].id;return run(x).status==="HOLD"}],
 ["testing four independent stations",()=>{const x=f();x.input.plan.mode="testing";x.input.plan.shared=[];x.input.plan.groups=[["jump","fixture-a"],["sprint","fixture-b"],["distance","fixture-c"],["throws","fixture-d"]].map(([g,a])=>({id:"fixture-"+g,label:g,athletes:[a],blocks:[block(g+"-test")]}));for(const g of x.input.plan.groups)apply(x,g.id,g.label+"-test","start");return run(x).view.groups.length===4&&run(x).view.groups.every(g=>g.state==="active")}],
 ["quick single group no shared stages",()=>{const x=f();x.input.plan.mode="quick";x.input.plan.groups=x.input.plan.groups.slice(0,1);x.input.plan.groups[0].blocks=x.input.plan.groups[0].blocks.slice(0,1);x.input.plan.shared=[];apply(x,throws,"throws-weights","start");return apply(x,throws,"throws-weights","finish").view.ended}],
 ["no fabricated results or write authority",()=>{const x=f(),before=JSON.stringify(x),r=run(x);return JSON.stringify(x)===before&&!r.writeAuthorized&&!r.view.performanceChanged}]
 ];
 return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {practiceFlow,practiceFlowTests};
