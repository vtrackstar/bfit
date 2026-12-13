// Disposable SQLite adapter. Only fixture admin methods; no production API or auth.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
const json=JSON.stringify, digest=x=>createHash('sha256').update(json(x)).digest('hex');
const id=x=>typeof x==='string'&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
const hold=()=>{throw Error('request held');};
function openLivePracticeStore(path,deps){
 const db=new DatabaseSync(path);db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=10000;
 CREATE TABLE IF NOT EXISTS live_session(tenant TEXT, id TEXT, revision INTEGER NOT NULL, active INTEGER NOT NULL, definition TEXT NOT NULL, fingerprint TEXT NOT NULL, PRIMARY KEY(tenant,id));
 CREATE TABLE IF NOT EXISTS live_grant(tenant TEXT, session TEXT, actor TEXT, context TEXT NOT NULL, PRIMARY KEY(tenant,session,actor), FOREIGN KEY(tenant,session) REFERENCES live_session(tenant,id));
 CREATE TABLE IF NOT EXISTS live_request(tenant TEXT, session TEXT, seq INTEGER, id TEXT NOT NULL, actor TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(tenant,session,seq), UNIQUE(tenant,session,id), FOREIGN KEY(tenant,session) REFERENCES live_session(tenant,id));
 CREATE TABLE IF NOT EXISTS live_operation(tenant TEXT, session TEXT, id TEXT, actor TEXT NOT NULL, body TEXT NOT NULL, first_seq INTEGER NOT NULL, PRIMARY KEY(tenant,session,id), FOREIGN KEY(tenant,session,first_seq) REFERENCES live_request(tenant,session,seq));
 CREATE TABLE IF NOT EXISTS team_definition(tenant TEXT, session TEXT, definition TEXT NOT NULL, fingerprint TEXT NOT NULL, revision INTEGER NOT NULL, PRIMARY KEY(tenant,session), FOREIGN KEY(tenant,session) REFERENCES live_session(tenant,id));
 CREATE TABLE IF NOT EXISTS team_grant(tenant TEXT, session TEXT, actor TEXT, context TEXT NOT NULL, PRIMARY KEY(tenant,session,actor), FOREIGN KEY(tenant,session) REFERENCES team_definition(tenant,session));
 CREATE TABLE IF NOT EXISTS team_request(tenant TEXT, session TEXT, seq INTEGER, id TEXT NOT NULL, actor TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(tenant,session,seq), UNIQUE(tenant,session,id), FOREIGN KEY(tenant,session) REFERENCES team_definition(tenant,session));`);
 function tx(fn){db.exec('BEGIN IMMEDIATE');try{const v=fn();db.exec('COMMIT');return v;}catch(e){db.exec('ROLLBACK');throw e;}}
 function review(session,revision,accepted,request,context){
  const r=deps.livePracticeSession({session,revision,accepted,request},context,deps);
  if(r.status!=='REVIEWED_DRAFT_ONLY'||!r.draft||!Array.isArray(r.draft.accepted)||json(r.draft.session)!==json(session)||r.revision!==r.draft.accepted.length)hold();return r;
 }
 function seed(session,contexts,team=null){
  if(!session||![session.tenant,session.id].every(id)||!Array.isArray(contexts)||!contexts.length||contexts.length>40||Buffer.byteLength(json(session))>1000000)hold();
  // Team definition is bound at creation, never attached later to an existing journal.
  review(session,0,[],null,contexts[0]);
  if(team!==null){
   if(!team||Object.keys(team).length!==3||!Array.isArray(team.contexts)||!team.contexts.length||team.contexts.length>40||!Array.isArray(team.bindings)||Buffer.byteLength(json(team))>1000000||typeof deps.teamPracticeOverview!=="function"||typeof deps.practiceFlow!=="function")hold();
   const founding=team.contexts[0];
   const overview=deps.teamPracticeOverview({flow:{plan:team.plan,revision:0,accepted:[],request:null},practice:{session,revision:0,accepted:[],request:null},bindings:team.bindings},{flow:founding,practice:contexts[0]},deps);
   if(overview.status!=="REVIEWED_DRAFT_ONLY")hold();
   for(const c of team.contexts){
    if(!contexts.some(x=>x.actor===c.actor)||deps.practiceFlow({plan:team.plan,revision:0,accepted:[],request:null},c).status!=="REVIEWED_DRAFT_ONLY")hold();
   }
  }
  tx(()=>{
   db.prepare('INSERT INTO live_session VALUES(?,?,0,1,?,?)').run(session.tenant,session.id,json(session),digest(session));
   for(const c of contexts){if(c.tenant!==session.tenant||!id(c.actor)||Buffer.byteLength(json(c))>1000000)hold();db.prepare('INSERT INTO live_grant VALUES(?,?,?,?)').run(session.tenant,session.id,c.actor,json(c));}
   if(team!==null){
    // Immutable founding context is for INTERNAL historical replay only, never current authorization.
    const d={plan:team.plan,bindings:team.bindings,replayContext:team.contexts[0]};
    db.prepare('INSERT INTO team_definition VALUES(?,?,?,?,0)').run(session.tenant,session.id,json(d),digest(d));
    for(const c of team.contexts)db.prepare('INSERT INTO team_grant VALUES(?,?,?,?)').run(session.tenant,session.id,c.actor,json(c));
   }
  });
 }
 function load(tenant,session,actor,request){
  if(![tenant,session,actor].every(id))hold();
  const s=db.prepare('SELECT * FROM live_session WHERE tenant=? AND id=?').get(tenant,session),g=db.prepare('SELECT context FROM live_grant WHERE tenant=? AND session=? AND actor=?').get(tenant,session,actor);
  if(!s||s.active!==1||!g)hold();const definition=JSON.parse(s.definition),context=JSON.parse(g.context);
  if(definition.tenant!==tenant||definition.id!==session||digest(definition)!==s.fingerprint||context.actor!==actor||context.tenant!==tenant)hold();
  const rows=db.prepare('SELECT seq,id,actor,body FROM live_request WHERE tenant=? AND session=? ORDER BY seq').all(tenant,session);
  if(rows.length!==s.revision||rows.length>2000)hold();
  const accepted=rows.map((r,i)=>{const body=JSON.parse(r.body);if(r.seq!==i+1||body.id!==r.id)hold();return {actor:r.actor,request:body};});
  return {s,accepted,definition,context,r:review(definition,s.revision,accepted,request,context)};
 }
 // All helpers below are internal to the same transaction as the practice journal.
 function loadTeam(tenant,session){
  const t=db.prepare('SELECT * FROM team_definition WHERE tenant=? AND session=?').get(tenant,session);
  if(!t)return null;
  const d=JSON.parse(t.definition);if(digest(d)!==t.fingerprint||d.plan.tenant!==tenant||d.plan.session!==session)hold();
  const rows=db.prepare('SELECT * FROM team_request WHERE tenant=? AND session=? ORDER BY seq').all(tenant,session);
  if(rows.length!==t.revision||rows.length>2000)hold();
  const accepted=rows.map((r,i)=>{const request=JSON.parse(r.body);if(r.seq!==i+1||request.id!==r.id)hold();return {actor:r.actor,request};});
  const flow={plan:d.plan,revision:t.revision,accepted,request:null};
  const replay=deps.practiceFlow(flow,d.replayContext);if(replay.status!=="REVIEWED_DRAFT_ONLY"||replay.revision!==t.revision)hold();
  return {d,t,flow,replay};
 }
 function flowContext(tenant,session,actor){
  const g=db.prepare('SELECT context FROM team_grant WHERE tenant=? AND session=? AND actor=?').get(tenant,session,actor);
  if(!g)hold();const c=JSON.parse(g.context);if(c.tenant!==tenant||c.session!==session||c.actor!==actor)hold();return c;
 }
 function requireActivePhase(tenant,session,streams){
  const t=loadTeam(tenant,session);if(!t)return;
  const active=new Set(t.replay.view.groups.filter(g=>g.state==="active").map(g=>g.current.id));
  if(t.replay.view.shared?.state==="active")active.add(t.replay.view.shared.current.id);
  for(const stream of streams){
   if(stream==="attendance")continue;
   const b=t.d.bindings.find(x=>x.stream===stream);if(!b||!active.has(b.block))hold();
  }
 }
 function submitPhase(tenant,session,actor,request,fault=null){
  if(!request||Buffer.byteLength(json(request))>262144)hold();
  return tx(()=>{
   const l=load(tenant,session,actor,null),t=loadTeam(tenant,session);if(!t)hold();
   const c=flowContext(tenant,session,actor);if(c.asOf!==l.context.asOf||c.active!==true)hold();
   const r=deps.practiceFlow({...t.flow,request},c);
   if(r.status!=="REVIEWED_DRAFT_ONLY"||json(r.internal.accepted.slice(0,t.flow.accepted.length))!==json(t.flow.accepted))hold();
   if(r.retry){if(r.revision!==t.t.revision)hold();return {retry:true,revision:r.revision,view:r.view};}
   if(r.revision!==t.t.revision+1||json(r.internal.accepted.at(-1))!==json({actor,request}))hold();
   db.prepare('INSERT INTO team_request VALUES(?,?,?,?,?,?)').run(tenant,session,r.revision,request.id,actor,json(request));
   if(fault==="rollback")hold();
   if(db.prepare('UPDATE team_definition SET revision=? WHERE tenant=? AND session=? AND revision=?').run(r.revision,tenant,session,t.t.revision).changes!==1)hold();
   return {retry:false,revision:r.revision,view:r.view};
  });
 }
 function teamOverview(tenant,session,actor){
  return tx(()=>{
   const l=load(tenant,session,actor,null),t=loadTeam(tenant,session);if(!t)hold();
   const r=deps.teamPracticeOverview({flow:t.flow,practice:{session:l.definition,revision:l.s.revision,accepted:l.accepted,request:null},bindings:t.d.bindings},{flow:flowContext(tenant,session,actor),practice:l.context},deps);
   if(r.status!=="REVIEWED_DRAFT_ONLY"||!r.view)hold();return r.view;
  });
 }
 function replaceFlowContext(tenant,session,actor,context){
  if(context.tenant!==tenant||context.session!==session||context.actor!==actor||Buffer.byteLength(json(context))>1000000)hold();
  tx(()=>{if(db.prepare('UPDATE team_grant SET context=? WHERE tenant=? AND session=? AND actor=?').run(json(context),tenant,session,actor).changes!==1)hold();});
 }
 function submit(tenant,session,actor,request,fault=null){
  if(!request||typeof request.id!=="string"||request.id.startsWith("fixture-pair-")||Buffer.byteLength(json(request))>262144)hold();
  return tx(()=>{
   const {s,accepted,r}=load(tenant,session,actor,request);
   if(json(r.draft.accepted.slice(0,accepted.length))!==json(accepted))hold();
   if(r.retry){if(r.revision!==s.revision)hold();return {revision:r.revision,retry:true};}
   requireActivePhase(tenant,session,[request.stream]);
   if(r.revision!==s.revision+1||json(r.draft.accepted.at(-1))!==json({actor,request}))hold();
   db.prepare('INSERT INTO live_request VALUES(?,?,?,?,?,?)').run(tenant,session,r.revision,request.id,actor,json(request));
   if(fault==='rollback')hold();if(fault==='exit-before-commit')process.exit(71);
   if(db.prepare('UPDATE live_session SET revision=? WHERE tenant=? AND id=? AND revision=? AND active=1').run(r.revision,tenant,session,s.revision).changes!==1)hold();
   return {revision:r.revision,retry:false};
  });
 }
 // Internal fixture API. Authenticate actor and derive current context before calling in a real server.
 function submitRecordAndNext(tenant,session,actor,operation,fault=null){
  if(!operation||!id(operation.id)||Buffer.byteLength(json(operation))>262144||typeof deps.recordAndNext!=="function")hold();
  return tx(()=>{
   const {s,accepted,definition,context}=load(tenant,session,actor,null);
   const prior=db.prepare('SELECT * FROM live_operation WHERE tenant=? AND session=? AND id=?').get(tenant,session,operation.id);
   if(prior&&(prior.actor!==actor||prior.body!==json(operation)))hold();
   const r=deps.recordAndNext({session:definition,revision:s.revision,accepted,operation},context,deps);
   if(r.status!=='REVIEWED_DRAFT_ONLY'||!r.draft||!r.view||r.retry!==!!prior||json(r.draft.session)!==json(definition)||json(r.draft.accepted.slice(0,accepted.length))!==json(accepted))hold();
   const prefix="fixture-pair-"+operation.id.slice(8);
   if(prior){
    const pair=accepted.slice(prior.first_seq-1,prior.first_seq+1);
    if(r.draft.revision!==s.revision||r.draft.accepted.length!==s.revision||pair.length!==2||pair[0].actor!==actor||pair[1].actor!==actor||pair[0].request.id!==prefix+"-result"||pair[1].request.id!==prefix+"-next")hold();
    return {...r.view,retry:true};
   }
   requireActivePhase(tenant,session,[operation.field,operation.queue]);
   if(r.draft.revision!==s.revision+2||r.draft.accepted.length!==s.revision+2)hold();
   const pair=r.draft.accepted.slice(accepted.length);
   if(pair[0].actor!==actor||pair[1].actor!==actor||pair[0].request.id!==prefix+"-result"||pair[1].request.id!==prefix+"-next")hold();
   const insert=db.prepare('INSERT INTO live_request VALUES(?,?,?,?,?,?)');
   insert.run(tenant,session,s.revision+1,pair[0].request.id,actor,json(pair[0].request));
   if(fault==='rollback-after-result')hold();
   if(fault==='exit-after-result')process.exit(72);
   insert.run(tenant,session,s.revision+2,pair[1].request.id,actor,json(pair[1].request));
   db.prepare('INSERT INTO live_operation VALUES(?,?,?,?,?,?)').run(tenant,session,operation.id,actor,json(operation),s.revision+1);
   if(fault==='rollback-after-pair')hold();
   if(db.prepare('UPDATE live_session SET revision=? WHERE tenant=? AND id=? AND revision=? AND active=1').run(r.draft.revision,tenant,session,s.revision).changes!==1)hold();
   return {...r.view,retry:false};
  });
 }
 function snapshot(tenant,session,actor){return tx(()=>{const {s,r}=load(tenant,session,actor,null);if(r.revision!==s.revision)hold();return {revision:r.revision,roster:r.draft.roster,streams:r.draft.streams};});}
 // Scoped client projection. Never serialize snapshot() or submit() globally to station clients.
 function stationSnapshot(tenant,session,actor){
  return tx(()=>{
   const {s,definition,context,accepted}=load(tenant,session,actor,null);
   if(typeof deps.stationPracticeResponse!=="function"||!Array.isArray(context.stationStreams)||!context.stationStreams.length)hold();
   const r=deps.stationPracticeResponse({session:definition,revision:s.revision,accepted,request:null},context,deps);
   if(r.status!=="REVIEWED_DRAFT_ONLY"||!r.view||!Array.isArray(r.view.stations))hold();
   return r.view;
  });
 }
 function replaceContext(tenant,session,actor,context){if(context.tenant!==tenant||context.actor!==actor||Buffer.byteLength(json(context))>1000000)hold();tx(()=>{if(db.prepare('UPDATE live_grant SET context=? WHERE tenant=? AND session=? AND actor=?').run(json(context),tenant,session,actor).changes!==1)hold();});}
 function retire(tenant,session){tx(()=>{if(db.prepare('UPDATE live_session SET active=0 WHERE tenant=? AND id=? AND active=1').run(tenant,session).changes!==1)hold();});}
 return {seed,submit,submitRecordAndNext,snapshot,stationSnapshot,submitPhase,teamOverview,replaceFlowContext,replaceContext,retire,close:()=>db.close()};
}
export {openLivePracticeStore};
