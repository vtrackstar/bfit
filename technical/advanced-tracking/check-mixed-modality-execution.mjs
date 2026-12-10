import {createAuthor} from "./program-authoring.fixture.mjs";
import {createFixtureExecution} from "./reviewed-execution.fixture.mjs";
function newTests(makeAuthor,makeExecution){
 const author=makeAuthor(),date="2027-02-01",grant={tenant:"fixture-team",subject:"fixture-person",actor:"fixture-person",scope:"fixture-self-log",active:true,epoch:1};
 let n=0;const ok=x=>{if(!x)throw Error("mixed "+n);n++;};
 const raw="Session 1: Jumps\n2 x 3 jumps from 8 steps\n3 x 5 alternate bounds total @ 1 contact per rep\nSession 2: Strength\nSquat 1x5 @40 kg total\nSquat 2x5 @60 kg total\nBench press 2x8 @100 lb total\nSession 3: Run\n3 x (30s hard / 60s walk); omit final recovery";
 ok(author.setup({id:"fixture-plan",label:"Mixed sample",mode:"cycle",start:date,end:"2027-02-28",cycles:[]}).ok);
 ok(author.save({localDate:date,raw,expectedVersion:1}).ok);
 const p=author.preview(date),lines=p.candidate.sessions.flatMap(s=>s.blocks.flatMap(b=>b.lines));
 ok(p.candidate.status==="candidate"&&lines.length===6);
 ok(author.review({localDate:date,expectedVersion:p.version,dayRevision:p.dayRevision,raw,confirmed:true}).ok);
 const reviews=[
  {exercise:"fixture-long-jump",quality:"jump-technique",setup:{event:"long-jump",surface:"fixture-runway",approachSteps:8,measurement:"tape"}},
  {exercise:"fixture-bounds",quality:"plyometric",setup:{sourceExercise:"alternate bounds",surface:"fixture-track",contactsPerRep:1,contactConvention:"ground-contacts"}},
  {exercise:"fixture-squat",quality:"strength",setup:{sourceExercise:"squat",equipment:"fixture-barbell",target:"fixture-squat-strength",setType:"warmup"}},
  {exercise:"fixture-squat",quality:"strength",setup:{sourceExercise:"squat",equipment:"fixture-barbell",target:"fixture-squat-strength",setType:"working"}},
  {exercise:"fixture-bench",quality:"hypertrophy",setup:{sourceExercise:"bench press",equipment:"fixture-barbell",target:"fixture-pecs",setType:"working"}},
  {exercise:"fixture-run",quality:"conditioning",setup:{surface:"fixture-track",effortReference:"perceived-effort",recovery:"walk",finalRecovery:false}}
 ].map((r,i)=>({...r,draftLineId:lines[i].id,role:"develop",basis:"total",confirmed:true}));
 const engine=makeExecution(author,grant),prep=(reviewRows=reviews)=>engine.prepare({date,reviewRows});
 const changed=(i,setup)=>reviews.map((r,j)=>i===j?{...r,setup:{...r.setup,...setup}}:r);
 ok(prep(changed(0,{approachSteps:10})).status==="review");
 ok(prep(changed(1,{contactsPerRep:2})).status==="review");
 ok(prep(changed(3,{sourceExercise:"deadlift"})).status==="review");
 ok(prep(changed(5,{finalRecovery:true})).status==="review");
 const x=prep();ok(x.status==="fixture-executable-preview");ok(x.sessions.length===3&&x.catalog.length===6);
 ok(x.sessions[0].lines[0].bouts===6);
 ok(x.rows.length===12); // 3 contacts + 2 strength + 2 hypertrophy + 3 work + 2 recovery
 ok(x.rows.every(r=>r.line!==x.catalog[0].lineId&&r.line!==x.catalog[2].lineId));
 ok(Math.abs(x.catalog[4].context.loadKg-45.359237)<1e-9);
 ok(x.catalog[2].loggingFields.every(f=>f.key!=="strength_direct_set"));
 ok(x.catalog[0].loggingFields.every(f=>f.key!=="contacts"));
 ok(engine.admit({date,token:x.token,confirmed:true}).status==="fixture-assigned");
 const before=engine.workload(date),bin=(m)=>engine.workload(date).metrics.find(b=>b.measure===m);
 ok(before.metrics.length===5&&bin("plyometric_contacts").planned===15);
 ok(bin("strength_direct_sets").planned===2&&bin("hypertrophy_direct_sets").planned===2);
 ok(bin("conditioning_work").planned===90&&bin("conditioning_rest").planned===120);
 ok(before.metrics.every(b=>b.actualKnownSubtotal===null));
 for(const s of x.sessions)ok(engine.command("start",{sessionId:s.id}).status==="fixture-applied");
 let seq=0;
 const record=(si,li,bout,metrics,status="completed",other={})=>{
  const s=x.sessions[si],l=s.lines[li];return engine.command("log",{attempt:{id:"fixture-result-"+(++seq),tenant:grant.tenant,subject:grant.subject,plan:s.plan,revision:s.revision,session:s.id,line:l.id,bout,kind:l.kind,basis:l.basis,protocol:l.protocol,status,metrics:metrics.map(([key,value,unit])=>({key,value,unit})),supersedes:null,...other}});
 };
 ok(record(0,0,1,[],"invalid").status==="fixture-applied");
 ok(record(0,0,2,[["jump_mark",5.6,"m"],["wind",-0.5,"m/s"]]).status==="fixture-applied");
 ok(record(0,0,3,[["jump_mark",5.7,"m"],["contacts",1,"contacts"]]).status==="review");
 ok(record(0,1,1,[["contacts",4,"contacts"],["reps",4,"repetitions"]],"partial").status==="fixture-applied");
 ok(bin("plyometric_contacts").actualKnownSubtotal===4&&bin("plyometric_contacts").actualCompleteTotal===null);
 ok(record(1,0,1,[["reps",5,"repetitions"],["load",40,"kg"],["strength_direct_set",1,"sets"]]).status==="review");
 ok(record(1,0,1,[["reps",5,"repetitions"],["load",40,"kg"]]).status==="fixture-applied");
 ok(record(1,1,1,[["reps",5,"repetitions"],["load",60,"kg"]]).status==="fixture-applied");
 ok(bin("strength_direct_sets").actualKnownSubtotal===null);
 ok(record(1,1,2,[["reps",5,"repetitions"],["strength_direct_set",1,"sets"]]).status==="fixture-applied");
 ok(bin("strength_direct_sets").actualKnownSubtotal===1);
 ok(record(1,2,1,[["reps",7,"repetitions"],["hypertrophy_direct_set",0,"sets"]],"partial").status==="fixture-applied");
 ok(bin("hypertrophy_direct_sets").actualKnownSubtotal===0);
 ok(record(2,0,1,[["elapsed",29,"s"],["rest",61,"s"]]).status==="fixture-applied");
 ok(record(2,0,2,[["elapsed",30,"s"],["rest",60,"s"]]).status==="fixture-applied");
 ok(record(2,0,3,[["elapsed",30,"s"],["rest",60,"s"]]).status==="review");
 ok(record(2,0,3,[["elapsed",31,"s"]]).status==="fixture-applied");
 ok(bin("conditioning_work").actualCompleteTotal===90&&bin("conditioning_rest").actualCompleteTotal===121);
 ok(engine.workload(date).unmatchedObservationCount===3); // jump marks and warmup intentionally not workload rows
 ok(!engine.workload(date).legacyAdmissionAuthorized);
 return n;
}
console.log(`${newTests(createAuthor,createFixtureExecution)} mixed-modality execution assertions passed`);
