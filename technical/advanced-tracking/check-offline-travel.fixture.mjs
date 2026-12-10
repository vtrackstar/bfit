import {batchTransition,syncOfflineBatch} from "./offline-workout-batch.fixture.mjs";
import {replayWorkspace} from "./durable-workspace-replay.fixture.mjs";
export async function runSyntheticTests(){
 const scope={tenant:"fixture-team",subject:"fixture-owner",epoch:1},device={...scope,device:"fixture-browser"},d1="2027-09-01",d2="2027-09-03",d3="2027-09-07",day=86400000;
 let history=[],serial=0,n=0,now=100000,current=null,reads=[],failDate=null;
 const ok=(x,m="")=>{if(!x)throw Error("travel "+n+" "+m);n++;};
 const reject=fn=>{let bad=false;try{fn();}catch{bad=true;}ok(bad);};
 const report=date=>replayWorkspace({scope,history,readDate:date});
 const accept=(type,fields)=>{const c={id:"fixture-server-"+(++serial),epoch:1,expectedVersion:history.length,type,...fields};const r=replayWorkspace({scope,history,command:c});ok(r.status==="fixture-validated",type);history.push(c);};
 accept("setup",{plan:{id:"fixture-plan",label:"Travel week",mode:"cycle",start:d1,end:d3,cycles:[]}});
 for(const date of [d1,d2,d3]){
  accept("save-day",{date,raw:"Session 1: Strength\nSquat 2x5 @60 kg total"});accept("review-day",{date,resolutions:[]});
  const line=report(date).day.source.review.candidate.sessions[0].blocks[0].lines[0];
  accept("assign-day",{date,confirmed:true,rows:[{draftLineId:line.id,exercise:"fixture-squat",role:"develop",quality:"strength",basis:"total",confirmed:true,setup:{sourceExercise:"squat",equipment:"fixture-barbell",target:"fixture-quads",setType:"working",loadConvention:"total-external"}}]});
 }
 const base=history.length,s1=report(d1).day.workout.sessions[0].id,s2=report(d2).day.workout.sessions[0].id,s3=report(d3).day.workout.sessions[0].id;
 const apply=a=>{const r=batchTransition(device,current,a);if(a.type!=="read")current=r;return r;};
 const store={apply:async a=>apply(a),read:async()=>apply({type:"read"})};
 const download=(date,sessionId,type="download-additional")=>apply({type,report:report(date),sessionId,now,captureDays:7});
 download(d1,s1,"download");download(d2,s2);download(d3,s3);ok(current.additional.length===2);
 reject(()=>download(d2,s2));reject(()=>apply({type:"download-additional",report:{...report(d2),version:base+1},sessionId:s2,now}));
 apply({type:"discard-empty",sessionId:s3,confirmed:true});ok(current.additional.length===1);download(d3,s3);
 const append=(sessionId,kind,fields={})=>apply({type:"append",sessionId,kind,fields,id:"fixture-local-"+(++serial),now});
 const record=(sessionId,bout)=>{const p=[current.packet,...current.additional.map(x=>x.packet)].find(x=>x.sessionId===sessionId);return append(sessionId,"record",{lineId:p.lines[0].id,bout,status:"completed",values:{reps:5,load:60,strength_direct_set:1},correctionId:null});};
 append(s1,"start");record(s1,1);
 now+=2*day;append(s2,"start");record(s2,1);ok(current.commands.length===4);
 apply({type:"pause-local",sessionId:s2});reject(()=>record(s2,2));record(s1,2);append(s1,"close",{completion:"completed"});
 apply({type:"resume-local",sessionId:s2,confirmed:true});record(s2,2);append(s2,"close",{completion:"completed"});
 reject(()=>apply({type:"discard-empty",sessionId:s1,confirmed:true}));
 now+=5*day+1;reject(()=>append(s3,"start"));ok(current.commands.length===8);ok(history.length===base);
 ok(current.commands.every((c,i)=>c.expectedVersion===base+i));
 ok(batchTransition(device,current,{type:"read"}).additional.length===2);
 reject(()=>batchTransition(device,{...current,commands:current.commands.map((c,i)=>i===3?{...c,expectedVersion:base}:c)},{type:"read"}));
 const transport={async append(c){const old=history.find(x=>x.id===c.id);if(old)return {status:"replayed",scope,commandId:c.id,version:old.expectedVersion+1};const r=replayWorkspace({scope,history,command:c});if(r.status!=="fixture-validated")return {status:"rejected",scope,commandId:c.id};history.push(c);return {status:"applied",scope,commandId:c.id,version:r.version};},async read(date){reads.push(date);if(date===failDate)throw Error("read failure");return report(date);}};
 failDate=d2;const sync=()=>syncOfflineBatch({scope:device,store,transport,confirmed:true});
 ok((await sync()).status==="held");ok(current.receipts.length===8&&history.length===base+8);ok(reads.includes(d1)&&reads.includes(d2));
 failDate=null;ok((await sync()).status==="synced");ok(current===null&&history.length===base+8);
 ok(report(d1).day.workload.metrics[0].actualKnownSubtotal===2&&report(d2).day.workload.metrics[0].actualKnownSubtotal===2);
 ok(report(d1).ledger.sessions.filter(x=>x.completion==="completed").length===2);
 ok(report(d3).day.workout.sessions[0].status.lifecycle==="scheduled");
 return n;
}
