import {createSample} from "./unified-workout.fixture.mjs";
function editorTests(createSample){
 const m=createSample(),v=()=>m.view();let n=0;const ok=x=>{if(!x)throw Error("editor/timer "+n);n++;};
 const date="2027-07-04",raw="Session 1: Run\n3 x (30s hard / 60s walk)";
 ok(m.navigate("Program").status==="fixture-updated");ok(m.editProgram("off").status==="review");
 ok(m.navigate("Program",date).status==="fixture-updated");ok(m.editProgram(raw).status==="fixture-updated");ok(m.navigate("Today").status==="fixture-updated");ok(v().program.draft===raw);
 ok(m.reviewProgram().status==="review");ok(m.saveProgram().status==="fixture-updated");ok(v().program.saved&&v().program.draft===null);
 ok(m.reviewProgram().status==="review");ok(m.reviewProgram([{line:2,choice:"omit"}]).status==="fixture-updated");
 const mapping=()=>[{draftLineId:v().program.review.candidate.sessions[0].blocks[0].lines[0].id,exercise:"fixture-run",role:"develop",quality:"conditioning",basis:"total",confirmed:true,setup:{surface:"fixture-track",effortReference:"perceived-effort",recovery:"walk",finalRecovery:false}}];
 ok(m.previewProgram([]).status==="review");
 const p=m.previewProgram(mapping());ok(p.status==="fixture-executable-preview");ok(m.generateProgram(p.token,false).status==="review");ok(m.discardPreview().status==="fixture-updated");ok(m.generateProgram(p.token,true).status==="review");
 const p2=m.previewProgram(mapping());ok(p2.status==="fixture-executable-preview");ok(m.editProgram(raw+"\n").status==="fixture-updated");ok(m.generateProgram(p2.token,true).status==="review");ok(m.saveProgram().status==="fixture-updated");ok(v().program.review===null);ok(m.reviewProgram([{line:2,choice:"omit"}]).status==="fixture-updated");
 const p3=m.previewProgram(mapping());ok(p3.status==="fixture-executable-preview");ok(m.generateProgram(p3.token,true).status==="fixture-updated");ok(v().program.assigned);ok(m.editProgram("off").status==="review");
 ok(m.openSession(v().sessions[0].id).status==="fixture-updated");ok(m.startTimer({mode:"rest",seconds:90,now:1000}).status==="review");ok(m.start().status==="fixture-applied");ok(m.startTimer({mode:"rest",seconds:90,now:1000}).secondsRemaining===90);
 ok(m.timerView(31000).secondsRemaining===60);ok(m.pauseTimer(41000).secondsRemaining===50);ok(m.timerView(61000).secondsRemaining===50);ok(m.resumeTimer(61000).status==="running");ok(m.timerView(111000).status==="finished");ok(v().selected.previous===null);
 ok(m.startTimer({mode:"interval",now:112000}).total===5);ok(m.timerView(142000).role==="recovery");ok(m.navigate("Progress").status==="fixture-updated");ok(m.timerView(152000).secondsRemaining===50);ok(m.pause().status==="fixture-updated");ok(m.timerView(152001).status==="idle");ok(m.resume(true).status==="fixture-updated");ok(m.navigate("Workout").status==="fixture-updated");ok(m.startTimer({mode:"interval",now:153000}).status==="running");ok(m.navigate("Today","2027-07-02").status==="fixture-updated");ok(m.timerView(154000).status==="idle");ok(v().sessions.length===0);return n;
}
console.log(`${editorTests(createSample)} unified program editor and timer assertions passed`);
