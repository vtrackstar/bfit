// Research-only single-device heat replay. No real clock, storage, sync or authorization.
// Independently retrieved accepted heat and event stream required. Captures never imply identity.
function practiceHeatPreview(input,approval=null){
 const hold=()=>({status:"HOLD",authority:"none",draft:null,writeAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 try{
 if(!exact(input,["heat","accepted","baseCount","incoming"])||!Array.isArray(input.accepted)||!Array.isArray(input.incoming)||input.accepted.length+input.incoming.length>4000||!int(input.baseCount,0,input.accepted.length))return hold();
 const h=input.heat;
 if(!exact(h,["tenant","session","id","mode","unit","checkpoints","trials"])||![h.tenant,h.session,h.id].every(id)||!["shared","rolling"].includes(h.mode)||!["m","yd"].includes(h.unit)||!Array.isArray(h.checkpoints)||!h.checkpoints.length||h.checkpoints.length>30||!Array.isArray(h.trials)||!h.trials.length||h.trials.length>100)return hold();
 const cps=new Map(),trials=new Map(),athletes=new Set(),slots=new Set();let distance=0;
 for(const c of h.checkpoints){
  if(!exact(c,["id","distance"])||!id(c.id)||cps.has(c.id)||typeof c.distance!=="number"||!Number.isFinite(c.distance)||c.distance<=distance||c.distance>100000)return hold();
  distance=c.distance;cps.set(c.id,c.distance);
 }
 for(const t of h.trials){
  if(!exact(t,["id","athlete","assignment","block","repetition"])||![t.id,t.athlete,t.assignment,t.block].every(id)||!int(t.repetition,1,1000)||trials.has(t.id)||athletes.has(t.athlete))return hold();
  const k=JSON.stringify([t.assignment,t.block,t.repetition]);if(slots.has(k))return hold();
  slots.add(k);athletes.add(t.athlete);trials.set(t.id,t);
 }
 const events=[],eventIds=new Map(),starts=new Map(),captures=new Map(),links=new Map(),terminals=new Map();
 let epoch=null,tick=null,closed=false,interrupted=false;
 function clock(e){
  if(!id(e.epoch)||!int(e.tick,0,Number.MAX_SAFE_INTEGER))throw Error();
  if(epoch===null)epoch=e.epoch;
  if(e.epoch!==epoch||tick!==null&&e.tick<tick)throw Error();
  tick=e.tick;
 }
 function elapsed(c,t){const start=starts.get(t);if(!start||start.epoch!==c.epoch||c.tick<=start.tick||c.tick-start.tick>86400000)return null;return c.tick-start.tick;}
 function attributionValid(){
  const byTrial=new Map();
  for(const [capture,l] of links){
   if(l.trial===null)continue;
   const c=captures.get(capture),ms=elapsed(c,l.trial);
   const state=terminals.get(l.trial)?.state;
   if(ms===null||state==="dns"||state==="dnf"&&c.checkpoint===h.checkpoints.at(-1).id)throw Error();
   const list=byTrial.get(l.trial)??[];
   if(list.some(x=>x.cp===c.checkpoint))throw Error();
   list.push({cp:c.checkpoint,distance:cps.get(c.checkpoint),ms});byTrial.set(l.trial,list);
  }
  for(const list of byTrial.values()){list.sort((a,b)=>a.distance-b.distance);for(let i=1;i<list.length;i++)if(list[i].ms<=list[i-1].ms)throw Error();}
 }
 function append(e){
  if(!e||!id(e.id)||eventIds.has(e.id))throw Error();
  if(e.kind==="start"){
   if(!exact(e,["id","kind","epoch","tick","trial"])||closed||interrupted||captures.size&&h.mode==="shared")throw Error();
   clock(e);
   if(h.mode==="shared"){if(e.trial!==null||starts.size)throw Error();for(const t of trials.keys())starts.set(t,{epoch:e.epoch,tick:e.tick});}
   else{if(!trials.has(e.trial)||starts.has(e.trial)||terminals.get(e.trial)?.state)throw Error();starts.set(e.trial,{epoch:e.epoch,tick:e.tick});}
  }else if(e.kind==="capture"){
   if(!exact(e,["id","kind","epoch","tick","checkpoint"])||closed||interrupted||!starts.size||!cps.has(e.checkpoint))throw Error();
   clock(e);captures.set(e.id,{epoch:e.epoch,tick:e.tick,checkpoint:e.checkpoint});links.set(e.id,{head:e.id,trial:null});
  }else if(e.kind==="attribute"){
   if(!exact(e,["id","kind","capture","previous","trial"])||!captures.has(e.capture)||!(e.trial===null||trials.has(e.trial)))throw Error();
   const prior=links.get(e.capture);if(prior.head!==e.previous||prior.trial===e.trial)throw Error();
   links.set(e.capture,{head:e.id,trial:e.trial});attributionValid();
  }else if(e.kind==="disposition"){
   if(!exact(e,["id","kind","trial","previous","state"])||!trials.has(e.trial)||!["dns","dnf","unresolved",null].includes(e.state)||!(e.previous===null||id(e.previous)))throw Error();
   const prior=terminals.get(e.trial);
   if((prior?.head??null)!==e.previous||(prior?.state??null)===e.state||e.state==="dns"&&starts.has(e.trial)&&h.mode==="rolling")throw Error();
   // DNS cannot have captured measurements; DNF retains intermediate splits but not a finish.
   // Disposition corrections preserve their head even when cleared.
   terminals.set(e.trial,{head:e.id,state:e.state});
   attributionValid();
  }else if(e.kind==="interrupt"){
   if(!exact(e,["id","kind","epoch"])||closed||interrupted||epoch===null||!id(e.epoch)||e.epoch===epoch)throw Error();
   interrupted=true;closed=true; // no fabricated elapsed after epoch change
  }else if(e.kind==="close"){
   if(!exact(e,["id","kind"])||closed||!starts.size)throw Error();closed=true;
  }else throw Error();
  eventIds.set(e.id,{event:e,index:events.length});events.push(e);
 }
 for(const e of input.accepted)append(e);
 let fresh=0,retries=0,last=-1;const incomingIds=new Set();
 for(const e of input.incoming){
  if(!e||incomingIds.has(e.id))return hold();incomingIds.add(e.id);
  const old=eventIds.get(e.id);
  if(old){if(fresh||old.index>=input.accepted.length||old.index<=last||!eq(old.event,e))return hold();last=old.index;retries++;}
  else{if(input.baseCount!==input.accepted.length)return hold();append(e);fresh++;}
 }
 const rows=[];
 for(const t of trials.values()){
  const byCheckpoint=new Map();
  for(const [cid,l] of links)if(l.trial===t.id){const c=captures.get(cid);byCheckpoint.set(c.checkpoint,{capture:cid,head:l.head,ms:elapsed(c,t.id)});}
  let previousMs=starts.has(t.id)?0:null,previousDistance=0;
  const splits=[];
  for(const c of h.checkpoints){
   const v=byCheckpoint.get(c.id),ms=v?.ms??null;
   splits.push({checkpoint:c.id,distance:c.distance,segmentDistance:c.distance-previousDistance,cumulativeMilliseconds:ms,segmentMilliseconds:ms!==null&&previousMs!==null?ms-previousMs:null,capture:v?.capture??null,attributionHead:v?.head??null});
   previousMs=ms;previousDistance=c.distance;
  }
  const finish=splits.at(-1).cumulativeMilliseconds;
  rows.push({...t,state:terminals.get(t.id)?.state??(finish!==null?"finished":starts.has(t.id)?closed?"unresolved":"running":closed?"unresolved":"awaiting-start"),finishMilliseconds:finish,splits});
 }
 const unmatched=[...captures].filter(([cid])=>links.get(cid).trial===null).map(([capture,c])=>({capture,checkpoint:c.checkpoint,epoch:c.epoch,tick:c.tick,head:links.get(capture).head}));
 const challenge=JSON.stringify(["bfit-practice-heat-v1",h,input.accepted,input.baseCount,input.incoming]);
 const common={status:"REVIEW_REQUIRED",authority:"none",challenge,rows,unmatched,closed,interrupted,counts:{trials:rows.length,finished:rows.filter(x=>x.state==="finished").length,captured:captures.size,unmatched:unmatched.length},draft:null,writeAuthorized:false};
 if(approval===null)return common;
 if(!exact(approval,["challenge","confirm"])||approval.challenge!==challenge||approval.confirm!==true)return hold();
 return {...common,status:"REVIEWED_DRAFT_ONLY",draft:{heat:h,events,rows,unmatched,closed,interrupted},idempotent:fresh===0};
 }catch{return hold();}
}
function practiceHeatTests(){
 const f=(mode="shared")=>({heat:{tenant:"fixture-org",session:"fixture-practice",id:"fixture-heat",mode,unit:"m",checkpoints:[100,200,300,350].map(d=>({id:"fixture-c"+d,distance:d})),trials:Array.from({length:6},(_,i)=>({id:"fixture-t"+i,athlete:"fixture-a"+i,assignment:"fixture-assignment-"+i,block:"fixture-block",repetition:1}))},accepted:[],baseCount:0,incoming:[]});
 const start=(i=0,t=null)=>({id:"fixture-start-"+i,kind:"start",epoch:"fixture-clock",tick:1000+i,trial:t});
 const cap=(i,d,tick)=>({id:"fixture-cap-"+i,kind:"capture",epoch:"fixture-clock",tick,checkpoint:"fixture-c"+d});
 const link=(i,c,t,previous="fixture-cap-"+c)=>({id:"fixture-link-"+i,kind:"attribute",capture:"fixture-cap-"+c,previous,trial:t===null?null:"fixture-t"+t});
 const close={id:"fixture-close",kind:"close"};
 const run=practiceHeatPreview;
 const setup=()=>{const x=f();x.incoming=[start(),cap(1,100,12000),cap(2,200,24000),cap(3,300,36000),cap(4,350,42000),link(1,1,0),link(2,2,0),link(3,3,0),link(4,4,0)];return x;};
 const cases=[
 ["six athletes common start",()=>{const x=f();x.incoming=[start()];return run(x).rows.every(r=>r.state==="running")}],
 ["350m cumulative and last 50m",()=>{const r=run(setup()).rows[0];return r.finishMilliseconds===41000&&r.splits[3].segmentDistance===50&&r.splits[3].segmentMilliseconds===6000}],
 ["capture first and attribute later",()=>{const x=f();x.incoming=[start(),cap(1,350,42000),close,link(1,1,3)];const r=run(x);return r.rows[3].finishMilliseconds===41000&&r.counts.finished===1}],
 ["missing checkpoint preserves later cumulative",()=>{const x=setup();x.incoming=x.incoming.filter(e=>e.id!=="fixture-link-2");const s=run(x).rows[0].splits;return s[1].cumulativeMilliseconds===null&&s[2].cumulativeMilliseconds===35000&&s[2].segmentMilliseconds===null&&s[3].segmentMilliseconds===6000}],
 ["ties across athletes permitted",()=>{const x=f();x.incoming=[start(),cap(1,350,42000),cap(2,350,42000),link(1,1,0),link(2,2,1)];const r=run(x);return r.rows[0].finishMilliseconds===r.rows[1].finishMilliseconds&&r.counts.finished===2}],
 ["first finish does not stop clock",()=>{const x=f();x.incoming=[start(),cap(1,350,42000),link(1,1,0),cap(2,350,43000),link(2,2,1)];return run(x).rows[1].finishMilliseconds===42000&&!run(x).closed}],
 ["rolling starts use own origin",()=>{const x=f("rolling");x.incoming=[start(0,"fixture-t0"),start(5000,"fixture-t1"),cap(1,350,42000),cap(2,350,43000),link(1,1,0),link(2,2,1)];const r=run(x);return r.rows[0].finishMilliseconds===41000&&r.rows[1].finishMilliseconds===37000}],
 ["unstarted rolling athlete cannot receive capture",()=>{const x=f("rolling");x.incoming=[start(0,"fixture-t0"),cap(1,350,42000),link(1,1,1)];return run(x).status==="HOLD"}],
 ["duplicate checkpoint per trial held",()=>{const x=f();x.incoming=[start(),cap(1,350,42000),cap(2,350,43000),link(1,1,0),link(2,2,0)];return run(x).status==="HOLD"}],
 ["out-of-order checkpoint times held",()=>{const x=f();x.incoming=[start(),cap(1,200,12000),cap(2,100,13000),link(1,1,0),link(2,2,0)];return run(x).status==="HOLD"}],
 ["correction retains original capture and link",()=>{const x=f();x.incoming=[start(),cap(1,350,42000),link(1,1,0),link(2,1,1,"fixture-link-1")];const r=run(x);return r.rows[0].finishMilliseconds===null&&r.rows[1].finishMilliseconds===41000&&r.rows[1].splits[3].capture==="fixture-cap-1"}],
 ["stale attribution head held",()=>{const x=f();x.incoming=[start(),cap(1,350,42000),link(1,1,0),link(2,1,1)];return run(x).status==="HOLD"}],
 ["unlink retains unmatched capture",()=>{const x=f();x.incoming=[start(),cap(1,350,42000),link(1,1,0),link(2,1,null,"fixture-link-1")];return run(x).unmatched.length===1}],
 ["unknown new epoch cannot calculate elapsed",()=>{const x=f();x.incoming=[start(),{...cap(1,350,42000),epoch:"fixture-other-clock"}];return run(x).status==="HOLD"}],
 ["interruption retains prior captures only",()=>{const x=setup();x.incoming.push({id:"fixture-interrupt",kind:"interrupt",epoch:"fixture-new-clock"});const r=run(x);return r.interrupted&&r.rows[0].state==="finished"&&r.rows[1].state==="unresolved"}],
 ["backward clock held",()=>{const x=f();x.incoming=[start(),cap(1,350,999)];return run(x).status==="HOLD"}],
 ["closed heat does not accept fresh capture",()=>{const x=f();x.incoming=[start(),close,cap(1,350,42000)];return run(x).status==="HOLD"}],
 ["DNS explicit without fabricated finish",()=>{const x=f();x.incoming=[{id:"fixture-dns",kind:"disposition",trial:"fixture-t2",previous:null,state:"dns"},start(),close];const r=run(x);return r.rows[2].state==="dns"&&r.rows[2].finishMilliseconds===null}],
 ["DNF retains intermediate split",()=>{const x=f();x.incoming=[start(),cap(1,100,12000),link(1,1,0),{id:"fixture-dnf",kind:"disposition",trial:"fixture-t0",previous:null,state:"dnf"},close];const r=run(x);return r.rows[0].state==="dnf"&&r.rows[0].splits[0].cumulativeMilliseconds===11000&&r.rows[0].finishMilliseconds===null}],
 ["DNF cannot silently retain finish",()=>{const x=setup();x.incoming.push({id:"fixture-dnf",kind:"disposition",trial:"fixture-t0",previous:null,state:"dnf"});return run(x).status==="HOLD"}],
 ["cleared disposition keeps correction head",()=>{const x=f();x.incoming=[{id:"fixture-dns",kind:"disposition",trial:"fixture-t0",previous:null,state:"dns"},{id:"fixture-clear",kind:"disposition",trial:"fixture-t0",previous:"fixture-dns",state:null},{id:"fixture-again",kind:"disposition",trial:"fixture-t0",previous:null,state:"dns"}];return run(x).status==="HOLD"}],
 ["exact retry no duplicate",()=>{const x=setup();const p=run(x),r=run(x,{challenge:p.challenge,confirm:true});x.accepted=r.draft.events;x.baseCount=x.accepted.length;const v=run(x);return v.counts.captured===4&&v.rows[0].finishMilliseconds===41000}],
 ["stale writer held",()=>{const x=f();x.accepted=[start()];x.incoming=[cap(1,350,42000)];return run(x).status==="HOLD"}],
 ["wrong checkpoint held",()=>{const x=f();x.incoming=[start(),cap(1,999,42000)];return run(x).status==="HOLD"}],
 ["duplicate athlete held",()=>{const x=f();x.heat.trials[1].athlete=x.heat.trials[0].athlete;return run(x).status==="HOLD"}],
 ["approval exact and draft only",()=>{const x=setup(),p=run(x);return run(x,{challenge:p.challenge+"x",confirm:true}).status==="HOLD"&&run(x,{challenge:p.challenge,confirm:true}).status==="REVIEWED_DRAFT_ONLY"&&!p.writeAuthorized}],
 ["input unchanged",()=>{const x=setup(),before=JSON.stringify(x);run(x);return JSON.stringify(x)===before}]
 ];
 return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {practiceHeatPreview,practiceHeatTests};
