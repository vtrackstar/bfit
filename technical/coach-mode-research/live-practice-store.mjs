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
 CREATE TABLE IF NOT EXISTS live_request(tenant TEXT, session TEXT, seq INTEGER, id TEXT NOT NULL, actor TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(tenant,session,seq), UNIQUE(tenant,session,id), FOREIGN KEY(tenant,session) REFERENCES live_session(tenant,id));`);
 function tx(fn){db.exec('BEGIN IMMEDIATE');try{const v=fn();db.exec('COMMIT');return v;}catch(e){db.exec('ROLLBACK');throw e;}}
 function review(session,revision,accepted,request,context){
  const r=deps.livePracticeSession({session,revision,accepted,request},context,deps);
  if(r.status!=='REVIEWED_DRAFT_ONLY'||!r.draft||!Array.isArray(r.draft.accepted)||json(r.draft.session)!==json(session)||r.revision!==r.draft.accepted.length)hold();return r;
 }
 function seed(session,contexts){
  if(!session||![session.tenant,session.id].every(id)||!Array.isArray(contexts)||!contexts.length||contexts.length>40||Buffer.byteLength(json(session))>1000000)hold();
  // Require at least the founding whole-session reviewer to pass semantic admission.
  review(session,0,[],null,contexts[0]);
  tx(()=>{
   db.prepare('INSERT INTO live_session VALUES(?,?,0,1,?,?)').run(session.tenant,session.id,json(session),digest(session));
   for(const c of contexts){if(c.tenant!==session.tenant||!id(c.actor)||Buffer.byteLength(json(c))>1000000)hold();db.prepare('INSERT INTO live_grant VALUES(?,?,?,?)').run(session.tenant,session.id,c.actor,json(c));}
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
  return {s,accepted,r:review(definition,s.revision,accepted,request,context)};
 }
 function submit(tenant,session,actor,request,fault=null){
  if(!request||Buffer.byteLength(json(request))>262144)hold();
  return tx(()=>{
   const {s,accepted,r}=load(tenant,session,actor,request);
   if(json(r.draft.accepted.slice(0,accepted.length))!==json(accepted))hold();
   if(r.retry){if(r.revision!==s.revision)hold();return {revision:r.revision,retry:true};}
   if(r.revision!==s.revision+1||json(r.draft.accepted.at(-1))!==json({actor,request}))hold();
   db.prepare('INSERT INTO live_request VALUES(?,?,?,?,?,?)').run(tenant,session,r.revision,request.id,actor,json(request));
   if(fault==='rollback')hold();if(fault==='exit-before-commit')process.exit(71);
   if(db.prepare('UPDATE live_session SET revision=? WHERE tenant=? AND id=? AND revision=? AND active=1').run(r.revision,tenant,session,s.revision).changes!==1)hold();
   return {revision:r.revision,retry:false};
  });
 }
 function snapshot(tenant,session,actor){return tx(()=>{const {s,r}=load(tenant,session,actor,null);if(r.revision!==s.revision)hold();return {revision:r.revision,roster:r.draft.roster,streams:r.draft.streams};});}
 function replaceContext(tenant,session,actor,context){if(context.tenant!==tenant||context.actor!==actor||Buffer.byteLength(json(context))>1000000)hold();tx(()=>{if(db.prepare('UPDATE live_grant SET context=? WHERE tenant=? AND session=? AND actor=?').run(json(context),tenant,session,actor).changes!==1)hold();});}
 function retire(tenant,session){tx(()=>{if(db.prepare('UPDATE live_session SET active=0 WHERE tenant=? AND id=? AND active=1').run(tenant,session).changes!==1)hold();});}
 return {seed,submit,snapshot,replaceContext,retire,close:()=>db.close()};
}
export {openLivePracticeStore};
