import {createAuthor} from "./program-authoring.fixture.mjs";
import {createFixtureExecution} from "./reviewed-execution.fixture.mjs";
function tests(makeAuthor,makeExecution){
 const date="2027-03-01",author=makeAuthor(),grant={tenant:"fixture-team",subject:"fixture-person",actor:"fixture-person",scope:"fixture-self-log",active:true,epoch:1};
 const raw="Session 1: Strength\nSuperset A: 2 rounds\nPush-up x 8 per round total\nSplit squat x 5 per round per side\nEnd superset\nSession 2: General\n2 x 6 active mobility hip rotation total\n2 x 30s static mobility calf stretch total\n3 x 4 throws med ball total\n2 x 20m carry farmer walk total\n2 x 30s carry suitcase hold total\n20 min easy run\n10 min easy walk";
 let n=0;const ok=x=>{if(!x)throw Error("grouped "+n);n++;};
 ok(author.setup({id:"fixture-plan",label:"Sample",mode:"cycle",start:date,end:"2027-03-31",cycles:[]}).ok);ok(author.save({localDate:date,raw,expectedVersion:1}).ok);
 const p=author.preview(date);ok(p.candidate.status==="candidate");ok(author.review({localDate:date,expectedVersion:p.version,dayRevision:p.dayRevision,raw,confirmed:true}).ok);
 const lines=p.candidate.sessions.flatMap(s=>s.blocks.flatMap(b=>b.lines));
 const strength=(sourceExercise,target)=>({sourceExercise,equipment:"fixture-bodyweight",target,setType:"working"});
 const general=(sourceExercise,loadKg=null,qualifiesAerobic=false)=>({sourceExercise,equipment:"fixture-equipment",protocol:"fixture-task",loadKg,qualifiesAerobic});
 const rows=[
 {exercise:"fixture-push-up",quality:"strength",setup:strength("push-up","fixture-press")},
 {exercise:"fixture-split-squat",quality:"hypertrophy",basis:"per-side",setup:strength("split squat","fixture-quads")},
 {exercise:"fixture-hip",quality:"mobility",setup:general("hip rotation")},
 {exercise:"fixture-calf",quality:"mobility",setup:general("calf stretch")},
 {exercise:"fixture-ball",quality:"throw",setup:general("med ball",3)},
 {exercise:"fixture-farmer",quality:"carry",setup:general("farmer walk",20)},
 {exercise:"fixture-suitcase",quality:"carry",setup:general("suitcase hold",15)},
 {exercise:"fixture-run",quality:"endurance",setup:general("easy run",null,true)},
 {exercise:"fixture-walk",quality:"endurance",setup:general("easy walk")}
 ].map((r,i)=>({draftLineId:lines[i].id,role:"develop",basis:"total",confirmed:true,...r}));
 const m=makeExecution(author,grant),prep=(reviewRows=rows)=>m.prepare({date,reviewRows});
 ok(prep(rows.map((r,i)=>i===1?{...r,basis:"total"}:r)).status==="review");
 ok(prep(rows.map((r,i)=>i===5?{...r,setup:{...r.setup,loadKg:null}}:r)).status==="review");
 ok(prep(rows.map((r,i)=>i===2?{...r,setup:{...r.setup,qualifiesAerobic:true}}:r)).status==="review");
 const x=prep();ok(x.status==="fixture-executable-preview");ok(x.sessions[0].lines.length===3);ok(x.sessions[0].lines.map(l=>l.basis).join(",")==="total,left,right");
 ok(x.catalog[1].draftLineId===x.catalog[2].draftLineId&&x.catalog[1].lineId!==x.catalog[2].lineId);
 ok(x.catalog[1].protocol!==x.catalog[2].protocol);
 const steps=x.sequences[0].steps;ok(steps.length===6&&steps.map(s=>s.round).join(",")==="1,1,1,2,2,2");
 ok(steps.slice(0,3).map(s=>s.lineId).join(",")===x.sessions[0].lines.map(l=>l.id).join(","));
 ok(x.rows.filter(r=>r.measure==="hypertrophy_direct_sets").length===4);ok(x.rows.filter(r=>r.measure==="strength_direct_sets").length===2);
 ok(m.admit({date,token:x.token,confirmed:true}).status==="fixture-assigned");
 const bin=(measure,basis)=>m.workload(date).metrics.find(b=>b.measure===measure&&(!basis||b.basis===basis));
 ok(bin("hypertrophy_direct_sets","left").planned===2&&bin("hypertrophy_direct_sets","right").planned===2);
 ok(bin("mobility_active").planned===12&&bin("mobility_static").planned===60);
 ok(bin("throw_repetitions").planned===12&&bin("carry_distance").planned===40&&bin("carry_duration").planned===60);
 ok(bin("aerobic_qualifying_time").planned===1200);ok(m.workload(date).metrics.length===9);
 const v=m.view(date);ok(v.sessions[0].sequence.length===6);
 for(const s of v.sessions)ok(m.command("start",{sessionId:s.id}).status==="fixture-applied");
 const record=(si,li,bout,values,extra={})=>m.record({date,sessionId:v.sessions[si].id,lineId:v.sessions[si].lines[li].id,bout,status:"completed",values,...extra});
 ok(record(0,0,1,{reps:8,strength_direct_set:1}).status==="fixture-applied");
 ok(record(0,1,1,{reps:5,hypertrophy_direct_set:1}).status==="fixture-applied");
 ok(record(0,2,1,{reps:3},{status:"partial"}).status==="fixture-applied");
 ok(bin("hypertrophy_direct_sets","left").actualKnownSubtotal===1&&bin("hypertrophy_direct_sets","right").actualKnownSubtotal===null);
 ok(m.view(date).sessions[0].lines[1].attempts[0].metrics[0].value===5&&m.view(date).sessions[0].lines[2].attempts[0].metrics[0].value===3);
 ok(record(1,0,1,{reps:6}).status==="fixture-applied");
 ok(record(1,1,1,{hold:27}).status==="fixture-applied");
 ok(record(1,2,1,{reps:4}).status==="fixture-applied");
 ok(record(1,3,1,{distance:18,load:20}).status==="fixture-applied");
 ok(record(1,4,1,{elapsed:25,load:15}).status==="fixture-applied");
 ok(record(1,5,1,{elapsed:1170,distance:2900}).status==="fixture-applied");
 ok(record(1,6,1,{elapsed:600}).status==="fixture-applied");
 ok(bin("mobility_active").actualKnownSubtotal===6&&bin("mobility_static").actualKnownSubtotal===27);
 ok(bin("throw_repetitions").actualKnownSubtotal===4&&bin("carry_distance").actualKnownSubtotal===18&&bin("carry_duration").actualKnownSubtotal===25);
 ok(bin("aerobic_qualifying_time").actualKnownSubtotal===1170);
 ok(m.command("close",{sessionId:v.sessions[0].id,completion:"completed"}).status==="review");
 ok(!m.workload(date).legacyAdmissionAuthorized);
 return n;
}
console.log(`${tests(createAuthor,createFixtureExecution)} grouped and general modality assertions passed`);
