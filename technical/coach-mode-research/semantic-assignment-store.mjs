// Isolated research store, not an API or production migration. Fixture-only admin methods.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
const hash=s=>createHash('sha256').update(s).digest('hex');
const id=x=>typeof x==='string'&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
const hold=()=>{throw Error('request held');};
const json=JSON.stringify;
function openAssignmentStore(path,deps){
 const db=new DatabaseSync(path);
 db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=10000;
 CREATE TABLE IF NOT EXISTS occurrence(tenant TEXT, id TEXT, program TEXT NOT NULL, revision INTEGER NOT NULL, active INTEGER NOT NULL, context TEXT NOT NULL, PRIMARY KEY(tenant,id));
 CREATE TABLE IF NOT EXISTS roster(tenant TEXT, occurrence TEXT, actor TEXT, body TEXT NOT NULL, PRIMARY KEY(tenant,occurrence,actor), FOREIGN KEY(tenant,occurrence) REFERENCES occurrence(tenant,id));
 CREATE TABLE IF NOT EXISTS assignment(tenant TEXT, occurrence TEXT, athlete TEXT, id TEXT UNIQUE NOT NULL, body TEXT NOT NULL, PRIMARY KEY(tenant,occurrence,athlete), FOREIGN KEY(tenant,occurrence) REFERENCES occurrence(tenant,id));
 CREATE TABLE IF NOT EXISTS receipt(tenant TEXT, occurrence TEXT, request TEXT, actor TEXT NOT NULL, digest TEXT NOT NULL, revision INTEGER NOT NULL, result TEXT NOT NULL, PRIMARY KEY(tenant,occurrence,request), FOREIGN KEY(tenant,occurrence) REFERENCES occurrence(tenant,id));`);
 function tx(fn){db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}
 const insertAssignment=db.prepare('INSERT INTO assignment VALUES(?,?,?,?,?)');
 const requestDigest=payload=>deps.assignmentRequestDigest?deps.assignmentRequestDigest(payload):hash(payload);
 // Fixture admin only. Shared context stored separately from each actor's roster.
 function seed(tenant,occurrence,context,rosters,assignments=[]){
  if(!id(tenant)||!id(occurrence)||context.recurring.occurrence!==occurrence||context.recurring.acceptedRule.tenant!==tenant||!id(context.recurring.acceptedRule.program))hold();
  tx(()=>{
   const shared=structuredClone(context);delete shared.recurring.roster;delete shared.recurring.existing;
   db.prepare('INSERT INTO occurrence VALUES(?,?,?,0,1,?)').run(tenant,occurrence,shared.recurring.acceptedRule.program,json(shared));
   for(const r of rosters){if(r.tenant!==tenant||!id(r.actor))hold();db.prepare('INSERT INTO roster VALUES(?,?,?,?)').run(tenant,occurrence,r.actor,json(r));}
   for(const a of assignments)insertAssignment.run(tenant,occurrence,a.athlete,a.assignment,json(a));
  });
 }
 function read(tenant,occurrence,actor,input=null){
  if(![tenant,occurrence,actor].every(id))hold();
  const row=db.prepare('SELECT * FROM occurrence WHERE tenant=? AND id=?').get(tenant,occurrence);
  const roster=db.prepare('SELECT body FROM roster WHERE tenant=? AND occurrence=? AND actor=?').get(tenant,occurrence,actor);
  if(!row||row.active!==1||!roster)hold();
  const context=JSON.parse(row.context);context.recurring.roster=JSON.parse(roster.body);
  const assignments=db.prepare('SELECT body FROM assignment WHERE tenant=? AND occurrence=? ORDER BY athlete').all(tenant,occurrence).map(r=>JSON.parse(r.body));
  context.recurring.existing=assignments.map(({athlete,assignment,programRevision,state})=>({athlete,assignment,programRevision,state}));
  const payload=input===null?'':json(input);
  // Existing pure validator expects payload equality. Hydrate only the exact matching
  // request after digest verification; never persist the raw review challenge.
  const receipts=db.prepare('SELECT * FROM receipt WHERE tenant=? AND occurrence=? ORDER BY request').all(tenant,occurrence).map(r=>({request:r.request,actor:r.actor,payload:input!==null&&r.request===input.request&&r.digest===requestDigest(payload)?payload:'',revision:r.revision,result:JSON.parse(r.result)}));
  return {tenant,actor,occurrence,program:row.program,revision:row.revision,active:true,context,assignments,receipts};
 }
 function submit(tenant,occurrence,actor,input,fault=null){
  if(!input||Buffer.byteLength(json(input))>4000000)hold();
  return tx(()=>{
   const state=read(tenant,occurrence,actor,input);
   if(deps.validateAssignmentRequest)deps.validateAssignmentRequest(db,state,input);
   const p=deps.assignmentAdmission(input,state,{...deps,allocate:s=>'fixture-'+hash(json(s))});
   if(p.status==='REVIEWED_RETRY_ONLY')return {revision:p.revision,result:p.receipt,retry:true};
   if(p.status!=='REVIEWED_DRAFT_ONLY'||p.draft.expectedRevision!==state.revision)hold();
   for(const a of p.draft.appendAssignments){
    insertAssignment.run(tenant,occurrence,a.athlete,a.assignment,json(a));
    if(deps.pinAssignment)deps.pinAssignment(db,state,a);
   }
   if(fault==='before-commit')process.exit(71);
   if(fault==='rollback')hold();
   if(db.prepare('UPDATE occurrence SET revision=revision+1 WHERE tenant=? AND id=? AND revision=? AND active=1').run(tenant,occurrence,state.revision).changes!==1)hold();
   const r=p.draft.appendReceipt;
   db.prepare('INSERT INTO receipt VALUES(?,?,?,?,?,?,?)').run(tenant,occurrence,r.request,r.actor,requestDigest(r.payload),r.revision,json(r.result));
   return {revision:p.revision,result:p.receipt,retry:false};
  });
 }
 // Test fixture access only; not exposed to a coach or used as a public read API.
 function fixtureState(tenant,occurrence,actor){return tx(()=>read(tenant,occurrence,actor));}
 function replaceRoster(tenant,occurrence,actor,roster){if(roster.tenant!==tenant||roster.actor!==actor)hold();tx(()=>{if(db.prepare('UPDATE roster SET body=? WHERE tenant=? AND occurrence=? AND actor=?').run(json(roster),tenant,occurrence,actor).changes!==1)hold();});}
 function replaceFacility(tenant,occurrence,facility){tx(()=>{const row=db.prepare('SELECT context FROM occurrence WHERE tenant=? AND id=?').get(tenant,occurrence);if(!row)hold();const c=JSON.parse(row.context);c.facility=facility;db.prepare('UPDATE occurrence SET context=? WHERE tenant=? AND id=?').run(json(c),tenant,occurrence);});}
 function retire(tenant,occurrence){tx(()=>db.prepare('UPDATE occurrence SET active=0 WHERE tenant=? AND id=?').run(tenant,occurrence));}
 return {seed,submit,fixtureState,replaceRoster,replaceFacility,retire,close:()=>db.close()};
}
export {openAssignmentStore};
