import * as ledger from "./workout-ledger.fixture.mjs";
import * as projection from "./workload-projection.fixture.mjs";
function checks(ledger,projection){
 const grant={tenant:"fixture-team",subject:"fixture-person",actor:"fixture-person",scope:"fixture-self-log",active:true,epoch:1};const scope={tenant:grant.tenant,subject:grant.subject};
 const session={id:"fixture-session",plan:"fixture-plan",revision:1,date:"2027-01-04",order:1,kind:"training",lines:[{id:"fixture-line",order:1,kind:"strength",basis:"total",protocol:"fixture-squat",bouts:1}]};
 let state=ledger.init(grant),seq=0,n=0;const ok=x=>{if(!x)throw Error("extra projection "+n);n++;};const doIt=(type,extra)=>{const r=ledger.execute(state,grant,{id:"fixture-c-"+(++seq),epoch:1,expectedVersion:state.version,type,...extra});if(r.status!=="fixture-applied")throw Error(r.reason);state=r.state;};
 const line=session.lines[0],extra={...line,id:"fixture-extra"},sub={...line,id:"fixture-sub",protocol:"fixture-split-squat"};
 const obs=(l,amount,id,extra={})=>({id,...scope,plan:session.plan,revision:1,session:session.id,line:l.id,bout:1,kind:l.kind,basis:l.basis,protocol:l.protocol,status:"completed",metrics:[{key:"strength_direct_set",value:amount,unit:"sets"}],supersedes:null,...extra});
 const row=(l,source,context="fixture-squat-context")=>({id:"fixture-row-"+l.id,...scope,plan:session.plan,revision:1,session:session.id,line:l.id,bout:1,date:session.date,measure:"strength_direct_sets",unit:"sets",amount:source==="actual-only"?null:1,role:"develop",context,source,kind:l.kind,basis:l.basis,protocol:l.protocol,mapping:"fixture-reviewed",actualMetric:"strength_direct_set"});
 const run=(rows,extras=state.extraLines,observations=state.attempts)=>projection.project({scope,plan:session.plan,revision:1,from:session.date,to:session.date,rows,observations,complete:true,extraLines:extras});
 doIt("assign",{session});doIt("start",{sessionId:session.id});doIt("log",{attempt:obs(line,1,"fixture-original")});
 doIt("add-extra",{sessionId:session.id,line:extra,reason:"extra-set",replacesLineId:null,replacesBout:null});
 const rows=[row(line,"planned"),row(extra,"actual-only")];
 let p=run(rows);ok(p.status==="fixture-projection"&&p.metrics[0].planned===1);ok(p.metrics[0].extraKnownSubtotal===null&&p.metrics[0].extraUnloggedRows===1);
 doIt("log",{attempt:obs(extra,1,"fixture-extra-attempt")});p=run(rows);
 ok(p.metrics[0].actualCompleteTotal===1&&p.metrics[0].extraCompleteTotal===1);ok(p.metrics[0].planned===1&&p.metrics[0].externalReported===0);ok(p.details[1].plannedAmount===null&&p.details[1].extraReason==="extra-set");ok(p.daily[0].metrics[0].extraKnownSubtotal===1&&p.sessions[0].metrics[0].extraKnownSubtotal===1);
 ok(run(rows,[]).status==="review");ok(run([rows[0],{...rows[1],amount:1}]).status==="review");ok(run([rows[0],{...rows[1],source:"planned",amount:1}]).status==="review");ok(run([rows[0],{...rows[1],actualMetric:null}]).status==="review");ok(run([rows[0],{...rows[1],bout:2}]).status==="review");ok(run([rows[0],{...rows[1],protocol:"fixture-wrong"}]).status==="review");ok(run([...rows,{...rows[1],id:"fixture-duplicate"}]).status==="review");ok(run(rows,[...state.extraLines,state.extraLines[0]]).status==="review");
 doIt("correct",{attempt:obs(extra,0,"fixture-extra-corrected",{supersedes:"fixture-extra-attempt"})});p=run(rows);ok(p.metrics[0].extraCompleteTotal===0&&p.metrics[0].actualCompleteTotal===1);
 // Separate fresh substitution scenario, original is skipped and is never credited.
 state=ledger.init(grant);doIt("assign",{session});doIt("start",{sessionId:session.id});doIt("add-extra",{sessionId:session.id,line:sub,reason:"substitution",replacesLineId:line.id,replacesBout:1});doIt("log",{attempt:obs(line,0,"fixture-skipped",{status:"skipped",metrics:[]})});doIt("log",{attempt:obs(sub,1,"fixture-replacement")});
 p=run([row(line,"planned"),row(sub,"actual-only","fixture-sub-context")]);ok(p.metrics.length===2&&p.metrics[0].actualKnownSubtotal===null&&p.metrics[0].planned===1);ok(p.metrics[1].planned===0&&p.metrics[1].extraCompleteTotal===1);ok(p.details[1].extraReason==="substitution");ok(!p.legacyAdmissionAuthorized&&!p.writeAuthorized);
 return n;
}
console.log(`${checks(ledger,projection)} actual-only projection assertions passed`);
