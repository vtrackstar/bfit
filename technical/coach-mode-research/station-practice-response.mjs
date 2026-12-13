// Server-side scoped response. Never expose reducer draft or global revision to station clients.
// All context, session and journal must be independently retrieved by the server.
function stationPracticeResponse(input,context,deps){
 const hold=()=>({status:"HOLD",view:null,writeAuthorized:false});
 try{
 if(!Array.isArray(context?.stationStreams)||!context.stationStreams.length)return hold();
 const r=deps.livePracticeSession(input,context,deps);
 if(r.status!=="REVIEWED_DRAFT_ONLY"||!r.draft)return hold();
 const byStream=new Map(r.draft.streams.map(s=>[s.id,s]));
 if(byStream.size!==context.stationStreams.length||context.stationStreams.some(s=>!byStream.has(s)))return hold();
 const stations=r.draft.streams.map(s=>{
  const v=s.view;
  // Only assigned identities, measurement controls and necessary correction heads.
  const rows=v.rows.map(x=>s.kind==="heat"?{
    trial:x.id,athlete:x.athlete,state:x.state,finishMilliseconds:x.finishMilliseconds,splits:x.splits.map(p=>({checkpoint:p.checkpoint,distance:p.distance,segmentDistance:p.segmentDistance,cumulativeMilliseconds:p.cumulativeMilliseconds,segmentMilliseconds:p.segmentMilliseconds,capture:p.capture,attributionHead:p.attributionHead}))
   }:s.kind==="field"?{
    slot:x.id,athlete:x.athlete,attempt:x.attempt,event:x.event,kind:x.kind,metric:x.metric,unit:x.unit,implement:x.implement,drill:x.drill,approach:x.approach??null,release:x.release??null,state:x.state,value:x.value,head:x.head,source:x.source,method:x.method,note:x.note
   }:{slot:x.id,athlete:x.athlete,attempt:x.attempt,state:x.queueState});
  const def=input.session.streams.find(t=>t.id===s.id).definition;
  const controls=s.kind==="heat"?{mode:def.mode,unit:def.unit,checkpoints:def.checkpoints,closed:v.closed,interrupted:v.interrupted,unmatched:v.unmatched}:s.kind==="queue"?{active:v.active,next:v.next}:null;
  return {id:s.id,kind:s.kind,revision:s.streamRevision,rows,controls};
 });
 return {status:"REVIEWED_DRAFT_ONLY",view:{stations},receipt:input.request===null?null:{id:input.request.id,station:input.request.stream,revision:byStream.get(input.request.stream).streamRevision,retry:r.retry},writeAuthorized:false};
 }catch{return hold();}
}
function stationPracticeTests(deps){
 const tenant="fixture-org",session="fixture-session",date="2027-02-01",a="fixture-a",b="fixture-b";
 const slot=(athlete,i)=>({id:"fixture-slot-"+i,athlete,assignment:"fixture-plan-"+i,block:"fixture-jump",attempt:1,event:"fixture-lj",kind:"drill",metric:"completion",unit:null,implement:null,drill:"8-step takeoff",protocol:"fixture-coach",approach:{steps:8,landing:false}});
 const f=()=>({input:{session:{tenant,id:session,date,athletes:[a,b],streams:[a,b].map((athlete,i)=>({id:"fixture-field-"+i,kind:"field",definition:{tenant,session,id:"fixture-field-"+i,slots:[slot(athlete,i)]}}))},revision:0,accepted:[],request:null},context:{tenant,actor:"fixture-assistant",asOf:date,active:true,stationStreams:["fixture-field-0"],grants:[{athlete:a,actions:["practice-record","practice-review"],from:date,through:null}]}});
 const run=x=>stationPracticeResponse(x.input,x.context,deps);
 const mark=(i)=>({id:"fixture-mark-"+i,slot:"fixture-slot-"+i,previous:null,state:"completed",value:null,source:"coach-reported",method:"manual",note:""});
 const req=(i)=>({id:"fixture-request-"+i,streamBase:0,stream:"fixture-field-"+i,events:[mark(i)]});
 const accept=(x,actor,i)=>{const p=deps.livePracticeSession({...x.input,request:req(i)},actor,deps);if(p.status!=="REVIEWED_DRAFT_ONLY")throw Error();x.input.revision=p.revision;x.input.accepted=p.draft.accepted;};
 const cases=[
 ["station only sees assigned athlete",()=>{const r=run(f());return r.view.stations.length===1&&r.view.stations[0].rows[0].athlete===a&&!JSON.stringify(r).includes(b)}],
 ["no private journal or global revision",()=>{const r=run(f());return !Object.hasOwn(r,"draft")&&!Object.hasOwn(r,"revision")&&!Object.hasOwn(r.view,"roster")&&!JSON.stringify(r).includes("fixture-plan-0")}],
 ["local command receipt",()=>{const x=f();x.input.request=req(0);const r=run(x);return r.receipt.revision===1&&r.view.stations[0].rows[0].state==="completed"}],
 ["other station write denied",()=>{const x=f();x.input.request=req(1);return run(x).status==="HOLD"}],
 ["independent station writes don't conflict",()=>{const x=f();accept(x,{...x.context,actor:"fixture-other-coach",stationStreams:["fixture-field-1"],grants:[{athlete:b,actions:["practice-record","practice-review"],from:date,through:null}]},1);x.input.request=req(0);const r=run(x);return r.receipt.revision===1&&!JSON.stringify(r).includes(b)}],
 ["same station duplicate receipt exact",()=>{const x=f();accept(x,x.context,0);x.input.request=req(0);const r=run(x);return r.receipt.retry&&r.receipt.revision===1}],
 ["revoked scope held",()=>{const x=f();x.context.active=false;return run(x).status==="HOLD"}],
 ["no full-session mode on station route",()=>{const x=f();delete x.context.stationStreams;return run(x).status==="HOLD"}],
 ["read-only station can inspect but not write",()=>{const x=f();x.context.grants[0].actions=["practice-review"];if(run(x).status!=="REVIEWED_DRAFT_ONLY")return false;x.input.request=req(0);return run(x).status==="HOLD"}],
 ["station result is not persistence acknowledgment",()=>{const x=f();x.input.request=req(0);return !run(x).writeAuthorized}]
 ];return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {stationPracticeResponse,stationPracticeTests};
