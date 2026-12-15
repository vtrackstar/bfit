import {longitudinalPerformance,groupPerformance,performanceCSV} from './longitudinal-performance.mjs';
// Disposable SQLite adapter. Only fixture admin methods; no production API or auth.
import {DatabaseSync} from 'node:sqlite';
import {createHash,randomUUID} from 'node:crypto';
import {appendAttemptInTransaction} from './semantic-attempt-store.mjs';
import {plannedTemplate,previewTemplate} from './practice-template-preview.mjs';
import {savedGroupOperations} from './saved-group-store.mjs';
import {buildCoachTeamOutboxProposal} from './coach-team-canonical-mapper.mjs';
const json=JSON.stringify, digest=x=>createHash('sha256').update(json(x)).digest('hex');
const id=x=>typeof x==='string'&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
const hold=()=>{throw Error('request held');};
function openLivePracticeStore(path,deps){
 const db=new DatabaseSync(path);db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=10000;
 CREATE TABLE IF NOT EXISTS live_session(tenant TEXT, id TEXT, revision INTEGER NOT NULL, active INTEGER NOT NULL, definition TEXT NOT NULL, fingerprint TEXT NOT NULL, PRIMARY KEY(tenant,id));
 CREATE TABLE IF NOT EXISTS live_outbox_scope(tenant TEXT, session TEXT, nonce TEXT NOT NULL, PRIMARY KEY(tenant,session), FOREIGN KEY(tenant,session) REFERENCES live_session(tenant,id));
 CREATE TABLE IF NOT EXISTS live_grant(tenant TEXT, session TEXT, actor TEXT, context TEXT NOT NULL, PRIMARY KEY(tenant,session,actor), FOREIGN KEY(tenant,session) REFERENCES live_session(tenant,id));
 CREATE TABLE IF NOT EXISTS live_request(tenant TEXT, session TEXT, seq INTEGER, id TEXT NOT NULL, actor TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(tenant,session,seq), UNIQUE(tenant,session,id), FOREIGN KEY(tenant,session) REFERENCES live_session(tenant,id));
 CREATE TABLE IF NOT EXISTS live_operation(tenant TEXT, session TEXT, id TEXT, actor TEXT NOT NULL, body TEXT NOT NULL, first_seq INTEGER NOT NULL, PRIMARY KEY(tenant,session,id), FOREIGN KEY(tenant,session,first_seq) REFERENCES live_request(tenant,session,seq));
 CREATE TABLE IF NOT EXISTS team_definition(tenant TEXT, session TEXT, definition TEXT NOT NULL, fingerprint TEXT NOT NULL, revision INTEGER NOT NULL, PRIMARY KEY(tenant,session), FOREIGN KEY(tenant,session) REFERENCES live_session(tenant,id));
 CREATE TABLE IF NOT EXISTS team_grant(tenant TEXT, session TEXT, actor TEXT, context TEXT NOT NULL, PRIMARY KEY(tenant,session,actor), FOREIGN KEY(tenant,session) REFERENCES team_definition(tenant,session));
 CREATE TABLE IF NOT EXISTS team_request(tenant TEXT, session TEXT, seq INTEGER, id TEXT NOT NULL, actor TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(tenant,session,seq), UNIQUE(tenant,session,id), FOREIGN KEY(tenant,session) REFERENCES team_definition(tenant,session));
 CREATE TABLE IF NOT EXISTS practice_template(tenant TEXT, id TEXT, version INTEGER, owner TEXT NOT NULL, source TEXT NOT NULL, label TEXT NOT NULL, body TEXT NOT NULL, fingerprint TEXT NOT NULL, PRIMARY KEY(tenant,id,version), FOREIGN KEY(tenant,source) REFERENCES team_definition(tenant,session));
 CREATE TABLE IF NOT EXISTS practice_template_use(tenant TEXT, destination TEXT, template TEXT NOT NULL, version INTEGER NOT NULL, actor TEXT NOT NULL, challenge TEXT NOT NULL, PRIMARY KEY(tenant,destination), FOREIGN KEY(tenant,destination) REFERENCES team_definition(tenant,session), FOREIGN KEY(tenant,template,version) REFERENCES practice_template(tenant,id,version));
 CREATE TABLE IF NOT EXISTS station_ownership(tenant TEXT, session TEXT, station TEXT, owner TEXT NOT NULL, generation INTEGER NOT NULL, streams TEXT NOT NULL, PRIMARY KEY(tenant,session,station), FOREIGN KEY(tenant,session) REFERENCES team_definition(tenant,session));
 CREATE TABLE IF NOT EXISTS station_handoff(tenant TEXT, session TEXT, id TEXT, station TEXT NOT NULL, actor TEXT NOT NULL, body TEXT NOT NULL, generation INTEGER NOT NULL, PRIMARY KEY(tenant,session,id), FOREIGN KEY(tenant,session,station) REFERENCES station_ownership(tenant,session,station));
 CREATE TABLE IF NOT EXISTS capture_case(tenant TEXT, session TEXT, id TEXT, actor TEXT NOT NULL, stream TEXT NOT NULL, payload TEXT NOT NULL, fingerprint TEXT NOT NULL, PRIMARY KEY(tenant,session,id), FOREIGN KEY(tenant,session) REFERENCES team_definition(tenant,session));
 CREATE TABLE IF NOT EXISTS capture_case_decision(tenant TEXT, session TEXT, id TEXT, actor TEXT NOT NULL, body TEXT NOT NULL, receipt TEXT NOT NULL, PRIMARY KEY(tenant,session,id), FOREIGN KEY(tenant,session,id) REFERENCES capture_case(tenant,session,id));
 CREATE TABLE IF NOT EXISTS team_review_edit(tenant TEXT, session TEXT, id TEXT, actor TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(tenant,session,id), FOREIGN KEY(tenant,session) REFERENCES team_definition(tenant,session));
 CREATE TABLE IF NOT EXISTS team_review(tenant TEXT, session TEXT, id TEXT NOT NULL, actor TEXT NOT NULL, body TEXT NOT NULL, snapshot TEXT NOT NULL, fingerprint TEXT NOT NULL, PRIMARY KEY(tenant,session), FOREIGN KEY(tenant,session) REFERENCES team_definition(tenant,session));
 CREATE TABLE IF NOT EXISTS analytics_preset(tenant TEXT, actor TEXT, id TEXT, label TEXT NOT NULL, selection TEXT NOT NULL, fingerprint TEXT NOT NULL, PRIMARY KEY(tenant,actor,id));
 CREATE TABLE IF NOT EXISTS report_preset(tenant TEXT, actor TEXT, id TEXT, label TEXT NOT NULL, selection TEXT NOT NULL, fingerprint TEXT NOT NULL, PRIMARY KEY(tenant,actor,id));
 CREATE TABLE IF NOT EXISTS team_export_grant(tenant TEXT, session TEXT, actor TEXT, context TEXT NOT NULL, PRIMARY KEY(tenant,session,actor), FOREIGN KEY(tenant,session) REFERENCES team_definition(tenant,session));
 CREATE TABLE IF NOT EXISTS history_consent(tenant TEXT, session TEXT, athlete TEXT, active INTEGER NOT NULL, generation INTEGER NOT NULL DEFAULT 1, PRIMARY KEY(tenant,session,athlete), FOREIGN KEY(tenant,session) REFERENCES team_definition(tenant,session));
 CREATE TABLE IF NOT EXISTS history_offer(tenant TEXT, session TEXT, id TEXT, athlete TEXT NOT NULL, coach TEXT NOT NULL, body TEXT NOT NULL, snapshot TEXT NOT NULL, fingerprint TEXT NOT NULL, PRIMARY KEY(tenant,session,id), FOREIGN KEY(tenant,session) REFERENCES team_review(tenant,session));
 CREATE TABLE IF NOT EXISTS history_decision(tenant TEXT, session TEXT, offer TEXT, athlete TEXT NOT NULL, stream TEXT NOT NULL, slot TEXT NOT NULL, attempt TEXT NOT NULL, step TEXT NOT NULL, body TEXT NOT NULL, receipt TEXT NOT NULL, PRIMARY KEY(tenant,session,offer), UNIQUE(tenant,session,stream,slot), UNIQUE(tenant,attempt,step), FOREIGN KEY(tenant,session,offer) REFERENCES history_offer(tenant,session,id));`);
 // Older disposable fixtures may have no consent generation; old offers fail closed.
 if(!db.prepare('PRAGMA table_info(history_consent)').all().some(c=>c.name==='generation'))db.exec('ALTER TABLE history_consent ADD COLUMN generation INTEGER NOT NULL DEFAULT 1');
 function tx(fn){db.exec('BEGIN IMMEDIATE');try{const v=fn();db.exec('COMMIT');return v;}catch(e){db.exec('ROLLBACK');throw e;}}
 function review(session,revision,accepted,request,context){
  const r=deps.livePracticeSession({session,revision,accepted,request},context,deps);
  if(r.status!=='REVIEWED_DRAFT_ONLY'||!r.draft||!Array.isArray(r.draft.accepted)||json(r.draft.session)!==json(session)||r.revision!==r.draft.accepted.length)hold();return r;
 }
 function seed(session,contexts,team=null){return tx(()=>seedInTransaction(session,contexts,team));}
 function seedInTransaction(session,contexts,team=null){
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
   db.prepare('INSERT INTO live_session VALUES(?,?,0,1,?,?)').run(session.tenant,session.id,json(session),digest(session));
   db.prepare('INSERT INTO live_outbox_scope VALUES(?,?,?)').run(session.tenant,session.id,randomUUID());
   for(const c of contexts){if(c.tenant!==session.tenant||!id(c.actor)||Buffer.byteLength(json(c))>1000000)hold();db.prepare('INSERT INTO live_grant VALUES(?,?,?,?)').run(session.tenant,session.id,c.actor,json(c));}
   if(team!==null){
    // Immutable founding context is for INTERNAL historical replay only, never current authorization.
    const d={plan:team.plan,bindings:team.bindings,replayContext:team.contexts[0]};
    db.prepare('INSERT INTO team_definition VALUES(?,?,?,?,0)').run(session.tenant,session.id,json(d),digest(d));
    for(const c of team.contexts)db.prepare('INSERT INTO team_grant VALUES(?,?,?,?)').run(session.tenant,session.id,c.actor,json(c));
   }
 }
 function load(tenant,session,actor,request,groupAthletes=null){
  if(![tenant,session,actor].every(id))hold();
  const s=db.prepare('SELECT * FROM live_session WHERE tenant=? AND id=?').get(tenant,session),g=db.prepare('SELECT context FROM live_grant WHERE tenant=? AND session=? AND actor=?').get(tenant,session,actor);
  if(!s||s.active!==1||!g)hold();const definition=JSON.parse(s.definition),context=JSON.parse(g.context);
  if(definition.tenant!==tenant||definition.id!==session||digest(definition)!==s.fingerprint||context.actor!==actor||context.tenant!==tenant)hold();
  const rows=db.prepare('SELECT seq,id,actor,body FROM live_request WHERE tenant=? AND session=? ORDER BY seq').all(tenant,session);
  if(rows.length!==s.revision||rows.length>2000)hold();
  const accepted=rows.map((r,i)=>{const body=JSON.parse(r.body);if(r.seq!==i+1||body.id!==r.id)hold();return {actor:r.actor,request:body};});
  const effectiveContext=groupAthletes?{...context,groupAthletes}:context;
  return {s,accepted,definition,context:effectiveContext,r:review(definition,s.revision,accepted,request,effectiveContext)};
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
 function groupAthleteScope(team,context){
  if(!team||context?.role!=='group'||context.active!==true||!Array.isArray(context.groups)||!context.groups.length||new Set(context.groups).size!==context.groups.length)hold();
  const assigned=team.d.plan.groups.filter(g=>context.groups.includes(g.id));if(assigned.length!==context.groups.length)hold();
  const athletes=[...new Set(assigned.flatMap(g=>g.athletes))];if(!athletes.length||athletes.length>100)hold();return athletes;
 }
 function requireUnsealed(tenant,session){if(db.prepare('SELECT id FROM team_review WHERE tenant=? AND session=?').get(tenant,session))hold();}
 function requireActivePhase(tenant,session,streams){
  const t=loadTeam(tenant,session);if(!t)return;
  requireUnsealed(tenant,session);
  const active=new Set(t.replay.view.groups.filter(g=>g.state==="active").map(g=>g.current.id));
  if(t.replay.view.shared?.state==="active")active.add(t.replay.view.shared.current.id);
  for(const stream of streams){
   if(stream==="attendance")continue;
   const b=t.d.bindings.find(x=>x.stream===stream);if(!b||!active.has(b.block)||t.replay.view.substitutions.some(s=>s.block===b.block))hold();
  }
 }
 // Field/queue ownership only. Timing clocks deliberately cannot be handed off.
 function headAccess(tenant,session,actor){
  const l=load(tenant,session,actor,null),t=loadTeam(tenant,session);if(!t)hold();
  const r=deps.teamPracticeOverview({flow:t.flow,practice:{session:l.definition,revision:l.s.revision,accepted:l.accepted,request:null},bindings:t.d.bindings},{flow:flowContext(tenant,session,actor),practice:l.context},deps);
  if(r.status!=="REVIEWED_DRAFT_ONLY")hold();return {l,t};
 }
 // Live attendance is a separate stream: it does not declare exercise completion.
 function attendanceViewInTransaction(tenant,session,actor){
  const {l,t}=headAccess(tenant,session,actor),c=l.context;
  const groups=new Map(t.d.plan.groups.flatMap(g=>g.athletes.map(a=>[a,{id:g.id,label:g.label}])));
  const allowed=new Set(c.grants.filter(g=>g.actions.includes('attendance')&&g.from<=c.asOf&&(g.through===null||g.through>=c.asOf)).map(g=>g.athlete));
  const locked=!!db.prepare('SELECT id FROM team_review WHERE tenant=? AND session=?').get(tenant,session);
  return {revision:l.accepted.filter(x=>x.request.stream==='attendance').length,locked,rows:l.r.draft.roster.map(r=>({...r,group:groups.get(r.athlete),canEdit:!locked&&allowed.has(r.athlete)}))};
 }
 function practiceAttendance(tenant,session,actor){return tx(()=>attendanceViewInTransaction(tenant,session,actor));}
 function submitPracticeAttendance(tenant,session,actor,request){
  if(!request||Object.keys(request).length!==4||!['id','stream','streamBase','events'].every(k=>Object.hasOwn(request,k))||request.stream!=='attendance'||!Array.isArray(request.events)||!request.events.length||request.events.length>100||new Set(request.events.map(e=>e?.athlete)).size!==request.events.length)hold();
  return tx(()=>{const v=attendanceViewInTransaction(tenant,session,actor);
   const prior=db.prepare('SELECT id FROM live_request WHERE tenant=? AND session=? AND id=?').get(tenant,session,request.id);
   if(!prior&&(v.locked||request.streamBase!==v.revision||request.events.some(e=>!v.rows.some(r=>r.athlete===e.athlete&&r.canEdit))))hold();
   const receipt=submitInTransaction(tenant,session,actor,request);
   return {receipt:{retry:receipt.retry},attendance:attendanceViewInTransaction(tenant,session,actor)};
  });
 }
 // Group attendance is intersected with current group assignment and
// athlete-specific attendance grants in the live principal context.
function groupAttendanceViewInTransaction(tenant,session,actor){
 const t=loadTeam(tenant,session),context=flowContext(tenant,session,actor),scope=groupAthleteScope(t,context),l=load(tenant,session,actor,null,scope);
 if(context.asOf!==l.context.asOf)hold();
 const groups=new Map();
 for(const g of t.d.plan.groups)if(context.groups.includes(g.id))for(const athlete of g.athletes)groups.set(athlete,{id:g.id,label:g.label});
 if(groups.size===0)hold();
 const allowed=new Set(l.context.grants.filter(g=>Array.isArray(g.actions)&&g.actions.includes('attendance')&&g.from<=context.asOf&&(g.through===null||g.through>=context.asOf)).map(g=>g.athlete));
 const locked=!!db.prepare('SELECT id FROM team_review WHERE tenant=? AND session=?').get(tenant,session);
 return {revision:l.accepted.filter(x=>x.request.stream==='attendance').length,locked,rows:l.r.draft.roster.filter(r=>groups.has(r.athlete)&&allowed.has(r.athlete)).map(r=>({...r,group:groups.get(r.athlete),canEdit:!locked}))};
}
function groupPracticeAttendance(tenant,session,actor){return tx(()=>groupAttendanceViewInTransaction(tenant,session,actor));}
function submitGroupPracticeAttendance(tenant,session,actor,request){
 if(!request||Object.keys(request).length!==4||!['id','stream','streamBase','events'].every(k=>Object.hasOwn(request,k))||request.stream!=='attendance'||!Array.isArray(request.events)||!request.events.length||request.events.length>100||new Set(request.events.map(e=>e?.athlete)).size!==request.events.length)hold();
 return tx(()=>{
  const v=groupAttendanceViewInTransaction(tenant,session,actor),prior=db.prepare('SELECT id FROM live_request WHERE tenant=? AND session=? AND id=?').get(tenant,session,request.id);
  if(!prior&&(v.locked||request.streamBase!==v.revision||request.events.some(e=>!v.rows.some(r=>r.athlete===e.athlete&&r.canEdit))))hold();
  const team=loadTeam(tenant,session),context=flowContext(tenant,session,actor),scope=groupAthleteScope(team,context);
  const receipt=submitInTransaction(tenant,session,actor,request,null,null,scope);
  return {receipt:{retry:receipt.retry},attendance:groupAttendanceViewInTransaction(tenant,session,actor)};
 }
);
}
// Saved selections are scoped to the current head coach's live roster and attendance grants.
 // The shared storage has no grant or assignment authority of its own.
 const practiceGroups=savedGroupOperations(db,tx,(tenant,session,actor)=>{
  const {l}=headAccess(tenant,session,actor),c=l.context;
  const grants=c.grants.filter(g=>g.actions.includes('attendance')&&g.actions.includes('practice-record')&&g.from<=c.asOf&&(g.through===null||g.through>=c.asOf));
  const allowed=new Set(l.definition.athletes.filter(a=>grants.some(g=>g.athlete===a)));
  return {allowed,rosterChallenge:json(['practice-saved-selection-v1',tenant,session,actor,c.asOf,[...allowed].sort(),grants.filter(g=>allowed.has(g.athlete)).sort((a,b)=>a.athlete.localeCompare(b.athlete))])};
 });
 function practiceSavedGroups(tenant,session,actor){return practiceGroups.view(tenant,session,actor);}
 function savePracticeGroup(tenant,session,actor,request){return practiceGroups.save(tenant,session,actor,request);}
 function ownershipRows(tenant,session){return db.prepare('SELECT * FROM station_ownership WHERE tenant=? AND session=? ORDER BY station').all(tenant,session);}
 function scopedOwner(tenant,session,actor,streams,generation){
  for(const r of ownershipRows(tenant,session))if(JSON.parse(r.streams).some(s=>streams.includes(s))&&(r.owner!==actor||generation!==r.generation))hold();
 }
 function checkStationPrincipal(tenant,session,actor,streams){
  const l=load(tenant,session,actor,null);
  if(!Array.isArray(l.context.stationStreams)||json([...l.context.stationStreams].sort())!==json([...streams].sort())||l.context.grants.some(g=>!g.actions.includes("practice-record")))hold();
  return l;
 }
 // Saved templates are owner-scoped, versioned, and contain only original plan geometry.
 function templateRow(tenant,actor,template,version){
  if(![tenant,actor,template].every(id)||!Number.isSafeInteger(version)||version<1)hold();
  const row=db.prepare('SELECT * FROM practice_template WHERE tenant=? AND id=? AND version=? AND owner=?').get(tenant,template,version,actor);if(!row)hold();
  const {l,t}=headAccess(tenant,row.source,actor),body=JSON.parse(row.body);
  if(digest(body)!==row.fingerprint||json(plannedTemplate(t.d.plan,l.definition,t.d.bindings))!==json(body))hold();
  return {row,body,l};
 }
 function savePracticeTemplate(tenant,session,actor,request){
  if(!request||Object.keys(request).length!==3||![request.template].every(id)||!Number.isSafeInteger(request.baseVersion)||request.baseVersion<0||request.baseVersion>=200||typeof request.label!=='string'||!request.label.trim()||request.label.length>120||/[\u0000-\u001f\u007f]/.test(request.label))hold();
  return tx(()=>{
   const {l,t}=headAccess(tenant,session,actor),body=plannedTemplate(t.d.plan,l.definition,t.d.bindings),version=request.baseVersion+1,fp=digest(body);
   const previous=db.prepare('SELECT * FROM practice_template WHERE tenant=? AND id=? ORDER BY version DESC LIMIT 1').get(tenant,request.template);
   if(previous&&previous.owner!==actor)hold();
   if(previous?.version===version){if(previous.source!==session||previous.label!==request.label||previous.fingerprint!==fp||previous.body!==json(body))hold();return {template:request.template,version,label:request.label,retry:true};}
   if((previous?.version??0)!==request.baseVersion)hold();
   if(previous)templateRow(tenant,actor,request.template,previous.version);
   db.prepare('INSERT INTO practice_template VALUES(?,?,?,?,?,?,?,?)').run(tenant,request.template,version,actor,session,request.label,json(body),fp);
   return {template:request.template,version,label:request.label,retry:false};
  });
 }
 function listPracticeTemplates(tenant,actor){
  if(![tenant,actor].every(id))hold();
  return tx(()=>db.prepare('SELECT id,version,label FROM practice_template WHERE tenant=? AND owner=? ORDER BY id,version DESC LIMIT 200').all(tenant,actor).flatMap(r=>{
   try{templateRow(tenant,actor,r.id,r.version);return [{template:r.id,version:r.version,label:r.label}];}catch{return [];}
  }));
 }
 function listTemplatePractices(tenant,actor){
  if(![tenant,actor].every(id))hold();
  return tx(()=>db.prepare('SELECT destination,template,version FROM practice_template_use WHERE tenant=? AND actor=? ORDER BY destination DESC LIMIT 200').all(tenant,actor).flatMap(r=>{
   try{const {l,t}=headAccess(tenant,r.destination,actor);return [{...r,date:l.definition.date,groups:t.d.plan.groups.map(g=>({label:g.label,athletes:g.athletes.length,activities:g.blocks.map(b=>b.label)})),shared:t.d.plan.shared.map(b=>b.label),practiceRevision:l.s.revision,flowRevision:t.t.revision}];}catch{return [];}
  }));
 }
 // Internal local demo routing only; callers are trusted fixture principals.
 function templatePracticeDefinition(tenant,session,actor){
  return tx(()=>{const u=db.prepare('SELECT destination FROM practice_template_use WHERE tenant=? AND destination=? AND actor=?').get(tenant,session,actor);if(!u)hold();const {l,t}=headAccess(tenant,session,actor);return {definition:l.definition,head:l.context,plan:t.d.plan,bindings:t.d.bindings,hasStations:ownershipRows(tenant,session).length>0};});
 }
 function getPracticeTemplate(tenant,actor,template,version){
  return tx(()=>{const {row,body}=templateRow(tenant,actor,template,version);return {template,version,label:row.label,body};});
 }
 function templateDraft(tenant,actor,template,version,target,contexts){
  const {body,l}=templateRow(tenant,actor,template,version);
  // Contexts are trusted fixture provisioning inputs, never copied from the source.
  if(!contexts||!Array.isArray(contexts.capture)||!Array.isArray(contexts.flow)||contexts.capture[0]?.actor!==actor||contexts.flow[0]?.actor!==actor)hold();
  const r=previewTemplate(body,l.definition,target,{capture:contexts.capture[0],flow:contexts.flow[0]},deps);
  if(r.status!=='REVIEW_REQUIRED')hold();
  return {...r,challenge:digest([template,version,r.challenge,contexts])};
 }
 function previewPracticeFromTemplate(tenant,actor,template,version,target,contexts){return tx(()=>templateDraft(tenant,actor,template,version,target,contexts));}
 function createPracticeFromTemplate(tenant,actor,template,version,target,contexts,approval,fault=null){
  return tx(()=>{
   const r=templateDraft(tenant,actor,template,version,target,contexts);
   if(!approval||Object.keys(approval).length!==2||approval.confirm!==true||approval.challenge!==r.challenge)hold();
   const destination=r.draft.definition.id,prior=db.prepare('SELECT * FROM practice_template_use WHERE tenant=? AND destination=?').get(tenant,destination);
   if(prior){if(prior.actor!==actor||prior.template!==template||prior.version!==version||prior.challenge!==r.challenge)hold();headAccess(tenant,destination,actor);return {destination,template,version,retry:true};}
   seedInTransaction(r.draft.definition,contexts.capture,{plan:r.draft.plan,bindings:r.draft.bindings,contexts:contexts.flow});
   // Trusted fixture provisioning is bound to the creation challenge.
   if(contexts.stationSetup!==undefined){
    if(!Array.isArray(contexts.stationSetup)||contexts.stationSetup.length>20)hold();
    for(const s of contexts.stationSetup){
     if(!s||!Array.isArray(s.streams)||Object.keys(s).length!==3||!id(s.station)||!id(s.owner))hold();
     if(s.streams.length===1&&s.streams[0]===s.station)configureTimingStationInTransaction(tenant,destination,actor,s.station,s.owner);
     else configureFieldStationInTransaction(tenant,destination,actor,s.station,s.owner,s.streams);
    }
   }
   if(contexts.exportGrant!==undefined){
    const g=contexts.exportGrant;if(g.tenant!==tenant||g.session!==destination||g.actor!==actor||Buffer.byteLength(json(g))>1000000)hold();
    db.prepare('INSERT INTO team_export_grant VALUES(?,?,?,?)').run(tenant,destination,actor,json(g));
   }
   if(fault==='rollback')hold();
   db.prepare('INSERT INTO practice_template_use VALUES(?,?,?,?,?,?)').run(tenant,destination,template,version,actor,r.challenge);
   return {destination,template,version,retry:false};
  });
 }
 function configureFieldStation(tenant,session,actor,station,owner,streams){return tx(()=>configureFieldStationInTransaction(tenant,session,actor,station,owner,streams));}
 function configureFieldStationInTransaction(tenant,session,actor,station,owner,streams){
  if(![station,owner].every(id)||!Array.isArray(streams)||streams.length!==2||new Set(streams).size!==2||!streams.every(id))hold();
   const {l,t}=headAccess(tenant,session,actor);requireUnsealed(tenant,session);
   const defs=streams.map(s=>l.definition.streams.find(x=>x.id===s));
   if(defs.some(d=>!d)||!defs.some(d=>d.kind==="field")||!defs.some(d=>d.kind==="queue")||new Set(streams.map(s=>t.d.bindings.find(b=>b.stream===s)?.block)).size!==1||!streams.includes(station)||l.accepted.some(e=>streams.includes(e.request.stream))||ownershipRows(tenant,session).some(r=>JSON.parse(r.streams).some(s=>streams.includes(s))))hold();
   checkStationPrincipal(tenant,session,owner,streams);
   db.prepare('INSERT INTO station_ownership VALUES(?,?,?,?,?,?)').run(tenant,session,station,owner,1,json(streams));
   return {station,owner,generation:1};
 }
 // A timing station can transfer only before a clock starts or after it is closed.
 function configureTimingStation(tenant,session,actor,station,owner){return tx(()=>configureTimingStationInTransaction(tenant,session,actor,station,owner));}
 function configureTimingStationInTransaction(tenant,session,actor,station,owner){
  if(![station,owner].every(id))hold();
   const {l,t}=headAccess(tenant,session,actor);requireUnsealed(tenant,session);
   if(l.definition.streams.find(s=>s.id===station)?.kind!=='heat'||!t.d.bindings.some(b=>b.stream===station)||l.accepted.some(e=>e.request.stream===station)||ownershipRows(tenant,session).some(r=>JSON.parse(r.streams).includes(station)))hold();
   checkStationPrincipal(tenant,session,owner,[station]);
   db.prepare('INSERT INTO station_ownership VALUES(?,?,?,?,?,?)').run(tenant,session,station,owner,1,json([station]));
   return {station,owner,generation:1};
 }
 function handoffTimingStation(tenant,session,actor,request,fault=null){
  return handoffStation(tenant,session,actor,request,fault,'heat');
 }
 function handoffFieldStation(tenant,session,actor,request,fault=null){
  return handoffStation(tenant,session,actor,request,fault,'field');
 }
 function handoffStation(tenant,session,actor,request,fault,kind){
  const keys=["id","station","base","from","to","reason","confirmDrained"];
  if(!request||Object.keys(request).length!==keys.length||!keys.every(k=>Object.hasOwn(request,k))||![request.id,request.station,request.from,request.to].every(id)||request.from===request.to||!Number.isSafeInteger(request.base)||typeof request.reason!=="string"||!request.reason.trim()||request.reason.length>120||request.confirmDrained!==true)hold();
  return tx(()=>{
   const {l}=headAccess(tenant,session,actor);requireUnsealed(tenant,session);
   const row=db.prepare('SELECT * FROM station_ownership WHERE tenant=? AND session=? AND station=?').get(tenant,session,request.station);if(!row||l.definition.streams.find(s=>s.id===row.station)?.kind!==kind)hold();
   const prior=db.prepare('SELECT * FROM station_handoff WHERE tenant=? AND session=? AND id=?').get(tenant,session,request.id);
   if(prior){if(prior.actor!==actor||prior.body!==json(request))hold();return {station:row.station,owner:row.owner,generation:row.generation,retry:true};}
   if(row.owner!==request.from||row.generation!==request.base)hold();
   const streams=JSON.parse(row.streams);if(kind==='heat'){const st=l.r.draft.streams.find(s=>s.id===row.station);if(!st||st.streamRevision>0&&!st.view.closed)hold();}else requireActivePhase(tenant,session,streams);checkStationPrincipal(tenant,session,request.to,streams);
   db.prepare('INSERT INTO station_handoff VALUES(?,?,?,?,?,?,?)').run(tenant,session,request.id,row.station,actor,json(request),row.generation+1);
   if(fault==="rollback")hold();
   if(db.prepare('UPDATE station_ownership SET owner=?,generation=generation+1 WHERE tenant=? AND session=? AND station=? AND generation=?').run(request.to,tenant,session,row.station,row.generation).changes!==1)hold();
   return {station:row.station,owner:request.to,generation:row.generation+1,retry:false};
  });
 }
 function submitPhase(tenant,session,actor,request,fault=null){
  if(!request||Buffer.byteLength(json(request))>262144)hold();
  return tx(()=>{
   const t=loadTeam(tenant,session);if(!t)hold();
   const c=flowContext(tenant,session,actor),scope=c.role==='group'?groupAthleteScope(t,c):null,l=load(tenant,session,actor,null,scope);if(c.asOf!==l.context.asOf||c.active!==true)hold();
   const r=deps.practiceFlow({...t.flow,request},c);
   if(r.status!=="REVIEWED_DRAFT_ONLY"||json(r.internal.accepted.slice(0,t.flow.accepted.length))!==json(t.flow.accepted))hold();
   if(r.retry){if(r.revision!==t.t.revision)hold();return {retry:true,revision:r.revision,view:r.view};}
   requireUnsealed(tenant,session);
   if(request.action==='replacement-record'){headAccess(tenant,session,actor);}
   if(request.action==='replace-batch'){
    // The coach confirms remote pending work was drained. Server additionally
    // refuses to interrupt a running heat or an athlete still called to a field queue.
    for(const change of request.changes.filter(x=>x.interrupt)){
     for(const binding of t.d.bindings.filter(b=>b.block===change.block)){
      const st=l.r.draft.streams.find(s=>s.id===binding.stream);if(!st)hold();
      if(st.kind==='queue'&&st.view.active!==null)hold();
      if(st.kind==='heat'&&st.streamRevision>0&&!st.view.closed)hold();
     }
    }
   }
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
   if(r.status!=="REVIEWED_DRAFT_ONLY"||!r.view)hold();return {...r.view,fieldOwnership:ownershipRows(tenant,session).filter(o=>JSON.parse(o.streams).length===2).map(o=>({station:o.station,owner:o.owner,generation:o.generation})),timingOwnership:ownershipRows(tenant,session).filter(o=>JSON.parse(o.streams).length===1).map(o=>{const st=l.r.draft.streams.find(s=>s.id===o.station);return {station:o.station,owner:o.owner,generation:o.generation,canTransfer:!!st&&(st.streamRevision===0||st.view.closed)};})};
  });
 }
 // Group-coach projection: reuse the current team journal and the exact
 // practiceFlow group grant, but do not expose head-only practice records,
 // attendance, shared phases, review, station ownership or other groups.
 function teamGroupOverview(tenant,session,actor){
  return tx(()=>{
   const t=loadTeam(tenant,session),context=flowContext(tenant,session,actor),scope=groupAthleteScope(t,context),l=load(tenant,session,actor,null,scope);
   if(context.asOf!==l.context.asOf)hold();
   const r=deps.practiceFlow({...t.flow,request:null},context);
   if(r.status!=='REVIEWED_DRAFT_ONLY'||!r.view||!Array.isArray(r.view.groups)||!r.view.groups.length||r.view.groups.length!==context.groups.length||r.view.shared!==null)hold();
   const groups=r.view.groups.map(g=>{
    if(!context.groups.includes(g.id)||!Array.isArray(g.athletes)||!g.athletes.length)hold();
    return {id:g.id,label:g.label,athleteCount:g.athletes.length,state:g.state,current:g.current?{id:g.current.id,label:g.current.label}:null,next:g.next?{id:g.next.id,label:g.next.label}:null,finishedBlocks:g.finishedBlocks,totalBlocks:g.totalBlocks};
   });
   return {flowRevision:r.revision,groups};
  });
 }
 function replaceFlowContext(tenant,session,actor,context){
  if(context.tenant!==tenant||context.session!==session||context.actor!==actor||Buffer.byteLength(json(context))>1000000)hold();
  tx(()=>{if(db.prepare('UPDATE team_grant SET context=? WHERE tenant=? AND session=? AND actor=?').run(json(context),tenant,session,actor).changes!==1)hold();});
 }
 // Head-only post-practice review. Current grants still checked for every read/write.
 function reviewState(tenant,session,actor){
  const l=load(tenant,session,actor,null),t=loadTeam(tenant,session);if(!t)hold();
  const c=flowContext(tenant,session,actor);
  const o=deps.teamPracticeOverview({flow:t.flow,practice:{session:l.definition,revision:l.s.revision,accepted:l.accepted,request:null},bindings:t.d.bindings},{flow:c,practice:l.context},deps);
  if(o.status!=="REVIEWED_DRAFT_ONLY"||!o.view.ended)hold();
  const input={session:l.definition,revision:l.s.revision,accepted:l.accepted,request:null};
  const r=deps.practiceReviewDraft(input,l.context,deps);
  if(r.status!=="REVIEWED_DRAFT_ONLY")hold();
  const draft=r.draft,rows=t.replay.view.replacementResults??[];
  if(rows.length){draft.summary.replacementPlanned=rows.length;draft.summary.replacementRecorded=rows.filter(r=>r.state==='recorded').length;draft.summary.replacementUnrecorded=rows.filter(r=>r.state===null).length;draft.summary.unresolved+=draft.summary.replacementUnrecorded;for(const a of draft.athletes)a.replacements=rows.filter(r=>r.athlete===a.athlete).map(({actor,...r})=>r);}
  return {l,t,input,draft};
 }
 function replacementTracking(tenant,session,actor){return tx(()=>{const {t}=headAccess(tenant,session,actor);return {flowRevision:t.t.revision,rows:t.replay.view.replacementResults??[]};});}
 function reviewPreview(tenant,session,actor){
  return tx(()=>{const {l,t,draft}=reviewState(tenant,session,actor),sealed=!!db.prepare('SELECT id FROM team_review WHERE tenant=? AND session=?').get(tenant,session);
   return {practiceRevision:l.s.revision,flowRevision:t.t.revision,sealed,summary:draft.summary,athletes:draft.athletes};});
 }
 function reviewCorrect(tenant,session,actor,edit,fault=null){
  if(!edit||Object.keys(edit).length!==5||!['id','base','stream','reason','events'].every(k=>Object.hasOwn(edit,k))||!id(edit.id)||!Number.isSafeInteger(edit.base)||typeof edit.reason!=="string"||!edit.reason.trim()||edit.reason.length>500||!Array.isArray(edit.events)||!edit.events.length||Buffer.byteLength(json(edit))>262144)hold();
  return tx(()=>{
   const {l,input}=reviewState(tenant,session,actor);
   const prior=db.prepare('SELECT * FROM team_review_edit WHERE tenant=? AND session=? AND id=?').get(tenant,session,edit.id);
   if(prior&&(prior.actor!==actor||prior.body!==json(edit)))hold();
   const st=l.definition.streams.find(x=>x.id===edit.stream);
   // Field corrections, attendance and explicit heat attribution/dispositions only.
   // No invented new clock captures or queue manipulation during review.
   if(edit.stream!=="attendance"&&(!st||st.kind==="queue"||st.kind==="heat"&&edit.events.some(e=>!["attribute","disposition"].includes(e.kind))))hold();
   const request={id:"fixture-review-"+edit.id.slice(8),base:edit.base,stream:edit.stream,events:edit.events};
   const r=review(l.definition,l.s.revision,l.accepted,request,l.context);
   if(r.retry!==!!prior)hold();
   if(prior)return {retry:true,practiceRevision:l.s.revision};
   requireUnsealed(tenant,session);
   if(edit.base!==l.s.revision||r.revision!==l.s.revision+1||json(r.draft.accepted.slice(0,l.accepted.length))!==json(l.accepted)||json(r.draft.accepted.at(-1))!==json({actor,request}))hold();
   db.prepare('INSERT INTO live_request VALUES(?,?,?,?,?,?)').run(tenant,session,r.revision,request.id,actor,json(request));
   db.prepare('INSERT INTO team_review_edit VALUES(?,?,?,?,?)').run(tenant,session,edit.id,actor,json(edit));
   if(fault==="rollback")hold();
   if(db.prepare('UPDATE live_session SET revision=? WHERE tenant=? AND id=? AND revision=? AND active=1').run(r.revision,tenant,session,l.s.revision).changes!==1)hold();
   return {retry:false,practiceRevision:r.revision};
  });
 }
 function sealReview(tenant,session,actor,approval,fault=null){
  if(!approval||Object.keys(approval).length!==4||!['id','practiceRevision','flowRevision','acknowledgeUnresolved'].every(k=>Object.hasOwn(approval,k))||!id(approval.id)||typeof approval.acknowledgeUnresolved!=="boolean")hold();
  return tx(()=>{
   const {l,t,draft}=reviewState(tenant,session,actor);
   const prior=db.prepare('SELECT * FROM team_review WHERE tenant=? AND session=?').get(tenant,session);
   if(prior){if(prior.actor!==actor||prior.body!==json(approval)||digest(JSON.parse(prior.snapshot))!==prior.fingerprint)hold();return {retry:true,summary:draft.summary,historyPublished:false};}
   if(db.prepare('SELECT c.id FROM capture_case c LEFT JOIN capture_case_decision d USING(tenant,session,id) WHERE c.tenant=? AND c.session=? AND d.id IS NULL LIMIT 1').get(tenant,session))hold();
   if(approval.practiceRevision!==l.s.revision||approval.flowRevision!==t.t.revision||draft.summary.unresolved>0&&!approval.acknowledgeUnresolved)hold();
   const snapshot={practiceRevision:l.s.revision,flowRevision:t.t.revision,draft};
   db.prepare('INSERT INTO team_review VALUES(?,?,?,?,?,?,?)').run(tenant,session,approval.id,actor,json(approval),json(snapshot),digest(snapshot));
   if(fault==="rollback")hold();
   return {retry:false,summary:draft.summary,historyPublished:false};
  });
 }
 function sealedSnapshot(tenant,session,actor){
  const l=load(tenant,session,actor,null),t=loadTeam(tenant,session),row=db.prepare('SELECT * FROM team_review WHERE tenant=? AND session=?').get(tenant,session);
  if(!row||!t)hold();const snapshot=JSON.parse(row.snapshot);
  if(digest(snapshot)!==row.fingerprint||snapshot.practiceRevision!==l.s.revision||snapshot.flowRevision!==t.t.revision)hold();
  return {l,snapshot};
 }
 function historyDraft(tenant,session,actor,athlete){
  return tx(()=>{reviewState(tenant,session,actor);const {snapshot}=sealedSnapshot(tenant,session,actor),row=snapshot.draft.athletes.find(a=>a.athlete===athlete);if(!row)hold();return {session,date:snapshot.draft.date,practiceRevision:snapshot.practiceRevision,athlete:row,historyPublished:false};});
 }
 // Research bridge: read the reviewed local snapshot, then create a proposal only.
 // Canonical IDs and record conversion are explicit caller inputs; this method grants
 // no additional access and performs no network or persistence operation.
 function canonicalOutboxProposal(tenant,session,actor,athlete,identity,resolveEntry){
  const source=historyDraft(tenant,session,actor,athlete);
  return buildCoachTeamOutboxProposal({historyDraft:source,identity,resolveEntry});
 }
 // Fixture administration only. Separate from review and capture rights.
 function setExportGrant(tenant,session,actor,grant){
  if(!grant||grant.tenant!==tenant||grant.session!==session||grant.actor!==actor||Buffer.byteLength(json(grant))>1000000)hold();
  tx(()=>{load(tenant,session,actor,null);if(!loadTeam(tenant,session))hold();db.prepare('INSERT INTO team_export_grant VALUES(?,?,?,?) ON CONFLICT(tenant,session,actor) DO UPDATE SET context=excluded.context').run(tenant,session,actor,json(grant));});
 }
 // Research bridge only: a reviewed record may reference an existing canonical assignment,
 // never create a new workout, impersonate the athlete or overwrite their recorded actuals.
 function historyLinkPreview(tenant,session,actor,athlete){
  return tx(()=>{
   reviewState(tenant,session,actor);
   const {snapshot}=sealedSnapshot(tenant,session,actor),a=snapshot.draft.athletes.find(x=>x.athlete===athlete);
   if(!a||typeof deps.inspectPublishedBinding!=="function")hold();
   const links=a.records.map(record=>{
    const key={stream:record.stream,slot:record.id,assignment:record.assignment,block:record.block};
    try{
     const b=deps.inspectPublishedBinding(db,tenant,record.assignment,athlete,record.block);
     if(b.publication.occurrence!==session||b.publication.date!==snapshot.draft.date)return {...key,state:"held",reason:"occurrence-or-date-mismatch"};
     if(b.state!=="admitted")return {...key,state:"held",reason:"assignment-not-admitted"};
     const ordinal=record.recordType==="field"?record.attempt:record.repetition;
     if(!Number.isSafeInteger(ordinal)||ordinal<1||ordinal>b.workSteps)return {...key,state:"held",reason:"work-step-not-present"};
     return {...key,state:"identity-linked",canonical:{attempt:b.attempt,revision:b.attemptRevision,publication:b.publication,protocol:b.protocol,variant:b.variant},reason:b.attemptRevision>0?"existing-athlete-actuals-need-reconciliation":"explicit-step-and-measurement-review-required"};
    }catch{return {...key,state:"held",reason:"canonical-binding-unavailable"};}
   });
   return {athlete,session,practiceRevision:snapshot.practiceRevision,links,historyPublished:false,writeAuthorized:false};
  });
 }
 // Recompute inside the same transaction for coach proposals and athlete decisions.
 function reconcileState(tenant,session,actor,athlete,selection){
  reviewState(tenant,session,actor);
  const {snapshot}=sealedSnapshot(tenant,session,actor),a=snapshot.draft.athletes.find(x=>x.athlete===athlete);
  if(!a||!selection||typeof deps.inspectCanonicalActuals!=="function"||typeof deps.reconcilePracticeRecord!=="function")hold();
  const record=a.records.find(r=>r.stream===selection.stream&&r.id===selection.slot);if(!record)hold();
  const b=deps.inspectCanonicalActuals(db,tenant,record.assignment,athlete,record.block,deps);
  if(b.publication.occurrence!==session||b.publication.date!==snapshot.draft.date)hold();
  return {record,b,result:deps.reconcilePracticeRecord(record,b,selection),practiceRevision:snapshot.practiceRevision};
 }
 function historyReconcilePreview(tenant,session,actor,athlete,selection){return tx(()=>reconcileState(tenant,session,actor,athlete,selection).result);}
 // Fixture administration only. This is not production authentication or consent collection.
 function setHistoryConsent(tenant,session,athlete,active){
  if(![tenant,session,athlete].every(id)||typeof active!=="boolean")hold();
  tx(()=>{const s=db.prepare('SELECT active,definition,fingerprint FROM live_session WHERE tenant=? AND id=?').get(tenant,session);
   if(!s||s.active!==1||!loadTeam(tenant,session))hold();const d=JSON.parse(s.definition);if(digest(d)!==s.fingerprint||!d.athletes.includes(athlete))hold();
   db.prepare('INSERT INTO history_consent(tenant,session,athlete,active,generation) VALUES(?,?,?,?,1) ON CONFLICT(tenant,session,athlete) DO UPDATE SET active=excluded.active,generation=history_consent.generation+CASE WHEN history_consent.active<>excluded.active THEN 1 ELSE 0 END').run(tenant,session,athlete,active?1:0);
  });
 }
 function consent(tenant,session,athlete){
  if(![tenant,session,athlete].every(id))hold();const row=db.prepare('SELECT active,generation FROM history_consent WHERE tenant=? AND session=? AND athlete=?').get(tenant,session,athlete);if(!row||row.active!==1||!Number.isSafeInteger(row.generation)||row.generation<1)hold();return row.generation;
 }
 function consumed(tenant,session,selection,result){
  return db.prepare('SELECT offer FROM history_decision WHERE tenant=? AND (session=? AND stream=? AND slot=? OR attempt=? AND step=?)').get(tenant,session,selection.stream,selection.slot,result.attempt,result.step);
 }
 function historyOffer(tenant,session,actor,athlete,offer){
  if(!offer||Object.keys(offer).length!==2||!Object.hasOwn(offer,'selection')||!id(offer.id)||Buffer.byteLength(json(offer))>8192)hold();
  return tx(()=>{
   const generation=consent(tenant,session,athlete);
   const {result,practiceRevision}=reconcileState(tenant,session,actor,athlete,offer.selection);
   if(!["candidate","matching-actual","conflicting-actual"].includes(result.state))hold();
   const snap={practiceRevision,result,generation},prior=db.prepare('SELECT * FROM history_offer WHERE tenant=? AND session=? AND id=?').get(tenant,session,offer.id);
   if(prior){if(prior.coach!==actor||prior.athlete!==athlete||prior.body!==json(offer)||prior.snapshot!==json(snap)||prior.fingerprint!==digest(snap))hold();return {id:offer.id,retry:true,...snap};}
   if(consumed(tenant,session,offer.selection,result))hold();
   if(db.prepare('SELECT count(*) AS n FROM history_offer WHERE tenant=? AND session=?').get(tenant,session).n>=2000)hold();
   db.prepare('INSERT INTO history_offer VALUES(?,?,?,?,?,?,?,?)').run(tenant,session,offer.id,athlete,actor,json(offer),json(snap),digest(snap));
   return {id:offer.id,retry:false,...snap};
  });
 }
 function loadOffer(tenant,session,principal,offerId){
  const generation=consent(tenant,session,principal);if(!id(offerId))hold();
  const o=db.prepare('SELECT * FROM history_offer WHERE tenant=? AND session=? AND id=? AND athlete=?').get(tenant,session,offerId,principal);
  if(!o)hold();const offer=JSON.parse(o.body),snap=JSON.parse(o.snapshot);
  if(offer.id!==offerId||digest(snap)!==o.fingerprint||snap.generation!==generation)hold();
  reviewState(tenant,session,o.coach);
  const {snapshot}=sealedSnapshot(tenant,session,o.coach),a=snapshot.draft.athletes.find(x=>x.athlete===principal),record=a?.records.find(r=>r.stream===offer.selection.stream&&r.id===offer.selection.slot);
  if(!record||snapshot.practiceRevision!==snap.practiceRevision)hold();
  const canonical=deps.inspectCanonicalActuals(db,tenant,record.assignment,principal,record.block,deps);
  if(canonical.publication.occurrence!==session||canonical.publication.date!==snapshot.draft.date||canonical.attempt!==snap.result.attempt)hold();
  return {o,offer,snap,record,canonical};
 }
 function athleteOfferIds(tenant,session,principal){
  return tx(()=>{
   const generation=consent(tenant,session,principal);
   const rows=db.prepare('SELECT id,snapshot FROM history_offer WHERE tenant=? AND session=? AND athlete=? ORDER BY rowid DESC LIMIT 2000').all(tenant,session,principal);
   return rows.filter(r=>JSON.parse(r.snapshot).generation===generation).flatMap(r=>{try{loadOffer(tenant,session,principal,r.id);return [r.id];}catch{return [];}});
  });
 }
 function athleteOffer(tenant,session,principal,offerId){
  return tx(()=>{const {offer,snap,record,canonical}=loadOffer(tenant,session,principal,offerId);
   const d=db.prepare('SELECT receipt FROM history_decision WHERE tenant=? AND session=? AND offer=?').get(tenant,session,offerId);
   if(d)return {id:offerId,decision:JSON.parse(d.receipt),currentAttemptRevision:canonical.attemptRevision};
   const current=deps.reconcilePracticeRecord(record,canonical,offer.selection);
   return {id:offerId,practiceRevision:snap.practiceRevision,state:json(current)===json(snap.result)&&!consumed(tenant,session,offer.selection,snap.result)?"ready":"stale",result:snap.result};
  });
 }
 function athleteDecide(tenant,session,principal,decision,fault=null){
  const keys=['offer','choice','confirm','confirmCompleted'];
  if(!decision||Object.keys(decision).length!==keys.length||!keys.every(k=>Object.hasOwn(decision,k))||!id(decision.offer)||!["keep-existing","use-coach","decline"].includes(decision.choice)||decision.confirm!==true||typeof decision.confirmCompleted!=="boolean")hold();
  return tx(()=>{
   const {offer,snap,record,canonical}=loadOffer(tenant,session,principal,decision.offer);
   const prior=db.prepare('SELECT * FROM history_decision WHERE tenant=? AND session=? AND offer=?').get(tenant,session,decision.offer);
   if(prior){if(prior.athlete!==principal||prior.body!==json(decision))hold();return {...JSON.parse(prior.receipt),retry:true};}
   const r=deps.reconcilePracticeRecord(record,canonical,offer.selection);
   if(json(r)!==json(snap.result)||!["candidate","matching-actual","conflicting-actual"].includes(r.state)||consumed(tenant,session,offer.selection,r))hold();
   if(decision.choice==="keep-existing"&&r.state==="candidate"||decision.choice==="use-coach"&&r.state==="matching-actual"||decision.confirmCompleted!==(r.state==="candidate"&&decision.choice==="use-coach"))hold();
   let revision=canonical.attemptRevision,wrote=false;
   if(decision.choice==="use-coach"){
    const prefix="fixture-admission-"+digest([tenant,session,decision.offer]).slice(0,40);
    let request;
    if(r.state==="conflicting-actual")request={id:prefix,base:revision,kind:"correction",events:[{id:prefix+"-correct",step:r.step,previous:r.existing.head,reason:"measurement-review",result:r.proposed}]};
    else if(r.state==="candidate"){
     if(canonical.cursor.step!==r.step||!["ready","started"].includes(canonical.cursor.state))hold();
     const events=canonical.cursor.state==="ready"?[{id:prefix+"-start",step:r.step,action:"start",result:null}]:[];
     events.push({id:prefix+"-complete",step:r.step,action:"complete",result:r.proposed});
     request={id:prefix,base:revision,kind:"work",events};
    }else hold();
    const scopedDeps={...deps,authorizeAttempt(conn,key,actor,pinned){
     const now=deps.inspectCanonicalActuals(conn,tenant,record.assignment,actor,record.block,deps);
     return actor===principal&&key===r.attempt&&now.attempt===key&&now.attemptRevision===revision&&pinned.acceptedManifest.scope.subject===principal;
    }};
    const receipt=appendAttemptInTransaction(db,r.attempt,principal,request,scopedDeps);
    if(receipt.retry||receipt.revision!==revision+1)hold();revision=receipt.revision;wrote=true;
   }
   if(fault==="rollback-after-actual")hold();
   const receipt={offer:decision.offer,choice:decision.choice,attempt:r.attempt,step:r.step,acceptedRevision:revision,canonicalWrite:wrote,source:r.provenance,historyPublished:false};
   db.prepare('INSERT INTO history_decision VALUES(?,?,?,?,?,?,?,?,?,?)').run(tenant,session,decision.offer,principal,offer.selection.stream,offer.selection.slot,r.attempt,r.step,json(decision),json(receipt));
   if(fault==="rollback-after-receipt")hold();
   return {...receipt,retry:false};
  });
 }
 // Explicit opt-in to replacement export, separate from original stream grants.
 function reviewedReport(tenant,session,actor,selection){return tx(()=>reviewedReportInTransaction(tenant,session,actor,selection));}
 function reviewedReportInTransaction(tenant,session,actor,selection){
  if(selection===null||typeof selection!=='object'||Array.isArray(selection)||Object.keys(selection).some(k=>!['athletes','streams','attendance','replacements'].includes(k))||Object.hasOwn(selection,'replacements')&&typeof selection.replacements!=='boolean')hold();
  const {replacements=false,...baseSelection}=selection;
   const {l,snapshot}=sealedSnapshot(tenant,session,actor),g=db.prepare('SELECT context FROM team_export_grant WHERE tenant=? AND session=? AND actor=?').get(tenant,session,actor);
   if(!g||typeof deps.practiceReport!=="function")hold();
   const {replacementBlocks,...grant}=JSON.parse(g.context);
   const r=deps.practiceReport({session:l.definition,revision:l.s.revision,accepted:l.accepted,request:null},l.context,grant,baseSelection,deps);
   if(r.status!=="REVIEWED_DRAFT_ONLY")hold();
   let report=r.report;
   if(replacements){
    if(!Array.isArray(replacementBlocks)||replacementBlocks.length>40||new Set(replacementBlocks).size!==replacementBlocks.length||!replacementBlocks.every(id)||Object.hasOwn(l.context,'stationStreams')||typeof deps.appendReplacementReport!=='function')hold();
    // Revalidate current review scope before exporting sealed replacement rows.
    reviewState(tenant,session,actor);
    report=deps.appendReplacementReport(report,snapshot.draft.athletes,replacementBlocks);
   }
   return {...report,practiceRevision:snapshot.practiceRevision,flowRevision:snapshot.flowRevision,reviewed:true};
 }
 // Presets store filters only, never report rows, permissions, receipts or CSV.
 function reportPresetRow(tenant,actor,preset){
  if(![tenant,actor,preset].every(id))hold();
  const row=db.prepare('SELECT * FROM report_preset WHERE tenant=? AND actor=? AND id=?').get(tenant,actor,preset);if(!row)hold();
  const selection=JSON.parse(row.selection);if(digest([row.label,selection])!==row.fingerprint)hold();
  return {id:row.id,label:row.label,selection};
 }
 function saveReportPreset(tenant,session,actor,request){
  if(!request||Object.keys(request).length!==3||!id(request.id)||typeof request.label!=='string'||!request.label.trim()||request.label.length>80||/[\u0000-\u001f\u007f]/.test(request.label)||!request.selection||Buffer.byteLength(json(request))>8192)hold();
  return tx(()=>{
   // Never carry old authorization forward with a saved filter.
   reviewedReportInTransaction(tenant,session,actor,request.selection);
   const old=db.prepare('SELECT id FROM report_preset WHERE tenant=? AND actor=? AND id=?').get(tenant,actor,request.id),fp=digest([request.label,request.selection]);
   if(old){const p=reportPresetRow(tenant,actor,request.id);if(p.label!==request.label||json(p.selection)!==json(request.selection))hold();return {id:request.id,retry:true};}
   if(db.prepare('SELECT count(*) AS n FROM report_preset WHERE tenant=? AND actor=?').get(tenant,actor).n>=20)hold();
   db.prepare('INSERT INTO report_preset VALUES(?,?,?,?,?,?)').run(tenant,actor,request.id,request.label,json(request.selection),fp);
   return {id:request.id,retry:false};
  });
 }
 function listReportPresets(tenant,session,actor){
  return tx(()=>{
   sealedSnapshot(tenant,session,actor);
   return db.prepare('SELECT id FROM report_preset WHERE tenant=? AND actor=? ORDER BY label,id LIMIT 20').all(tenant,actor).flatMap(row=>{
    try{const p=reportPresetRow(tenant,actor,row.id);reviewedReportInTransaction(tenant,session,actor,p.selection);return [{id:p.id,label:p.label}];}catch{return [];}
   });
  });
 }
 function useReportPreset(tenant,session,actor,preset){
  return tx(()=>{const p=reportPresetRow(tenant,actor,preset);return {selection:p.selection,report:reviewedReportInTransaction(tenant,session,actor,p.selection)};});
 }
 function submit(tenant,session,actor,request,fault=null,generation=null){return tx(()=>submitInTransaction(tenant,session,actor,request,fault,generation));}
 function submitInTransaction(tenant,session,actor,request,fault=null,generation=null,groupAthletes=null){
  if(!request||typeof request.id!=="string"||(request.id.startsWith("fixture-pair-")||request.id.startsWith("fixture-review-")||request.id.startsWith("fixture-recovery-"))||Buffer.byteLength(json(request))>262144)hold();
   const {s,accepted,r}=load(tenant,session,actor,request,groupAthletes);
   if(json(r.draft.accepted.slice(0,accepted.length))!==json(accepted))hold();
   if(r.retry){if(r.revision!==s.revision)hold();return {revision:r.revision,retry:true};}
   if(db.prepare('SELECT id FROM capture_case WHERE tenant=? AND session=? AND id=?').get(tenant,session,request.id))hold();
   requireActivePhase(tenant,session,[request.stream]);scopedOwner(tenant,session,actor,[request.stream],generation);
   if(r.revision!==s.revision+1||json(r.draft.accepted.at(-1))!==json({actor,request}))hold();
   db.prepare('INSERT INTO live_request VALUES(?,?,?,?,?,?)').run(tenant,session,r.revision,request.id,actor,json(request));
   if(fault==='rollback')hold();if(fault==='exit-before-commit')process.exit(71);
   if(db.prepare('UPDATE live_session SET revision=? WHERE tenant=? AND id=? AND revision=? AND active=1').run(r.revision,tenant,session,s.revision).changes!==1)hold();
   return {revision:r.revision,retry:false};
 }
 // Internal fixture API. Authenticate actor and derive current context before calling in a real server.
 function submitRecordAndNext(tenant,session,actor,operation,fault=null,generation=null){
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
   requireActivePhase(tenant,session,[operation.field,operation.queue]);scopedOwner(tenant,session,actor,[operation.field,operation.queue],generation);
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
 function snapshot(tenant,session,actor){return tx(()=>{const t=loadTeam(tenant,session);let scope=null;if(t){const grant=db.prepare('SELECT context FROM team_grant WHERE tenant=? AND session=? AND actor=?').get(tenant,session,actor);if(grant){const c=flowContext(tenant,session,actor);if(c.role==='group')scope=groupAthleteScope(t,c);}}const {s,r}=load(tenant,session,actor,null,scope);if(r.revision!==s.revision)hold();return {revision:r.revision,roster:r.draft.roster,streams:r.draft.streams};});}
 // Scoped client projection. Never serialize snapshot() or submit() globally to station clients.
 // Stable per-database occurrence scope for fictional local outbox; no global journal.
 // Stable per-principal field scope deliberately survives ownership generation changes.
 // Each pending action retains its original generation; only exact accepted retries
 // can acknowledge after handoff. A new write still checks current ownership.
 function outboxNonce(tenant,session){
  let row=db.prepare('SELECT nonce FROM live_outbox_scope WHERE tenant=? AND session=?').get(tenant,session);
  if(!row){db.prepare('INSERT OR IGNORE INTO live_outbox_scope VALUES(?,?,?)').run(tenant,session,randomUUID());row=db.prepare('SELECT nonce FROM live_outbox_scope WHERE tenant=? AND session=?').get(tenant,session);}
  if(!row)hold();return row.nonce;
 }
 function fieldScope(l,tenant,session,actor,field,queue){
  if(l.context.stationStreams?.length!==2||!l.context.stationStreams.includes(field)||!l.context.stationStreams.includes(queue)||l.definition.streams.find(s=>s.id===field)?.kind!=='field'||l.definition.streams.find(s=>s.id===queue)?.kind!=='queue')hold();
  return digest(['field-outbox-v1',outboxNonce(tenant,session),tenant,session,actor,field,queue]);
 }
 function runnerScope(l,tenant,session,actor,stream,owners){
  if(!l.context.stationStreams?.includes(stream)||l.definition.streams.find(s=>s.id===stream)?.kind!=="heat")hold();
  const ownership=owners.find(o=>JSON.parse(o.streams).includes(stream));
  return digest([outboxNonce(tenant,session),tenant,session,actor,stream,ownership?.generation??0]);
 }
 function fieldOutboxScope(tenant,session,actor,field,queue){return tx(()=>fieldScope(load(tenant,session,actor,null),tenant,session,actor,field,queue));}
 function runnerOutboxScope(tenant,session,actor,stream){return tx(()=>runnerScope(load(tenant,session,actor,null),tenant,session,actor,stream,ownershipRows(tenant,session)));}
 // Read-only diagnosis for immutable local capture requests. Never rebase clocks.
 // A submitted conflict is evidence, not an athlete actual. The original capture ID,
 // clock epoch and tick are immutable. Only explicit head review can append it.
 function captureCaseRow(tenant,session,caseId){
  const c=db.prepare('SELECT * FROM capture_case WHERE tenant=? AND session=? AND id=?').get(tenant,session,caseId);
  if(!c)hold();const payload=JSON.parse(c.payload);if(digest([c.actor,c.stream,payload])!==c.fingerprint||payload.id!==c.id)hold();
  const d=db.prepare('SELECT * FROM capture_case_decision WHERE tenant=? AND session=? AND id=?').get(tenant,session,caseId);
  return {c,payload,decision:d?JSON.parse(d.receipt):null,decisionRow:d};
 }
 function submitCaptureCase(tenant,session,actor,stream,payload){
  if(!payload||Object.keys(payload).length!==4||!['id','base','scope','event'].every(k=>Object.hasOwn(payload,k))||!id(payload.id)||!payload.id.startsWith('fixture-ui-')||!Number.isSafeInteger(payload.base)||payload.base<0||typeof payload.scope!=='string'||!payload.event||Object.keys(payload.event).length!==4||payload.event.kind!=='capture'||!id(payload.event.epoch)||!id(payload.event.checkpoint)||!Number.isSafeInteger(payload.event.tick)||payload.event.tick<0)hold();
  return tx(()=>{
   const l=load(tenant,session,actor,null),st=l.r.draft.streams.find(s=>s.id===stream);
   if(!l.context.stationStreams?.includes(stream)||st?.kind!=='heat'||l.context.grants.some(g=>!g.actions.includes('practice-record')))hold();
   const old=db.prepare('SELECT id FROM capture_case WHERE tenant=? AND session=? AND id=?').get(tenant,session,payload.id);
   if(old){const q=captureCaseRow(tenant,session,payload.id);if(q.c.actor!==actor||q.c.stream!==stream||q.c.payload!==json(payload))hold();return {id:payload.id,state:q.decision?.state??'pending',retry:true};}
   requireUnsealed(tenant,session);
   const nonce=db.prepare('SELECT nonce FROM live_outbox_scope WHERE tenant=? AND session=?').get(tenant,session)?.nonce,owner=ownershipRows(tenant,session).find(o=>JSON.parse(o.streams).includes(stream));
   if(!nonce||payload.scope!==digest([nonce,tenant,session,actor,stream,owner?.generation??0])||owner&&owner.owner!==actor||payload.base>=st.streamRevision)hold();
   const def=l.definition.streams.find(s=>s.id===stream).definition;
   if(!def.checkpoints.some(c=>c.id===payload.event.checkpoint))hold();
   const streamRequests=l.accepted.filter(x=>x.request.stream===stream);
   const starts=streamRequests.slice(0,payload.base).flatMap(x=>x.request.events).filter(e=>e.kind==='start'&&e.epoch===payload.event.epoch);
   if(!starts.length||!starts.some(e=>payload.event.tick>e.tick&&payload.event.tick-e.tick<=86400000))hold();
   if(l.accepted.some(x=>x.request.id===payload.id)||db.prepare('SELECT count(*) AS n FROM capture_case WHERE tenant=? AND session=?').get(tenant,session).n>=200)hold();
   db.prepare('INSERT INTO capture_case VALUES(?,?,?,?,?,?,?)').run(tenant,session,payload.id,actor,stream,json(payload),digest([actor,stream,payload]));
   return {id:payload.id,state:'pending',retry:false};
  });
 }
 function caseRecovery(tenant,session,head,caseRow,l){
  const {c,payload,decision}=caseRow;if(decision)return null;
  if(l.accepted.some(x=>x.request.id===payload.id||x.request.events.some(e=>e.id===payload.id+'-event')))return null;
  try{
   requireActivePhase(tenant,session,[c.stream]);
   const original=load(tenant,session,c.actor,null),owner=ownershipRows(tenant,session).find(o=>JSON.parse(o.streams).includes(c.stream)),nonce=db.prepare('SELECT nonce FROM live_outbox_scope WHERE tenant=? AND session=?').get(tenant,session)?.nonce;
   if(!original.context.stationStreams?.includes(c.stream)||original.context.grants.some(g=>!g.actions.includes('practice-record'))||!nonce||payload.scope!==digest([nonce,tenant,session,c.actor,c.stream,owner?.generation??0])||owner&&owner.owner!==c.actor)return null;
   const request={id:'fixture-recovery-'+digest([tenant,session,c.id]).slice(0,40),base:l.s.revision,stream:c.stream,events:[{id:payload.id+'-event',...payload.event}]};
   const r=review(l.definition,l.s.revision,l.accepted,request,l.context);
   if(r.retry||r.revision!==l.s.revision+1||json(r.draft.accepted.slice(0,l.accepted.length))!==json(l.accepted)||json(r.draft.accepted.at(-1))!==json({actor:head,request}))return null;
   return {request,revision:r.revision};
  }catch{return null;}
 }
 function coachInbox(tenant,session,actor){return tx(()=>coachInboxInTransaction(tenant,session,actor));}
 function coachInboxInTransaction(tenant,session,actor){
   const {l,t}=headAccess(tenant,session,actor),sealed=!!db.prepare('SELECT id FROM team_review WHERE tenant=? AND session=?').get(tenant,session);
   const ended=t.replay.view.ended,items=[],cases=[];
   const add=(type,count,label)=>{if(count)items.push({type,count,label});};
   add('attendance',l.r.draft.roster.filter(r=>r.attendance===null).length,'Attendance not recorded');
   for(const st of l.r.draft.streams){
    if(st.kind==='heat')add('unattributed',st.view.unmatched.length,'Unassigned timing captures');
    if(st.kind==='queue')add('away',st.view.rows.filter(r=>r.queueState==='away').length,'Athletes temporarily away');
    if(ended&&st.kind==='field')add('field',st.view.rows.filter(r=>r.state===null||r.state==='unfinished').length,'Field attempts needing review');
    if(ended&&st.kind==='heat')add('heat',st.view.rows.filter(r=>!['finished','dns','dnf'].includes(r.state)).length,'Timing trials needing review');
   }
   if(ended)add('replacement',(t.replay.view.replacementResults??[]).filter(r=>r.state===null).length,'Replacement results missing');
   if(ended&&!sealed)add('review',1,'Practice review not approved');
   for(const row of db.prepare('SELECT id FROM capture_case WHERE tenant=? AND session=? ORDER BY id').all(tenant,session)){
    const q=captureCaseRow(tenant,session,row.id);
    cases.push({id:row.id,stream:q.c.stream,sourceCoach:q.c.actor,checkpoint:q.payload.event.checkpoint,tick:q.payload.event.tick,base:q.payload.base,state:q.decision?.state??'pending',reason:q.decision?.reason??null,canRecover:!!caseRecovery(tenant,session,actor,q,l)});
   }
   add('conflict',cases.filter(c=>c.state==='pending').length,'Disconnected captures awaiting decision');
   return {session,date:l.definition.date,practiceRevision:l.s.revision,flowRevision:t.t.revision,sealed,ended,items,cases};
 }
 // Discover only current head-authorized occurrences, not every tenant session.
 function coachPracticeIds(tenant,actor){
  if(![tenant,actor].every(id))hold();
  const candidates=db.prepare('SELECT session FROM team_grant WHERE tenant=? AND actor=? ORDER BY session LIMIT 201').all(tenant,actor);
  if(candidates.length>200)hold();
  return candidates.flatMap(r=>{try{headAccess(tenant,r.session,actor);return [r.session];}catch{return [];}});
 }
 function coachInboxOverview(tenant,actor){
  return tx(()=>{
   const practices=coachPracticeIds(tenant,actor).map(session=>{
    const {date,sealed,ended,items}=coachInboxInTransaction(tenant,session,actor);
    return {session,date,sealed,ended,items,attention:items.reduce((n,x)=>n+x.count,0)};
   }).sort((a,b)=>b.date.localeCompare(a.date)||a.session.localeCompare(b.session));
   return {practices};
  });
 }
 function analyticsCatalog(tenant,actor){
  return tx(()=>coachPracticeIds(tenant,actor).flatMap(session=>{
   try{const r=reviewedReportInTransaction(tenant,session,actor,{athletes:null,streams:null,attendance:false});
    const {t}=headAccess(tenant,session,actor);const groups=t.d.plan.groups.filter(g=>g.athletes.every(a=>r.scope.athletes.includes(a))).map(g=>({id:g.id,label:g.label}));return [{session,date:r.date,athletes:r.scope.athletes,groups,wholeTeam:t.d.plan.groups.flatMap(g=>g.athletes).every(a=>r.scope.athletes.includes(a))}];}catch{return [];}
  }).sort((a,b)=>a.date.localeCompare(b.date)||a.session.localeCompare(b.session)));
 }
 function coachPerformance(tenant,actor,selection){return tx(()=>coachPerformanceInTransaction(tenant,actor,selection));}
 function coachPerformanceInTransaction(tenant,actor,selection){
  if(!selection||Object.keys(selection).length!==2||!Array.isArray(selection.sessions)||!selection.sessions.length||selection.sessions.length>30||new Set(selection.sessions).size!==selection.sessions.length||!selection.sessions.every(id)||!['athlete','group','team'].some(k=>Object.hasOwn(selection,k)&&(k==='team'?selection[k]===true:id(selection[k]))))hold();
   if(Object.hasOwn(selection,'group')||selection.team===true){
    const sources=selection.sessions.map(session=>{
     const {t}=headAccess(tenant,session,actor),{l,snapshot}=sealedSnapshot(tenant,session,actor);
     const g=selection.team===true?{athletes:l.definition.athletes}:t.d.plan.groups.find(g=>g.id===selection.group);if(!g||!g.athletes.length)hold();
     const r=reviewedReportInTransaction(tenant,session,actor,{athletes:g.athletes,streams:null,attendance:false});
     const athletes=g.athletes.map(athlete=>{const a=snapshot.draft.athletes.find(a=>a.athlete===athlete);if(!a)hold();return {athlete,records:a.records.filter(x=>r.scope.streams.includes(x.stream))};});
     return {session,date:r.date,athletes,streams:l.definition.streams.filter(x=>r.scope.streams.includes(x.id))};
    });
    return groupPerformance(selection.group,sources,selection.team===true);
   }
   const sources=selection.sessions.map(session=>{
    headAccess(tenant,session,actor);
    const {l,snapshot}=sealedSnapshot(tenant,session,actor);
    // Explicit selection: fail closed if any selected session loses access.
    const r=reviewedReportInTransaction(tenant,session,actor,{athletes:[selection.athlete],streams:null,attendance:false});
    const a=snapshot.draft.athletes.find(x=>x.athlete===selection.athlete);if(!a)hold();
    return {session,date:r.date,records:a.records.filter(x=>r.scope.streams.includes(x.stream)),streams:l.definition.streams.filter(x=>r.scope.streams.includes(x.id))};
   });
   return longitudinalPerformance(selection.athlete,sources);
 }
 function exportCoachPerformance(tenant,actor,selection){return tx(()=>({csv:performanceCSV(coachPerformanceInTransaction(tenant,actor,selection))}));}
 // Saved analytics selections pin explicit approved occurrences, not an evolving date range.
 function analyticsPresetRow(tenant,actor,preset){
  if(![tenant,actor,preset].every(id))hold();
  const row=db.prepare('SELECT * FROM analytics_preset WHERE tenant=? AND actor=? AND id=?').get(tenant,actor,preset);if(!row)hold();
  const selection=JSON.parse(row.selection);if(digest([row.label,selection])!==row.fingerprint)hold();
  return {id:row.id,label:row.label,selection};
 }
 function saveAnalyticsPreset(tenant,actor,request){
  if(!request||Object.keys(request).length!==3||!['id','label','selection'].every(k=>Object.hasOwn(request,k))||!id(request.id)||typeof request.label!=='string'||!request.label.trim()||request.label.length>80||/[\u0000-\u001f\u007f]/.test(request.label)||!request.selection||Buffer.byteLength(json(request))>8192)hold();
  return tx(()=>{
   coachPerformanceInTransaction(tenant,actor,request.selection);
   const old=db.prepare('SELECT id FROM analytics_preset WHERE tenant=? AND actor=? AND id=?').get(tenant,actor,request.id),fp=digest([request.label,request.selection]);
   if(old){const p=analyticsPresetRow(tenant,actor,request.id);if(p.label!==request.label||json(p.selection)!==json(request.selection))hold();return {id:request.id,retry:true};}
   if(db.prepare('SELECT count(*) AS n FROM analytics_preset WHERE tenant=? AND actor=?').get(tenant,actor).n>=20)hold();
   db.prepare('INSERT INTO analytics_preset VALUES(?,?,?,?,?,?)').run(tenant,actor,request.id,request.label,json(request.selection),fp);return {id:request.id,retry:false};
  });
 }
 function listAnalyticsPresets(tenant,actor){
  if(![tenant,actor].every(id))hold();
  return tx(()=>db.prepare('SELECT id FROM analytics_preset WHERE tenant=? AND actor=? ORDER BY label,id LIMIT 20').all(tenant,actor).flatMap(row=>{
   try{const p=analyticsPresetRow(tenant,actor,row.id);coachPerformanceInTransaction(tenant,actor,p.selection);return [{id:p.id,label:p.label}];}catch{return [];}
  }));
 }
 function useAnalyticsPreset(tenant,actor,preset){return tx(()=>{const p=analyticsPresetRow(tenant,actor,preset);return {selection:p.selection,report:coachPerformanceInTransaction(tenant,actor,p.selection)};});}
 function deleteAnalyticsPreset(tenant,actor,preset){
  if(![tenant,actor,preset].every(id))hold();
  return tx(()=>({removed:db.prepare('DELETE FROM analytics_preset WHERE tenant=? AND actor=? AND id=?').run(tenant,actor,preset).changes===1}));
 }
 function decideCaptureCase(tenant,session,actor,request,fault=null){
  if(!request||Object.keys(request).length!==6||!['id','practiceRevision','flowRevision','decision','reason','confirm'].every(k=>Object.hasOwn(request,k))||!id(request.id)||!Number.isSafeInteger(request.practiceRevision)||!Number.isSafeInteger(request.flowRevision)||!['recover','retain-unrecorded'].includes(request.decision)||typeof request.reason!=='string'||!request.reason.trim()||request.reason.length>500||request.confirm!==true)hold();
  return tx(()=>{
   const {l,t}=headAccess(tenant,session,actor),q=captureCaseRow(tenant,session,request.id);
   if(q.decision){if(q.decisionRow.actor!==actor||q.decisionRow.body!==json(request))hold();return {...q.decision,retry:true};}
   requireUnsealed(tenant,session);
   if(request.practiceRevision!==l.s.revision||request.flowRevision!==t.t.revision)hold();
   let revision=l.s.revision;
   if(request.decision==='recover'){
    const r=caseRecovery(tenant,session,actor,q,l);if(!r)hold();
    db.prepare('INSERT INTO live_request VALUES(?,?,?,?,?,?)').run(tenant,session,r.revision,r.request.id,actor,json(r.request));
    if(db.prepare('UPDATE live_session SET revision=? WHERE tenant=? AND id=? AND revision=? AND active=1').run(r.revision,tenant,session,l.s.revision).changes!==1)hold();revision=r.revision;
   }
   const receipt={id:request.id,state:request.decision==='recover'?'recovered':'retained-unrecorded',reason:request.reason,practiceRevision:revision};
   if(fault==='rollback')hold();
   db.prepare('INSERT INTO capture_case_decision VALUES(?,?,?,?,?,?)').run(tenant,session,request.id,actor,json(request),json(receipt));
   return {...receipt,retry:false};
  });
 }
 function inspectPendingCapture(tenant,session,actor,stream,payload){
  if(!payload||!id(payload.id)||!Number.isSafeInteger(payload.base)||payload.base<0||typeof payload.scope!=='string'||!payload.event||Object.keys(payload.event).length!==4||payload.event.kind!=='capture'||!id(payload.event.epoch)||!id(payload.event.checkpoint)||!Number.isSafeInteger(payload.event.tick)||payload.event.tick<0)hold();
  return tx(()=>{
   const l=load(tenant,session,actor,null),st=l.r.draft.streams.find(s=>s.id===stream);
   if(!l.context.stationStreams?.includes(stream)||st?.kind!=='heat')hold();
   const nonce=db.prepare('SELECT nonce FROM live_outbox_scope WHERE tenant=? AND session=?').get(tenant,session)?.nonce;
   const ownership=ownershipRows(tenant,session).find(o=>JSON.parse(o.streams).includes(stream));
   if(!nonce)hold();
   const current=digest([nonce,tenant,session,actor,stream,ownership?.generation??0]);
   const request={id:payload.id,stream,streamBase:payload.base,events:[{id:payload.id+'-event',...payload.event}]};
   const prior=l.accepted.find(e=>e.request.id===payload.id);
   if(payload.scope!==current)return {id:payload.id,state:'scope-changed',retryAllowed:false};
   if(prior)return {id:payload.id,state:prior.actor===actor&&json(prior.request)===json(request)?'already-recorded':'request-conflict',retryAllowed:prior.actor===actor&&json(prior.request)===json(request)};
   if(ownership&&ownership.owner!==actor)return {id:payload.id,state:'ownership-changed',retryAllowed:false};
   if(payload.base!==st.streamRevision)return {id:payload.id,state:'revision-conflict',retryAllowed:false};
   try{requireActivePhase(tenant,session,[stream]);scopedOwner(tenant,session,actor,[stream],ownership?.generation??null);const r=review(l.definition,l.s.revision,l.accepted,request,l.context);if(r.retry||r.revision!==l.s.revision+1)hold();}
   catch{return {id:payload.id,state:'capture-held',retryAllowed:false};}
   return {id:payload.id,state:'retry-eligible',retryAllowed:true};
  });
 }
 function stationSnapshot(tenant,session,actor,scopeRequest=null){
  return tx(()=>{
   const l=load(tenant,session,actor,null),{s,definition,context,accepted}=l;
   if(typeof deps.stationPracticeResponse!=="function"||!Array.isArray(context.stationStreams)||!context.stationStreams.length)hold();
   // One verified replay per transaction. The projector receives only the exact
   // server-created input and current actor context; no cross-request cache.
   const input={session:definition,revision:s.revision,accepted,request:null};
   const projectionDeps={...deps,livePracticeSession:(candidate,candidateContext)=>{if(candidate!==input||candidateContext!==context)hold();return l.r;}};
   const r=deps.stationPracticeResponse(input,context,projectionDeps);
   if(r.status!=="REVIEWED_DRAFT_ONLY"||!r.view||!Array.isArray(r.view.stations))hold();
   const t=loadTeam(tenant,session),owners=ownershipRows(tenant,session);
   const phaseChanges=t?r.view.stations.flatMap(st=>{const binding=t.d.bindings.find(b=>b.stream===st.id);const change=t.replay.view.substitutions.find(s=>s.block===binding?.block);return change?[{station:st.id,...change}]:[];}):[];
   const ownership=owners.filter(o=>JSON.parse(o.streams).some(s=>context.stationStreams.includes(s))).map(o=>({station:o.station,generation:o.generation,canRecord:o.owner===actor}));
   const view=t?{...r.view,phaseChanges,ownership}:r.view;
   if(scopeRequest===null)return view;
   if(scopeRequest.kind==='field')return {...view,fieldOutboxScope:fieldScope(l,tenant,session,actor,scopeRequest.field,scopeRequest.queue)};
   if(scopeRequest.kind==='heat')return {...view,outboxScope:runnerScope(l,tenant,session,actor,scopeRequest.stream,owners)};
   hold();
  });
 }
 function replaceContext(tenant,session,actor,context){if(context.tenant!==tenant||context.actor!==actor||Buffer.byteLength(json(context))>1000000)hold();tx(()=>{if(db.prepare('UPDATE live_grant SET context=? WHERE tenant=? AND session=? AND actor=?').run(json(context),tenant,session,actor).changes!==1)hold();});}
 function retire(tenant,session){tx(()=>{if(db.prepare('UPDATE live_session SET active=0 WHERE tenant=? AND id=? AND active=1').run(tenant,session).changes!==1)hold();});}
 return {seed,practiceAttendance,submitPracticeAttendance,groupPracticeAttendance,submitGroupPracticeAttendance,practiceSavedGroups,savePracticeGroup,savePracticeTemplate,listPracticeTemplates,listTemplatePractices,templatePracticeDefinition,getPracticeTemplate,previewPracticeFromTemplate,createPracticeFromTemplate,submit,submitRecordAndNext,snapshot,stationSnapshot,fieldOutboxScope,runnerOutboxScope,submitCaptureCase,coachInbox,coachInboxOverview,analyticsCatalog,coachPerformance,exportCoachPerformance,saveAnalyticsPreset,listAnalyticsPresets,useAnalyticsPreset,deleteAnalyticsPreset,decideCaptureCase,inspectPendingCapture,configureTimingStation,handoffTimingStation,configureFieldStation,handoffFieldStation,submitPhase,teamOverview,teamGroupOverview,replacementTracking,reviewPreview,reviewCorrect,sealReview,historyDraft,canonicalOutboxProposal,historyLinkPreview,historyReconcilePreview,setHistoryConsent,historyOffer,athleteOfferIds,athleteOffer,athleteDecide,setExportGrant,reviewedReport,saveReportPreset,listReportPresets,useReportPreset,replaceFlowContext,replaceContext,retire,close:()=>db.close()};
}
export {openLivePracticeStore};
