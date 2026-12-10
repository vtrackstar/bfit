// Fictional representative weeks, not historical or prescribed programs.
import {createAuthor} from "./program-authoring.fixture.mjs";
import {createFixtureExecution} from "./reviewed-execution.fixture.mjs";
function testWeeks(makeAuthor,makeExecution){
 const grant={tenant:"fixture-team",subject:"fixture-person",actor:"fixture-person",scope:"fixture-self-log",active:true,epoch:1};
 let n=0;const ok=x=>{if(!x)throw Error("dual week "+n);n++;};
 const strength=(sourceExercise,target)=>({sourceExercise,equipment:"fixture-dumbbell",target,setType:"working"});
 const accel=(modality="flat")=>({modality,gradePercent:modality==="hill"?5:0,sledKg:null,start:"standing",timing:"gates",effort:"max-intent"});
 const plyo=(sourceExercise,surface)=>({sourceExercise,surface,contactsPerRep:1,contactConvention:"ground-contacts"});
 const iso={mode:"yielding",jointAngleDeg:90,intensityReference:"mvc",targetPercent:70,position:"fixture-wall"};
 const interval={surface:"fixture-track",effortReference:"perceived-effort",recovery:"walk",finalRecovery:false};
 const row=(exercise,quality,setup,basis="total",role="develop")=>({exercise:"fixture-"+exercise,quality,setup,basis,role,confirmed:true});
 const weeks=[
 {mode:"cycle",days:[
  {date:"2027-04-05",raw:"Session 1: Track\nAccel: 2x10m, 2x20m, 1x30m\nSession 2: Gym\nSuperset A: 2 rounds\nPer round: Split squat 1x5 @20 kg per side\nPer round: 1 x 6 pogos total @ 1 contact per rep\nPer round: 1x20s ISO per side @70% MVC\nEnd superset",rows:[row("accel","acceleration",accel()),row("split","strength",strength("split squat","fixture-quads"),"per-side"),row("pogos","plyometric",plyo("pogos","fixture-floor")),row("iso","strength",iso,"per-side")]},
  {date:"2027-04-06",raw:"off"},
  {date:"2027-04-07",raw:"Session 1: Run\n3 x (30s hard / 60s walk), 5 min easy before/after; omit final recovery",rows:[row("run","conditioning",interval)]},
  {date:"2027-04-09",raw:"Session 1: Gym\nSplit squat 2x5 @20 kg per side",rows:[row("split","strength",strength("split squat","fixture-quads"),"per-side")]}
 ]},
 {mode:"season",days:[
  {date:"2027-04-05",raw:"Session 1: Speed\n2 x flying 10m\n2 x 3 jumps from 8 steps\nSession 2: Gym\nCircuit A: 2 rounds\nPer round: 1 x 5 alternate bounds total @ 1 contact per rep\nPer round: 1 x 6 hops per side @ 1 contact per rep\nPer round: Trap bar deadlift 1x3 @100 kg total\nEnd circuit",rows:[row("fly","max-velocity",{surface:"fixture-track",runInM:20,timing:"gates",effort:"max-intent"}),row("triple","jump-technique",{event:"triple-jump",surface:"fixture-runway",approachSteps:8,measurement:"tape"}),row("bounds","plyometric",plyo("alternate bounds","fixture-sand")),row("hops","plyometric",plyo("hops","fixture-floor"),"per-side"),row("trapbar","strength",strength("trap bar deadlift","fixture-posterior"))]},
  {date:"2027-04-06",raw:"off"},
  {date:"2027-04-07",raw:"Session 1: Acceleration\nHill sprints: 2x10m, 2x20m, 1x30m",rows:[row("hill","acceleration",accel("hill"))]},
  {date:"2027-04-09",raw:"Session 1: Activation\n2 x 1 jumps from 8 steps",rows:[row("triple","jump-technique",{event:"triple-jump",surface:"fixture-runway",approachSteps:8,measurement:"tape"},"total","practice")]}
 ]}];
 for(const week of weeks){
  const author=makeAuthor(),m=makeExecution(author,grant);
  ok(author.setup({id:"fixture-plan",label:"Sample week",mode:week.mode,start:"2027-04-05",end:"2027-04-11",cycles:[]}).ok);
  const admitted=[];
  for(const day of week.days){
   ok(author.save({localDate:day.date,raw:day.raw,expectedVersion:author.view().version}).ok);
   const p=author.preview(day.date);ok(p.candidate.status==="candidate");ok(author.review({localDate:day.date,expectedVersion:p.version,dayRevision:p.dayRevision,raw:day.raw,confirmed:true}).ok);
   if(!day.rows){ok(p.candidate.dayType==="rest");ok(m.prepare({date:day.date,reviewRows:[]}).status==="review");continue;}
   const lines=p.candidate.sessions.flatMap(s=>s.blocks.flatMap(b=>b.lines));
   const reviewRows=day.rows.map((r,i)=>({...r,draftLineId:lines[i].id}));
   const a=m.prepare({date:day.date,reviewRows});ok(a.status==="fixture-executable-preview");ok(a.raw===day.raw);ok(m.admit({date:day.date,token:a.token,confirmed:true}).status==="fixture-assigned");admitted.push(a);
  }
  ok(author.preview("2027-04-08").status==="unplanned");ok(m.view("2027-04-06").status==="review");ok(m.report().sessions.length===4);
  const first=admitted[0],v=m.view(first.date),later=admitted[2];
  const bin=(date,measure,basis)=>m.workload(date).metrics.filter(x=>x.measure===measure&&(!basis||x.basis===basis));
  const total=(date,measure)=>bin(date,measure).reduce((s,x)=>s+x.planned,0);
  const start=s=>m.command("start",{sessionId:s.id});
  const log=(s,l,bout,values,status="completed",correctionId=null)=>m.record({date:first.date,sessionId:s.id,lineId:l.id,bout,status,values,correctionId});
  if(week.mode==="cycle"){
   ok(first.sessions[0].lines.length===3);ok(total(first.date,"acceleration_distance")===90);
   ok(first.catalog.slice(0,3).map(x=>x.segment).join(",")==="1,2,3");
   const g=v.sessions[1];ok(g.lines.length===5&&g.sequence.length===10);ok(g.sequence.slice(0,5).every(s=>s.round===1));
   ok(total(first.date,"plyometric_contacts")===12);ok(bin(first.date,"isometric_hold","left")[0].planned===40);ok(bin(first.date,"isometric_hold","right")[0].planned===40);
   ok(first.catalog.find(c=>c.context.basis==="left"&&c.context.sourceExercise==="split squat").protocol===later.catalog.find(c=>c.context.basis==="left").protocol);
   ok(start(g).status==="fixture-applied");ok(log(g,g.lines[0],1,{reps:5,load:20,strength_direct_set:1}).status==="fixture-applied");ok(log(g,g.lines[1],1,{reps:3,load:17.5},"partial").status==="fixture-applied");
   ok(bin(first.date,"strength_direct_sets","left")[0].actualKnownSubtotal===1);ok(bin(first.date,"strength_direct_sets","right")[0].actualKnownSubtotal===null);
   const run=m.view(admitted[1].date).sessions[0];ok(run.lines.map(l=>l.segmentRole).join(",")==="warmup,intervals,cooldown");ok(run.sequence.length===5);ok(total(admitted[1].date,"conditioning_work")===90&&total(admitted[1].date,"conditioning_rest")===120);
   ok(start(run).status==="fixture-applied");ok(m.record({date:admitted[1].date,sessionId:run.id,lineId:run.lines[0].id,bout:1,status:"completed",values:{elapsed:280}}).status==="fixture-applied");ok(bin(admitted[1].date,"conditioning_work")[0].actualKnownSubtotal===null);
  }else{
   ok(total(first.date,"max_velocity_fast_zone")===20&&total(first.date,"sprint_run_in")===40);
   ok(v.sessions[0].lines[1].bouts===6);ok(total(first.date,"plyometric_contacts")===34);ok(v.sessions[1].sequence.length===8);
   ok(first.catalog[1].protocol===later.catalog[0].protocol);ok(total(admitted[1].date,"acceleration_distance")===90);
   ok(start(v.sessions[0]).status==="fixture-applied");const s=v.sessions[0],j=s.lines[1];ok(log(s,j,1,{},"invalid").status==="fixture-applied");ok(log(s,j,2,{jump_mark:12.4,wind:0.3}).status==="fixture-applied");const prior=m.view(first.date).sessions[0].lines[1].attempts[1].id;ok(log(s,j,2,{jump_mark:12.1,wind:0.3},"completed",prior).status==="fixture-applied");
   ok(m.view(first.date).sessions[0].lines[1].attempts[1].metrics.find(x=>x.key==="jump_mark").value===12.1);
   ok(m.workload(first.date).metrics.every(b=>b.measure!=="jump_mark"));
  }
  ok(m.command("close",{sessionId:later.sessions[0].id,completion:"missed"}).status==="fixture-applied");
  ok(m.view(later.date).sessions[0].status.completion==="missed");ok(m.workload(later.date).metrics.every(b=>b.actualKnownSubtotal===null));
 }
 return n;
}
console.log(`${testWeeks(createAuthor,createFixtureExecution)} dual-program week assertions passed`);
