import {replayWorkspace} from "./durable-workspace-replay.fixture.mjs";
import {compile} from "./multisession-day.fixture.mjs";
export function runSyntheticTests(){
 const scope={tenant:"fixture-team",subject:"fixture-owner",epoch:1},d1="2027-09-01",d2="2027-09-02",history=[];let n=0,serial=0;
 const ok=(x,m="")=>{if(!x)throw Error("revision "+n+" "+m);n++;};
 const read=date=>replayWorkspace({scope,history,readDate:date});
 const command=(type,fields)=>({id:"fixture-event-"+(++serial),epoch:1,expectedVersion:history.length,type,...fields});
 const accept=(type,fields)=>{const c=command(type,fields),r=replayWorkspace({scope,history,command:c});ok(r.status==="fixture-validated",type+" "+r.reason);history.push(c);return c;};
 const reject=(type,fields)=>{const before=JSON.stringify(read(d2));ok(replayWorkspace({scope,history,command:command(type,fields)}).status==="review",type);ok(JSON.stringify(read(d2))===before,"rejected revision mutated report");};
 const raw="Session 1: Strength\nSquat 2x5 @60 kg total",next="Session 1: Strength\nSquat 3x5 @60 kg total";
 const row=(line)=>({draftLineId:line.id,exercise:"fixture-squat",role:"develop",quality:"strength",basis:"total",confirmed:true,setup:{sourceExercise:"squat",equipment:"fixture-barbell",target:"fixture-quads",setType:"working",loadConvention:"total-external"}});
 const rows=(date,text)=>compile({dayId:read(date).day.source.dayId,localDate:date,raw:text}).sessions.flatMap(s=>s.blocks.flatMap(b=>b.lines)).map(row);
 accept("setup",{plan:{id:"fixture-plan",label:"Revision week",mode:"cycle",start:d1,end:"2027-09-07",cycles:[]}});
 for(const date of [d1,d2]){accept("save-day",{date,raw});accept("review-day",{date,resolutions:[]});accept("assign-day",{date,rows:rows(date,raw),confirmed:true});}
 const first=read(d1).day.workout.sessions[0],second=read(d2).day.workout.sessions[0],target={date:d1,sessionId:first.id,lineId:first.lines[0].id,bout:1};
 accept("start",{date:d1,sessionId:first.id});
 accept("record",{...target,status:"completed",values:{reps:5,load:60,strength_direct_set:1},correctionId:null});
 const attempt=read(d1).ledger.attemptHeads[0];accept("benchmark",{attemptId:attempt.id,conditions:"matched",confirmed:true});accept("close",{date:d1,sessionId:first.id,completion:"partial"});
 const historical=read(d1);
 const revision={date:d2,priorRevision:1,raw:next,resolutions:[],rows:rows(d2,next),confirmed:true};
 reject("revise-day",{...revision,confirmed:false});reject("revise-day",{...revision,priorRevision:2});reject("revise-day",{...revision,rows:[]});
 reject("revise-day",{...revision,raw:"off",rows:[]});reject("revise-day",{...revision,raw:next.replace("Strength","Other"),rows:rows(d2,next.replace("Strength","Other"))});
 reject("revise-day",{...revision,date:d1,rows:rows(d1,next)});
 accept("pause",{date:d2});reject("revise-day",revision);accept("resume",{date:d2,confirmed:true});
 accept("revise-day",revision);
 let r=read(d2),s=r.day.workout.sessions[0];
 ok(s.id===second.id&&s.revision===2&&s.lines[0].id!==second.lines[0].id);
 ok(s.lines[0].protocol===second.lines[0].protocol&&s.lines[0].context.exercise===second.lines[0].context.exercise);
 ok(r.day.source.dayRevision===2&&r.day.source.raw===next&&r.day.priorRevisions.length===1);
 ok(r.day.priorRevisions[0].raw===raw&&r.day.priorRevisions[0].sessions[0].lines[0].id===second.lines[0].id);
 ok(r.day.workload.metrics[0].planned===3&&r.day.workload.metrics[0].actualKnownSubtotal===null);
 const stableDay=d=>({...d,source:{...d.source,version:null}});ok(JSON.stringify(stableDay(read(d1).day))===JSON.stringify(stableDay(historical.day))&&JSON.stringify(r.performance)===JSON.stringify(historical.performance),"historical content and benchmark");
 ok(JSON.stringify(r.ledger.attemptHeads)===JSON.stringify(historical.ledger.attemptHeads));
 reject("revise-day",revision);
 const third=next.replace("60 kg","65 kg");
 accept("revise-day",{date:d2,priorRevision:2,raw:third,resolutions:[],rows:rows(d2,third),confirmed:true});
 const updated=read(d2),t=updated.day.workout.sessions[0];ok(t.id===s.id&&t.revision===3&&t.lines[0].protocol!==s.lines[0].protocol);
 ok(new Set([second.lines[0].id,s.lines[0].id,t.lines[0].id]).size===3);
 ok(updated.day.priorRevisions.map(x=>x.revision).join(",")==="1,2");
 ok(JSON.stringify(updated)===JSON.stringify(read(d2)));
 accept("start",{date:d2,sessionId:t.id});
 reject("record",{date:d2,sessionId:t.id,lineId:s.lines[0].id,bout:1,status:"completed",values:{reps:5,load:60},correctionId:null});
 reject("revise-day",{date:d2,priorRevision:3,raw:next,resolutions:[],rows:rows(d2,next),confirmed:true});
 accept("record",{date:d2,sessionId:t.id,lineId:t.lines[0].id,bout:1,status:"completed",values:{reps:5,load:65,strength_direct_set:1},correctionId:null});
 ok(read(d2).ledger.attemptHeads.length===2&&read(d2).day.priorRevisions.length===2);
 // Retiring the first comparison protocol must not rename a later athlete's existing benchmark.
 history.length=0;
 accept("setup",{plan:{id:"fixture-plan",label:"Anchor test",mode:"cycle",start:d1,end:d2,cycles:[]}});
 for(const [date,text] of [[d1,raw],[d2,raw.replace("60 kg","65 kg")]]){
  accept("save-day",{date,raw:text});accept("review-day",{date,resolutions:[]});accept("assign-day",{date,rows:rows(date,text),confirmed:true});
 }
 const later=read(d2).day.workout.sessions[0],early=read(d1).day.workout.sessions[0];
 accept("start",{date:d2,sessionId:later.id});
 accept("record",{date:d2,sessionId:later.id,lineId:later.lines[0].id,bout:1,status:"completed",values:{reps:5,load:65,strength_direct_set:1},correctionId:null});
 accept("benchmark",{attemptId:read(d2).ledger.attemptHeads[0].id,conditions:"matched",confirmed:true});
 const before=read(d2).performance;ok(before.details[0].protocol.startsWith(early.lines[0].protocol+"-"));
 const changed=raw.replace("Squat","Deadlift");
 accept("revise-day",{date:d1,priorRevision:1,raw:changed,resolutions:[],rows:rows(d1,changed).map(x=>({...x,exercise:"fixture-deadlift",setup:{...x.setup,sourceExercise:"deadlift"}})),confirmed:true});
 ok(JSON.stringify(read(d2).performance)===JSON.stringify(before),"retired anchor remains stable");
 ok(read(d1).day.workout.sessions[0].lines[0].context.exercise==="fixture-deadlift");
 return n;
}
