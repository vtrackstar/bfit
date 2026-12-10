// Fictional offline workout batch. Shares the outbox transaction store for exclusive local ownership.
import {checkAttempt} from "./attempt-contract.mjs";
import {intervalPlan} from "./workspace-guidance-timer.fixture.mjs";
const copy=x=>JSON.parse(JSON.stringify(x));
const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,62}$/.test(x);
const iso=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const exact=(o,keys)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const time=x=>Number.isSafeInteger(x)&&x>=0;
const scopeOK=s=>exact(s,["tenant","subject","device","epoch"])&&[s.tenant,s.subject,s.device].every(id)&&s.epoch===1;
const matches=(a,s)=>exact(a,["tenant","subject","epoch"])&&a.tenant===s.tenant&&a.subject===s.subject&&a.epoch===s.epoch;
const limit=100;
const age=24*60*60*1000;
const tripLimit=400,sessionLimit=7;
const duration=p=>age*(p.captureDays??1);
const sessions=b=>[{packet:b.packet,localPaused:b.localPaused},...(b.additional??[])];
const fail=msg=>{throw Error(msg);};
const boutKey=(line,bout)=>JSON.stringify([line,bout]);
export function makeOfflinePacket(scope,report,sessionId,now,captureDays=1){
 if(![1,7].includes(captureDays)||!scopeOK(scope)||!time(now)||report?.status!=="fixture-workspace-report"||!matches(report.scope,scope)||!time(report.version)||report.version>1000||!iso(report.day?.date)||!id(sessionId)||!Array.isArray(report.paused)||report.paused.includes(report.day.date)||!Array.isArray(report.drafts))fail("packet scope or paused");
 const s=report.day.workout?.sessions?.find(x=>x.id===sessionId);
 if(!s||!["scheduled","started"].includes(s.status?.lifecycle)||s.kind==="competition"||s.purpose==="competition"||report.drafts.some(x=>x.sessionId===sessionId)||!Array.isArray(s.lines)||!s.lines.length||s.lines.some(l=>l.extraReason||!Array.isArray(l.attempts)||l.attempts.length))fail("select unrecorded ordinary session without drafts or adjustments");
 const lines=s.lines.map(l=>{
  if(!id(l.id)||!id(l.protocol)||!Number.isSafeInteger(l.bouts)||l.bouts<1||l.bouts>limit||!Array.isArray(l.loggingFields)||!l.loggingFields.length||l.loggingFields.length>22||typeof l.raw!=="string"||l.raw.length>1000)fail("line");
  return {id:l.id,protocol:l.protocol,kind:l.kind,basis:l.basis,bouts:l.bouts,raw:l.raw,fields:l.loggingFields.map(f=>({key:f.key,unit:f.unit,required:f.required===true})),omitLastRest:l.context?.kind==="endurance"&&l.context.finalRecovery===false,...(intervalPlan(l)?{timer:{kind:"endurance",workSeconds:l.context.workSeconds,restSeconds:l.context.restSeconds,finalRecovery:l.context.finalRecovery}}:{})};
 });
 if(new Set(lines.map(l=>l.id)).size!==lines.length||lines.reduce((n,l)=>n+l.bouts,0)>limit-2)fail("batch capacity");
 const sequence=s.sequence?.map(t=>({lineId:t.lineId,bout:t.bout,round:t.round??null}))??[];
 const expected=new Set(lines.flatMap(l=>Array.from({length:l.bouts},(_,i)=>boutKey(l.id,i+1))));
 if(sequence.length!==expected.size||sequence.some(t=>!expected.delete(boutKey(t.lineId,t.bout))))fail("sequence");
 return {format:1,scope:copy(scope),baseVersion:report.version,date:report.day.date,sessionId,title:s.title,wasStarted:s.status.lifecycle==="started",downloadedAt:now,captureDays,lines,sequence};
}
function inspect(packet,commands){
 const p=packet,s=p.scope;if(!scopeOK(s)||p.format!==1||!time(p.baseVersion)||!iso(p.date)||!id(p.sessionId)||!time(p.downloadedAt)||!Array.isArray(p.lines)||!Array.isArray(commands)||commands.length>limit||p.baseVersion+commands.length>1000)fail("batch shape");
 if(![1,7].includes(p.captureDays??1)||typeof p.wasStarted!=="boolean"||typeof p.title!=="string"||p.title.length>200||!Array.isArray(p.sequence)||p.lines.length>98||p.lines.some(l=>!id(l.id)||!id(l.protocol)||!Number.isSafeInteger(l.bouts)||l.bouts<1||l.bouts>98||!Array.isArray(l.fields)||Object.hasOwn(l,"timer")&&(!intervalPlan(l)||!exact(l.timer,["kind","workSeconds","restSeconds","finalRecovery"])||l.omitLastRest!==(l.timer.finalRecovery===false))))fail("packet fields");
 const expected=new Set(p.lines.flatMap(l=>Array.from({length:l.bouts},(_,i)=>boutKey(l.id,i+1))));
 if(expected.size>98||expected.size!==p.lines.reduce((n,l)=>n+l.bouts,0)||p.sequence.length!==expected.size||p.sequence.some(t=>!expected.delete(boutKey(t.lineId,t.bout))))fail("packet sequence");
 const seen=new Set(),results=new Map();let started=p.wasStarted,closed=false;
 for(const [i,c] of commands.entries()){
  if(!c||!id(c.id)||seen.has(c.id)||c.epoch!==s.epoch||c.expectedVersion!==p.baseVersion+i||c.date!==p.date||c.sessionId!==p.sessionId||closed)fail("command sequence");
  seen.add(c.id);
  const common=["id","epoch","expectedVersion","type","date","sessionId"];
  if(c.type==="start"){
   if(started||!exact(c,common))fail("already started");started=true;
  }else if(c.type==="record"){
   if(!started||!exact(c,[...common,"lineId","bout","status","values","correctionId"])||c.correctionId!==null||!["completed","partial","skipped"].includes(c.status)||!c.values||typeof c.values!=="object"||Array.isArray(c.values))fail("record");
   const l=p.lines.find(x=>x.id===c.lineId),k=boutKey(c.lineId,c.bout);
   if(!l||!Number.isSafeInteger(c.bout)||c.bout<1||c.bout>l.bouts||results.has(k))fail("bout already recorded or unknown");
   const fields=l.fields.filter(f=>!(l.omitLastRest&&c.bout===l.bouts&&f.key==="rest"));
   if(Object.keys(c.values).some(k=>!fields.some(f=>f.key===k)))fail("unknown metric");
   const required=fields.filter(f=>f.required);
   if(c.status==="completed"&&required.some(f=>!(c.values[f.key]>0))||c.status==="partial"&&!required.some(f=>c.values[f.key]>0))fail("missing actual");
   checkAttempt({id:c.id,tenant:s.tenant,subject:s.subject,plan:"fixture-offline-plan",revision:1,session:p.sessionId,line:l.id,bout:c.bout,kind:l.kind,status:c.status,basis:l.basis,protocol:l.protocol,metrics:Object.entries(c.values).map(([key,value])=>({key,value,unit:fields.find(f=>f.key===key).unit})),supersedes:null},{tenant:s.tenant,subject:s.subject});
   results.set(k,c.status);
  }else if(c.type==="close"){
   if(!started||!exact(c,[...common,"completion"])||!["completed","partial"].includes(c.completion)||!results.size)fail("close");
   const total=p.lines.reduce((n,l)=>n+l.bouts,0);
   if(c.completion==="completed"&&(results.size!==total||[...results.values()].some(x=>x!=="completed")))fail("incomplete prescribed work");
   if(c.completion==="partial"&&![...results.values()].some(x=>x==="completed"||x==="partial"||x==="skipped"))fail("no recorded work");
   closed=true;
  }else fail("unsupported offline command");
 }
 return {started,closed,recorded:results.size,completed:[...results.values()].filter(x=>x==="completed").length};
}
function validate(state,scope){
 if(!state||!(exact(state,["packet","commands","receipts","sealed","conflict","localPaused"])||exact(state,["packet","commands","receipts","sealed","conflict","localPaused","additional"]))||(!scopeOK(state.packet?.scope)||!["tenant","subject","device","epoch"].every(k=>state.packet.scope[k]===scope[k]))||typeof state.localPaused!=="boolean"||typeof state.sealed!=="boolean"||!Array.isArray(state.receipts)||state.receipts.length>state.commands.length)fail("invalid local batch");
 const all=sessions(state),p=state.packet;
 if(!Array.isArray(state.additional??[])||all.length>sessionLimit||!Array.isArray(state.commands)||state.commands.length>tripLimit||p.baseVersion+state.commands.length>1000||new Set(all.map(x=>x.packet.sessionId)).size!==all.length)fail("trip shape");
 const days=all.map(x=>x.packet.date).sort();
 if(Date.parse(days.at(-1))-Date.parse(days[0])>6*age)fail("trip date span");
 const seen=new Set();
 for(const [i,c] of state.commands.entries()){if(!c||!id(c.id)||seen.has(c.id)||c.expectedVersion!==p.baseVersion+i||!all.some(x=>x.packet.sessionId===c.sessionId&&x.packet.date===c.date))fail("trip command order");seen.add(c.id);}
 let capacity=0;
 for(const entry of all){
  const q=entry.packet;if(!scopeOK(q.scope)||!["tenant","subject","device","epoch"].every(k=>q.scope[k]===scope[k])||q.baseVersion!==p.baseVersion||typeof entry.localPaused!=="boolean")fail("trip scope/version");
  const commands=state.commands.filter(c=>c.sessionId===q.sessionId).map((c,i)=>({...c,expectedVersion:q.baseVersion+i}));
  inspect(q,commands);capacity+=q.sequence.length+(q.wasStarted?1:2);
 }
 if(capacity>tripLimit||p.baseVersion+capacity>1000)fail("trip capacity");
 const summary={sessions:all.length};
 for(const [i,r] of state.receipts.entries())if(!receiptOK(r,state.commands[i],scope))fail("receipt");
 if(state.conflict!==null){const c=state.commands[state.receipts.length];if(!c||!rejectionOK(state.conflict,c,scope))fail("conflict");}
 if(!state.sealed&&(state.receipts.length||state.conflict!==null))fail("unsealed synchronization");
 return summary;
}
const receiptOK=(r,c,s)=>exact(r,["status","scope","commandId","version"])&&["applied","replayed"].includes(r.status)&&matches(r.scope,s)&&r.commandId===c.id&&r.version===c.expectedVersion+1;
const rejectionOK=(r,c,s)=>exact(r,["status","scope","commandId"])&&r.status==="rejected"&&matches(r.scope,s)&&r.commandId===c.id;
// Review only. A matching value is not proof that a pending command was accepted.
const canon=x=>Array.isArray(x)?x.map(canon):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])])):x;
const equal=(a,b)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));
export function reviewOfflineConflict(scope,batch,reports){
 validate(batch,scope);
 if(!batch.conflict||!Array.isArray(reports))fail("no rejected batch");
 const dates=[...new Set(batch.commands.map(c=>c.date))].sort();
 if(reports.length!==dates.length||new Set(reports.map(r=>r.day?.date)).size!==dates.length)fail("complete fresh reports required");
 const version=reports[0]?.version;
 if(!time(version)||version<batch.packet.baseVersion+batch.receipts.length||reports.some(r=>r.status!=="fixture-workspace-report"||!matches(r.scope,scope)||r.version!==version||!dates.includes(r.day?.date)||!Array.isArray(r.paused)||!Array.isArray(r.drafts)))fail("scope or inconsistent report version");
 const rows=batch.commands.map((c,i)=>{
  const r=reports.find(x=>x.day.date===c.date),p=sessions(batch).find(x=>x.packet.sessionId===c.sessionId).packet,s=r.day.workout?.sessions?.find(x=>x.id===c.sessionId);
  const receipt=batch.receipts[i]??null;
  const row={id:c.id,date:c.date,sessionId:c.sessionId,type:c.type,bout:c.bout??null,exercise:null,local:c.type==="record"?{status:c.status,values:copy(c.values)}:c.type==="close"?{completion:c.completion}:null,server:null,classification:receipt?"acknowledged":"needs-review"};
  if(c.type==="record"){
   const original=p.lines.find(x=>x.id===c.lineId),l=s?.lines.find(x=>x.id===c.lineId);
   row.exercise=original.raw;
   const a=l?.attempts?.find(x=>x.bout===c.bout);
   if(a)row.server={id:a.id,status:a.status,values:Object.fromEntries(a.metrics.map(m=>[m.key,m.value]))};
   if(!receipt){
    const fields=l?.loggingFields?.map(f=>({key:f.key,unit:f.unit,required:f.required===true}));
    if(!l||l.protocol!==original.protocol||l.kind!==original.kind||l.basis!==original.basis||l.bouts!==original.bouts||l.raw!==original.raw||!equal(fields,original.fields))row.classification="assignment-changed";
    else if(a)row.classification=a.status===c.status&&equal(row.server.values,c.values)?"matching-value-unconfirmed":"different-saved-result";
    else if(r.paused.includes(c.date))row.classification="server-paused";
    else if(r.drafts.some(d=>d.sessionId===s.id&&d.lineId===l.id&&d.bout===c.bout))row.classification="server-draft-exists";
    else if(s.status?.lifecycle==="closed")row.classification="session-closed";
    else row.classification="no-saved-result";
   }
  }else{
   row.server=s?{lifecycle:s.status?.lifecycle??null,completion:s.status?.completion??null}:null;
   if(!receipt)row.classification=!s?"assignment-changed":r.paused.includes(c.date)?"server-paused":"session-state-review";
  }
  return row;
 });
 return {status:"fixture-conflict-review",version,rows,acknowledged:batch.receipts.length,pending:batch.commands.length-batch.receipts.length};
}
export function exportOfflineRecovery(scope,batch,now){
 validate(batch,scope);
 if(!time(now)||!batch.commands.length)fail("no saved local actions");
 const value={format:"fixture-pending-recovery-v1",scope:copy(scope),exportedAt:now,acknowledged:batch.receipts.length,pending:batch.commands.length-batch.receipts.length,batch:copy(batch),importAuthorized:false,trainingAuthorized:false};
 if(JSON.stringify(value).length>2000000)fail("recovery file too large");
 return value;
}
export function archiveOfflineConflict(scope,batch,{reports,review,confirmed,now}={}){
 if(confirmed!==true||!time(now))fail("explicit archive confirmation required");
 const latest=reviewOfflineConflict(scope,batch,reports);
 if(!equal(review,latest))fail("review changed");
 const archive={format:"fixture-conflict-archive-v1",scope:copy(scope),archivedAt:now,review:latest,batch:copy(batch)};
 if(JSON.stringify(archive).length>2000000)fail("archive too large");
 return archive;
}
export function batchTransition(scope,current,action){
 if(!scopeOK(scope))fail("scope");
 if(current!==null)validate(current,scope);
 if(action.type==="read")return copy(current);
 if(action.type==="download"){
  if(current!==null)fail("existing batch needs reconciliation");
  const created={packet:makeOfflinePacket(scope,action.report,action.sessionId,action.now,action.captureDays??1),commands:[],receipts:[],sealed:false,conflict:null,localPaused:false};validate(created,scope);return created;
 }
 if(!current)fail("no downloaded session");
 const next=copy(current),all=sessions(next),entry=all.find(x=>x.packet.sessionId===(action.sessionId??next.packet.sessionId)),p=entry?.packet;
 if(action.type==="download-additional"){
  if(next.sealed||next.conflict||next.packet.captureDays!==7||action.report?.version!==next.packet.baseVersion)fail("travel download version changed");
  const packet=makeOfflinePacket(scope,action.report,action.sessionId,action.now,7);
  next.additional=[...(next.additional??[]),{packet,localPaused:false}];validate(next,scope);if(JSON.stringify(next).length>1000000)fail("trip size");return next;
 }
 if(!p&&!["seal","receipt","conflict","clear"].includes(action.type))fail("unknown downloaded session");
 const setPaused=value=>{if(p===next.packet)next.localPaused=value;else entry.localPaused=value;};
 if(action.type==="discard-empty"){if(next.commands.some(c=>c.sessionId===p.sessionId)||next.sealed||action.confirmed!==true)fail("only unused download can be discarded");const remaining=all.filter(x=>x.packet.sessionId!==p.sessionId);if(!remaining.length)return null;next.packet=remaining[0].packet;next.localPaused=remaining[0].localPaused;next.additional=remaining.slice(1);validate(next,scope);return next;}
 if(action.type==="pause-local"){if(next.sealed)fail("sealed");setPaused(true);}
 else if(action.type==="resume-local"){if(next.sealed||!entry.localPaused||action.confirmed!==true)fail("review pause");setPaused(false);}
 else if(action.type==="append"){
  if(next.sealed||entry.localPaused&&(action.kind==="start"||action.kind==="record"&&action.fields?.status!=="skipped")||!time(action.now)||action.now<p.downloadedAt||action.now-p.downloadedAt>duration(p)||!id(action.id)||!action.fields||typeof action.fields!=="object"||Array.isArray(action.fields)||["id","epoch","expectedVersion","type","date","sessionId"].some(k=>Object.hasOwn(action.fields,k)))fail("offline packet expired or sealed");
  next.commands.push({id:action.id,epoch:scope.epoch,expectedVersion:next.packet.baseVersion+next.commands.length,type:action.kind,date:p.date,sessionId:p.sessionId,...copy(action.fields)});
 }else if(action.type==="seal"){
  if(!next.commands.length||action.confirmed!==true)fail("confirm synchronization");next.sealed=true;
 }else if(action.type==="receipt"){
  if(!next.sealed||next.conflict!==null||!receiptOK(action.receipt,next.commands[next.receipts.length]??{},scope))fail("receipt order");
  next.receipts.push(copy(action.receipt));
 }else if(action.type==="conflict"){
  if(!next.sealed||next.conflict!==null||!rejectionOK(action.receipt,next.commands[next.receipts.length]??{},scope))fail("conflict order");
  next.conflict=copy(action.receipt);
 }else if(action.type==="clear"){
  if(!next.sealed||next.conflict!==null||next.receipts.length!==next.commands.length||!time(action.readVersion)||action.readVersion<next.packet.baseVersion+next.commands.length)fail("pending work not reconciled");
  return null;
 }else fail("action");
 validate(next,scope);if(JSON.stringify(next).length>1000000)fail("batch too large");return next;
}
export async function syncOfflineBatch({scope,store,transport,confirmed}){
 if(confirmed!==true)return {status:"review",reason:"Confirm sync."};
 try{
  let batch=await store.read();if(!batch)return {status:"empty"};validate(batch,scope);
  if(batch.conflict)return {status:"conflict",accepted:batch.receipts.length,pending:batch.commands.length-batch.receipts.length};
  if(!batch.sealed)batch=await store.apply({type:"seal",confirmed:true});
  while(batch.receipts.length<batch.commands.length){
   const c=batch.commands[batch.receipts.length],r=await transport.append(copy(c));
   if(rejectionOK(r,c,scope)){batch=await store.apply({type:"conflict",receipt:r});return {status:"conflict",accepted:batch.receipts.length,pending:batch.commands.length-batch.receipts.length};}
   if(!receiptOK(r,c,scope))fail("unverified receipt");
   batch=await store.apply({type:"receipt",receipt:r});
  }
  let version=Infinity;
  for(const date of [...new Set(sessions(batch).filter(x=>batch.commands.some(c=>c.sessionId===x.packet.sessionId)).map(x=>x.packet.date))]){
   const r=await transport.read(date);
   if(r?.status!=="fixture-workspace-report"||!matches(r.scope,scope)||r.day?.date!==date||!time(r.version)||r.version<batch.packet.baseVersion+batch.commands.length)fail("unverified readback");
   version=Math.min(version,r.version);
  }
  await store.apply({type:"clear",readVersion:version});return {status:"synced",accepted:batch.commands.length,version};
 }catch{return {status:"held",reason:"Retain pending batch; retry exact next command or review."};}
}
export function removeRecoveryArchive(scope,list,expected,confirmed){
 if(!scopeOK(scope)||confirmed!==true||!Array.isArray(list)||list.length>5||list.some(x=>x.format!=="fixture-conflict-archive-v1"||!equal(x.scope,scope))||!expected||!equal(expected.scope,scope))fail("explicit scoped archive deletion required");
 const matches=list.map((x,i)=>equal(x,expected)?i:-1).filter(i=>i>=0);
 if(matches.length!==1)fail("archive changed or ambiguous");
 return copy(list.filter((_,i)=>i!==matches[0]));
}
export function createOfflineBatchStore(scope,{indexedDB:factory=globalThis.indexedDB}={}){
 if(!scopeOK(scope))fail("scope");const onlineKey=JSON.stringify([scope.tenant,scope.subject,scope.device,scope.epoch]),k="offline-batch:"+onlineKey,archiveKey="offline-conflict-archives:"+onlineKey;
 async function apply(action){
  const db=await new Promise((resolve,reject)=>{const r=factory.open("bfit-workspace-fixture-outbox-v1",1);r.onupgradeneeded=()=>r.result.createObjectStore("pending");r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error("blocked"));});
  try{return await new Promise((resolve,reject)=>{const tx=db.transaction("pending","readwrite"),store=tx.objectStore("pending"),r=store.get(k);let result,error;tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(error??tx.error??Error("aborted"));r.onsuccess=()=>{const batch=r.result??null,q=store.get(onlineKey);q.onsuccess=()=>{try{if(["download","download-additional"].includes(action.type)&&q.result!=null)fail("Resolve online pending save first");if(batch&&q.result!=null)fail("Conflicting local ownership");if(action.type==="archives"||action.type==="archive-conflict"||action.type==="delete-archive"){
 const a=store.get(archiveKey);a.onsuccess=()=>{try{
  const list=a.result??[];
  if(!Array.isArray(list)||list.length>5||list.some(x=>x.format!=="fixture-conflict-archive-v1"||!equal(x.scope,scope)))fail("archive needs review");
  if(action.type==="archives"){result=copy(list);return;}
  if(action.type==="delete-archive"){const next=removeRecoveryArchive(scope,list,action.expectedArchive,action.confirmed);if(next.length)store.put(next,archiveKey);else store.delete(archiveKey);result=copy(next);return;}
  if(!batch||!equal(batch,action.expectedBatch)||list.length>=5)fail("batch changed or archive capacity reached");
  const archived=archiveOfflineConflict(scope,batch,action);
  const next=[...list,archived];if(JSON.stringify(next).length>5000000)fail("archive capacity reached");
  store.put(next,archiveKey);store.delete(k);result=copy(archived);
 }catch(e){error=e;tx.abort();}};return;
 }
 result=batchTransition(scope,batch,action);if(action.type!=="read"){if(result===null)store.delete(k);else store.put(result,k);}}catch(e){error=e;tx.abort();}};};});}finally{db.close();}
 }
 return {apply,read:()=>apply({type:"read"}),archives:()=>apply({type:"archives"})};
}
