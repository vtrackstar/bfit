// Disposable local policy rehearsal. NOT production authentication, RLS,
// migration SQL or a browser API. Session handle and clock are supplied only
// by a trusted test gateway; never derive identity from client body/role.
const id=x=>typeof x==='string'&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
const exact=(o,ks)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const hold=()=>{throw Error('request held');};
// Explicit fixture-only setup; never called by the canonical store constructor.
export function installAccessFixture(db){
 db.exec(`CREATE TABLE research_access_account(actor TEXT PRIMARY KEY,active INTEGER NOT NULL,epoch INTEGER NOT NULL,paid INTEGER NOT NULL);
 CREATE TABLE research_access_session(handle TEXT PRIMARY KEY,actor TEXT NOT NULL REFERENCES research_access_account(actor),epoch INTEGER NOT NULL,active INTEGER NOT NULL,expires INTEGER NOT NULL);
 CREATE TABLE research_access_workspace(id TEXT PRIMARY KEY,tenant TEXT NOT NULL,kind TEXT NOT NULL,active INTEGER NOT NULL);
 CREATE TABLE research_access_member(workspace TEXT NOT NULL REFERENCES research_access_workspace(id),actor TEXT NOT NULL REFERENCES research_access_account(actor),role TEXT NOT NULL,active INTEGER NOT NULL,epoch INTEGER NOT NULL,PRIMARY KEY(workspace,actor,role));
 CREATE TABLE research_access_occurrence(workspace TEXT NOT NULL REFERENCES research_access_workspace(id),occurrence TEXT NOT NULL,active INTEGER NOT NULL,PRIMARY KEY(workspace,occurrence));
 CREATE TABLE research_access_grant(workspace TEXT NOT NULL,actor TEXT NOT NULL,subject TEXT NOT NULL,occurrence TEXT NOT NULL,action TEXT NOT NULL,actor_epoch INTEGER NOT NULL,subject_epoch INTEGER NOT NULL,active INTEGER NOT NULL,expires INTEGER NOT NULL,PRIMARY KEY(workspace,actor,subject,occurrence,action));`);
}
// Resolve only the trusted gateway's handle against current account and session.
function liveAccessAccount(db,sessionHandle,now){
 if(!id(sessionHandle)||!Number.isSafeInteger(now)||now<0)hold();
 const a=db.prepare('SELECT s.actor,s.epoch FROM research_access_session s JOIN research_access_account a ON s.actor=a.actor WHERE s.handle=? AND s.active=1 AND a.active=1 AND s.epoch=a.epoch AND s.expires>?').get(sessionHandle,now);
 if(!a||!id(a.actor)||!Number.isSafeInteger(a.epoch)||a.epoch<1)hold();
 return a;
}
// Caller holds the same database transaction used for the canonical read.
// No billing column in the permission decision. Role selection narrows
// context only; actual account/session/membership/grant are read independently.
export function authorizeReviewedRead(db,sessionHandle,request,now){
 if(!id(sessionHandle)||!Number.isSafeInteger(now)||now<0||!exact(request,['workspace','mode','subject','occurrence','action'])||![request.workspace,request.subject,request.occurrence].every(id)||!['client','athlete','coach','team'].includes(request.mode)||!['view-assignment','view-performance','export-performance','record-self'].includes(request.action))hold();
 const a=liveAccessAccount(db,sessionHandle,now);
 const w=db.prepare('SELECT tenant,kind FROM research_access_workspace WHERE id=? AND active=1').get(request.workspace);
 if(!a||!w||!id(w.tenant)||!['individual','team'].includes(w.kind)||!db.prepare('SELECT 1 FROM research_access_occurrence WHERE workspace=? AND occurrence=? AND active=1').get(request.workspace,request.occurrence))hold();
 const role=request.mode==='team'?'coach':request.mode;
 if(request.mode==='team'&&w.kind!=='team')hold();
 const m=db.prepare('SELECT epoch FROM research_access_member WHERE workspace=? AND actor=? AND role=? AND active=1').get(request.workspace,a.actor,role);
 if(!m||!Number.isSafeInteger(m.epoch)||m.epoch<1)hold();
 if(role==='client'||role==='athlete'){
  if(a.actor!==request.subject)hold();
 }else{
  // A coach role alone is insufficient: target must be an active participant,
  // and the exact action/occurrence grant must match current membership epochs.
  const target=db.prepare("SELECT m.epoch FROM research_access_member m JOIN research_access_account a ON a.actor=m.actor WHERE m.workspace=? AND m.actor=? AND m.role IN ('athlete','client') AND m.active=1 AND a.active=1").all(request.workspace,request.subject);
  if(target.length!==1||!Number.isSafeInteger(target[0].epoch)||target[0].epoch<1)hold();
  if(request.action==='record-self')hold();
  const grant=action=>db.prepare('SELECT 1 FROM research_access_grant WHERE workspace=? AND actor=? AND subject=? AND occurrence=? AND action=? AND actor_epoch=? AND subject_epoch=? AND active=1 AND expires>?').get(request.workspace,a.actor,request.subject,request.occurrence,action,m.epoch,target[0].epoch,now);
  if(!grant(request.action)||request.action==='export-performance'&&!grant('view-performance'))hold();
 }
 return {tenant:w.tenant,actor:a.actor,subject:request.subject,occurrence:request.occurrence,action:request.action,accountEpoch:a.epoch,membershipEpoch:m.epoch,withActuals:['view-performance','export-performance'].includes(request.action)};
}
// Read-only navigation discovery, in the same transaction as the canonical
// store. A listing is neither an assignment nor an authorization token.
// Return only current exact read contexts; no raw grants, tenant, actor,
// epochs, billing state, session handle, or export/write action is returned.
// Refuse an oversized result rather than silently dropping contexts.
function contextRows(db,sessionHandle,now,after,limit){
 const a=liveAccessAccount(db,sessionHandle,now);
 const keys=after?['workspace','mode','subject','occurrence','action'].map(k=>after[k]):['','','','',''];
 const rows=db.prepare(`WITH available AS (
 SELECT w.id AS workspace,m.role AS mode,m.actor AS subject,o.occurrence AS occurrence,'view-assignment' AS action
 FROM research_access_member m JOIN research_access_workspace w ON w.id=m.workspace
 JOIN research_access_occurrence o ON o.workspace=w.id
 WHERE m.actor=? AND m.active=1 AND m.epoch>=1 AND m.role IN ('client','athlete')
 AND w.active=1 AND w.kind IN ('individual','team') AND o.active=1
 UNION ALL
 SELECT w.id AS workspace,CASE w.kind WHEN 'team' THEN 'team' ELSE 'coach' END AS mode,
 g.subject AS subject,g.occurrence AS occurrence,g.action AS action
 FROM research_access_grant g JOIN research_access_member m ON m.workspace=g.workspace AND m.actor=g.actor AND m.role='coach'
 JOIN research_access_workspace w ON w.id=g.workspace
 JOIN research_access_occurrence o ON o.workspace=w.id AND o.occurrence=g.occurrence
 JOIN research_access_member t ON t.workspace=w.id AND t.actor=g.subject AND t.role IN ('athlete','client')
 JOIN research_access_account target ON target.actor=t.actor
 WHERE g.actor=? AND g.active=1 AND g.expires>? AND g.action IN ('view-assignment','view-performance')
 AND m.active=1 AND m.epoch>=1 AND g.actor_epoch=m.epoch
 AND t.active=1 AND t.epoch>=1 AND g.subject_epoch=t.epoch AND target.active=1
 AND w.active=1 AND w.kind IN ('individual','team') AND o.active=1
 AND (SELECT COUNT(*) FROM research_access_member q WHERE q.workspace=w.id AND q.actor=g.subject AND q.role IN ('athlete','client') AND q.active=1)=1
 ) SELECT workspace,mode,subject,occurrence,action FROM available
 WHERE (?=0 OR (workspace,mode,subject,occurrence,action)>(?,?,?,?,?))
 ORDER BY workspace,mode,subject,occurrence,action LIMIT ?`).all(a.actor,a.actor,now,after?1:0,...keys,limit);
 return rows.map(row=>{
  const request={workspace:row.workspace,mode:row.mode,subject:row.subject,occurrence:row.occurrence,action:row.action};
  // The existing policy remains the final decision for each candidate.
  authorizeReviewedRead(db,sessionHandle,request,now);
  return request;
 });
}
// Compatibility discovery retains its fail-closed 100-context bound.
export function discoverReviewedContexts(db,sessionHandle,now){
 const rows=contextRows(db,sessionHandle,now,null,101);
 if(rows.length>100)hold();
 return rows;
}
// The cursor is only a sort position, never a permission token. Re-read
// session, membership, occurrence and grants on each page. No offset scan
// or unbounded application-side roster materialization. Pages are fresh
// views, not a frozen roster snapshot; refresh to see earlier new entries.
export function discoverReviewedContextPage(db,sessionHandle,now,page){
 if(!exact(page,['limit','after'])||!Number.isSafeInteger(page.limit)||page.limit<1||page.limit>50)hold();
 const after=page.after;
 if(after!==null&&(!exact(after,['workspace','mode','subject','occurrence','action'])||![after.workspace,after.subject,after.occurrence].every(id)||!['client','athlete','coach','team'].includes(after.mode)||!['view-assignment','view-performance'].includes(after.action)))hold();
 const rows=contextRows(db,sessionHandle,now,after,page.limit+1);
 const more=rows.length>page.limit,contexts=rows.slice(0,page.limit);
 return {contexts,next:more?{...contexts.at(-1)}:null};
}
// Minimize return to the requested training view. Raw append logs, approval
// receipts, and export/billing details never leave this read adapter.
export function trainingReadView(snapshot,withActuals){
 const source=withActuals?snapshot.source:snapshot;
 const cards=source.map(s=>({block:s.publication.block,session:s.prescription.session,prescription:s.prescription,steps:s.steps,protocol:s.protocol}));
 if(!withActuals)return {cards};
 const actuals=snapshot.schedule.map(s=>({block:s.block,session:s.session,actuals:s.actuals.map(a=>({step:a.step,status:a.status,result:a.effectiveResult}))}));
 return {cards,actuals};
}
