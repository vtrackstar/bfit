// Isolated fictional advanced view; no real account, persistence, clearance or automated prescription.
import * as ledger from "./workout-ledger.fixture.mjs";
function createAdvanced(ledger){
 const grant={tenant:"fixture-personal",subject:"fixture-athlete",actor:"fixture-athlete",epoch:1,scope:"fixture-self-log",active:true};
 const plan="fixture-program",today="2027-01-04";
 const field=(key,label,unit,required=false,min=0,max=10000,integer=false)=>({key,label,unit,required,min,max,integer});
 const distance=field("distance","Distance","m",true),time=field("elapsed","Time","s",false,.01,86400);
 const sprint=(id,label,protocol)=>({id,label,protocol,kind:"sprint",basis:"total",bouts:2,prescription:"2 × 10 m",rest:90,fields:[distance,time]});
 const definitions=[
 {id:"fixture-prior",date:"2026-12-28",order:1,label:"Track",lines:[sprint("fixture-prior-hill","Hill acceleration","fixture-hill-10")]},
 {id:"fixture-track",date:today,order:1,label:"Session 1 · Track",lines:[sprint("fixture-hill","Hill acceleration","fixture-hill-10"),sprint("fixture-sled","Sled acceleration","fixture-sled-10"),{id:"fixture-jump",label:"Eight-step jumps",protocol:"fixture-jump-eight",kind:"jump",basis:"total",bouts:2,prescription:"2 attempts · 8-step approach",rest:180,fields:[field("jump_mark","Mark","m",true,0,30),field("approach_steps","Approach steps","steps",false,1,100,true),field("wind","Wind","m/s",false,-30,30)]}]},
 {id:"fixture-strength",date:today,order:2,label:"Session 2 · Strength",lines:[{id:"fixture-squat",label:"Squat",protocol:"fixture-squat-kg",kind:"strength",basis:"total",bouts:2,prescription:"2 × 5 reps · sample 60 kg",rest:180,fields:[field("reps","Reps","repetitions",true,0,1000,true),field("load","Load","kg",false,0,1000),field("rpe","Effort (RPE)","0-10",false,0,10)]},{id:"fixture-iso",label:"Isometric hold · 70% MVC target",protocol:"fixture-iso-mvc-70",kind:"isometric",basis:"total",bouts:2,prescription:"2 × 30 s @ 70% MVC",rest:90,fields:[field("hold","Hold duration","s",true,0,3600),field("rpe","Perceived effort (RPE)","0-10",false,0,10)]}]},
 {id:"fixture-run",date:"2027-01-06",order:1,label:"Running intervals",lines:[{id:"fixture-interval",label:"Run / walk",protocol:"fixture-runwalk",kind:"endurance",basis:"total",bouts:3,prescription:"3 × 30 s run / 60 s walk",rest:60,fields:[field("elapsed","Run time","s",true,0,3600),field("rest","Walk time","s",false,0,3600),field("distance","Run distance","m",false,0,100000)]}]}
 ];
 let state=ledger.init(grant),seq=0,recovery=[],timer=null;
 const copy=x=>JSON.parse(JSON.stringify(x));
 const fail=message=>({ok:false,message});
 function send(type,extra){const r=ledger.execute(state,grant,{id:"fixture-adv-"+(++seq),epoch:1,expectedVersion:state.version,type,...extra});if(r.status!=="fixture-applied")return fail("Review the result or session status before saving.");state=r.state;return {ok:true,message:"Sample updated."};}
 for(const s of definitions){if(!send("assign",{session:{id:s.id,plan,revision:1,date:s.date,order:s.order,kind:"training",lines:s.lines.map(({id,protocol,kind,basis,bouts},i)=>({id,protocol,kind,basis,bouts,order:i+1}))}}).ok)throw Error("fixture setup");}
 function log({sessionId,lineId,bout,status="completed",values={},correct=false}={}){
  const s=definitions.find(x=>x.id===sessionId),l=s?.lines.find(x=>x.id===lineId);
  if(!l||!Number.isSafeInteger(bout)||bout<1||bout>l.bouts||!["completed","partial","skipped","invalid"].includes(status)||(status==="invalid"&&l.kind!=="jump")||!values||typeof values!=="object"||Array.isArray(values)||Object.keys(values).some(k=>!l.fields.some(f=>f.key===k)))return fail("Choose a valid result.");
  const metrics=[];
  for(const f of l.fields){const v=values[f.key];if(v===undefined||v===null){if(f.required&&status==="completed")return fail("Enter "+f.label+".");continue;}if(status==="skipped"||typeof v!=="number"||!Number.isFinite(v)||v<f.min||v>f.max||f.integer&&!Number.isSafeInteger(v))return fail("Check "+f.label+".");metrics.push({key:f.key,value:v,unit:f.unit});}
  if(status==="partial"&&!metrics.length)return fail("Enter a partial result or choose skipped.");
  const previous=ledger.report(state,grant).attemptHeads.find(a=>a.session===s.id&&a.line===l.id&&a.bout===bout);
  if(Boolean(previous)!==correct)return fail("Choose record or edit to match the existing result.");
  return send(correct?"correct":"log",{attempt:{id:"fixture-adv-attempt-"+(seq+1),tenant:grant.tenant,subject:grant.subject,plan,revision:1,session:s.id,line:l.id,bout,kind:l.kind,status,basis:l.basis,protocol:l.protocol,metrics,supersedes:previous?.id??null}});
 }
 const start=sessionId=>send("start",{sessionId}),close=(sessionId,completion)=>send("close",{sessionId,completion});
 // One fictional prior session, not the user's records.
 start("fixture-prior");for(let b=1;b<=2;b++)log({sessionId:"fixture-prior",lineId:"fixture-prior-hill",bout:b,values:{distance:10,elapsed:2.1+b/10}});close("fixture-prior","completed");
 function view(date=today){
  const r=ledger.report(state,grant);
  return copy({date,sample:true,persisted:false,sessions:definitions.filter(s=>s.date===date).map(s=>({...r.sessions.find(x=>x.id===s.id),...s,lines:s.lines.map(l=>({...l,attempts:r.attemptHeads.filter(a=>a.session===s.id&&a.line===l.id).sort((a,b)=>a.bout-b.bout),previous:r.attemptHeads.filter(a=>a.protocol===l.protocol&&a.kind===l.kind&&a.basis===l.basis&&a.status==="completed"&&definitions.some(d=>d.id===a.session&&d.date<s.date)).map(a=>({date:definitions.find(d=>d.id===a.session).date,bout:a.bout,metrics:a.metrics})).sort((a,b)=>b.date.localeCompare(a.date)||a.bout-b.bout)}))})),day:r.days.find(d=>d.date===date)??null,recovery:recovery.filter(x=>x.date===date).at(-1)??null});
 }
 const days=["2027-01-04","2027-01-05","2027-01-06","2027-01-07","2027-01-08","2027-01-09","2027-01-10"];
 function program(){return copy({macro:"Sample preparation",micro:"Microcycle 2",days:days.map(date=>({date,kind:date==="2027-01-05"?"rest":definitions.some(s=>s.date===date)?"training":"unplanned",sessions:view(date).sessions.map(s=>({id:s.id,label:s.label,completion:s.completion}))}))});}
 function saveRecovery({date,sleep=null,fatigue=null,soreness=null}={}){
  if(!days.includes(date)||!(sleep===null||typeof sleep==="number"&&Number.isFinite(sleep)&&sleep>=0&&sleep<=24)||![fatigue,soreness].every(v=>v===null||Number.isInteger(v)&&v>=1&&v<=5)||[sleep,fatigue,soreness].every(v=>v===null))return fail("Enter at least one valid recovery measure.");
  recovery.push({date,sleep,fatigue,soreness,revision:recovery.filter(r=>r.date===date).length+1});return {ok:true,message:"Sample recovery updated."};
 }
 function startTimer({sessionId,lineId,seconds,now}={}){
  const s=view(definitions.find(x=>x.id===sessionId)?.date).sessions.find(x=>x.id===sessionId);
  if(!s||s.lifecycle!=="started"||!s.lines.some(x=>x.id===lineId)||!Number.isSafeInteger(seconds)||seconds<1||seconds>7200||!Number.isSafeInteger(now)||now<0||!Number.isSafeInteger(now+seconds*1000))return fail("Choose an active workout and valid timer duration.");
  timer={sessionId,lineId,startedAt:now,end:now+seconds*1000};return {ok:true};
 }
 function timerView(now){if(!timer)return null;if(!Number.isSafeInteger(now)||now<timer.startedAt)return {status:"clock-review",remaining:null};const remaining=Math.max(0,Math.ceil((timer.end-now)/1000));return {...timer,status:remaining?"running":"finished",remaining};}
 function stopTimer(){timer=null;}
 return {view,program,start,log,close,saveRecovery,startTimer,timerView,stopTimer};
}
export const createAdvancedPersonal=()=>createAdvanced(ledger);
function test(make,ledger){
 const m=make(ledger);let n=0;const ok=x=>{if(!x)throw Error("advanced UI "+n);n++;};
 const v=()=>m.view(),track="fixture-track",strength="fixture-strength";
 ok(v().sessions.length===2);ok(v().sessions[0].lines[0].previous.length===2);ok(v().sessions[0].lines[1].previous.length===0);
 ok(m.program().days[1].kind==="rest");ok(m.program().days[3].kind==="unplanned");ok(m.view("2027-01-06").sessions.length===1);
 ok(m.start(track).ok);const base={sessionId:track,lineId:"fixture-hill",bout:1};
 ok(!m.log({...base,values:{elapsed:2.2}}).ok);ok(m.log({...base,values:{distance:10,elapsed:2.2}}).ok);ok(v().sessions[0].lines[0].attempts[0].metrics.length===2);
 ok(!m.log({...base,values:{distance:10,load:100},correct:true}).ok);
 ok(m.log({...base,values:{distance:9.5},correct:true}).ok);ok(v().sessions[0].lines[0].attempts[0].metrics.length===1);
 ok(m.log({sessionId:track,lineId:"fixture-jump",bout:1,status:"invalid",values:{}}).ok);
 ok(m.start(strength).ok);const squat={sessionId:strength,lineId:"fixture-squat",bout:1};ok(!m.log({...squat,values:{reps:2.5}}).ok);ok(m.log({...squat,values:{reps:5,load:60,rpe:7}}).ok);
 ok(m.log({sessionId:strength,lineId:"fixture-iso",bout:1,values:{hold:30,rpe:7}}).ok);
 ok(!m.log({sessionId:strength,lineId:"fixture-iso",bout:2,values:{hold:30,intensity:70}}).ok);
 ok(m.saveRecovery({date:v().date,sleep:7.5,fatigue:2}).ok);ok(v().recovery.soreness===null);ok(!m.saveRecovery({date:v().date,sleep:25}).ok);ok(m.saveRecovery({date:v().date,sleep:8,fatigue:1}).ok);ok(v().recovery.revision===2);ok(m.view("2027-01-06").recovery===null);
 ok(!m.startTimer({sessionId:track,lineId:"fixture-hill",seconds:0,now:1000}).ok);ok(m.startTimer({sessionId:track,lineId:"fixture-hill",seconds:90,now:1000}).ok);ok(m.timerView(31000).remaining===60);ok(m.timerView(100000).status==="finished");ok(m.timerView(0).status==="clock-review");ok(v().sessions[0].completedBouts===1);m.stopTimer();ok(m.timerView(100000)===null);
 ok(!v().persisted);return n;
}
export const runSyntheticTests=()=>test(createAdvanced,ledger);
