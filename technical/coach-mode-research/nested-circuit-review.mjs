// Isolated post-launch research; nested parser injected only into pinned compiler function body for rehearsal. No runtime change, executable admission, real review authority or writes.
function buildNestedReview(parse,buildDay){
 const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
 const sourcePattern=/^([1-9]\d{0,2})\s*x\s*\(\s*([1-9]\d{0,2})\s*x\s*fly\s*([1-9]\d{0,3})m\s*\)\s*w\/\s*([1-9]\d{0,3})m\s+acceleration zone$/i;
 const sourceRef=s=>exact(s,["fingerprint","part","address","line","raw"])&&typeof s.fingerprint==="string"&&/^[a-f0-9]{64}$/.test(s.fingerprint)&&typeof s.part==="string"&&/^[a-zA-Z0-9_-]{1,80}$/.test(s.part)&&typeof s.address==="string"&&/^[A-Z]{1,3}[1-9]\d{0,6}$/.test(s.address)&&Number(s.address.match(/\d+$/)[0])<=1048576&&[...s.address.match(/^[A-Z]+/)[0]].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)<=16384&&Number.isSafeInteger(s.line)&&s.line>=1&&s.line<=200&&typeof s.raw==="string"&&s.raw.length<=1000;
 const hold=reason=>({status:"HOLD",reason,authority:"none",assignmentAuthorized:false,persistenceAuthorized:false});
 const quantities=raw=>{const m=sourcePattern.exec(raw.trim());return m?{outerCount:+m[1],innerCount:+m[2],flyDistance:+m[3],accelerationZone:+m[4],unit:"m"}:null;};
 function nestedParse(raw){
  const suffix="; run-in per repetition";
  if(typeof raw!=="string"||!raw.endsWith(suffix))return parse(raw);
  const q=quantities(raw.slice(0,-suffix.length));
  if(!q||q.outerCount*q.innerCount>1000)return parse(raw);
  const base=parse(`1 x flying ${q.flyDistance}m`);
  if(base.status!=="candidate"||base.kind!=="flying-sprint"||base.planned.timedZoneM!==q.flyDistance||base.actual!==null||base.assignmentAuthorized!==false)return parse(raw);
  const repetitions=q.outerCount*q.innerCount;
  // New preview-only segment shape. Never flatten outer groups, infer recovery, or assign execution.
  return {...base,raw,kind:"nested-flying-sprint",context:{...base.context,runInM:q.accelerationZone,runInBasis:"per-repetition",outerCount:q.outerCount,innerCount:q.innerCount,betweenRepsRecoverySeconds:null,betweenSetsRecoverySeconds:null},segments:[{role:"repeat-group",count:q.outerCount,steps:[{role:"repeat-group",count:q.innerCount,steps:[{role:"run-in",dose:{value:q.accelerationZone,unit:"m",kind:"distance",normalized:q.accelerationZone}},{role:"timed-zone",dose:{...base.segments[0].dose}}]}]}],planned:{...base.planned,repetitions,timedZoneM:repetitions*q.flyDistance,distanceM:null,runInM:repetitions*q.accelerationZone},actual:null,assignmentAuthorized:false};
 }
 const {compile,summarize}=buildDay(nestedParse);
 function reviewFly(input){
  if(!exact(input,["source","proposal","mapping"])||!sourceRef(input.source)||!exact(input.mapping,["runInBasis","confirmed"])||input.mapping.runInBasis!=="per-repetition"||input.mapping.confirmed!==true)return hold("confirm run-in basis");
  const q=quantities(input.source.raw);
  if(!q||!exact(input.proposal,Object.keys(q))||Object.keys(q).some(k=>q[k]!==input.proposal[k])||q.outerCount*q.innerCount>1000)return hold("source mismatch or unsupported count");
  const generated=input.source.raw.trim()+"; run-in per repetition";
  const raw="Session 1: Flying sprint\n"+generated;
  const candidate=compile({dayId:"fixture-nested-review",localDate:"2027-01-04",raw});
  const line=candidate.sessions?.[0]?.blocks?.[0]?.lines?.[0]?.interpretation;
  const count=q.outerCount*q.innerCount;
  if(candidate.status!=="candidate"||candidate.warnings.length||candidate.assignmentAuthorized!==false||line?.kind!=="nested-flying-sprint"||line.planned.repetitions!==count||line.planned.timedZoneM!==count*q.flyDistance||line.planned.runInM!==count*q.accelerationZone||line.planned.distanceM!==null||line.actual!==null)return hold("compiler disagreement");
  const summary=summarize(candidate);
  if(summary.status!=="draft-projection"||summary.metrics.find(m=>m.metric==="timedZoneM")?.knownSubtotal!==count*q.flyDistance||summary.actual!==null)return hold("summary disagreement");
  return {status:"REVIEW_REQUIRED",authority:"none",source:{...input.source},candidate,summary,additionalPlannedPreview:{runInM:count*q.accelerationZone,runInNotInLegacySummary:true},assignmentAuthorized:false,persistenceAuthorized:false};
 }
 function reviewCircuit(input){
  if(!exact(input,["source","proposal","mapping"])||!sourceRef(input.source)||!exact(input.mapping,["basis","confirmed"])||!["per-station","whole-circuit","unknown"].includes(input.mapping.basis)||typeof input.mapping.confirmed!=="boolean")return hold("invalid circuit review");
  const m=/^([1-9]\d{0,2})\s*x\s*([1-9]\d{0,3})\s*sec\s+isometric circuit$/i.exec(input.source.raw.trim());
  if(!m||!exact(input.proposal,["count","statedSeconds","basis"])||input.proposal.count!==+m[1]||input.proposal.statedSeconds!==+m[2]||input.proposal.basis!==null)return hold("source mismatch");
  const basis=input.mapping.confirmed?input.mapping.basis:"unknown";
  return {status:"REVIEW_REQUIRED",authority:"none",source:{...input.source},roundCount:+m[1],statedSeconds:+m[2],basis,stationDefinitions:null,plannedIndividualHoldSeconds:null,plannedCircuitSeconds:basis==="whole-circuit"?+m[1]*+m[2]:null,actual:null,missing:["station definitions","station counting basis","recovery and transition scope"],assignmentAuthorized:false,persistenceAuthorized:false};
 }
 return {reviewFly,reviewCircuit,compile,summarize};
}
function nestedTests(parse,buildDay){
 const {reviewFly,reviewCircuit,compile,summarize}=buildNestedReview(parse,buildDay);
 const src={fingerprint:"a".repeat(64),part:"sheet-a",address:"D2",line:3,raw:"2x (3xFly 15m) w/ 25m Acceleration Zone"};
 const q={outerCount:2,innerCount:3,flyDistance:15,accelerationZone:25,unit:"m"};
 const run=(source=src,proposal=q,mapping={runInBasis:"per-repetition",confirmed:true})=>reviewFly({source,proposal,mapping});
 const circuitSource={...src,raw:"4x20sec Isometric Circuit"},cp={count:4,statedSeconds:20,basis:null};
 const cir=(basis="unknown",confirmed=false,proposal=cp)=>reviewCircuit({source:circuitSource,proposal,mapping:{basis,confirmed}});
 const line=x=>x.candidate.sessions[0].blocks[0].lines[0].interpretation;
 const tests=[
 ["nested outer and inner counts preserved",()=>{const g=line(run()).segments[0];return g.count===2&&g.steps[0].count===3}],
 ["ordered run-in and timed zone",()=>line(run()).segments[0].steps[0].steps.map(x=>x.role).join("|")==="run-in|timed-zone"],
 ["six repetitions and ninety timed meters",()=>line(run()).planned.repetitions===6&&line(run()).planned.timedZoneM===90],
 ["150 run-in meters separate",()=>run().additionalPlannedPreview.runInM===150&&line(run()).planned.distanceM===null],
 ["legacy summary not misrepresented",()=>run().summary.metrics.some(x=>x.metric==="timedZoneM"&&x.knownSubtotal===90)&&!run().summary.metrics.some(x=>x.metric==="runInM"||x.metric==="distanceM")],
 ["no inferred recovery",()=>line(run()).context.betweenRepsRecoverySeconds===null&&line(run()).context.betweenSetsRecoverySeconds===null],
 ["no actual or assignment",()=>run().authority==="none"&&!run().assignmentAuthorized&&!run().persistenceAuthorized&&line(run()).actual===null],
 ["unknown run-in basis held",()=>run(src,q,{runInBasis:"unknown",confirmed:true}).status==="HOLD"],
 ["unconfirmed mapping held",()=>run(src,q,{runInBasis:"per-repetition",confirmed:false}).status==="HOLD"],
 ["changed nested count held",()=>run(src,{...q,innerCount:4}).status==="HOLD"],
 ["extra text not silently removed",()=>run({...src,raw:src.raw+" then walk"}).status==="HOLD"],
 ["source reference preserved",()=>run().source.raw===src.raw&&run().source.line===3],
 ["oversized repetition product held",()=>run({...src,raw:"99x (99xFly 15m) w/ 25m Acceleration Zone"},{...q,outerCount:99,innerCount:99}).status==="HOLD"],
 ["unmapped nested text existing compiler still reviews",()=>compile({dayId:"fixture-raw",localDate:"2027-01-04",raw:"Session 1\n"+src.raw}).status==="review"],
 ["standard hill sprint unchanged",()=>compile({dayId:"fixture-standard",localDate:"2027-01-04",raw:"Session 1\n4 x 10m hill sprint"}).sessions[0].blocks[0].lines[0].interpretation.planned.distanceM===40],
 ["ordinary mixed day summary keeps measures separate",()=>{const d=compile({dayId:"fixture-mixed",localDate:"2027-01-04",raw:"Session 1\n"+src.raw+"; run-in per repetition\nSession 2\n4 x 10m hill sprint"});const x=summarize(d);return x.metrics.some(m=>m.metric==="distanceM"&&m.knownSubtotal===40)&&x.metrics.some(m=>m.metric==="timedZoneM"&&m.knownSubtotal===90)}],
 ["circuit source count and duration retained",()=>cir().roundCount===4&&cir().statedSeconds===20],
 ["unknown circuit basis no total",()=>cir().plannedCircuitSeconds===null&&cir().plannedIndividualHoldSeconds===null],
 ["unconfirmed whole circuit no total",()=>cir("whole-circuit",false).plannedCircuitSeconds===null],
 ["confirmed whole circuit time separate",()=>cir("whole-circuit",true).plannedCircuitSeconds===80&&cir("whole-circuit",true).plannedIndividualHoldSeconds===null],
 ["per station without station count no total",()=>cir("per-station",true).plannedIndividualHoldSeconds===null&&cir("per-station",true).stationDefinitions===null],
 ["circuit changed count held",()=>cir("unknown",false,{...cp,count:5}).status==="HOLD"],
 ["circuit remains unassignable",()=>cir("whole-circuit",true).actual===null&&!cir("whole-circuit",true).assignmentAuthorized],
 ["malformed source address denied",()=>run({...src,address:"XFE2"}).status==="HOLD"]
 ];return tests.map(([name,f])=>{try{return{name,pass:!!f()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {buildNestedReview,nestedTests};
