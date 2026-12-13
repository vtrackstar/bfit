// Disposable research integration. Fixture registry, principals and database only.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {openAssignmentStore} from './semantic-assignment-store.mjs';
import {openAttemptStore} from './semantic-attempt-store.mjs';
const json=JSON.stringify, hash=x=>createHash('sha256').update(json(x)).digest('hex');
const id=x=>typeof x==='string'&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
const hold=()=>{throw Error('request held');};
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const occurrenceOf=p=>({id:p.occurrence,date:p.date});
function resolve(p,a,block,deps){
 const attempt='fixture-'+hash([p.tenant,a.assignment,block]);
 const scope={tenant:p.tenant,subject:a.athlete,program:p.program,assignment:a.assignment,block,revision:a.programRevision,attempt};
 const r=deps.publishedAttemptPreview({assignment:a,publication:p,scope,occurrence:occurrenceOf(p)},deps);
 if(r.status!=='REVIEW_REQUIRED')hold();return r.draft;
}
// Exercise every published variant, not just the one that happens to match an athlete.
function validatePublication(p,deps){
 if(!p||Buffer.byteLength(json(p))>1000000||!Array.isArray(p.blocks)||!p.blocks.length||p.blocks.length>100)hold();
 const slots=new Set(),protocols=new Map();let count=0,steps=0,reference=null;
 for(const b of p.blocks){
  if(!Array.isArray(b.variants)||!b.variants.length)hold();
  const patterns=[];let slot=null;
  for(const v of b.variants){
   if(++count>100)hold();
   const a={athlete:'fixture-preflight',assignment:'fixture-preflight-assignment',programRevision:p.version,state:'scheduled',location:null,checks:v.checks};
   const d=resolve(p,a,b.id,deps),pr=d.manifest.prescription;
   const k=json([pr.date,pr.session,pr.order]);if(slot!==null&&slot!==k)hold();slot=k;
   const pk=json([d.protocol.id,d.protocol.version]),pv=json(d.protocol);
   if(protocols.has(pk)&&protocols.get(pk)!==pv)hold();protocols.set(pk,pv);
   patterns.push(json(d.checks));steps+=d.manifest.steps.length;if(steps>20000)hold();
  }
  if(slots.has(slot))hold();slots.add(slot);
  patterns.sort();if(reference!==null&&json(reference)!==json(patterns))hold();reference=patterns;
 }
 return {variants:count,steps};
}
function openPublishedWorkflow(path,deps){
 const db=new DatabaseSync(path);db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=10000;');
 // Existing stores initialize the base schema. Only the composed API is returned.
 let currentDigest=null,requestSteps=0,accessTenant=null;
 function tx(fn){db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}
 function lookup(conn,state){
  const row=conn.prepare('SELECT body,digest FROM occurrence_publication WHERE tenant=? AND occurrence=? AND program=? AND version=?').get(state.tenant,state.occurrence,state.program,state.context.recurring.programRevision);
  if(!row||row.digest!==currentDigest)hold();const p=JSON.parse(row.body);
  if(hash(p)!==row.digest||p.date!==state.context.recurring.occurrenceDate)hold();return {p,digest:row.digest};
 }
 const coach=openAssignmentStore(path,{...deps,assignmentRequestDigest(payload){return hash([currentDigest,payload]);},validateAssignmentRequest(conn,state){lookup(conn,state);},pinAssignment(conn,state,a){
  const {p,digest}=lookup(conn,state);const blocks=p.blocks.map(b=>resolve(p,a,b.id,deps));
  requestSteps+=blocks.reduce((n,b)=>n+b.manifest.steps.length,0);if(requestSteps>20000)hold();
  conn.prepare('INSERT INTO assignment_publication VALUES(?,?,?,?)').run(a.assignment,digest,json(a),json(blocks));
 }});
 const attempts=openAttemptStore(path,{...deps,authorizeAttempt(conn,key,principal,pinned){
  const s=pinned.acceptedManifest.scope;if(s.tenant!==accessTenant)return false;
  const d=bound(conn,s.tenant,s.assignment,principal,s.block);
  const b=conn.prepare('SELECT attempt FROM published_binding WHERE assignment=? AND block=?').get(s.assignment,s.block);
  return !!b&&b.attempt===key&&d.manifest.scope.attempt===key&&json(pinned)===json({manifestInput:d.manifestRequest,acceptedManifest:d.manifest});
 }});
 db.exec(`CREATE TABLE IF NOT EXISTS occurrence_publication(tenant TEXT, occurrence TEXT, program TEXT, version INTEGER, digest TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(tenant,occurrence,program,version));
 CREATE TABLE IF NOT EXISTS assignment_publication(assignment TEXT PRIMARY KEY REFERENCES assignment(id), digest TEXT NOT NULL, accepted TEXT NOT NULL, blocks TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS published_binding(assignment TEXT REFERENCES assignment_publication(assignment), block TEXT, attempt TEXT UNIQUE REFERENCES attempts(id), PRIMARY KEY(assignment,block));`);
 function register(p){const stats=validatePublication(p,deps),digest=hash(p);tx(()=>db.prepare('INSERT INTO occurrence_publication VALUES(?,?,?,?,?,?)').run(p.tenant,p.occurrence,p.program,p.version,digest,json(p)));return {digest,...stats};}
 function submitAssignment(tenant,occurrence,actor,envelope,fault=null){
  if(!exact(envelope,['publicationDigest','request'])||typeof envelope.publicationDigest!=='string'||!/^[0-9a-f]{64}$/.test(envelope.publicationDigest)||currentDigest!==null)hold();
  currentDigest=envelope.publicationDigest;requestSteps=0;try{return coach.submit(tenant,occurrence,actor,envelope.request,fault);}finally{currentDigest=null;requestSteps=0;}
 }
 function bound(conn,tenant,assignment,principal,block){
  if(![tenant,assignment,principal,block].every(id))hold();
  const row=conn.prepare('SELECT a.body,a.occurrence,o.active,o.program,o.context,p.accepted,p.blocks,p.digest FROM assignment a JOIN occurrence o ON a.tenant=o.tenant AND a.occurrence=o.id JOIN assignment_publication p ON p.assignment=a.id WHERE a.tenant=? AND a.id=? AND a.athlete=?').get(tenant,assignment,principal);
  if(!row||row.active!==1)hold();
  const a=JSON.parse(row.body),accepted=JSON.parse(row.accepted),blocks=JSON.parse(row.blocks);
  if(a.athlete!==principal||a.assignment!==assignment||!['scheduled','started','completed','pending-offline','individual-override'].includes(a.state)||json({...a,state:accepted.state})!==json(accepted))hold();
  const d=blocks.find(b=>b.publication.block===block);
  if(!d||d.publication.tenant!==tenant||d.publication.program!==row.program||d.publication.version!==a.programRevision||d.publication.occurrence!==row.occurrence||d.publication.date!==JSON.parse(row.context).recurring.occurrenceDate||d.assignment!==assignment||d.athlete!==principal)hold();
  return {...d,state:a.state,digest:row.digest};
 }
 function admit(tenant,assignment,principal,block,fault=false){return tx(()=>{
  const d=bound(db,tenant,assignment,principal,block),key=d.manifest.scope.attempt,pinned={manifestInput:d.manifestRequest,acceptedManifest:d.manifest};
  const prior=db.prepare('SELECT attempt FROM published_binding WHERE assignment=? AND block=?').get(assignment,block);
  if(prior){const r=db.prepare('SELECT subject,active,pinned FROM attempts WHERE id=?').get(prior.attempt);if(prior.attempt!==key||!r||r.subject!==principal||r.active!==1||r.pinned!==json(pinned))hold();return {attempt:key,retry:true,protocol:d.protocol,variant:d.variant};}
  if(d.state!=='scheduled')hold();
  db.prepare('INSERT INTO attempts VALUES(?,?,0,1,?)').run(key,principal,json(pinned));if(fault)hold();
  db.prepare('INSERT INTO published_binding VALUES(?,?,?)').run(assignment,block,key);
  return {attempt:key,retry:false,protocol:d.protocol,variant:d.variant};
 });}
 function athleteCall(tenant,fn){if(!id(tenant)||accessTenant!==null)hold();accessTenant=tenant;try{return fn();}finally{accessTenant=null;}}
 return {register,seed:coach.seed,fixtureState:coach.fixtureState,submitAssignment,admit,submit(tenant,key,principal,r){return athleteCall(tenant,()=>attempts.submit(key,principal,r));},snapshot(tenant,key,principal){return athleteCall(tenant,()=>attempts.snapshot(key,principal));},close(){attempts.close();coach.close();db.close();}};
}
export {openPublishedWorkflow,validatePublication};
