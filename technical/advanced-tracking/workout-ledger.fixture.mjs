// Pure synthetic ledger reducer; state, grant and command are trusted fixture inputs, not real authentication or persistence.
import * as attempt from "./attempt-contract.mjs";
// Private, append-only observation index. The caller owns every accepted
// command in sequence. No index is loaded from storage or supplied by UI.
// Each new record is validated against the complete accepted ID/head set;
// an append points backwards to a current head, so cycles cannot arise.
function makeObservationIndex(){
 const ids=new Set(),roots=new Set(),heads=new Map(),bySession=new Map();
 const key=a=>JSON.stringify([a.tenant,a.subject,a.plan,a.session,a.line,a.bout]);
 function validate(a,scope){
  attempt.checkAttempt(a,scope);
  if(ids.size>=10000||ids.has(a.id))throw Error("duplicate or excess observation");
  if(a.supersedes===null){
   if(roots.has(key(a)))throw Error("duplicate physical bout");
  }else{
   const old=heads.get(a.supersedes);
   if(!old||key(old)!==key(a)||a.revision!==old.revision||a.kind!==old.kind||a.protocol!==old.protocol)throw Error("correction conflict");
  }
 }
 function append(a){
  ids.add(a.id);
  if(!bySession.has(a.session))bySession.set(a.session,new Map());
  const session=bySession.get(a.session);
  if(a.supersedes===null)roots.add(key(a));
  else{heads.delete(a.supersedes);session.delete(a.supersedes);}
  heads.set(a.id,a);session.set(a.id,a);
 }
 return {validate,append,head:id=>heads.get(id),forSession:id=>[...(bySession.get(id)?.values()??[])]};
}
// Rebuildable indexes for an owned replay only. Slots include cancelled
// sessions, and historical line IDs remain reserved after revision.
function makeIdentityIndex(){
 const receipts=new Map(),positions=new Map(),slots=new Map(),lines=new Set();
 const slot=(date,order)=>JSON.stringify([date,order]);
 function accept(previous,next,command){
  receipts.set(command.id,next.receipts.at(-1));
  if(command.type==="assign"||command.type==="revise"||command.type==="reschedule"){
   const id=command.type==="reschedule"?command.sessionId:command.session.id;
   const position=positions.get(id)??next.sessions.length-1;
   const old=previous.sessions[position],current=next.sessions[position];
   if(old)slots.delete(slot(old.date,old.order));
   positions.set(id,position);slots.set(slot(current.date,current.order),id);
   if(command.type!=="reschedule")for(const l of command.session.lines)lines.add(l.id);
  }
  if(command.type==="add-extra")lines.add(command.line.id);
 }
 return {accept,receipt:id=>receipts.get(id),position:id=>positions.get(id)??-1,collision:(date,order,except)=>{const id=slots.get(slot(date,order));return id!==undefined&&id!==except;},hasLine:id=>lines.has(id)};
}
function makeLedger(attempt,{isolatedReplay=false,indexedObservations=false,indexedIdentities=false}={}){
 const identityIndex=isolatedReplay&&indexedIdentities?makeIdentityIndex():null;
 const position=(state,id)=>identityIndex?identityIndex.position(id):state.sessions.findIndex(s=>s.id===id);
 const sessionById=(state,id)=>state.sessions[position(state,id)];
 const collision=(state,date,order,except)=>identityIndex?identityIndex.collision(date,order,except):state.sessions.some(s=>s.date===date&&s.order===order&&s.id!==except);
 const observationIndex=isolatedReplay&&indexedObservations?makeObservationIndex():null;
 const sessionHeads=(state,grant,sessionId)=>observationIndex?observationIndex.forSession(sessionId):attempt.observationHeads(state.attempts,{tenant:grant.tenant,subject:grant.subject}).filter(a=>a.session===sessionId);
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,90}$/.test(x);
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const copy=x=>JSON.parse(JSON.stringify(x));
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const exact=(o,ks)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
 const deny=reason=>({status:"review",reason,writeAuthorized:false,trainingAuthorized:false});
 const scopeOf=g=>({tenant:g.tenant,subject:g.subject});
 const grantOk=g=>g&&g.active===true&&g.actor===g.subject&&[g.tenant,g.subject,g.actor].every(id)&&g.scope==="fixture-self-log"&&Number.isSafeInteger(g.epoch)&&g.epoch>0;
 const match=(s,g)=>s&&s.tenant===g.tenant&&s.subject===g.subject;
 const stateOk=(s,g)=>grantOk(g)&&match(s,g)&&s.epoch===g.epoch&&Number.isSafeInteger(s.version)&&s.version>=0&&Array.isArray(s.sessions)&&Array.isArray(s.attempts)&&Array.isArray(s.receipts)&&Array.isArray(s.extraLines);
 function init(grant){
  if(!grantOk(grant))return deny("invalid fixture grant");
  return {status:"fixture-ledger",...scopeOf(grant),epoch:grant.epoch,version:0,sessions:[],attempts:[],receipts:[],extraLines:[]};
 }
 function validateSession(s){
  if(!exact(s,["id","plan","revision","date","order","kind","lines"])||![s.id,s.plan].every(id)||!Number.isSafeInteger(s.revision)||s.revision<1||!date(s.date)||!Number.isSafeInteger(s.order)||s.order<1||!["training","competition","recovery"].includes(s.kind)||!Array.isArray(s.lines)||s.lines.length<1||s.lines.length>200)throw Error("invalid session");
  const seen=new Set(),orders=new Set();
  for(const l of s.lines){
   if(!exact(l,["id","order","kind","basis","protocol","bouts"])||![l.id,l.protocol].every(id)||seen.has(l.id)||orders.has(l.order)||!Number.isSafeInteger(l.order)||l.order<1||!Number.isSafeInteger(l.bouts)||l.bouts<1||l.bouts>1000)throw Error("invalid line");
   attempt.checkAttempt({id:"fixture-validate",tenant:"fixture-validate-tenant",subject:"fixture-validate-subject",plan:s.plan,revision:s.revision,session:s.id,line:l.id,bout:1,kind:l.kind,status:"skipped",basis:l.basis,protocol:l.protocol,metrics:[],supersedes:null},{tenant:"fixture-validate-tenant",subject:"fixture-validate-subject"});
   seen.add(l.id);orders.add(l.order);
  }
 }
 const history=(state,lineId)=>identityIndex?identityIndex.hasLine(lineId):state.receipts.some(r=>(["assign","revise"].includes(r.command.type)&&r.command.session.lines.some(l=>l.id===lineId))||(r.command.type==="add-extra"&&r.command.line.id===lineId));
 const resolveLine=(state,s,lineId)=>s?.lines.find(l=>l.id===lineId)??state.extraLines.find(l=>l.sessionId===s?.id&&l.line.id===lineId)?.line;
 function execute(state,grant,command){
  try{
   if(!stateOk(state,grant)||!command||!id(command.id)||command.epoch!==grant.epoch||!Number.isSafeInteger(command.expectedVersion)||command.expectedVersion<0)return deny("invalid fixture scope or command");
   const receipt=identityIndex?identityIndex.receipt(command.id):state.receipts.find(r=>r.id===command.id);
   if(receipt)return eq(receipt.command,command)?{status:"replayed",state:copy(state),receiptVersion:receipt.version,writeAuthorized:false,trainingAuthorized:false}:deny("idempotency key reused");
   if(command.expectedVersion!==state.version)return deny("stale ledger; reconcile before retry");
   if(state.receipts.length>=10000)return deny("fixture ledger capacity");
   // Replay owns its internal state. Existing rows are immutable here; the
   // reducer changes only array membership or a single session's top-level
   // lifecycle/date/order fields. The public reducer still deep-copies.
   let next;
   if(isolatedReplay){
    const target=command.type==="log"||command.type==="correct"?command.attempt?.session:command.type==="assign"||command.type==="revise"?command.session?.id:command.sessionId;
    const sessions=state.sessions.slice(),i=position(state,target);
    if(i>=0)sessions[i]={...sessions[i]};
    next={...state,sessions,attempts:state.attempts.slice(),receipts:state.receipts.slice(),extraLines:state.extraLines.slice()};
   }else next=copy(state);
   let appended=null;
   if(command.type==="assign"){
    const s=command.session;validateSession(s);
    if(sessionById(next,s.id))return deny("occurrence identity already exists");
    if(collision(next,s.date,s.order))return deny("same-day order collision");
    if(s.lines.some(l=>history(next,l.id)))return deny("line identity already reserved");
    // Stable IDs supplied by allocation layer, not date or display position.
    next.sessions.push({...copy(s),lifecycle:"scheduled",completion:null});
   }else if(command.type==="reschedule"){
    if(!exact(command,["id","epoch","expectedVersion","type","sessionId","date","order"]))return deny("invalid rescheduling command");
    const s=sessionById(next,command.sessionId);
    if(!s||s.lifecycle!=="scheduled"||next.attempts.some(a=>a.session===s.id)||!date(command.date)||!Number.isSafeInteger(command.order)||command.order<1)return deny("only unstarted sessions can move");
    if(s.date===command.date&&s.order===command.order)return deny("unchanged schedule");
    if(collision(next,command.date,command.order,s.id))return deny("same-day order collision");
    s.date=command.date;s.order=command.order;
   }else if(command.type==="revise"){
    const s=command.session;validateSession(s);
    const i=position(next,s.id),old=next.sessions[i];
    if(!old||old.lifecycle!=="scheduled"||next.attempts.some(a=>a.session===s.id)||s.plan!==old.plan||s.revision<=old.revision)return deny("started or invalid occurrence revision");
    if(collision(next,s.date,s.order,s.id))return deny("same-day order collision");
    // Retained line IDs cannot silently change protocol, kind or counting basis.
    for(const l of s.lines){const prev=old.lines.find(x=>x.id===l.id);if(prev&&(prev.kind!==l.kind||prev.basis!==l.basis||prev.protocol!==l.protocol))return deny("changed line identity requires new line");if(!prev&&history(next,l.id))return deny("retired or foreign line identity");}
    next.sessions[i]={...copy(s),lifecycle:"scheduled",completion:null};
   }else if(command.type==="add-extra"){
    const extraKeys=["id","epoch","expectedVersion","type","sessionId","line","reason","replacesLineId","replacesBout"];
    if(!exact(command,extraKeys)&&!exact(command,[...extraKeys,"definition"]))return deny("invalid extra command");
    const s=sessionById(next,command.sessionId),l=command.line;
    if(!s||s.lifecycle!=="started"||!l||history(next,l.id)||!["extra-set","extra-exercise","substitution"].includes(command.reason))return deny("invalid extra occurrence");
    validateSession({id:s.id,plan:s.plan,revision:s.revision,date:s.date,order:s.order,kind:s.kind,lines:[l]});
    if(command.reason==="substitution"){
     const original=s.lines.find(x=>x.id===command.replacesLineId);
     if(!original||!Number.isSafeInteger(command.replacesBout)||command.replacesBout<1||command.replacesBout>original.bouts||l.bouts!==1)return deny("substitution needs one explicit planned bout");
     if(next.extraLines.some(x=>x.sessionId===s.id&&x.replacesLineId===original.id&&x.replacesBout===command.replacesBout))return deny("duplicate substitution link");
     if(sessionHeads(next,grant,s.id).some(a=>a.line===original.id&&a.bout===command.replacesBout&&a.status!=="skipped"))return deny("original bout already performed");
    }else if(command.replacesLineId!==null||command.replacesBout!==null)return deny("extra work cannot replace a planned bout");
    next.extraLines.push({sessionId:s.id,line:copy(l),reason:command.reason,replacesLineId:command.replacesLineId,replacesBout:command.replacesBout});
   }else if(command.type==="start"){
    const s=sessionById(next,command.sessionId);
    if(!s||s.lifecycle!=="scheduled")return deny("session not scheduled");
    s.lifecycle="started";
   }else if(command.type==="log"){
    const a=command.attempt;attempt.checkAttempt(a,scopeOf(grant));
    const s=sessionById(next,a.session),l=resolveLine(next,s,a.line);
    if(!s||!l||s.lifecycle!=="started"||a.plan!==s.plan||a.revision!==s.revision||a.kind!==l.kind||a.protocol!==l.protocol||a.basis!==l.basis||a.bout>l.bouts||a.supersedes!==null)return deny("attempt outside active assignment");
    if(next.extraLines.some(x=>x.sessionId===s.id&&x.replacesLineId===a.line&&x.replacesBout===a.bout)&&a.status!=="skipped")return deny("substitution already linked; resolve original separately");
    const record=copy(a);
    if(observationIndex){observationIndex.validate(record,scopeOf(grant));appended=record;}
    next.attempts.push(record);
    if(!observationIndex)attempt.observationHeads(next.attempts,scopeOf(grant));
   }else if(command.type==="correct"){
    const a=command.attempt;attempt.checkAttempt(a,scopeOf(grant));
    const s=sessionById(next,a.session),l=resolveLine(next,s,a.line);
    const prev=observationIndex?observationIndex.head(a.supersedes):attempt.observationHeads(next.attempts,scopeOf(grant)).find(x=>x.id===a.supersedes);
    if(!s||!l||!["started","closed"].includes(s.lifecycle)||!prev||a.basis!==prev.basis||a.basis!==l.basis||a.revision!==s.revision||a.plan!==s.plan||a.bout>l.bouts)return deny("correction does not match current head");
    if(next.extraLines.some(x=>x.sessionId===s.id&&x.replacesLineId===a.line&&x.replacesBout===a.bout)&&a.status!=="skipped")return deny("substitution already linked; resolve original separately");
    const record=copy(a);
    if(observationIndex){observationIndex.validate(record,scopeOf(grant));appended=record;}
    next.attempts.push(record);
    if(!observationIndex)attempt.observationHeads(next.attempts,scopeOf(grant));
    if(s.lifecycle==="closed"){s.lifecycle="started";s.completion=null;}
   }else if(command.type==="close"){
    const s=sessionById(next,command.sessionId);
    if(!s||!["started","scheduled"].includes(s.lifecycle)||!["completed","partial","missed"].includes(command.completion))return deny("invalid completion");
    const heads=sessionHeads(next,grant,s.id);
    const prescribedHeads=heads.filter(a=>s.lines.some(l=>l.id===a.line));
    const planned=s.lines.reduce((n,l)=>n+l.bouts,0);
    if(command.completion==="completed"&&(s.lifecycle!=="started"||prescribedHeads.length!==planned||prescribedHeads.some(a=>a.status!=="completed"&&!(s.kind==="competition"&&a.status==="invalid"&&["jump","throw","sprint","skill"].includes(a.kind)))))return deny("incomplete attempt coverage");
    if(command.completion==="missed"&&heads.some(a=>a.status!=="skipped"))return deny("observed work cannot be missed");
    if(command.completion==="partial"&&(s.lifecycle!=="started"||!heads.some(a=>["completed","partial","invalid"].includes(a.status))))return deny("partial requires recorded participation");
    s.lifecycle="closed";s.completion=command.completion;
   }else if(command.type==="cancel"){
    const s=sessionById(next,command.sessionId);
    if(!s||s.lifecycle!=="scheduled"||next.attempts.some(a=>a.session===s.id))return deny("cannot cancel recorded history");
    s.lifecycle="cancelled";
   }else return deny("unsupported command");
   next.version++;next.receipts.push({id:command.id,command:copy(command),version:next.version});
   if(appended)observationIndex.append(appended);
   if(identityIndex)identityIndex.accept(state,next,command);
   return {status:"fixture-applied",state:next,receiptVersion:next.version,writeAuthorized:false,trainingAuthorized:false};
  }catch{return deny("invalid command or conflicting attempt history");}
 }
 function report(state,grant){
  try{
   if(!stateOk(state,grant))return deny("scope");
   const heads=attempt.observationHeads(state.attempts,scopeOf(grant));
   const sessions=state.sessions.map(s=>{const h=heads.filter(a=>a.session===s.id),planned=h.filter(a=>s.lines.some(l=>l.id===a.line)),extra=h.filter(a=>!s.lines.some(l=>l.id===a.line));return {id:s.id,date:s.date,kind:s.kind,lifecycle:s.lifecycle,completion:s.completion,plannedBouts:s.lines.reduce((n,l)=>n+l.bouts,0),observedBouts:planned.length,completedBouts:planned.filter(a=>a.status==="completed").length,invalidBouts:planned.filter(a=>a.status==="invalid").length,participatedBouts:planned.filter(a=>["completed","partial","invalid"].includes(a.status)).length,extraObservedBouts:extra.length,extraCompletedBouts:extra.filter(a=>a.status==="completed").length,extraLines:copy(state.extraLines.filter(l=>l.sessionId===s.id))};});
   const eligible=sessions.filter(s=>s.lifecycle!=="cancelled");
   const days=[...new Set(eligible.map(s=>s.date))].sort().map(date=>{const rows=eligible.filter(s=>s.date===date);return {date,scheduledSessions:rows.length,completedSessions:rows.filter(s=>s.completion==="completed").length,partialSessions:rows.filter(s=>s.completion==="partial").length,missedSessions:rows.filter(s=>s.completion==="missed").length,unresolvedSessions:rows.filter(s=>s.completion===null).length,status:rows.every(s=>s.completion==="completed")?"completed":rows.some(s=>s.completion===null)?"unresolved":rows.every(s=>s.completion==="missed")?"missed":"partial"};});
   return {status:"fixture-report",sessions,days,attemptHeads:copy(heads),writeAuthorized:false,trainingAuthorized:false};
  }catch{return deny("invalid ledger");}
 }
 return {init,execute,report};
}
export const {init,execute,report}=makeLedger(attempt);
// Only sequential, owned historical replay; no externally supplied state,
// no persisted projection, no trusted cache, no change to normal execute.
// Compatibility is evaluated by the caller against a detached snapshot
// only when requested; the callback receives a deeply frozen private view.
export function createIsolatedReplay(grant,compatible=()=>true,{indexedObservations=true,indexedIdentities=indexedObservations}={}){
 const ownedGrant=JSON.parse(JSON.stringify(grant)),engine=makeLedger(attempt,{isolatedReplay:true,indexedObservations,indexedIdentities});
 let state=engine.init(ownedGrant);
 function freeze(v){if(v&&typeof v==="object"&&!Object.isFrozen(v)){for(const x of Object.values(v))freeze(x);Object.freeze(v);}return v;}
 state=freeze(state);
 return Object.freeze({
  apply(command){
   const c=freeze(JSON.parse(JSON.stringify(command)));
   if(!compatible(state,c))return {status:"review",reason:"incompatible command",writeAuthorized:false,trainingAuthorized:false};
   const result=engine.execute(state,ownedGrant,c);
   if(result.status==="fixture-applied")state=freeze(result.state);
   return {status:result.status,...(result.reason?{reason:result.reason}:{}),...(result.receiptVersion!==undefined?{receiptVersion:result.receiptVersion}:{}),writeAuthorized:false,trainingAuthorized:false};
  },
  snapshot(){return JSON.parse(JSON.stringify(state));},
  report(){return engine.report(state,ownedGrant);}
 });
}
function tests(c){
 const grant={tenant:"fixture-team",subject:"fixture-person",actor:"fixture-person",scope:"fixture-self-log",active:true,epoch:1};
 const line={id:"fixture-line",order:1,kind:"strength",basis:"total",protocol:"fixture-strength",bouts:2};
 const session={id:"fixture-session",plan:"fixture-plan",revision:1,date:"2027-01-04",order:1,kind:"training",lines:[line]};
 let state=c.init(grant),serial=0,n=0;const ok=x=>{if(!x)throw Error("ledger assertion "+n);n++;};
 const cmd=(type,extra={})=>({id:"fixture-cmd-"+(++serial),epoch:1,expectedVersion:state.version,type,...extra});
 const apply=(command)=>{const result=c.execute(state,grant,command);if(result.status!=="fixture-applied")throw Error(result.reason);state=result.state;return result;};
 const reject=(command,g=grant)=>ok(c.execute(state,g,command).status==="review");
 const a=(bout,extra={})=>({tenant:grant.tenant,subject:grant.subject,id:`fixture-attempt-${bout}`,plan:session.plan,revision:1,session:session.id,line:line.id,bout,kind:line.kind,status:"completed",basis:line.basis,protocol:line.protocol,metrics:[{key:"reps",value:5,unit:"repetitions"}],supersedes:null,...extra});
 const first=cmd("assign",{session});apply(first);ok(state.version===1);ok(c.execute(state,grant,first).status==="replayed");ok(state.sessions.length===1);reject({...first,session:{...session,order:2}});
 const second={...session,id:"fixture-session-two",order:2,lines:[{...line,id:"fixture-line-two"}]};apply(cmd("assign",{session:second}));ok(c.report(state,grant).days[0].scheduledSessions===2);
 reject(cmd("assign",{session:{...second,id:"fixture-session-three"}}));
 const moved={...second,revision:2,order:3};apply(cmd("revise",{session:moved}));ok(state.sessions[1].id===second.id&&state.sessions[1].revision===2);
 reject(cmd("revise",{session:{...moved,revision:3,lines:[{...moved.lines[0],protocol:"fixture-changed"}]}}));
 reject(cmd("log",{attempt:a(1)}));apply(cmd("start",{sessionId:session.id}));reject(cmd("revise",{session:{...session,revision:2}}));reject(cmd("cancel",{sessionId:session.id}));
 reject(cmd("log",{attempt:a(3)}));reject(cmd("log",{attempt:a(1,{revision:2})}));reject(cmd("log",{attempt:a(1,{subject:"fixture-other"})}));
 const stale=cmd("log",{attempt:a(2)});const log=cmd("log",{attempt:a(1)});apply(log);ok(c.execute(state,grant,log).status==="replayed");reject(stale);reject(cmd("log",{attempt:a(1,{id:"fixture-duplicate"})}));
 reject(cmd("close",{sessionId:session.id,completion:"completed"}));reject(cmd("close",{sessionId:session.id,completion:"missed"}));
 apply(cmd("log",{attempt:a(2)}));apply(cmd("close",{sessionId:session.id,completion:"completed"}));ok(c.report(state,grant).sessions[0].completion==="completed");ok(c.report(state,grant).days[0].status==="unresolved");
 const correction=a(1,{id:"fixture-corrected",supersedes:"fixture-attempt-1",status:"partial",metrics:[{key:"reps",value:3,unit:"repetitions"}]});apply(cmd("correct",{attempt:correction}));ok(state.sessions[0].completion===null);ok(c.report(state,grant).attemptHeads.length===2);reject(cmd("correct",{attempt:{...correction,id:"fixture-branch"}}));reject(cmd("close",{sessionId:session.id,completion:"completed"}));apply(cmd("close",{sessionId:session.id,completion:"partial"}));
 apply(cmd("close",{sessionId:second.id,completion:"missed"}));ok(c.report(state,grant).days[0].status==="partial");ok(c.report(state,grant).days[0].missedSessions===1);
 reject(cmd("assign",{session:{...session,id:"fixture-session-four",order:4}}),{...grant,active:false});reject(cmd("assign",{session:{...session,id:"fixture-session-four",order:4}}),{...grant,epoch:2});
 ok(c.report(state,{...grant,subject:"fixture-other"}).status==="review");
 const third={...session,id:"fixture-session-three",order:4,lines:[{...line,id:"fixture-line-three"}]};apply(cmd("assign",{session:third}));apply(cmd("cancel",{sessionId:third.id}));ok(c.report(state,grant).days[0].scheduledSessions===2);
 ok(c.report(state,grant).trainingAuthorized===false);ok(state.attempts.length===3);
 return n;
}
export const runSyntheticTests=()=>tests({init,execute,report});
