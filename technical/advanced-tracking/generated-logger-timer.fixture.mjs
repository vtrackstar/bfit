// Isolated interval timer: guidance only, never an actual workout record.
import {createAuthor} from "./program-authoring.fixture.mjs";
import {createFixtureExecution} from "./reviewed-execution.fixture.mjs";
function makeTimer(engine){
 let timer=null;
 const deny=reason=>({status:"review",reason});
 const stamp=n=>Number.isSafeInteger(n)&&n>=0;
 function start({date,sessionId,lineId,now}={}){
  const s=engine.view(date).sessions?.find(x=>x.id===sessionId),l=s?.lines.find(x=>x.id===lineId),c=l?.context;
  if(timer?.status==="running"||timer?.status==="paused"||s?.status.lifecycle!=="started"||c?.kind!=="endurance"||typeof c.finalRecovery!=="boolean"||!stamp(now))return deny("choose an active reviewed interval");
  const steps=[];
  for(let i=1;i<=l.bouts;i++){steps.push({bout:i,role:"work",seconds:c.workSeconds});if(i<l.bouts||c.finalRecovery)steps.push({bout:i,role:"recovery",seconds:c.restSeconds});}
  if(!steps.length||steps.some(s=>!Number.isFinite(s.seconds)||s.seconds<=0||!Number.isSafeInteger(s.seconds*1000))||steps.reduce((sum,s)=>sum+s.seconds,0)>86400)return deny("timer duration outside sample limits");
  timer={date,sessionId,lineId,steps,status:"running",started:now,last:now,elapsed:0};return view(now);
 }
 function view(now){
  if(!timer)return {status:"idle"};
  if(!stamp(now)||now<timer.last)return deny("clock needs review");
  if(timer.status==="running"){
   const session=engine.view(timer.date).sessions?.find(s=>s.id===timer.sessionId);
   if(session?.status.lifecycle!=="started"){timer.status="stopped";}
   else{timer.elapsed+=now-timer.last;}
  }
  timer.last=now;
  let remaining=timer.elapsed;
  for(const [i,s] of timer.steps.entries()){
   if(remaining<s.seconds*1000)return {status:timer.status,step:i+1,total:timer.steps.length,bout:s.bout,role:s.role,secondsRemaining:Math.ceil((s.seconds*1000-remaining)/1000),trainingLogged:false};
   remaining-=s.seconds*1000;
  }
  if(timer.status==="running")timer.status="finished";
  return {status:timer.status,step:null,total:timer.steps.length,secondsRemaining:0,trainingLogged:false};
 }
 function pause(now){const t=view(now);if(t.status!=="running")return deny("timer not running");timer.status="paused";return view(now);}
 function resume(now){const t=view(now);if(t.status!=="paused")return deny("timer not paused");const s=engine.view(timer.date).sessions?.find(s=>s.id===timer.sessionId);if(s?.status.lifecycle!=="started")return deny("workout not active");timer.status="running";return view(now);}
 function stop(){timer=null;return {status:"idle"};}
 return {start,view,pause,resume,stop};
}
export const createIntervalTimer=makeTimer;
function tests(makeAuthor,makeExecution,makeTimer){
 const date="2027-02-01",author=makeAuthor(),grant={tenant:"fixture-team",subject:"fixture-person",actor:"fixture-person",scope:"fixture-self-log",active:true,epoch:1};
 const raw="Session 1: Track\n2 x flying 10m\n2 x braking trials\n2 x planned cuts (3 cuts per trial)\n2 x reactive agility trials\nSession 2: Gym\nSquat 2x5 @60 kg\n3x30s ISO total @70%\nSession 3: Run\n3 x (30s hard / 60s walk)";
 let n=0;const ok=x=>{if(!x)throw Error("generated "+n);n++;};
 author.setup({id:"fixture-plan",label:"Sample",mode:"cycle",start:date,end:"2027-02-28",cycles:[]});author.save({localDate:date,raw,expectedVersion:1});const p=author.preview(date);
 const review=(resolutions)=>author.review({localDate:date,expectedVersion:p.version,dayRevision:p.dayRevision,raw,confirmed:true,resolutions});
 const resolutions=[{line:7,choice:"total"},{line:8,choice:"mvc"},{line:10,choice:"omit"}];
 ok(p.candidate.status==="review");ok(!review([]).ok);ok(!review([{line:7,choice:"per side"},...resolutions.slice(1)]).ok);ok(review(resolutions).ok);ok(author.preview(date).raw===raw);ok(author.preview(date).review.candidate.raw.includes("omit final recovery"));
 const lines=p.candidate.sessions.flatMap(s=>s.blocks.flatMap(b=>b.lines));
 const ag=(task,direction,stimulus)=>({task,surface:"fixture-track",direction,stimulus,approachM:10});
 const rows=[
 {exercise:"fixture-fly",quality:"max-velocity",setup:{surface:"fixture-track",runInM:20,timing:"gates",effort:"max-intent"}},
 {exercise:"fixture-brake",quality:"braking",setup:ag("fixture-brake","straight","none")},
 {exercise:"fixture-cut",quality:"planned-cod",setup:ag("fixture-cut","mixed","none")},
 {exercise:"fixture-react",quality:"reactive-agility",setup:ag("fixture-react","mixed","visual")},
 {exercise:"fixture-squat",quality:"strength",setup:{sourceExercise:"squat",equipment:"fixture-barbell",target:"fixture-quads",setType:"working"}},
 {exercise:"fixture-iso",quality:"strength",setup:{mode:"yielding",jointAngleDeg:90,intensityReference:"mvc",targetPercent:70,position:"fixture-wall"}},
 {exercise:"fixture-run",quality:"conditioning",setup:{surface:"fixture-track",effortReference:"perceived-effort",recovery:"walk",finalRecovery:false}}
 ].map((r,i)=>({...r,draftLineId:lines[i].id,role:"develop",basis:"total",confirmed:true}));
 const m=makeExecution(author,grant),prep=(reviewRows=rows)=>m.prepare({date,reviewRows});
 ok(prep(rows.map((r,i)=>i===3?{...r,setup:{...r.setup,stimulus:"none"}}:r)).status==="review");
 ok(prep(rows.map((r,i)=>i===0?{...r,setup:{...r.setup,runInM:0}}:r)).status==="review");
 const x=prep();ok(x.status==="fixture-executable-preview");ok(x.catalog[4].raw==="Squat 2x5 @60 kg"&&x.catalog[4].interpretedRaw.endsWith(" total"));
 ok(review([...resolutions.slice(0,2),{line:10,choice:"include"}]).ok);ok(m.admit({date,token:x.token,confirmed:true}).status==="review");ok(review(resolutions).ok);
 const y=prep();ok(m.admit({date,token:y.token,confirmed:true}).status==="fixture-assigned");
 const bin=measure=>m.workload(date).metrics.find(b=>b.measure===measure);
 ok(bin("max_velocity_fast_zone").planned===20&&bin("sprint_run_in").planned===40);
 ok(bin("braking_trials").planned===2&&bin("planned_cuts").planned===6&&bin("reactive_agility").planned===2);
 const v=m.view(date);ok(v.sessions.length===3);ok(v.sessions[0].lines[0].attempts.length===0);ok(v.sessions[0].lines[0].loggingFields.map(f=>f.key).includes("timed_zone"));
 for(const s of v.sessions)ok(m.command("start",{sessionId:s.id}).status==="fixture-applied");
 const record=(si,li,bout,values,more={})=>m.record({date,sessionId:v.sessions[si].id,lineId:v.sessions[si].lines[li].id,bout,status:"completed",values,...more});
 ok(record(0,0,1,{distance:30}).status==="review");ok(record(0,0,1,{timed_zone:10,run_in:20,elapsed:1.1}).status==="fixture-applied");
 ok(bin("max_velocity_fast_zone").actualKnownSubtotal===10&&bin("sprint_run_in").actualKnownSubtotal===20);
 ok(record(0,0,1,{timed_zone:9}).status==="review");const prior=m.view(date).sessions[0].lines[0].attempts[0].id;ok(record(0,0,1,{timed_zone:9.5,run_in:20},{correctionId:prior}).status==="fixture-applied");ok(bin("max_velocity_fast_zone").actualKnownSubtotal===9.5);
 ok(record(0,1,1,{braking_trial:2}).status==="review");ok(record(0,1,1,{braking_trial:1}).status==="fixture-applied");ok(record(0,2,1,{planned_cut_count:2}).status==="fixture-applied");ok(record(0,3,1,{reactive_trial:1}).status==="fixture-applied");
 ok(bin("braking_trials").actualKnownSubtotal===1&&bin("planned_cuts").actualKnownSubtotal===2&&bin("reactive_agility").actualKnownSubtotal===1);
 ok(record(2,0,3,{elapsed:30,rest:60}).status==="review");
 const t=makeTimer(m),s=v.sessions[2],l=s.lines[0];const request={date,sessionId:s.id,lineId:l.id,now:1000};
 ok(t.start(request).total===5);ok(t.view(31000).role==="recovery");ok(t.pause(41000).secondsRemaining===50);ok(t.view(61000).secondsRemaining===50);ok(t.resume(61000).status==="running");ok(t.view(111000).role==="work");ok(t.view(0).status==="review");ok(t.view(241000).status==="finished");ok(m.view(date).sessions[2].lines[0].attempts.length===0);ok(t.stop().status==="idle");
 return n;
}
export const runSyntheticTests=()=>tests(createAuthor,createFixtureExecution,makeTimer);
