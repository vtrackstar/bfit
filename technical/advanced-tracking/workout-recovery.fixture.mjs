// Synthetic receipt reconstruction; only use trusted server-owned complete journal. No authentication or disk persistence.
import * as ledger from "./workout-ledger.fixture.mjs";
function buildRecovery(l){
 const copy=x=>JSON.parse(JSON.stringify(x));
 function restore({grant,receipts,expectedVersion}={}){
  const deny=reason=>({status:"review",reason,writeAuthorized:false});
  try{
   if(!Array.isArray(receipts)||receipts.length>10000||expectedVersion!==receipts.length)return deny("receipt coverage");
   let state=l.init(grant);if(state.status!=="fixture-ledger")return deny("scope");
   for(let i=0;i<receipts.length;i++){
    const r=receipts[i];if(!r||r.version!==i+1||r.id!==r.command?.id||r.command.expectedVersion!==i)return deny("receipt order or identity");
    const x=l.execute(state,grant,r.command);if(x.status!=="fixture-applied"||x.receiptVersion!==r.version)return deny("receipt replay failed");
    state=x.state;
   }
   return {status:"fixture-restored",state:copy(state),writeAuthorized:false};
  }catch{return deny("invalid receipts");}
 }
 return {restore};
}
export const {restore}=buildRecovery(ledger);
function checks(l){
 const grant={tenant:"fixture-team",subject:"fixture-person",actor:"fixture-person",scope:"fixture-self-log",active:true,epoch:1};
 const line={id:"fixture-line",order:1,kind:"strength",basis:"total",protocol:"fixture-original",bouts:2};
 const s={id:"fixture-session",plan:"fixture-plan",revision:1,date:"2027-01-04",order:1,kind:"training",lines:[line]};
 let state=l.init(grant),n=0,serial=0;
 const ok=x=>{if(!x)throw Error("extra assertion "+n);n++;};
 const cmd=(type,extra)=>({id:"fixture-cmd-"+(++serial),epoch:1,expectedVersion:state.version,type,...extra});
 const doIt=(type,extra)=>{const r=l.execute(state,grant,cmd(type,extra));if(r.status!=="fixture-applied")throw Error(r.reason);state=r.state;};
 const reject=(type,extra)=>ok(l.execute(state,grant,cmd(type,extra)).status==="review");
 const extra=(id,reason="extra-set",replacesLineId=null,replacesBout=null)=>({sessionId:s.id,line:{...line,id,bouts:1},reason,replacesLineId,replacesBout});
 const a=(id,bout,lineId=line.id,protocol=line.protocol,other={})=>({tenant:grant.tenant,subject:grant.subject,id,plan:s.plan,revision:1,session:s.id,line:lineId,bout,kind:line.kind,status:"completed",basis:"total",protocol,metrics:[{key:"reps",value:6,unit:"repetitions"}],supersedes:null,...other});
 doIt("assign",{session:s});reject("assign",{session:{...s,id:"fixture-second",order:2}});
 const second={...s,id:"fixture-second",order:2,lines:[{...line,id:"fixture-second-line"}]};doIt("assign",{session:second});
 const rev={...second,revision:2,lines:[{...line,id:"fixture-new-line"}]};doIt("revise",{session:rev});reject("revise",{session:{...second,revision:3}});reject("revise",{session:{...rev,revision:3,lines:[line]}});
 reject("add-extra",extra("fixture-extra"));doIt("start",{sessionId:s.id});doIt("log",{attempt:a("fixture-one",1)});
 reject("add-extra",extra("fixture-retired","substitution",line.id,1));
 reject("add-extra",extra("fixture-second-line"));reject("add-extra",extra("fixture-bad","extra-set",line.id,2));
 const sub=extra("fixture-sub","substitution",line.id,2);sub.line.protocol="fixture-sub-protocol";
 doIt("add-extra",sub);reject("add-extra",extra("fixture-other-sub","substitution",line.id,2));reject("log",{attempt:a("fixture-original-two",2)});
 doIt("log",{attempt:a("fixture-skipped",2,line.id,line.protocol,{status:"skipped",metrics:[]})});
 doIt("log",{attempt:a("fixture-sub-attempt",1,sub.line.id,sub.line.protocol)});
 doIt("add-extra",extra("fixture-extra"));doIt("log",{attempt:a("fixture-extra-attempt",1,"fixture-extra")});
 reject("log",{attempt:a("fixture-extra-dup",1,"fixture-extra")});reject("log",{attempt:a("fixture-outside",2,"fixture-extra")});
 reject("close",{sessionId:s.id,completion:"completed"});reject("close",{sessionId:s.id,completion:"missed"});doIt("close",{sessionId:s.id,completion:"partial"});
 const report=l.report(state,grant).sessions[0];ok(report.plannedBouts===2&&report.completedBouts===1);ok(report.extraCompletedBouts===2&&report.extraLines.length===2);ok(report.completion==="partial");ok(state.sessions[0].lines.length===1&&state.sessions[0].revision===1);
 reject("add-extra",extra("fixture-late"));doIt("correct",{attempt:a("fixture-extra-correct",1,"fixture-extra",line.protocol,{supersedes:"fixture-extra-attempt",metrics:[{key:"reps",value:5,unit:"repetitions"}]})});
 ok(l.report(state,grant).sessions[0].completion===null);ok(l.report(state,grant).attemptHeads.length===4);
 reject("correct",{attempt:a("fixture-original-correction",2,line.id,line.protocol,{supersedes:"fixture-skipped"})});
 ok(!l.report(state,grant).writeAuthorized);return n;
}
function recoveryTests(l,r){
 const grant={tenant:"fixture-team",subject:"fixture-person",actor:"fixture-person",scope:"fixture-self-log",active:true,epoch:1};
 const session={id:"fixture-s",plan:"fixture-p",revision:1,date:"2027-01-01",order:1,kind:"training",lines:[{id:"fixture-l",order:1,kind:"sprint",basis:"total",protocol:"fixture-protocol",bouts:1}]};
 let s=l.init(grant);
 for(const command of [{id:"fixture-c1",epoch:1,expectedVersion:0,type:"assign",session},{id:"fixture-c2",epoch:1,expectedVersion:1,type:"start",sessionId:session.id}])s=l.execute(s,grant,command).state;
 const run=(receipts=s.receipts,expectedVersion=2,g=grant)=>r.restore({grant:g,receipts,expectedVersion});
 let n=0;const ok=x=>{if(!x)throw Error("restore "+n);n++;};
 ok(JSON.stringify(run().state)===JSON.stringify(s));ok(run(s.receipts.slice(0,1)).status==="review");ok(run([...s.receipts].reverse()).status==="review");ok(run([s.receipts[0],s.receipts[0]]).status==="review");ok(run(s.receipts,2,{...grant,active:false}).status==="review");ok(run(s.receipts,2,{...grant,epoch:2}).status==="review");ok(run(s.receipts,2,{...grant,actor:"fixture-other"}).status==="review");ok(!run().writeAuthorized);return n;
}
export const runSyntheticTests=()=>({extras:checks(ledger),restore:recoveryTests(ledger,{restore})});
