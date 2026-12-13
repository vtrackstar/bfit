// Research-only quick-entry field-event log with append-only corrections.
// Coach-selected event, implement and technique context. No official competition PBs.
function fieldAttemptPreview(input,approval=null){
 const hold=()=>({status:"HOLD",authority:"none",draft:null,writeAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
 const num=(x,max)=>typeof x==="number"&&Number.isFinite(x)&&x>=0&&x<=max;
 const label=x=>typeof x==="string"&&x.trim().length>0&&x.length<=120;
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 try{
 if(!exact(input,["practice","accepted","baseCount","incoming"])||!Array.isArray(input.accepted)||!Array.isArray(input.incoming)||input.accepted.length+input.incoming.length>4000||!int(input.baseCount,0,input.accepted.length))return hold();
 const p=input.practice;
 if(!exact(p,["tenant","session","id","slots"])||![p.tenant,p.session,p.id].every(id)||!Array.isArray(p.slots)||!p.slots.length||p.slots.length>1000)return hold();
 const slots=new Map(),keys=new Set(),eventIds=new Map(),heads=new Map(),events=[];
 for(const s of p.slots){
  if(!(exact(s,["id","athlete","assignment","block","attempt","event","kind","metric","unit","implement","drill","protocol"])||exact(s,["id","athlete","assignment","block","attempt","event","kind","metric","unit","implement","drill","protocol","approach"])||exact(s,["id","athlete","assignment","block","attempt","event","kind","metric","unit","implement","drill","protocol","release"]))||![s.id,s.athlete,s.assignment,s.block,s.event,s.protocol].every(id)||!int(s.attempt,1,100)||slots.has(s.id)||!["throw","jump","test","drill"].includes(s.kind)||!["distance","count","time","completion"].includes(s.metric)||!label(s.drill)||!({distance:["m","cm","ft","in"],count:["reps"],time:["ms","s"],completion:[null]})[s.metric].includes(s.unit)||(["throw","jump"].includes(s.kind)&&s.metric!=="distance"||s.kind==="drill"&&s.metric!=="completion"||s.kind!=="drill"&&s.metric==="completion"))return hold();
  if(s.kind==="throw"&&s.implement===null||s.implement!==null&&(!["throw","drill"].includes(s.kind)||!exact(s.implement,["type","mass","unit"])||!id(s.implement.type)||!num(s.implement.mass,100)||s.implement.mass===0||!["kg","lb"].includes(s.implement.unit)))return hold();
  if(Object.hasOwn(s,"release")&&(!["throw","drill"].includes(s.kind)||typeof s.release!=="boolean"||s.kind==="throw"&&!s.release))return hold();
  if(Object.hasOwn(s,"approach")&&(!["jump","drill"].includes(s.kind)||!exact(s.approach,["steps","landing"])||!(s.approach.steps===null||int(s.approach.steps,0,100))||typeof s.approach.landing!=="boolean"||s.kind==="jump"&&!s.approach.landing))return hold();
  const k=JSON.stringify([s.assignment,s.block,s.attempt]);if(keys.has(k))return hold();keys.add(k);slots.set(s.id,s);
 }
 function append(e){
  if(!exact(e,["id","slot","previous","state","value","source","method","note"])||!id(e.id)||eventIds.has(e.id)||!slots.has(e.slot)||!(e.previous===null||id(e.previous))||!["valid","foul","unmeasured","completed","pass","unfinished",null].includes(e.state)||!["coach-reported","athlete-reported","file-import","unknown"].includes(e.source)||!["manual","electronic","video","unknown"].includes(e.method)||typeof e.note!=="string"||e.note.length>500)throw Error();
  const s=slots.get(e.slot),prev=heads.get(e.slot);
  if((prev?.id??null)!==e.previous||e.state===null&&!prev||prev&&eq({...e,id:prev.id,previous:prev.previous},prev))throw Error();
  if(e.state==="completed"&&s.metric!=="completion"||s.metric==="completion"&&["valid","foul","unmeasured"].includes(e.state))throw Error();
  if(e.state==="valid"?( !num(e.value,1000000)||s.metric==="count"&&!Number.isSafeInteger(e.value)||s.metric==="time"&&e.value===0 ):e.state==="foul"?(s.kind==="test"||!(e.value===null||num(e.value,1000000))):e.value!==null)throw Error();
  heads.set(e.slot,e);eventIds.set(e.id,{event:e,index:events.length});events.push(e);
 }
 for(const e of input.accepted)append(e);
 let fresh=0,last=-1;const seen=new Set();
 for(const e of input.incoming){if(!e||seen.has(e.id))return hold();seen.add(e.id);const old=eventIds.get(e.id);if(old){if(fresh||old.index>=input.accepted.length||old.index<=last||!eq(old.event,e))return hold();last=old.index;}else{if(input.baseCount!==input.accepted.length)return hold();append(e);fresh++;}}
 const rows=[],groups=new Map(),counts={planned:slots.size,recorded:0,valid:0,foul:0,unmeasured:0,completed:0,pass:0,unfinished:0,unrecorded:0};
 for(const s of slots.values()){
  const e=heads.get(s.id),state=e?.state??null;
  if(state===null)counts.unrecorded++;else{counts.recorded++;counts[state]++;}
  rows.push({...s,state,value:e?.value??null,head:e?.id??null,source:e?.source??null,method:e?.method??null,note:e?.note??""});
  // Like-for-like practice marks only. Unknown method excluded from comparable groups.
  if(state!=="valid"||e.method==="unknown"||e.source==="unknown")continue;
  const key=JSON.stringify([s.athlete,s.event,s.kind,s.metric,s.unit,s.implement,s.drill,s.approach??null,s.release??null,s.protocol,e.method]);
  const b=groups.get(key)??{athlete:s.athlete,event:s.event,kind:s.kind,metric:s.metric,unit:s.unit,implement:s.implement,drill:s.drill,approach:s.approach??null,release:s.release??null,protocol:s.protocol,method:e.method,count:0,best:null,sum:0};
  b.count++;b.sum+=e.value;b.best=b.best===null?e.value:s.metric==="time"?Math.min(b.best,e.value):Math.max(b.best,e.value);groups.set(key,b);
 }
 const summaries=[...groups.values()].map(({sum,...b})=>({...b,mean:sum/b.count,officialPersonalBest:false}));
 const challenge=JSON.stringify(["bfit-field-attempt-v1",p,input.accepted,input.baseCount,input.incoming]),common={status:"REVIEW_REQUIRED",authority:"none",rows,counts,summaries,challenge,draft:null,writeAuthorized:false};
 if(approval===null)return common;
 if(!exact(approval,["challenge","confirm"])||approval.challenge!==challenge||approval.confirm!==true)return hold();
 return {...common,status:"REVIEWED_DRAFT_ONLY",draft:{practice:p,events,rows,counts,summaries},idempotent:fresh===0};
 }catch{return hold();}
}
function fieldAttemptTests(){
 const f=()=>({practice:{tenant:"fixture-org",session:"fixture-session",id:"fixture-field",slots:Array.from({length:6},(_,i)=>({id:"fixture-s"+i,athlete:"fixture-athlete",assignment:"fixture-assignment",block:"fixture-block",attempt:i+1,event:"fixture-shot",kind:"throw",metric:"distance",unit:"m",implement:{type:"fixture-shot",mass:12,unit:"lb"},drill:"Full throw",protocol:"fixture-tape"}))},accepted:[],baseCount:0,incoming:[]});
 const e=(i,slot,state,value,previous=null)=>({id:"fixture-e"+i,slot:"fixture-s"+slot,previous,state,value,source:"coach-reported",method:"manual",note:""});
 const run=fieldAttemptPreview;
 const cases=[
 ["valid throws best and mean",()=>{const x=f();x.incoming=[e(1,0,"valid",12),e(2,1,"valid",14)];const b=run(x).summaries[0];return b.best===14&&b.mean===13&&b.count===2&&!b.officialPersonalBest}],
 ["measured foul excluded from best",()=>{const x=f();x.incoming=[e(1,0,"valid",12),e(2,1,"foul",15)];const r=run(x);return r.summaries[0].best===12&&r.rows[1].value===15&&r.counts.foul===1}],
 ["missing distance never becomes zero",()=>{const x=f();x.incoming=[e(1,0,"unmeasured",null)];const r=run(x);return r.rows[0].value===null&&r.counts.unmeasured===1&&r.counts.unrecorded===5}],
 ["pass and unfinished distinct",()=>{const x=f();x.incoming=[e(1,0,"pass",null),e(2,1,"unfinished",null)];const r=run(x);return r.counts.pass===1&&r.counts.unfinished===1}],
 ["different implements separate",()=>{const x=f();x.practice.slots[1].implement.mass=16;x.incoming=[e(1,0,"valid",12),e(2,1,"valid",11)];return run(x).summaries.length===2}],
 ["different drill separate",()=>{const x=f();x.practice.slots[1].drill="Standing";x.incoming=[e(1,0,"valid",12),e(2,1,"valid",11)];return run(x).summaries.length===2}],
 ["different units separate",()=>{const x=f();x.practice.slots[1].unit="ft";x.incoming=[e(1,0,"valid",12),e(2,1,"valid",40)];return run(x).summaries.length===2}],
 ["different measurement method separate",()=>{const x=f();x.incoming=[e(1,0,"valid",12),{...e(2,1,"valid",14),method:"electronic"}];return run(x).summaries.length===2}],
 ["unknown method not comparable",()=>{const x=f();x.incoming=[{...e(1,0,"valid",12),method:"unknown"}];const r=run(x);return r.counts.valid===1&&r.summaries.length===0}],
 ["explicit correction retains original",()=>{const x=f();x.incoming=[e(1,0,"valid",12),e(2,0,"valid",13,"fixture-e1")];const r=run(x);return r.rows[0].value===13&&run(x,{challenge:r.challenge,confirm:true}).draft.events[0].value===12}],
 ["stale correction held",()=>{const x=f();x.incoming=[e(1,0,"valid",12),e(2,0,"valid",13)];return run(x).status==="HOLD"}],
 ["exact retry no duplicate",()=>{const x=f();x.incoming=[e(1,0,"valid",12)];x.accepted=x.incoming.slice();x.baseCount=1;return run(x).counts.valid===1}],
 ["jump reuses distance logging",()=>{const x=f();x.practice.slots.forEach(s=>{s.kind="jump";s.implement=null;s.event="fixture-broad-jump"});x.incoming=[e(1,0,"valid",2.8)];return run(x).summaries[0].best===2.8}],
 ["court test time lower best",()=>{const x=f();x.practice.slots.forEach(s=>{s.kind="test";s.implement=null;s.event="fixture-shuttle";s.metric="time";s.unit="s"});x.incoming=[e(1,0,"valid",5.4),e(2,1,"valid",5.2)];return run(x).summaries[0].best===5.2}],
 ["count test integer required",()=>{const x=f();x.practice.slots.forEach(s=>{s.kind="test";s.implement=null;s.event="fixture-pullups";s.metric="count";s.unit="reps"});x.incoming=[e(1,0,"valid",4.5)];return run(x).status==="HOLD"}],
 ["unlisted slot held",()=>{const x=f();x.incoming=[e(1,99,"valid",12)];return run(x).status==="HOLD"}],
 ["duplicate logical attempt held",()=>{const x=f();x.practice.slots[1].attempt=1;return run(x).status==="HOLD"}],
 ["foul on generic test held",()=>{const x=f();x.practice.slots.forEach(s=>{s.kind="test";s.implement=null});x.incoming=[e(1,0,"foul",12)];return run(x).status==="HOLD"}],
 ["takeoff only drill records completion without distance",()=>{const x=f();x.practice.slots.forEach(s=>{s.kind="drill";s.implement=null;s.event="fixture-lj-takeoff";s.metric="completion";s.unit=null;s.drill="8-step LJ takeoff";s.approach={steps:8,landing:false};});x.incoming=[e(1,0,"completed",null)];const r=run(x);return r.counts.completed===1&&r.rows[0].value===null&&r.summaries.length===0}],
 ["takeoff only cannot receive invented distance",()=>{const x=f();x.practice.slots.forEach(s=>{s.kind="drill";s.implement=null;s.metric="completion";s.unit=null;s.approach={steps:8,landing:false};});x.incoming=[e(1,0,"completed",4)];return run(x).status==="HOLD"}],
 ["measured jump cannot use no landing approach",()=>{const x=f();x.practice.slots.forEach(s=>{s.kind="jump";s.implement=null;s.approach={steps:8,landing:false};});return run(x).status==="HOLD"}],
 ["four step and full approach marks separate",()=>{const x=f();x.practice.slots.forEach((s,i)=>{s.kind="jump";s.implement=null;s.event="fixture-lj";s.drill="Long jump";s.approach={steps:i===0?4:16,landing:true};});x.incoming=[e(1,0,"valid",4),e(2,1,"valid",6)];return run(x).summaries.length===2}],
 ["unmeasured jump distinct from completion-only drill",()=>{const x=f();x.practice.slots.forEach(s=>{s.kind="jump";s.implement=null;s.approach={steps:4,landing:true};});x.incoming=[e(1,0,"unmeasured",null)];return run(x).counts.unmeasured===1&&run(x).counts.completed===0}],
 ["half turn with implement and no release completion",()=>{const x=f();x.practice.slots.forEach(s=>{s.kind="drill";s.metric="completion";s.unit=null;s.drill="Half turn";s.release=false});x.incoming=[e(1,0,"completed",null)];const r=run(x);return r.counts.completed===1&&r.rows[0].implement.mass===12&&r.rows[0].release===false}],
 ["punch out without implement completion",()=>{const x=f();x.practice.slots.forEach(s=>{s.kind="drill";s.metric="completion";s.unit=null;s.implement=null;s.drill="Punch-out";s.release=false});x.incoming=[e(1,0,"completed",null)];return run(x).counts.completed===1}],
 ["half turn release may record unmeasured throw",()=>{const x=f();x.practice.slots.forEach(s=>{s.drill="Half turn";s.release=true});x.incoming=[e(1,0,"unmeasured",null)];return run(x).counts.unmeasured===1}],
 ["no release cannot be measured throw",()=>{const x=f();x.practice.slots[0].release=false;return run(x).status==="HOLD"}],
 ["no write authority",()=>!run(f()).writeAuthorized]
 ];return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {fieldAttemptPreview,fieldAttemptTests};
