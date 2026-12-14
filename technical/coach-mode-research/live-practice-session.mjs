// Research-only session admission and replay. Independently supplied current grants
// required. Quick-start identities are fixture-only and not production assignments.
function livePracticeSession(input,context,deps){
 const hold=()=>({status:"HOLD",authority:"none",draft:null,writeAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const day=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const ids=(a,max)=>Array.isArray(a)&&a.length<=max&&new Set(a).size===a.length&&a.every(id);
 const actions=["practice-record","attendance","practice-review"];
 try{
 if(!exact(input,["session","revision","accepted","request"])||!Number.isSafeInteger(input.revision)||input.revision<0||!Array.isArray(input.accepted)||input.accepted.length!==input.revision||input.accepted.length>2000)return hold();
 const s=input.session;
 if(!exact(s,["tenant","id","date","athletes","streams"])||![s.tenant,s.id].every(id)||!day(s.date)||!ids(s.athletes,100)||!s.athletes.length||!Array.isArray(s.streams)||!s.streams.length||s.streams.length>40)return hold();
 const scoped=Object.hasOwn(context??{},"stationStreams"),groupScoped=Object.hasOwn(context??{},"groupAthletes"),groupOnly=Object.hasOwn(context??{},"groupOnly");
 if(scoped&&groupScoped||groupOnly&&(!groupScoped||context.groupOnly!==true)||!(scoped?exact(context,["tenant","actor","asOf","active","grants","stationStreams"]):groupScoped?exact(context,groupOnly?["tenant","actor","asOf","active","grants","groupOnly","groupAthletes"]:["tenant","actor","asOf","active","grants","groupAthletes"]):exact(context,["tenant","actor","asOf","active","grants"]))||scoped&&(!ids(context.stationStreams,40)||!context.stationStreams.length)||groupScoped&&(!ids(context.groupAthletes,100)||!context.groupAthletes.length||context.groupAthletes.some(a=>!s.athletes.includes(a)))||context.tenant!==s.tenant||!id(context.actor)||!day(context.asOf)||context.asOf<s.date||context.active!==true||!Array.isArray(context.grants)||context.grants.length>1000)return hold();
 const athletes=new Set(s.athletes), grants=new Map();
 for(const g of context.grants){
  if(!exact(g,["athlete","actions","from","through"])||!id(g.athlete)||grants.has(g.athlete)||!Array.isArray(g.actions)||new Set(g.actions).size!==g.actions.length||g.actions.some(x=>!actions.includes(x))||!day(g.from)||!(g.through===null||day(g.through)&&g.through>=g.from))return hold();
  grants.set(g.athlete,g.from<=context.asOf&&(g.through===null||g.through>=context.asOf)?new Set(g.actions):new Set());
 }
 const allowed=(a,act)=>grants.get(a)?.has(act)===true;
 // Head scope requires review of all athletes. Station scope is explicitly pinned to streams.
 // The draft contains private server journal/definition; never serialize it to clients.
 if(!scoped&&!groupScoped&&s.athletes.some(a=>!allowed(a,"practice-review"))||groupScoped&&context.groupAthletes.some(a=>!allowed(a,"practice-review")))return hold();
 const streams=new Map(), fieldSlots=new Map(), logical=new Set(), assignmentOwners=new Map(), queueClaims=new Set();
 let totalSlots=0;
 function identity(a,assignment,block,rep){
  if(!athletes.has(a)||!id(assignment)||!id(block)||!Number.isSafeInteger(rep)||rep<1)throw Error();
  if(assignmentOwners.has(assignment)&&assignmentOwners.get(assignment)!==a)throw Error();
  assignmentOwners.set(assignment,a);
  const k=JSON.stringify([assignment,block,rep]);if(logical.has(k))throw Error();logical.add(k);
 }
 function engine(st,log,incoming=[],base=log.length){
  const k=st.kind==="heat"?"heat":st.kind==="field"?"practice":"queue",fn=st.kind==="heat"?deps.practiceHeatPreview:st.kind==="field"?deps.fieldAttemptPreview:deps.practiceQueuePreview;
  const v={[k]:st.definition,accepted:log,baseCount:base,incoming},p=fn(v);
  if(p.status!=="REVIEW_REQUIRED")throw Error();
  const r=fn(v,{challenge:p.challenge,confirm:true});if(r.status!=="REVIEWED_DRAFT_ONLY")throw Error();return r.draft;
 }
 for(const st of s.streams){
  if(!exact(st,["id","kind","definition"])||!id(st.id)||streams.has(st.id)||!["heat","field","queue"].includes(st.kind))return hold();
  const d=st.definition;
  if(!d||d.tenant!==s.tenant||d.session!==s.id||(st.kind==="queue"?d.station:d.id)!==st.id)return hold();
  const rows=engine(st,[]).rows;totalSlots+=rows.length;if(totalSlots>2000)return hold();
  if(st.kind==="heat")for(const t of d.trials)identity(t.athlete,t.assignment,t.block,t.repetition);
  if(st.kind==="field")for(const t of d.slots){identity(t.athlete,t.assignment,t.block,t.attempt);if(fieldSlots.has(t.id))return hold();fieldSlots.set(t.id,t);}
  streams.set(st.id,{...st,log:[],members:new Set(rows.map(r=>r.athlete))});
 }
 for(const st of streams.values())if(st.kind==="queue")for(const t of st.definition.slots){
  const f=fieldSlots.get(t.id);if(!f||queueClaims.has(t.id)||!["id","athlete","assignment","block","attempt"].every(k=>f[k]===t[k]))return hold();queueClaims.add(t.id);
 }
 const visible=new Set(scoped?context.stationStreams:groupScoped?[]:streams.keys());
 if([...visible].some(k=>!streams.has(k)))return hold();
 const visibleAthletes=new Set(groupScoped?context.groupAthletes.filter(a=>allowed(a,"attendance")):[...visible].flatMap(k=>[...streams.get(k).members]));
 if(scoped&&[...visibleAthletes].some(a=>!allowed(a,"practice-review")))return hold();
 const attendance=new Map(),requestIds=new Map(),globalEvents=new Set(),history=[],streamRevisions=new Map();
 const canRecord=r=>r.stream==="attendance"?!scoped&&r.events.every(e=>(!groupScoped||visibleAthletes.has(e.athlete))&&allowed(e.athlete,"attendance")):!groupScoped&&visible.has(r.stream)&&[...streams.get(r.stream).members].every(a=>allowed(a,"practice-record"));
 function apply(r,actor,checkGrant){
  const local=Object.hasOwn(r??{},"streamBase");
  if(!(local?exact(r,["id","streamBase","stream","events"]):exact(r,["id","base","stream","events"]))||!id(r.id)||!(local?Number.isSafeInteger(r.streamBase)&&r.streamBase===(streamRevisions.get(r.stream)??0):Number.isSafeInteger(r.base)&&r.base===history.length)||!(r.stream==="attendance"||streams.has(r.stream))||!Array.isArray(r.events)||!r.events.length||r.events.length>100||requestIds.has(r.id))throw Error();
  if(checkGrant&&(!canRecord(r)||scoped&&!local))throw Error();
  for(const e of r.events){if(!e||!id(e.id)||globalEvents.has(e.id)||globalEvents.size>=20000)throw Error();globalEvents.add(e.id);}
  if(r.stream==="attendance"){
   for(const e of r.events){
    if(!exact(e,["id","athlete","previous","state"])||!athletes.has(e.athlete)||!["present","absent","partial",null].includes(e.state)||!(e.previous===null||id(e.previous))||checkGrant&&!allowed(e.athlete,"attendance"))throw Error();
    const prior=attendance.get(e.athlete);if((prior?.head??null)!==e.previous||(prior?.state??null)===e.state)throw Error();
    attendance.set(e.athlete,{head:e.id,state:e.state});
   }
  }else{
   const st=streams.get(r.stream);
   if(checkGrant&&[...st.members].some(a=>!allowed(a,"practice-record")))throw Error();
   st.log=engine(st,st.log,r.events).events;
  }
  const item={actor,request:r};history.push(item);requestIds.set(r.id,item);streamRevisions.set(r.stream,(streamRevisions.get(r.stream)??0)+1);
 }
 for(const item of input.accepted){if(!exact(item,["actor","request"])||!id(item.actor))return hold();apply(item.request,item.actor,false);}
 let retry=false;
 if(input.request!==null){
  const r=input.request,prior=requestIds.get(r?.id);
  if(prior){
   if(prior.actor!==context.actor||!eq(prior.request,r))return hold();
   if(!canRecord(r)||scoped&&!Object.hasOwn(r,"streamBase"))return hold();
   retry=true;
  }else{if(input.revision>=2000)return hold();apply(r,context.actor,true);}
 }
 const projections=[...streams.values()].filter(st=>visible.has(st.id)).map(st=>({id:st.id,kind:st.kind,streamRevision:streamRevisions.get(st.id)??0,view:engine(st,st.log)}));
 const roster=(scoped||groupScoped?s.athletes.filter(a=>visibleAthletes.has(a)):s.athletes).map(athlete=>({athlete,attendance:attendance.get(athlete)?.state??null,attendanceHead:attendance.get(athlete)?.head??null}));
 return {status:"REVIEWED_DRAFT_ONLY",authority:"none",revision:history.length,retry,draft:{session:s,accepted:history,roster,streams:projections},writeAuthorized:false,historyPublished:false};
 }catch{return hold();}
}
function livePracticeSessionTests(deps){
 const a=["fixture-a","fixture-b"],tenant="fixture-org",session="fixture-session",date="2027-01-05";
 const slots=a.map((athlete,i)=>({id:"fixture-slot-"+i,athlete,assignment:"fixture-assignment-"+i,block:"fixture-jump",attempt:1,event:"fixture-lj",kind:"drill",metric:"completion",unit:null,implement:null,drill:"8-step takeoff",protocol:"fixture-coach",approach:{steps:8,landing:false}}));
 const f=()=>({input:{session:{tenant,id:session,date,athletes:a.slice(),streams:[{id:"fixture-field",kind:"field",definition:{tenant,session,id:"fixture-field",slots:JSON.parse(JSON.stringify(slots))}},{id:"fixture-queue",kind:"queue",definition:{tenant,session,station:"fixture-queue",slots:slots.map(({id,athlete,assignment,block,attempt})=>({id,athlete,assignment,block,attempt}))}},{id:"fixture-heat",kind:"heat",definition:{tenant,session,id:"fixture-heat",mode:"shared",unit:"m",checkpoints:[{id:"fixture-finish",distance:350}],trials:a.map((athlete,i)=>({id:"fixture-trial-"+i,athlete,assignment:"fixture-run-"+i,block:"fixture-speed",repetition:1}))}}]},revision:0,accepted:[],request:null},context:{tenant,actor:"fixture-coach",asOf:date,active:true,grants:a.map(athlete=>({athlete,actions:["practice-record","attendance","practice-review"],from:date,through:null}))}});
 const run=x=>livePracticeSession(x.input,x.context,deps),req=(id,base,stream,events)=>({id:"fixture-"+id,base,stream,events});
 const attendance={id:"fixture-present",athlete:a[0],previous:null,state:"present"};
 const mark={id:"fixture-mark",slot:slots[0].id,previous:null,state:"completed",value:null,source:"coach-reported",method:"manual",note:""};
 const move={id:"fixture-away",kind:"availability",athlete:a[0],away:true};
 const apply=(x,r)=>{x.input.request=r;const v=run(x);if(v.status!=="REVIEWED_DRAFT_ONLY")throw Error("held");x.input.accepted=v.draft.accepted;x.input.revision=v.revision;x.input.request=null;return v;};
 const cases=[
 ["quick start preserves unknown attendance and planned events",()=>{const r=run(f());return r.revision===0&&r.draft.roster.every(a=>a.attendance===null)&&r.draft.streams.length===3}],
 ["attendance independent of completion",()=>{const x=f(),r=apply(x,req("att",0,"attendance",[attendance]));return r.draft.roster[0].attendance==="present"&&r.draft.streams[0].view.counts.completed===0}],
 ["queue away independent of attendance and result",()=>{const x=f();apply(x,req("att",0,"attendance",[attendance]));const r=apply(x,req("queue",1,"fixture-queue",[move]));return r.draft.roster[0].attendance==="present"&&r.draft.streams[1].view.next===slots[1].id&&r.draft.streams[0].view.counts.completed===0}],
 ["record remains original athlete after away",()=>{const x=f();apply(x,req("queue",0,"fixture-queue",[move]));const r=apply(x,req("field",1,"fixture-field",[mark]));return r.draft.streams[0].view.rows[0].athlete===a[0]&&r.draft.streams[0].view.counts.completed===1}],
 ["shared heat and field work coexist",()=>{const x=f();apply(x,req("field",0,"fixture-field",[mark]));const r=apply(x,req("heat",1,"fixture-heat",[{id:"fixture-start",kind:"start",epoch:"fixture-clock",tick:0,trial:null},{id:"fixture-cap",kind:"capture",epoch:"fixture-clock",tick:42000,checkpoint:"fixture-finish"},{id:"fixture-link",kind:"attribute",capture:"fixture-cap",previous:"fixture-cap",trial:"fixture-trial-1"}]));return r.draft.streams[2].view.rows[1].finishMilliseconds===42000&&r.draft.streams[0].view.counts.completed===1}],
 ["foreign slot denied",()=>{const x=f();x.input.session.streams[0].definition.slots[0].athlete="fixture-other";return run(x).status==="HOLD"}],
 ["queue cannot relabel field slot",()=>{const x=f();x.input.session.streams[1].definition.slots[0].athlete=a[1];return run(x).status==="HOLD"}],
 ["duplicate logical attempt across event streams denied",()=>{const x=f();const t=x.input.session.streams[2].definition.trials[0];Object.assign(t,{assignment:slots[0].assignment,block:slots[0].block,repetition:1});return run(x).status==="HOLD"}],
 ["assignment cannot belong to two athletes",()=>{const x=f();x.input.session.streams[0].definition.slots[1].assignment=slots[0].assignment;x.input.session.streams[0].definition.slots[1].attempt=2;return run(x).status==="HOLD"}],
 ["missing practice-review grant held without result",()=>{const x=f();x.context.grants.pop();const r=run(x);return r.status==="HOLD"&&r.draft===null}],
 ["attendance permission separate from recording",()=>{const x=f();x.context.grants[0].actions=["practice-review","practice-record"];x.input.request=req("att",0,"attendance",[attendance]);return run(x).status==="HOLD"}],
 ["recording permission checked for entire station",()=>{const x=f();x.context.grants[1].actions=["practice-review","attendance"];x.input.request=req("field",0,"fixture-field",[mark]);return run(x).status==="HOLD"}],
 ["expired grant rejected",()=>{const x=f();x.context.asOf="2027-01-06";x.context.grants[0].through=date;return run(x).status==="HOLD"}],
 ["exact request retry idempotent",()=>{const x=f(),r=req("att",0,"attendance",[attendance]);apply(x,r);x.input.request=r;const v=run(x);return v.retry&&v.revision===1}],
 ["changed request same identity held",()=>{const x=f();apply(x,req("att",0,"attendance",[attendance]));x.input.request=req("att",0,"attendance",[{...attendance,state:"absent"}]);return run(x).status==="HOLD"}],
 ["stale revision held",()=>{const x=f();apply(x,req("att",0,"attendance",[attendance]));x.input.request=req("field",0,"fixture-field",[mark]);return run(x).status==="HOLD"}],
 ["cross-stream duplicate event identity held",()=>{const x=f();apply(x,req("att",0,"attendance",[attendance]));x.input.request=req("field",1,"fixture-field",[{...mark,id:attendance.id}]);return run(x).status==="HOLD"}],
 ["correction head checked",()=>{const x=f();apply(x,req("att",0,"attendance",[attendance]));x.input.request=req("correct",1,"attendance",[{...attendance,id:"fixture-correct",state:"partial"}]);return run(x).status==="HOLD"}],
 ["retry after grant revoked denied",()=>{const x=f(),r=req("att",0,"attendance",[attendance]);apply(x,r);x.context.grants[0].actions=["practice-review"];x.input.request=r;return run(x).status==="HOLD"}],
 ["independent streams accept local revisions without global conflict",()=>{const x=f();apply(x,{id:"fixture-local-att",streamBase:0,stream:"attendance",events:[attendance]});const r=apply(x,{id:"fixture-local-field",streamBase:0,stream:"fixture-field",events:[mark]});return r.revision===2&&r.draft.streams[0].streamRevision===1}],
 ["same stream stale local revision held",()=>{const x=f();apply(x,{id:"fixture-local-att",streamBase:0,stream:"attendance",events:[attendance]});x.input.request={id:"fixture-local-correct",streamBase:0,stream:"attendance",events:[{...attendance,id:"fixture-correct",previous:attendance.id,state:"partial"}]};return run(x).status==="HOLD"}],
 ["station scope excludes unrelated streams and requires local command",()=>{const x=f();x.context.stationStreams=["fixture-field"];x.input.request={id:"fixture-local-field",streamBase:0,stream:"fixture-field",events:[mark]};const r=run(x);return r.status==="REVIEWED_DRAFT_ONLY"&&r.draft.streams.length===1&&r.draft.streams[0].id==="fixture-field"&&r.draft.streams[0].view.counts.completed===1}],
 ["group-only principal cannot bypass server-derived scope",()=>{const x=f();x.context.groupOnly=true;return run(x).status==="HOLD"}],
 ["group scope limits attendance roster and exposes no performance streams",()=>{const x=f();x.context.groupOnly=true;x.context.groupAthletes=[a[0]];x.context.grants[0].actions=["practice-review","attendance"];x.context.grants[1].actions=["practice-review"];x.input.request={id:"fixture-group-att",streamBase:0,stream:"attendance",events:[attendance]};const r=run(x);return r.status==="REVIEWED_DRAFT_ONLY"&&r.draft.roster.length===1&&r.draft.roster[0].athlete===a[0]&&r.draft.roster[0].attendance==="present"&&r.draft.streams.length===0}],
 ["group scope hides assigned athlete without attendance grant",()=>{const x=f();x.context.groupAthletes=[a[0],a[1]];x.context.grants[0].actions=["practice-review","attendance"];x.context.grants[1].actions=["practice-review"];const r=run(x);return r.status==="REVIEWED_DRAFT_ONLY"&&r.draft.roster.length===1&&r.draft.roster[0].athlete===a[0]&&r.draft.streams.length===0}],
 ["group scope rejects attendance for an unassigned athlete",()=>{const x=f();x.context.groupAthletes=[a[0]];x.context.grants[0].actions=["practice-review","attendance"];x.context.grants[1].actions=["practice-review","attendance"];x.input.request={id:"fixture-group-deny",streamBase:0,stream:"attendance",events:[{...attendance,id:"fixture-group-deny-event",athlete:a[1]}]};return run(x).status==="HOLD"}],
 ["group scope cannot write performance streams",()=>{const x=f();x.context.groupAthletes=[a[0]];x.context.grants[0].actions=["practice-review","attendance","practice-record"];x.context.grants[1].actions=["practice-review"];x.input.request={id:"fixture-group-no-record",streamBase:0,stream:"fixture-field",events:[mark]};return run(x).status==="HOLD"}],
 ["station scope cannot record another stream",()=>{const x=f();x.context.stationStreams=["fixture-field"];x.input.request={id:"fixture-local-queue",streamBase:0,stream:"fixture-queue",events:[move]};return run(x).status==="HOLD"}],
 ["station scope cannot change attendance",()=>{const x=f();x.context.stationStreams=["fixture-field"];x.input.request={id:"fixture-local-att",streamBase:0,stream:"attendance",events:[attendance]};return run(x).status==="HOLD"}],
 ["station scope rejects global revision command",()=>{const x=f();x.context.stationStreams=["fixture-field"];x.input.request=req("field",0,"fixture-field",[mark]);return run(x).status==="HOLD"}],
 ["station scope rejects unknown stream",()=>{const x=f();x.context.stationStreams=["fixture-other"];return run(x).status==="HOLD"}],
 ["station scope requires all station member review grants",()=>{const x=f();x.context.stationStreams=["fixture-field"];x.context.grants.pop();return run(x).status==="HOLD"}],
 ["station stream retry actor and scope checked",()=>{const x=f();x.context.stationStreams=["fixture-field"];const q={id:"fixture-local-field",streamBase:0,stream:"fixture-field",events:[mark]};apply(x,q);x.input.request=q;const r=run(x);if(!r.retry)return false;x.context.stationStreams=["fixture-queue"];return run(x).status==="HOLD"}],
 ["no persistence or publication authority",()=>{const x=f(),before=JSON.stringify(x),r=run(x);return JSON.stringify(x)===before&&!r.writeAuthorized&&!r.historyPublished}]
 ];
 return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {livePracticeSession,livePracticeSessionTests};
