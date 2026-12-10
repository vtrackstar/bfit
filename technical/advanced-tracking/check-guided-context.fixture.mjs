import {createAuthor} from "./program-authoring.fixture.mjs";
import {createFixtureExecution} from "./reviewed-execution.fixture.mjs";
import {createPerformance} from "./reviewed-performance.fixture.mjs";
import {createUnifiedWorkout} from "./unified-workout.fixture.mjs";
import {createIntervalTimer} from "./generated-logger-timer.fixture.mjs";
import {contextSpec,buildContext} from "./guided-context.fixture.mjs";
function tests(makeAuthor,makeExecution,makePerformance,makeUnified,makeTimer,spec,build){
 const grant={tenant:"fixture-team",subject:"fixture-person",actor:"fixture-person",scope:"fixture-self-log",active:true,epoch:1},scope={tenant:grant.tenant,subject:grant.subject},author=makeAuthor(),engine=makeExecution(author,grant),performance=makePerformance(engine,scope),dates=["2027-08-01","2027-08-02","2027-08-03"],m=makeUnified(author,engine,performance,dates,makeTimer);
 const cases=[
 ["Split squat 2x5 @20 kg per side",{quality:"strength",equipment:"dumbbell",target:"quads",setType:"working",loadConvention:"per-implement"}],
 ["2 x 8 bodyweight push-up total",{quality:"hypertrophy",equipment:"floor",target:"chest",setType:"working"}],
 ["2 x 10m hill sprint",{gradePercent:"5",start:"standing",timing:"gates",effort:"max-intent"}],
 ["2 x 10m sled sprint",{sledKg:"15",start:"standing",timing:"gates",effort:"max-intent"}],
 ["2 x 10m flat sprint",{start:"blocks",timing:"hand",effort:"submax-intent"}],
 ["Accel: 2x10m, 1x20m",{start:"standing",timing:"gates",effort:"max-intent"}],
 ["2 x flying 10m",{surface:"track",runInM:"20",timing:"gates",effort:"max-intent"}],
 ["2 x 30s ISO per side @70% MVC",{mode:"yielding",jointAngleDeg:"90",position:"wall"}],
 ["2 x 1 jumps from 8 steps",{event:"long-jump",surface:"runway",measurement:"tape"}],
 ["2 x 1 hop-hop-jump attempts from 8 steps",{surface:"runway",measurement:"tape",environment:"outdoor"}],
 ["2 x 5 pogos total @ 1 contact per rep",{surface:"floor",contactConvention:"ground-contacts"}],
 ["2 x braking trials",{task:"stop drill",surface:"track",direction:"straight",approachM:"10"}],
 ["2 x planned cuts (3 cuts per trial)",{task:"cut drill",surface:"track",direction:"mixed",approachM:"10"}],
 ["2 x reactive agility trials",{task:"reaction drill",surface:"track",direction:"mixed",approachM:"10",stimulus:"visual"}],
 ["3 x (30s hard / 60s walk); omit final recovery",{surface:"track"}],
 ["5 min easy + 20 min alternating hard/easy by feel + 5 min easy",{surface:"track"}],
 ["10 min easy + 12 min comfortably hard + 10 min easy",{surface:"track"}],
 ["3 Mile Walk/Run",{surface:"track"}],
 ["2 x 6 active mobility hip rotation total",{equipment:"mat",protocol:"hip rotation",loadKg:""}],
 ["2 x 30s static mobility calf stretch total",{equipment:"wall",protocol:"calf stretch",loadKg:""}],
 ["3 x 4 throws med ball total",{equipment:"medicine ball",protocol:"chest pass",loadKg:"3"}],
 ["2 x 20m carry farmer walk total",{equipment:"dumbbell",protocol:"farmer walk",loadKg:"20"}],
 ["2 x 30s carry suitcase hold total",{equipment:"dumbbell",protocol:"suitcase hold",loadKg:"15"}],
 ["20 min easy run",{equipment:"track",protocol:"easy run",loadKg:"",qualifiesAerobic:"yes"}]
 ];
 let n=0;const ok=(x,detail="")=>{if(!x)throw Error("guided "+n+" "+detail);n++;};
 ok(author.setup({id:"fixture-plan",label:"Synthetic coverage",mode:"cycle",start:dates[0],end:dates[2],cycles:[]}).ok);
 const raw="Session 1: Mixed sample\n"+cases.map(x=>x[0]).join("\n");
 ok(m.navigate("Program").status==="fixture-updated");ok(m.editProgram(raw).status==="fixture-updated");ok(m.saveProgram().status==="fixture-updated");ok(m.reviewProgram().status==="fixture-updated");
 const lines=m.view().program.review.candidate.sessions.flatMap(s=>s.blocks.flatMap(b=>b.lines));
 ok(lines.length===cases.length);
 const rows=[];
 for(const [i,l] of lines.entries()){
  const s=spec(l),values={role:"develop",exercise:"exercise "+(i+1),...cases[i][1]};
  ok(s&&s.fields.length>0,l.raw);ok(build(l,{...values,unexpected:"1"}).status==="review",l.raw);
  const r=build(l,values);ok(r.status==="fixture-context",l.raw+" "+r.reason);ok(m.editContext(l.id,values).status==="fixture-updated");rows.push(r.row);
 }
 ok(m.navigate("Recovery").status==="fixture-updated");ok(m.editRecovery({sleep:"7.5",fatigue:"",soreness:"2"}).status==="fixture-updated");
 ok(m.navigate("Program",dates[1]).status==="fixture-updated");ok(Object.keys(m.view().program.contextDrafts).length===0);ok(m.view().recoveryDraft===null);
 ok(m.navigate("Program",dates[0]).status==="fixture-updated");ok(Object.keys(m.view().program.contextDrafts).length===24);ok(m.view().recoveryDraft.sleep==="7.5");
 const p=m.previewProgram(rows);ok(p.status==="fixture-executable-preview",p.reason);
 ok(p.catalog.length>24);ok(m.editContext(lines[0].id,{role:"practice"}).status==="fixture-updated");ok(m.generateProgram(p.token,true).status==="review");
 ok(m.editContext(lines[0].id,{role:"develop",exercise:"exercise 1",...cases[0][1]}).status==="fixture-updated");
 const p2=m.previewProgram(rows);ok(p2.status==="fixture-executable-preview");ok(m.generateProgram(p2.token,true).status==="fixture-updated");ok(m.view().program.assigned);ok(Object.keys(m.view().program.contextDrafts).length===0);
 ok(m.saveRecovery({sleep:7.5,fatigue:null,soreness:2}).status==="fixture-updated");ok(m.view().recoveryDraft===null);
 ok(m.navigate("Program",dates[2]).status==="fixture-updated");ok(m.editProgram("Session 1\nSquat 2x5 @60 kg total").status==="fixture-updated");ok(m.saveProgram().status==="fixture-updated");ok(m.reviewProgram().status==="fixture-updated");
 const l=m.view().program.review.candidate.sessions[0].blocks[0].lines[0];
 ok(m.editContext(l.id,{role:"develop"}).status==="fixture-updated");ok(m.editProgram("Session 1\nSquat 2x6 @60 kg total").status==="fixture-updated");ok(m.saveProgram().status==="fixture-updated");ok(m.reviewProgram().status==="fixture-updated");ok(Object.keys(m.view().program.contextDrafts).length===0);
 ok(build(lines[2],{role:"develop",exercise:"hill",gradePercent:"0",start:"standing",timing:"gates",effort:"max-intent"}).status==="review");
 ok(build(lines[13],{role:"develop",exercise:"reaction",task:"reaction",surface:"track",direction:"mixed",approachM:"10",stimulus:"none"}).status==="review");
 ok(build(lines[7],{role:"develop",exercise:"iso",mode:"yielding",jointAngleDeg:"181",position:"wall"}).status==="review");
 return n;
}
export const runSyntheticTests=()=>tests(createAuthor,createFixtureExecution,createPerformance,createUnifiedWorkout,createIntervalTimer,contextSpec,buildContext);
