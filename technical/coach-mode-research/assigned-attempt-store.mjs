// Disposable research composition. Trusted fixture principals and program registry only.
// One attempt per accepted assignment + block. Equipment variants deliberately held.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {openAttemptStore} from './semantic-attempt-store.mjs';
const id=x=>typeof x==='string'&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
const json=JSON.stringify,hash=x=>createHash('sha256').update(json(x)).digest('hex');
const hold=()=>{throw Error('request held');};
function openAssignedAttempts(path,deps){
 const db=new DatabaseSync(path);db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=10000;
 CREATE TABLE IF NOT EXISTS program_block(tenant TEXT, program TEXT, version INTEGER, block TEXT, body TEXT NOT NULL, PRIMARY KEY(tenant,program,version,block));
 CREATE TABLE IF NOT EXISTS attempt_binding(assignment TEXT REFERENCES assignment(id), block TEXT, attempt TEXT UNIQUE REFERENCES attempts(id), PRIMARY KEY(assignment,block));`);
 function tx(fn){db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}
 function assigned(conn,tenant,assignment,principal){
  if(![tenant,assignment,principal].every(id))hold();
  const row=conn.prepare('SELECT a.*,o.program,o.active,o.context FROM assignment a JOIN occurrence o ON a.tenant=o.tenant AND a.occurrence=o.id WHERE a.tenant=? AND a.id=? AND a.athlete=?').get(tenant,assignment,principal);
  if(!row||row.active!==1)hold();
  const a=JSON.parse(row.body),c=JSON.parse(row.context);
  if(a.athlete!==principal||a.assignment!==assignment||!Number.isSafeInteger(a.programRevision)||a.programRevision<1||!['scheduled','started','pending-offline','completed','individual-override'].includes(a.state))hold();
  return {a,program:row.program,date:c.recurring.occurrenceDate};
 }
 const attempts=openAttemptStore(path,{...deps,authorizeAttempt(conn,key,principal,pinned){
  const s=pinned.acceptedManifest.scope,b=conn.prepare('SELECT assignment,block FROM attempt_binding WHERE attempt=?').get(key);
  if(!b||b.assignment!==s.assignment||b.block!==s.block)return false;
  const a=assigned(conn,s.tenant,s.assignment,principal);
  return a.program===s.program&&a.a.programRevision===s.revision;
 }});
 // Immutable fixture program block registration; no coach-facing publication API.
 function register(tenant,program,version,block,body){
  if(![tenant,program,block].every(id)||!Number.isSafeInteger(version)||version<1||!body||Object.keys(body).sort().join()!=='betweenSetsSeconds,prescription,setCount,sidePolicy')hold();
  if(!(deps.typedDose(body.prescription)??deps.groupedDose(body.prescription)))hold();
  db.prepare('INSERT INTO program_block VALUES(?,?,?,?,?)').run(tenant,program,version,block,json(body));
 }
 function admit(tenant,assignment,principal,block,fault=false){
  if(!id(block))hold();
  return tx(()=>{
   const {a,program,date}=assigned(db,tenant,assignment,principal);
   const prior=db.prepare('SELECT attempt FROM attempt_binding WHERE assignment=? AND block=?').get(assignment,block);
   if(prior){const r=db.prepare('SELECT subject,active,pinned FROM attempts WHERE id=?').get(prior.attempt);if(!r||r.subject!==principal||r.active!==1)hold();const s=JSON.parse(r.pinned).acceptedManifest.scope;if(s.tenant!==tenant||s.assignment!==assignment||s.block!==block||s.revision!==a.programRevision||s.program!==program||s.subject!==principal)hold();return {attempt:prior.attempt,retry:true};}
   if(a.state!=='scheduled'||!Array.isArray(a.checks)||a.checks.length)hold(); // no unqualified equipment substitutions
   const row=db.prepare('SELECT body FROM program_block WHERE tenant=? AND program=? AND version=? AND block=?').get(tenant,program,a.programRevision,block);
   if(!row)hold();
   const b=JSON.parse(row.body);if(b.prescription.date!==date)hold();
   const attempt='fixture-'+hash([tenant,assignment,block]),scope={tenant,subject:principal,program,assignment,block,revision:a.programRevision,attempt};
   const manifestInput={mode:'typed-or-sprint',input:{scope,prescription:b.prescription,setCount:b.setCount,betweenSetsSeconds:b.betweenSetsSeconds}};
   const base=deps.multimodalManifest(manifestInput,deps);if(base.status!=='REVIEW_REQUIRED')hold();
   const unilateral=base.steps.filter(s=>s.kind==='work'&&s.dose.sideBasis!=='total');
   if(unilateral.length?!b.sidePolicy:b.sidePolicy!==null)hold();
   const policies=unilateral.map(s=>({step:s.key,...b.sidePolicy})),input={manifestInput,policies},m=deps.sidedManifest(input,deps);
   if(m.status!=='REVIEW_REQUIRED')hold();
   db.prepare('INSERT INTO attempts VALUES(?,?,0,1,?)').run(attempt,principal,json({manifestInput:input,acceptedManifest:m}));
   if(fault)hold();
   db.prepare('INSERT INTO attempt_binding VALUES(?,?,?)').run(assignment,block,attempt);
   return {attempt,retry:false};
  });
 }
 return {register,admit,submit:attempts.submit,snapshot:attempts.snapshot,close(){attempts.close();db.close();}};
}
export {openAssignedAttempts};
