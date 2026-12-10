// Server-owned, in-memory checkpoint rehearsal only. No DB, real authentication, cryptographic integrity or public endpoint.
import * as ledger from "./workout-ledger.fixture.mjs";
function createRecovery(ledger){
 const copy=v=>JSON.parse(JSON.stringify(v));
 const exact=(v,ks)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
 const id=v=>typeof v==="string"&&/^fixture-[a-z0-9-]{1,90}$/.test(v);
 const deny=reason=>({status:"review",reason,writeAuthorized:false,trainingAuthorized:false});
 const fields={assign:["session"],revise:["session"],start:["sessionId"],log:["attempt"],correct:["attempt"],close:["sessionId","completion"],cancel:["sessionId"],"add-extra":["sessionId","line","reason","replacesLineId","replacesBout"]};
 const valid=c=>c&&Object.hasOwn(fields,c.type)&&exact(c,["id","epoch","expectedVersion","type",...fields[c.type]]);
 // Fixture authority owned by service; no client-supplied snapshot is accepted.
 const checkpoints=new Map();
 const scopeKey=g=>JSON.stringify([g.tenant,g.subject,g.epoch]);
 const validGrant=g=>g&&g.actor===g.subject&&[g.tenant,g.subject,g.actor].every(id)&&g.active===true&&g.scope==="fixture-self-log"&&Number.isSafeInteger(g.epoch)&&g.epoch>0;
 function recover({grant,anchor,tail,headVersion}={}){
  try{
   if(!validGrant(grant)||!exact(anchor,["version","receiptId"])||!Number.isSafeInteger(anchor.version)||anchor.version<0||!Number.isSafeInteger(headVersion)||headVersion<anchor.version||!Array.isArray(tail)||tail.length>200||headVersion!==anchor.version+tail.length)return deny("scope or coverage");
   const k=scopeKey(grant),saved=checkpoints.get(k);
   let state;
   if(anchor.version===0&&anchor.receiptId===null&&!saved)state=ledger.init(grant);
   else if(saved&&saved.version===anchor.version&&saved.receipts.at(-1)?.id===anchor.receiptId)state=copy(saved);
   else return deny("checkpoint anchor mismatch");
   if(state.status!=="fixture-ledger")return deny("invalid state");
   for(let i=0;i<tail.length;i++){
    const r=tail[i],version=anchor.version+i+1;
    if(!exact(r,["id","version","command"])||r.version!==version||r.id!==r.command?.id||r.command.expectedVersion!==version-1||!valid(r.command))return deny("journal gap or invalid command");
    const result=ledger.execute(state,grant,r.command);
    if(result.status!=="fixture-applied"||result.receiptVersion!==version)return deny("journal replay rejected");
    state=result.state;
   }
   const report=ledger.report(state,grant);
   if(report.status!=="fixture-report"||state.version!==headVersion)return deny("report failed");
   // Replace checkpoint only after all tail commands succeed. Not a durable database transaction.
   if(headVersion>0)checkpoints.set(k,copy(state));
   return {status:"fixture-recovered",version:state.version,replayedCommands:tail.length,anchor:{version:state.version,receiptId:state.receipts.at(-1)?.id??null},report:copy(report),writeAuthorized:false,trainingAuthorized:false};
  }catch{return deny("invalid recovery evidence");}
 }
 function discard(grant){
  if(!validGrant(grant))return deny("scope");
  checkpoints.delete(scopeKey(grant));return {status:"fixture-discarded",writeAuthorized:false};
 }
 return {recover,discard};
}
export const createFixtureRecovery=()=>createRecovery(ledger);
function checks(ledger,create){
 const g={tenant:"fixture-team",subject:"fixture-a",actor:"fixture-a",epoch:1,scope:"fixture-self-log",active:true};
 const s={id:"fixture-s",plan:"fixture-p",revision:1,date:"2027-01-01",order:1,kind:"training",lines:[{id:"fixture-l",order:1,kind:"sprint",basis:"total",protocol:"fixture-flat",bouts:1}]};
 const attempt={tenant:g.tenant,subject:g.subject,id:"fixture-a1",plan:s.plan,revision:1,session:s.id,line:s.lines[0].id,bout:1,kind:"sprint",status:"completed",basis:"total",protocol:"fixture-flat",metrics:[{key:"distance",unit:"m",value:10}],supersedes:null};
 const cmds=[{type:"assign",session:s},{type:"start",sessionId:s.id},{type:"log",attempt},{type:"close",sessionId:s.id,completion:"completed"},{type:"correct",attempt:{...attempt,id:"fixture-a2",supersedes:attempt.id,metrics:[{key:"distance",unit:"m",value:9}]}},{type:"close",sessionId:s.id,completion:"completed"}].map((c,i)=>({id:`fixture-c${i+1}`,epoch:1,expectedVersion:i,...c}));
 const rows=cmds.map((command,i)=>({id:command.id,version:i+1,command}));
 const initial={version:0,receiptId:null};const engine=create(ledger);let n=0;const ok=x=>{if(!x)throw Error("checkpoint "+n);n++;};
 const run=(anchor,tail,headVersion,grant=g)=>engine.recover({grant,anchor,tail,headVersion});
 const a=run(initial,rows.slice(0,2),2);ok(a.status==="fixture-recovered"&&a.replayedCommands===2);
 ok(a.report.sessions[0].lifecycle==="started");ok(run(initial,rows.slice(0,2),2).status==="review");
 ok(run(a.anchor,[rows[3]],3).status==="review");ok(run(a.anchor,rows.slice(2,4),5).status==="review");
 ok(run({...a.anchor,receiptId:"fixture-wrong"},rows.slice(2,4),4).status==="review");
 ok(run(a.anchor,rows.slice(2,4),4,{...g,active:false}).status==="review");
 ok(run(a.anchor,rows.slice(2,4),4,{...g,epoch:2}).status==="review");
 ok(run(a.anchor,rows.slice(2,4),4,{...g,subject:"fixture-b",actor:"fixture-b"}).status==="review");
 ok(run(a.anchor,rows.slice(2,4),4,{...g,actor:"fixture-b"}).status==="review");
 const corrupt=[rows[2],{...rows[3],command:{...rows[3].command,actor:"fixture-b"}}];ok(run(a.anchor,corrupt,4).status==="review");
 const b=run(a.anchor,rows.slice(2,4),4);ok(b.status==="fixture-recovered"&&b.report.sessions[0].completion==="completed");
 ok(run(a.anchor,rows.slice(2,4),4).status==="review");
 const c=run(b.anchor,rows.slice(4),6);ok(c.status==="fixture-recovered"&&c.replayedCommands===2);
 ok(c.report.attemptHeads.length===1&&c.report.attemptHeads[0].metrics[0].value===9);
 let full=ledger.init(g);for(const command of cmds)full=ledger.execute(full,g,command).state;
 ok(JSON.stringify(c.report)===JSON.stringify(ledger.report(full,g)));
 c.report.attemptHeads[0].metrics[0].value=999;ok(run(c.anchor,[],6).report.attemptHeads[0].metrics[0].value===9);
 ok(run(c.anchor,[],6).replayedCommands===0);ok(!run(c.anchor,[],6).writeAuthorized);
 ok(engine.discard(g).status==="fixture-discarded");ok(run(c.anchor,[],6).status==="review");
 ok(run(initial,rows,6).status==="fixture-recovered");
 return n;
}
export const runSyntheticTests=()=>checks(ledger,createRecovery);
