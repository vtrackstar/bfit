// Research queue. Stable slot identity; order is not attendance or actual performance.
function practiceQueuePreview(input,approval=null){
 const hold=()=>({status:"HOLD",authority:"none",draft:null,writeAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 try{
 if(!exact(input,["queue","accepted","baseCount","incoming"])||!Array.isArray(input.accepted)||!Array.isArray(input.incoming)||input.accepted.length+input.incoming.length>4000||!Number.isSafeInteger(input.baseCount)||input.baseCount<0||input.baseCount>input.accepted.length)return hold();
 const q=input.queue;
 if(!exact(q,["tenant","session","station","slots"])||![q.tenant,q.session,q.station].every(id)||!Array.isArray(q.slots)||!q.slots.length||q.slots.length>1000)return hold();
 const slots=new Map(),logical=new Set(),order=[],away=new Set(),served=new Set(),events=[],eventIds=new Map();let active=null;
 for(const s of q.slots){
  if(!exact(s,["id","athlete","assignment","block","attempt"])||![s.id,s.athlete,s.assignment,s.block].every(id)||!Number.isSafeInteger(s.attempt)||s.attempt<1||s.attempt>1000||slots.has(s.id))return hold();
  const k=JSON.stringify([s.assignment,s.block,s.attempt]);if(logical.has(k))return hold();
  logical.add(k);slots.set(s.id,s);order.push(s.id);
 }
 const pending=x=>slots.has(x)&&!served.has(x)&&x!==active;
 const next=()=>order.find(x=>pending(x)&&!away.has(slots.get(x).athlete))??null;
 function append(e){
  if(!e||!id(e.id)||eventIds.has(e.id))throw Error();
  if(e.kind==="move"){
   if(!exact(e,["id","kind","slot","before"])||!pending(e.slot)||!(e.before===null||pending(e.before))||e.slot===e.before)throw Error();
   const old=order.indexOf(e.slot);order.splice(old,1);const pos=e.before===null?order.length:order.indexOf(e.before);order.splice(pos,0,e.slot);
   if(old===pos)throw Error();
  }else if(e.kind==="availability"){
   if(!exact(e,["id","kind","athlete","away"])||!id(e.athlete)||!order.some(x=>pending(x)&&slots.get(x).athlete===e.athlete)||typeof e.away!=="boolean"||away.has(e.athlete)===e.away||active!==null&&slots.get(active).athlete===e.athlete)throw Error();
   if(e.away)away.add(e.athlete);else away.delete(e.athlete);
  }else if(e.kind==="call"){
   if(!exact(e,["id","kind","slot"])||active!==null||!pending(e.slot)||away.has(slots.get(e.slot).athlete))throw Error();
   active=e.slot;
  }else if(e.kind==="release"){
   if(!exact(e,["id","kind","slot","disposition"])||active===null||e.slot!==active||!["served","return"].includes(e.disposition))throw Error();
   if(e.disposition==="served")served.add(e.slot);active=null;
  }else throw Error();
  eventIds.set(e.id,{event:e,index:events.length});events.push(e);
 }
 for(const e of input.accepted)append(e);
 let fresh=0,last=-1;const incomingIds=new Set();
 for(const e of input.incoming){
  if(!e||incomingIds.has(e.id))return hold();incomingIds.add(e.id);
  const old=eventIds.get(e.id);
  if(old){if(fresh||old.index>=input.accepted.length||old.index<=last||!eq(old.event,e))return hold();last=old.index;}
  else{if(input.baseCount!==input.accepted.length)return hold();append(e);fresh++;}
 }
 const rows=order.map(x=>({...slots.get(x),queueState:served.has(x)?"served":x===active?"active":away.has(slots.get(x).athlete)?"away":"waiting"}));
 const challenge=JSON.stringify(["bfit-practice-queue-v1",q,input.accepted,input.baseCount,input.incoming]);
 const common={status:"REVIEW_REQUIRED",authority:"none",rows,active,next:active===null?next():null,challenge,draft:null,writeAuthorized:false,attendanceChanged:false,actualHistoryChanged:false};
 if(approval===null)return common;
 if(!exact(approval,["challenge","confirm"])||approval.challenge!==challenge||approval.confirm!==true)return hold();
 return {...common,status:"REVIEWED_DRAFT_ONLY",draft:{queue:q,events,rows,active,next:common.next},idempotent:fresh===0};
 }catch{return hold();}
}
function practiceQueueTests(){
 const f=()=>({queue:{tenant:"fixture-org",session:"fixture-session",station:"fixture-lj",slots:Array.from({length:6},(_,i)=>({id:"fixture-s"+i,athlete:"fixture-a"+i,assignment:"fixture-assignment-"+i,block:"fixture-lj",attempt:1}))},accepted:[],baseCount:0,incoming:[]});
 const move=(i,s,b)=>({id:"fixture-move-"+i,kind:"move",slot:"fixture-s"+s,before:b===null?null:"fixture-s"+b});
 const away=(i,a,value)=>({id:"fixture-away-"+i,kind:"availability",athlete:"fixture-a"+a,away:value});
 const call=(i,s)=>({id:"fixture-call-"+i,kind:"call",slot:"fixture-s"+s});
 const release=(i,s,disposition)=>({id:"fixture-release-"+i,kind:"release",slot:"fixture-s"+s,disposition});
 const run=practiceQueuePreview;
 const cases=[
 ["default first athlete",()=>run(f()).next==="fixture-s0"],
 ["move athlete to end preserves identities",()=>{const x=f();x.incoming=[move(1,0,null)];const r=run(x);return r.next==="fixture-s1"&&r.rows.at(-1).assignment==="fixture-assignment-0"&&r.rows.at(-1).id==="fixture-s0"}],
 ["move before another athlete",()=>{const x=f();x.incoming=[move(1,4,1)];return run(x).rows[1].athlete==="fixture-a4"}],
 ["temporarily away skips without removing",()=>{const x=f();x.incoming=[away(1,0,true)];const r=run(x);return r.next==="fixture-s1"&&r.rows[0].queueState==="away"&&r.rows.length===6}],
 ["return retains previous order",()=>{const x=f();x.incoming=[away(1,0,true),away(2,0,false)];return run(x).next==="fixture-s0"}],
 ["away affects pending slots",()=>{const x=f();x.queue.slots.push({...x.queue.slots[0],id:"fixture-s6",attempt:2});x.incoming=[away(1,0,true)];return run(x).rows.filter(s=>s.queueState==="away").length===2}],
 ["active athlete cannot be moved",()=>{const x=f();x.incoming=[call(1,0),move(1,0,null)];return run(x).status==="HOLD"}],
 ["active athlete cannot be marked away",()=>{const x=f();x.incoming=[call(1,0),away(1,0,true)];return run(x).status==="HOLD"}],
 ["away athlete cannot be called",()=>{const x=f();x.incoming=[away(1,0,true),call(1,0)];return run(x).status==="HOLD"}],
 ["explicit call of other waiting athlete",()=>{const x=f();x.incoming=[call(1,3)];return run(x).active==="fixture-s3"}],
 ["release does not fabricate actual or attendance",()=>{const x=f();x.incoming=[call(1,0),release(1,0,"served")];const r=run(x);return r.next==="fixture-s1"&&r.rows[0].queueState==="served"&&!r.actualHistoryChanged&&!r.attendanceChanged}],
 ["return active turn to waiting",()=>{const x=f();x.incoming=[call(1,0),release(1,0,"return")];return run(x).next==="fixture-s0"}],
 ["served turn cannot be reordered",()=>{const x=f();x.incoming=[call(1,0),release(1,0,"served"),move(1,0,null)];return run(x).status==="HOLD"}],
 ["foreign slot rejected",()=>{const x=f();x.incoming=[move(1,99,null)];return run(x).status==="HOLD"}],
 ["duplicate logical slot rejected",()=>{const x=f();x.queue.slots.push({...x.queue.slots[0],id:"fixture-other"});return run(x).status==="HOLD"}],
 ["stale reorder rejected",()=>{const x=f();x.accepted=[move(1,0,null)];x.incoming=[move(2,1,null)];return run(x).status==="HOLD"}],
 ["exact retry preserves order",()=>{const x=f();x.incoming=[move(1,0,null)];x.accepted=x.incoming.slice();x.baseCount=1;return run(x).next==="fixture-s1"}],
 ["no release without active turn",()=>{const x=f();x.incoming=[{id:"fixture-release",kind:"release",slot:null,disposition:"served"}];return run(x).status==="HOLD"}],
 ["no mutation and draft only",()=>{const x=f(),before=JSON.stringify(x),p=run(x);return JSON.stringify(x)===before&&run(x,{challenge:p.challenge,confirm:true}).status==="REVIEWED_DRAFT_ONLY"&&!p.writeAuthorized}]
 ];
 return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {practiceQueuePreview,practiceQueueTests};
