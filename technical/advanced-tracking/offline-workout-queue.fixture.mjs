// Pure replay model; no actual offline storage, network, authentication or writes.
import * as ledger from "./workout-ledger.fixture.mjs";
import * as projection from "./workload-projection.fixture.mjs";
function buildQueue(ledger){
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,90}$/.test(x);
 const copy=x=>JSON.parse(JSON.stringify(x));
 function replay({state,grant,queue}={}){
  const deny=reason=>({status:"review",reason,receipts:[],writeAuthorized:false,trainingAuthorized:false});
  if(!state||!grant||!Array.isArray(queue)||queue.length>1000||ledger.report(state,grant).status!=="fixture-report")return deny("invalid or revoked scope");
  const seen=new Set();
  for(const item of queue){
   if(!item||item.tenant!==grant.tenant||item.subject!==grant.subject||item.epoch!==grant.epoch||!item.command||!id(item.command.id)||item.command.epoch!==grant.epoch||seen.has(item.command.id)||!["start","log","correct","close"].includes(item.command.type))return deny("invalid queue or scope");
   seen.add(item.command.id);
  }
  let current=copy(state);const receipts=[];
  for(let i=0;i<queue.length;i++){
   const result=ledger.execute(current,grant,queue[i].command);
   if(!["fixture-applied","replayed"].includes(result.status))return {status:"held",reason:result.reason,state:current,receipts,pending:copy(queue.slice(i)),writeAuthorized:false,trainingAuthorized:false};
   current=result.state;receipts.push({id:queue[i].command.id,status:result.status,version:result.receiptVersion});
  }
  return {status:"fixture-replayed",state:current,receipts,pending:[],writeAuthorized:false,trainingAuthorized:false};
 }
 return {replay};
}
export const {replay}=buildQueue(ledger);
function checks(q,l,p){
 const grant={tenant:"fixture-team",subject:"fixture-person",actor:"fixture-person",scope:"fixture-self-log",active:true,epoch:1};
 const session={id:"fixture-session",plan:"fixture-plan",revision:1,date:"2027-01-04",order:1,kind:"training",lines:[{id:"fixture-line",order:1,kind:"sprint",basis:"total",protocol:"fixture-hill",bouts:2}]};
 const command=(id,expectedVersion,type,extra)=>({id:"fixture-"+id,expectedVersion,epoch:1,type,...extra});
 const assigned=l.execute(l.init(grant),grant,command("assign",0,"assign",{session})).state;
 const observation=(bout,value)=>({id:`fixture-attempt-${bout}`,tenant:grant.tenant,subject:grant.subject,plan:session.plan,revision:1,session:session.id,line:session.lines[0].id,bout,kind:"sprint",basis:"total",protocol:"fixture-hill",status:"completed",metrics:[{key:"distance",value,unit:"m"}],supersedes:null});
 const wrap=command=>({tenant:grant.tenant,subject:grant.subject,epoch:1,command});
 const queue=[wrap(command("start",1,"start",{sessionId:session.id})),wrap(command("log-one",2,"log",{attempt:observation(1,10)})),wrap(command("log-two",3,"log",{attempt:observation(2,9)})),wrap(command("close",4,"close",{sessionId:session.id,completion:"completed"}))];
 const run=(state=assigned,items=queue,g=grant)=>q.replay({state,grant:g,queue:items});
 let n=0;const ok=x=>{if(!x)throw Error("queue assertion "+n);n++;};
 const first=run();ok(first.status==="fixture-replayed"&&first.state.version===5);ok(first.state.attempts.length===2&&first.pending.length===0);
 const replay=run(first.state);ok(replay.status==="fixture-replayed"&&replay.receipts.every(r=>r.status==="replayed"));ok(replay.state.version===5&&replay.state.attempts.length===2);
 const prefix=run(assigned,queue.slice(0,2));ok(prefix.state.version===3);const resume=run(prefix.state);ok(resume.state.version===5&&resume.receipts[0].status==="replayed");
 const conflict=l.execute(prefix.state,grant,command("other-device",3,"log",{attempt:observation(2,8)})).state;
 const held=run(conflict);ok(held.status==="held"&&held.receipts.length===2&&held.pending.length===2);ok(held.state.attempts[1].metrics[0].value===8);
 ok(run(assigned,queue,{...grant,active:false}).status==="review");
 ok(run(assigned,[...queue,{...queue[0],subject:"fixture-other"}]).status==="review");
 ok(run(assigned,[...queue,queue[0]]).status==="review");
 ok(run(assigned,[wrap(command("offline-assign",1,"assign",{session}))]).status==="review");
 const modified=JSON.parse(JSON.stringify(queue));modified[1].command.attempt.metrics[0].value=11;ok(run(first.state,modified).status==="held");
 const rows=[1,2].map(bout=>({id:`fixture-exposure-${bout}`,tenant:grant.tenant,subject:grant.subject,plan:session.plan,revision:1,session:session.id,line:session.lines[0].id,bout,date:session.date,measure:"acceleration_distance",unit:"meters",amount:10,role:"develop",context:"fixture-reviewed-hill-accel",source:"planned",kind:"sprint",basis:"total",protocol:"fixture-hill",mapping:"fixture-reviewed-map",actualMetric:"distance"}));
 const proj=state=>p.project({scope:{tenant:grant.tenant,subject:grant.subject},plan:session.plan,revision:1,from:session.date,to:session.date,rows,observations:state.attempts,complete:true});
 const full=proj(first.state);ok(full.metrics[0].planned===20&&full.metrics[0].actualKnownSubtotal===19&&full.metrics[0].actualCompleteTotal===19);
 ok(proj(prefix.state).metrics[0].actualKnownSubtotal===10&&proj(prefix.state).metrics[0].actualCompleteTotal===null);
 const corrected=command("correct",5,"correct",{attempt:{...observation(2,10),id:"fixture-corrected",supersedes:"fixture-attempt-2"}});
 const update=run(first.state,[wrap(corrected)]);ok(update.status==="fixture-replayed"&&proj(update.state).metrics[0].actualKnownSubtotal===20);ok(l.report(update.state,grant).sessions[0].completion===null);
 ok(!full.legacyAdmissionAuthorized&&!first.writeAuthorized);
 return n;
}
export const runSyntheticTests=()=>checks({replay},ledger,projection);
