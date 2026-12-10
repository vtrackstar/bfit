// Fictional personal UI view model, no persistence or account service.
import * as ledger from "./workout-ledger.fixture.mjs";
function makePersonal(ledger){
 const grant={tenant:"fixture-personal",subject:"fixture-athlete",actor:"fixture-athlete",epoch:1,scope:"fixture-self-log",active:true};
 const date="2027-01-04",plan="fixture-program";
 const defs=[{id:"fixture-track",label:"Session 1 · Track",lines:[{id:"fixture-hill",label:"Hill accelerations",prescription:"2 × 10 m",kind:"sprint",basis:"total",protocol:"fixture-hill-10",bouts:2,metric:"distance",unit:"m",target:10}]},{id:"fixture-strength",label:"Session 2 · Strength",lines:[{id:"fixture-squat",label:"Squat",prescription:"2 × 5 reps",kind:"strength",basis:"total",protocol:"fixture-squat",bouts:2,metric:"reps",unit:"repetitions",target:5}]}];
 let state=ledger.init(grant),seq=0;
 function send(type,extra){const r=ledger.execute(state,grant,{id:"fixture-ui-"+(++seq),epoch:1,expectedVersion:state.version,type,...extra});if(r.status==="fixture-applied"){state=r.state;return {ok:true,message:"Sample workout updated."};}return {ok:false,message:"This change could not be recorded. Review the session and try again."};}
 for(const [i,d] of defs.entries())if(!send("assign",{session:{id:d.id,plan,revision:1,date,order:i+1,kind:"training",lines:d.lines.map(({id,kind,basis,protocol,bouts},i)=>({id,kind,basis,protocol,bouts,order:i+1}))}}).ok)throw Error("fixture setup");
 function view(){const report=ledger.report(state,grant);return {date,sessions:defs.map(d=>{const r=report.sessions.find(s=>s.id===d.id);return {...r,label:d.label,lines:d.lines.map(l=>({...l,attempts:report.attemptHeads.filter(a=>a.session===d.id&&a.line===l.id).map(a=>({bout:a.bout,status:a.status,value:a.metrics.find(m=>m.key===l.metric)?.value??null,id:a.id})).sort((a,b)=>a.bout-b.bout)}))};}),day:report.days[0],sample:true,persisted:false};}
 function start(sessionId){return send("start",{sessionId});}
 function log({sessionId,lineId,bout,value,status="completed",correct=false}={}){
  const d=defs.find(x=>x.id===sessionId),l=d?.lines.find(x=>x.id===lineId);
  if(!l||!Number.isSafeInteger(bout)||bout<1||bout>l.bouts||!["completed","partial","skipped"].includes(status)||(status==="skipped"?value!==null:typeof value!=="number"||!Number.isFinite(value)||value<0||value>10000||(l.metric==="reps"&&!Number.isSafeInteger(value))))return {ok:false,message:"Enter a valid result, or mark the attempt skipped."};
  const previous=view().sessions.find(s=>s.id===sessionId).lines.find(x=>x.id===lineId).attempts.find(a=>a.bout===bout);
  if(Boolean(previous)!==correct)return {ok:false,message:previous?"Choose edit result to correct an existing attempt.":"No recorded attempt to edit."};
  return send(correct?"correct":"log",{attempt:{id:"fixture-observation-"+(seq+1),tenant:grant.tenant,subject:grant.subject,plan,revision:1,session:sessionId,line:lineId,bout,kind:l.kind,status,basis:l.basis,protocol:l.protocol,metrics:status==="skipped"?[]:[{key:l.metric,value,unit:l.unit}],supersedes:previous?.id??null}});
 }
 function close(sessionId,completion){return send("close",{sessionId,completion});}
 return {view,start,log,close};
}
export const createPersonal=()=>makePersonal(ledger);
function tests(make,ledger){
 const m=make(ledger);let n=0;const ok=x=>{if(!x)throw Error("UI model "+n);n++;};const sessionId="fixture-track",lineId="fixture-hill";
 let v=m.view();ok(v.sample&&!v.persisted&&v.sessions.length===2);ok(v.day.unresolvedSessions===2);ok(v.sessions[0].lines[0].attempts.length===0);ok(!m.log({sessionId,lineId,bout:1,value:10}).ok);
 ok(m.start(sessionId).ok);ok(!m.log({sessionId,lineId,bout:1,value:null}).ok);ok(!m.log({sessionId,lineId,bout:1,value:"10"}).ok);
 ok(m.log({sessionId,lineId,bout:1,value:9}).ok);ok(!m.log({sessionId,lineId,bout:1,value:10}).ok);ok(!m.close(sessionId,"completed").ok);
 ok(m.log({sessionId,lineId,bout:2,value:10}).ok);ok(m.close(sessionId,"completed").ok);ok(m.view().day.completedSessions===1);ok(m.view().sessions[1].completion===null);
 ok(m.log({sessionId,lineId,bout:1,value:8.5,correct:true}).ok);v=m.view();ok(v.sessions[0].completion===null&&v.sessions[0].lines[0].attempts[0].value===8.5);ok(v.sessions[0].lines[0].target===10);
 ok(m.close(sessionId,"completed").ok);ok(m.start("fixture-strength").ok);ok(!m.log({sessionId:"fixture-strength",lineId:"fixture-squat",bout:1,value:2.5}).ok);ok(m.log({sessionId:"fixture-strength",lineId:"fixture-squat",bout:1,value:4,status:"partial"}).ok);ok(m.log({sessionId:"fixture-strength",lineId:"fixture-squat",bout:2,value:null,status:"skipped"}).ok);ok(m.close("fixture-strength","partial").ok);ok(m.view().day.status==="partial");
 return n;
}
export const runSyntheticTests=()=>tests(makePersonal,ledger);
