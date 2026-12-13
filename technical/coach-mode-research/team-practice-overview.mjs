// Head-coach read-only orchestration + recorded performance coverage.
// Independent authorized session/flow snapshots and immutable block mapping required.
// No attendance, completion, publication, or new timing authority from a phase transition.
function teamPracticeOverview(input,contexts,deps){
 const hold=()=>({status:"HOLD",authority:"none",view:null,writeAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 try{
 if(!exact(input,["flow","practice","bindings"])||!exact(contexts,["flow","practice"])||input.flow?.request!==null||input.practice?.request!==null||Object.hasOwn(contexts.practice??{},"stationStreams")||contexts.flow?.role!=="head"||contexts.flow.actor!==contexts.practice?.actor||contexts.flow.asOf!==contexts.practice.asOf||!Array.isArray(input.bindings)||input.bindings.length>40)return hold();
 const flow=deps.practiceFlow(input.flow,contexts.flow),practice=deps.livePracticeSession(input.practice,contexts.practice,deps);
 if(flow.status!=="REVIEWED_DRAFT_ONLY"||practice.status!=="REVIEWED_DRAFT_ONLY")return hold();
 const p=input.flow.plan,s=input.practice.session;
 if(p.tenant!==s.tenant||p.session!==s.id||p.date!==s.date)return hold();
 const all=p.groups.flatMap(g=>g.athletes);
 if(all.length!==s.athletes.length||all.some(a=>!s.athletes.includes(a)))return hold();
 const members=new Map(p.groups.map(g=>[g.id,new Set(g.athletes)])),blocks=new Map();
 members.set("shared",new Set(s.athletes));
 for(const g of p.groups)for(const b of g.blocks)blocks.set(b.id,g.id);
 for(const b of p.shared)blocks.set(b.id,"shared");
 const streams=new Map(s.streams.map(st=>[st.id,st])),views=new Map(practice.draft.streams.map(st=>[st.id,st.view])),bindings=new Map();
 for(const b of input.bindings){
  if(!exact(b,["stream","block"])||!id(b.stream)||!streams.has(b.stream)||!blocks.has(b.block)||bindings.has(b.stream))return hold();
  const g=blocks.get(b.block),rows=views.get(b.stream).rows;
  if(rows.some(r=>!members.get(g).has(r.athlete)))return hold();
  bindings.set(b.stream,b.block);
 }
 if(bindings.size!==streams.size)return hold();
 const fieldOwners=new Map();
 for(const st of s.streams)if(st.kind==="field")for(const slot of st.definition.slots)fieldOwners.set(slot.id,st.id);
 for(const st of s.streams)if(st.kind==="queue")for(const slot of st.definition.slots)if(bindings.get(fieldOwners.get(slot.id))!==bindings.get(st.id))return hold();
 const roster=new Map(practice.draft.roster.map(r=>[r.athlete,r.attendance]));
 const attendance=ids=>{const c={present:0,absent:0,partial:0,unknown:0};for(const a of ids)c[roster.get(a)??"unknown"]++;return c;};
 const summary=(block)=>{
  const work={timedTrials:0,finishedTrials:0,dns:0,dnf:0,unresolvedTrials:0,openTrials:0,capturedCheckpoints:0,attributedCheckpoints:0,unmatchedCaptures:0,fieldAttempts:0,recordedAttempts:0,valid:0,foul:0,unmeasured:0,completed:0,pass:0,unfinished:0,unrecordedAttempts:0},queues=[];
  let tracked=false;
  for(const [sid,bid] of bindings)if(bid===block.id){
   const st=streams.get(sid),v=views.get(sid);
   if(st.kind==="heat"){
    tracked=true;work.timedTrials+=v.rows.length;
    for(const r of v.rows){if(r.state==="finished")work.finishedTrials++;else if(r.state==="dns")work.dns++;else if(r.state==="dnf")work.dnf++;else if(r.state==="unresolved")work.unresolvedTrials++;else work.openTrials++;work.attributedCheckpoints+=r.splits.filter(x=>x.capture!==null).length;}
    work.unmatchedCaptures+=v.unmatched.length;work.capturedCheckpoints+=v.unmatched.length+v.rows.reduce((n,r)=>n+r.splits.filter(x=>x.capture!==null).length,0);
   }else if(st.kind==="field"){
    tracked=true;work.fieldAttempts+=v.counts.planned;work.recordedAttempts+=v.counts.recorded;
    for(const k of ["valid","foul","unmeasured","completed","pass","unfinished"])work[k]+=v.counts[k];
    work.unrecordedAttempts+=v.counts.unrecorded;
   }else{queues.push({station:sid,waiting:v.rows.filter(x=>x.queueState==="waiting").length,away:v.rows.filter(x=>x.queueState==="away").length,active:v.active,served:v.rows.filter(x=>x.queueState==="served").length});}
  }
  const substitution=flow.view.substitutions?.find(s=>s.block===block.id)??null;
  const replacementRows=flow.view.replacementResults.filter(r=>r.block===block.id);
  const replacementWork=substitution?.work?{...substitution.work,planned:replacementRows.length,recorded:replacementRows.filter(r=>r.state==="recorded").length,notPerformed:replacementRows.filter(r=>r.state==="not-performed").length,unrecorded:replacementRows.filter(r=>r.state===null).length}:null;
  return {block:block.id,label:substitution?.label??block.label,substitution,tracking:replacementWork?"replacement-tracked":substitution?"replacement-not-tracked":tracked?"recorded-streams":"not-configured",work:tracked?work:null,replacementWork,queues};
 };
 const groups=p.groups.map(g=>{
  const progress=flow.view.groups.find(x=>x.id===g.id);
  return {id:g.id,label:g.label,athletes:g.athletes.length,attendance:attendance(g.athletes),progress:{state:progress.state,current:progress.current?.id??null,next:progress.next?.id??null,finishedBlocks:progress.finishedBlocks,totalBlocks:progress.totalBlocks},blocks:g.blocks.map(summary)};
 });
 return {status:"REVIEWED_DRAFT_ONLY",authority:"none",view:{mode:p.mode,attendance:attendance(s.athletes),groups,shared:{progress:flow.view.shared,blocks:p.shared.map(summary)},ended:flow.view.ended,practiceRevision:practice.revision,flowRevision:flow.revision},writeAuthorized:false,historyPublished:false};
 }catch{return hold();}
}
function teamPracticeOverviewTests(deps){
 const tenant="fixture-org",session="fixture-session",date="2027-02-01",a="fixture-thrower",b="fixture-runner";
 const block=(id,label)=>({id,label,resource:null});
 const f=()=>{
 const slot={id:"fixture-slot",athlete:a,assignment:"fixture-throw-plan",block:"fixture-throw",attempt:1,event:"fixture-shot",kind:"throw",metric:"distance",unit:"m",implement:{type:"fixture-shot",mass:12,unit:"lb"},drill:"Full throw",protocol:"fixture-tape"};
 const plan={tenant,session,date,mode:"testing",resources:[],groups:[{id:"fixture-throws",label:"Throws",athletes:[a],blocks:[block("fixture-throws-test","Shot put")]},{id:"fixture-runs",label:"Runners",athletes:[b],blocks:[block("fixture-run-test","350 m")]}],shared:[block("fixture-core","Core")]};
 const practice={tenant,id:session,date,athletes:[a,b],streams:[{id:"fixture-field",kind:"field",definition:{tenant,session,id:"fixture-field",slots:[slot]}},{id:"fixture-queue",kind:"queue",definition:{tenant,session,station:"fixture-queue",slots:[{id:slot.id,athlete:a,assignment:slot.assignment,block:slot.block,attempt:1}]}},{id:"fixture-heat",kind:"heat",definition:{tenant,session,id:"fixture-heat",mode:"shared",unit:"m",checkpoints:[{id:"fixture-c100",distance:100},{id:"fixture-c350",distance:350}],trials:[{id:"fixture-trial",athlete:b,assignment:"fixture-run-plan",block:"fixture-speed",repetition:1}]}}]};
 const context={tenant,actor:"fixture-head",asOf:date,active:true};
 return {input:{flow:{plan,revision:0,accepted:[],request:null},practice:{session:practice,revision:0,accepted:[],request:null},bindings:[{stream:"fixture-field",block:"fixture-throws-test"},{stream:"fixture-queue",block:"fixture-throws-test"},{stream:"fixture-heat",block:"fixture-run-test"}]},contexts:{flow:{...context,session,role:"head",groups:[],from:date,through:null},practice:{...context,grants:[a,b].map(athlete=>({athlete,actions:["practice-record","attendance","practice-review"],from:date,through:null}))}}};
 };
 const run=x=>teamPracticeOverview(x.input,x.contexts,deps);
 const add=(x,id,stream,events)=>{const p=x.input.practice;p.request={id:"fixture-"+id,base:p.revision,stream,events};const r=deps.livePracticeSession(p,x.contexts.practice,deps);if(r.status!=="REVIEWED_DRAFT_ONLY")throw Error();p.accepted=r.draft.accepted;p.revision=r.revision;p.request=null;};
 const progress=(x,id,group,block,action)=>{const p=x.input.flow;p.request={id:"fixture-"+id,base:p.revision,group,block,action};const r=deps.practiceFlow(p,x.contexts.flow);if(r.status!=="REVIEWED_DRAFT_ONLY")throw Error();p.accepted=r.internal.accepted;p.revision=r.revision;p.request=null;};
 const cases=[
 ["initial team coverage and unknown attendance",()=>{const r=run(f());return r.view.groups.length===2&&r.view.attendance.unknown===2&&r.view.groups[0].blocks[0].work.unrecordedAttempts===1}],
 ["unconfigured core not fake zero progress",()=>run(f()).view.shared.blocks[0].work===null],
 ["field and heat records separately counted",()=>{const x=f();add(x,"mark","fixture-field",[{id:"fixture-mark",slot:"fixture-slot",previous:null,state:"valid",value:12.4,source:"coach-reported",method:"manual",note:""}]);add(x,"run","fixture-heat",[{id:"fixture-start",kind:"start",epoch:"fixture-clock",tick:0,trial:null},{id:"fixture-cap",kind:"capture",epoch:"fixture-clock",tick:42000,checkpoint:"fixture-c350"},{id:"fixture-link",kind:"attribute",capture:"fixture-cap",previous:"fixture-cap",trial:"fixture-trial"}]);const r=run(x);return r.view.groups[0].blocks[0].work.valid===1&&r.view.groups[1].blocks[0].work.finishedTrials===1&&r.view.groups[1].blocks[0].work.attributedCheckpoints===1}],
 ["unmatched capture visible, not counted as finished",()=>{const x=f();add(x,"run","fixture-heat",[{id:"fixture-start",kind:"start",epoch:"fixture-clock",tick:0,trial:null},{id:"fixture-cap",kind:"capture",epoch:"fixture-clock",tick:42000,checkpoint:"fixture-c350"}]);const w=run(x).view.groups[1].blocks[0].work;return w.capturedCheckpoints===1&&w.unmatchedCaptures===1&&w.finishedTrials===0}],
 ["queue served not measured result",()=>{const x=f();add(x,"queue","fixture-queue",[{id:"fixture-call",kind:"call",slot:"fixture-slot"},{id:"fixture-release",kind:"release",slot:"fixture-slot",disposition:"served"}]);const w=run(x).view.groups[0].blocks[0];return w.queues[0].served===1&&w.work.recordedAttempts===0}],
 ["phase completion never completes athletes",()=>{const x=f();progress(x,"start-phase","fixture-throws","fixture-throws-test","start");progress(x,"finish-phase","fixture-throws","fixture-throws-test","finish");const g=run(x).view.groups[0];return g.progress.state==="ready"&&g.blocks[0].work.unrecordedAttempts===1&&g.attendance.unknown===1}],
 ["wrong group binding held",()=>{const x=f();x.input.bindings[2].block="fixture-throws-test";return run(x).status==="HOLD"}],
 ["queue and field cannot bind to different blocks",()=>{const x=f();x.input.bindings[1].block="fixture-core";return run(x).status==="HOLD"}],
 ["missing stream binding held",()=>{const x=f();x.input.bindings.pop();return run(x).status==="HOLD"}],
 ["roster mismatch held",()=>{const x=f();x.input.flow.plan.groups[0].athletes=["fixture-other"];return run(x).status==="HOLD"}],
 ["station scoped capture context cannot access whole team overview",()=>{const x=f();x.contexts.practice.stationStreams=x.input.practice.session.streams.map(s=>s.id);return run(x).status==="HOLD"}],
 ["group actor cannot get head overview",()=>{const x=f();x.contexts.flow.role="group";x.contexts.flow.groups=["fixture-throws"];return run(x).status==="HOLD"}],
 ["revoked review held",()=>{const x=f();x.contexts.practice.grants.pop();return run(x).status==="HOLD"}],
 ["different actor contexts held",()=>{const x=f();x.contexts.practice.actor="fixture-other";return run(x).status==="HOLD"}],
 ["no raw event or athlete records in output",()=>{const r=run(f());return !JSON.stringify(r).includes("fixture-thrower")&&!JSON.stringify(r).includes("fixture-slot")&&!Object.hasOwn(r,"internal")&&!r.historyPublished&&!r.writeAuthorized}]
 ];
 return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {teamPracticeOverview,teamPracticeOverviewTests};
