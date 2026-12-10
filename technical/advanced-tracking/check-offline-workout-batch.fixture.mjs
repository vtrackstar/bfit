import {makeOfflinePacket,batchTransition,syncOfflineBatch} from "./offline-workout-batch.fixture.mjs";
import {replayWorkspace} from "./durable-workspace-replay.fixture.mjs";
export async function runSyntheticTests(){
 const scope={tenant:"fixture-team",subject:"fixture-owner",epoch:1},device={...scope,device:"fixture-browser"},date="2027-09-01";
 let history=[],serial=0,n=0,now=100000,current=null,mode="",calls=0;
 const ok=(x,m="")=>{if(!x)throw Error("offline batch "+n+" "+m);n++;};
 const reject=fn=>{let bad=false;try{fn();}catch{bad=true;}ok(bad);};
 const report=()=>replayWorkspace({scope,history,readDate:date});
 const accept=(type,fields)=>{const c={id:"fixture-server-"+(++serial),epoch:1,expectedVersion:history.length,type,...fields};const r=replayWorkspace({scope,history,command:c});ok(r.status==="fixture-validated",type);history.push(c);};
 const seed=()=>{
  history=[];current=null;
  accept("setup",{plan:{id:"fixture-plan",label:"Synthetic week",mode:"cycle",start:date,end:"2027-09-07",cycles:[]}});
  accept("save-day",{date,raw:"Session 1: Strength\nSquat 2x5 @60 kg total"});
  accept("review-day",{date,resolutions:[]});
  const line=report().day.source.review.candidate.sessions[0].blocks[0].lines[0];
  accept("assign-day",{date,confirmed:true,rows:[{draftLineId:line.id,exercise:"fixture-squat",role:"develop",quality:"strength",basis:"total",confirmed:true,setup:{sourceExercise:"squat",equipment:"fixture-barbell",target:"fixture-quads",setType:"working",loadConvention:"total-external"}}]});
 };
 const apply=a=>{const next=batchTransition(device,current,a);if(a.type!=="read")current=next;return next;};
 const store={apply:async a=>apply(a),read:async()=>apply({type:"read"})};
 const transport={async append(c){calls++;if(mode==="before"){mode="";throw Error("offline");}const old=history.find(x=>x.id===c.id);
   if(old){if(JSON.stringify(old)!==JSON.stringify(c))throw Error("mismatched exact retry");return {status:"replayed",scope,commandId:c.id,version:old.expectedVersion+1};}
   const r=replayWorkspace({scope,history,command:c});if(r.status!=="fixture-validated")return {status:"rejected",scope,commandId:c.id};
   history.push(c);if(mode==="after"){mode="";throw Error("lost receipt");}return {status:"applied",scope,commandId:c.id,version:r.version};
 },async read(){if(mode==="read")throw Error("read unavailable");return report();}};
 const sync=confirmed=>syncOfflineBatch({scope:device,store,transport,confirmed});
 const append=(kind,fields={})=>apply({type:"append",id:"fixture-local-"+(++serial),kind,fields,now});
 const download=()=>apply({type:"download",report:report(),sessionId:report().day.workout.sessions[0].id,now});
 const record=(bout,values={reps:5,load:60,strength_direct_set:1},status="completed")=>append("record",{lineId:current.packet.lines[0].id,bout,status,values,correctionId:null});
 seed();
 const r=report(),session=r.day.workout.sessions[0];
 const packet=makeOfflinePacket(device,r,session.id,now);ok(packet.baseVersion===4&&packet.lines[0].bouts===2);
 ok(!JSON.stringify(packet).includes("attempts"));reject(()=>makeOfflinePacket({...device,subject:"fixture-other"},r,session.id,now));reject(()=>makeOfflinePacket(device,{...r,paused:[date]},session.id,now));reject(()=>makeOfflinePacket(device,{...r,drafts:[{sessionId:session.id}]},session.id,now));
 download();reject(download);ok(current.packet.sequence.length===2);reject(()=>batchTransition(device,{...current,packet:{...current.packet,sequence:[current.packet.sequence[0],current.packet.sequence[0]]}},{type:"read"}));
 reject(()=>apply({type:"discard-empty",confirmed:false}));apply({type:"discard-empty",confirmed:true});ok(current===null);
 download();reject(()=>record(1));apply({type:"pause-local"});ok(current.localPaused);reject(()=>append("start"));reject(()=>apply({type:"resume-local",confirmed:false}));apply({type:"resume-local",confirmed:true});append("start");reject(()=>append("start"));
 apply({type:"pause-local"});reject(()=>record(1));apply({type:"resume-local",confirmed:true});ok(!current.localPaused);
 reject(()=>record(1,{reps:-5}));reject(()=>record(1,{reps:5,unexpected:1}));reject(()=>record(1,{reps:0}));reject(()=>record(1,{reps:5.5}));reject(()=>record(1,{reps:5},"skipped"));
 record(1);reject(()=>apply({type:"discard-empty",confirmed:true}));reject(()=>record(1));reject(()=>append("close",{completion:"completed"}));
 now+=86400001;reject(()=>record(2));now-=86400001;record(2,{reps:5,load:61,strength_direct_set:1});append("close",{completion:"completed"});reject(()=>record(2));
 ok(report().ledger.attemptHeads.length===0&&history.length===4);
 ok(current.commands.map(c=>c.expectedVersion).join(",")==="4,5,6,7");ok((await sync(false)).status==="review"&&calls===0);
 mode="after";ok((await sync(true)).status==="held");ok(current.sealed&&current.receipts.length===0&&history.length===5);
 reject(()=>append("start"));const first=current.commands[0].id;ok(history[4].id===first);
 mode="read";ok((await sync(true)).status==="held");ok(current.receipts.length===4&&history.length===8);
 const before=calls;mode="";ok((await sync(true)).status==="synced");ok(calls===before&&current===null&&history.length===8);
 ok(report().ledger.attemptHeads.length===2&&report().ledger.sessions[0].completion==="completed");
 ok(report().day.workload.metrics[0].actualKnownSubtotal===2);
 seed();download();append("start");record(1);append("close",{completion:"partial"});
 // Independent device advances authoritative version before any replay.
 accept("recovery",{date,values:{sleep:7,fatigue:null,soreness:null}});
 ok((await sync(true)).status==="conflict"&&current.receipts.length===0&&current.commands.length===3);ok(history.length===5);
 const count=calls;ok((await sync(true)).status==="conflict"&&calls===count);reject(()=>apply({type:"clear",readVersion:100}));
 seed();download();append("start");record(1);append("close",{completion:"partial"});
 mode="after";ok((await sync(true)).status==="held");accept("recovery",{date,values:{sleep:7,fatigue:null,soreness:null}});
 const conflict=await sync(true);ok(conflict.status==="conflict"&&conflict.accepted===1&&conflict.pending===2);
 ok(current.receipts.length===1&&report().ledger.attemptHeads.length===0);
 return n;
}
