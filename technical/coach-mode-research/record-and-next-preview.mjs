// Research-only compound draft: persist both rows in one transaction or neither.
// Full journal, definition and context are server-private. No durable acknowledgment here.
function recordAndNext(input,context,deps){
 const hold=()=>({status:"HOLD",draft:null,view:null,writeAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 try{
 if(!exact(input,["session","revision","accepted","operation"])||!exact(input.operation,["id","field","queue","fieldBase","queueBase","result"])||!Array.isArray(input.accepted))return hold();
 const {session,revision,accepted,operation:o}=input;
 if(typeof o.id!=="string"||!/^fixture-[a-z0-9-]{1,60}$/.test(o.id)||!["valid","foul","unmeasured","completed","pass"].includes(o.result?.state)||!Number.isSafeInteger(o.fieldBase)||o.fieldBase<0||!Number.isSafeInteger(o.queueBase)||o.queueBase<0||o.result?.previous!==null)return hold();
 const f=session.streams.find(s=>s.id===o.field&&s.kind==="field")?.definition.slots.find(s=>s.id===o.result.slot),q=session.streams.find(s=>s.id===o.queue&&s.kind==="queue")?.definition.slots.find(s=>s.id===o.result.slot);
 if(!f||!q||!["id","athlete","assignment","block","attempt"].every(k=>f[k]===q[k]))return hold();
 const pair="fixture-pair-"+o.id.slice(8);
 const first={id:pair+"-result",stream:o.field,streamBase:o.fieldBase,events:[o.result]};
 const second={id:pair+"-next",stream:o.queue,streamBase:o.queueBase,events:[{id:o.id+"-release",kind:"release",slot:q.id,disposition:"served"}]};
 const replay=(revision,accepted,request)=>deps.livePracticeSession({session,revision,accepted,request},context,deps);
 const before=replay(revision,accepted,null);
 if(before.status!=="REVIEWED_DRAFT_ONLY")return hold();
 const get=(r,s)=>r.draft.streams.find(x=>x.id===s);
 if(!get(before,o.field)||!get(before,o.queue))return hold();
 const i=accepted.findIndex(x=>x.request.id===first.id),j=accepted.findIndex(x=>x.request.id===second.id),retry=i!==-1||j!==-1;
 if(retry){
 if(i<0||j!==i+1||!eq(accepted[i],{actor:context.actor,request:first})||!eq(accepted[j],{actor:context.actor,request:second}))return hold();
 }else{
 const row=get(before,o.field).view.rows.find(x=>x.id===f.id);
 if(get(before,o.queue).view.active!==q.id||!row||row.state!==null||row.head!==null)return hold();
 }
 const a=replay(revision,accepted,first);
 if(a.status!=="REVIEWED_DRAFT_ONLY"||a.retry!==retry)return hold();
 const b=replay(a.revision,a.draft.accepted,second);
 if(b.status!=="REVIEWED_DRAFT_ONLY"||b.retry!==retry||b.revision!==revision+(retry?0:2))return hold();
 const qv=get(b,o.queue),fv=get(b,o.field);
 if(!qv||!fv||!qv.view.rows.some(x=>x.id===q.id&&x.queueState==="served"))return hold();
 return {status:"REVIEWED_DRAFT_ONLY",retry,draft:JSON.parse(JSON.stringify({session,accepted:b.draft.accepted,revision:b.revision})),view:{fieldRevision:fv.streamRevision,queueRevision:qv.streamRevision,nextSlot:qv.view.next,recordedSlot:q.id},writeAuthorized:false};
 }catch{return hold();}
}
function recordAndNextTests(deps){
 const tenant="fixture-org",session="fixture-session",date="2027-02-01",athletes=["fixture-a","fixture-b"];
 const f=()=>{const slots=athletes.map((athlete,i)=>({id:"fixture-slot-"+i,athlete,assignment:"fixture-plan-"+i,block:"fixture-jump",attempt:1,event:"fixture-lj",kind:"jump",metric:"distance",unit:"m",implement:null,drill:"Broad jump",protocol:"fixture-tape"}));return {input:{session:{tenant,id:session,date,athletes,streams:[{id:"fixture-field",kind:"field",definition:{tenant,session,id:"fixture-field",slots}},{id:"fixture-queue",kind:"queue",definition:{tenant,session,station:"fixture-queue",slots:slots.map(({id,athlete,assignment,block,attempt})=>({id,athlete,assignment,block,attempt}))}}]},revision:0,accepted:[],operation:{id:"fixture-op",field:"fixture-field",queue:"fixture-queue",fieldBase:0,queueBase:1,result:{id:"fixture-mark",slot:slots[0].id,previous:null,state:"valid",value:2.5,source:"coach-reported",method:"manual",note:""}}},context:{tenant,actor:"fixture-coach",asOf:date,active:true,stationStreams:["fixture-field","fixture-queue"],grants:athletes.map(athlete=>({athlete,actions:["practice-record","practice-review"],from:date,through:null}))}};};
 const apply=(x,request)=>{const {session,revision,accepted}=x.input;const r=deps.livePracticeSession({session,revision,accepted,request},x.context,deps);if(r.status!=="REVIEWED_DRAFT_ONLY")throw Error("fixture admission");x.input.revision=r.revision;x.input.accepted=r.draft.accepted;};
 const ready=(x=f())=>{apply(x,{id:"fixture-call-request",stream:"fixture-queue",streamBase:0,events:[{id:"fixture-call",kind:"call",slot:"fixture-slot-0"}]});return x;};
 const run=x=>recordAndNext(x.input,x.context,deps);
 const saved=()=>{const x=ready(),r=run(x);x.input.revision=r.draft.revision;x.input.accepted=r.draft.accepted;return x;};
 const deny=edit=>{const x=ready();edit(x);const before=JSON.stringify(x);return run(x).status==="HOLD"&&JSON.stringify(x)===before;};
 const cases=[
 ["two journal rows and next athlete",()=>{const r=run(ready());return r.status==="REVIEWED_DRAFT_ONLY"&&r.draft.revision===3&&r.view.nextSlot==="fixture-slot-1"&&r.view.fieldRevision===1&&r.view.queueRevision===2&&!r.writeAuthorized}],
 ["no input mutation",()=>{const x=ready(),s=JSON.stringify(x);run(x);return JSON.stringify(x)===s}],
 ["no active turn",()=>run(f()).status==="HOLD"],
 ["wrong athlete",()=>deny(x=>x.input.operation.result.slot="fixture-slot-1")],
 ["invalid result",()=>deny(x=>x.input.operation.result.value=-1)],
 ["stale queue",()=>deny(x=>x.input.operation.queueBase=0)],
 ["stale result",()=>deny(x=>x.input.operation.fieldBase=1)],
 ["scope must cover both",()=>deny(x=>x.context.stationStreams.pop())],
 ["revoked permission",()=>deny(x=>x.context.active=false)],
 ["exact retry",()=>{const t=run(saved());return t.retry&&t.draft.revision===3}],
 ["changed retry",()=>{const x=saved();x.input.operation.result.value=3;return run(x).status==="HOLD"}],
 ["partial prior pair",()=>{const x=saved();x.input.revision=2;x.input.accepted=x.input.accepted.slice(0,2);return run(x).status==="HOLD"}],
 ["foul advances without valid measurement",()=>{const x=ready();x.input.operation.result.state="foul";x.input.operation.result.value=null;return run(x).status==="REVIEWED_DRAFT_ONLY"}],
 ["unrecorded is not a result",()=>deny(x=>x.input.operation.result.state="unrecorded")],
 ["correction is not new attempt",()=>deny(x=>x.input.operation.result.previous="fixture-old")],
 ["already recorded slot not overwritten",()=>deny(x=>{apply(x,{id:"fixture-existing",stream:"fixture-field",streamBase:0,events:[{...x.input.operation.result,id:"fixture-existing-mark"}]});x.input.operation.fieldBase=1;})],
 ["completion-only drill advances",()=>{const x=f();for(const s of x.input.session.streams[0].definition.slots){s.kind="drill";s.metric="completion";s.unit=null;s.drill="8-step takeoff";s.approach={steps:8,landing:false}};ready(x);x.input.operation.result.state="completed";x.input.operation.result.value=null;return run(x).status==="REVIEWED_DRAFT_ONLY"}],
 ["draft does not alias original request",()=>{const x=ready(),r=run(x);x.input.operation.result.value=999;return r.draft.accepted[1].request.events[0].value===2.5}]
 ];return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {recordAndNext,recordAndNextTests};
